import Foundation
import UIKit
import Capacitor
import WebKit

/// 持久化 YouTube WKWebView + 双通道字幕抓取 + iOS Keychain 插件
/// NOTE: 通过动态切换 youtubeWebView 与 Capacitor 主 webView 的上下层级，
/// 在不打断视频播放的前提下同时支持原生触摸操作和全屏悬浮双语字幕/毛玻璃弹窗。
@objc(YouTubeStagePlugin)
public class YouTubeStagePlugin: CAPPlugin, CAPBridgedPlugin, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
    public let identifier = "YouTubeStagePlugin"
    public let jsName = "YouTubeStage"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "mount", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "updateFrame", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setCleanPlayerMode", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setPreferences", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "loadUrl", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "goBack", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "goForward", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reload", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearWebData", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pause", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "togglePlay", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "toggleMute", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopPlayback", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setCanvasColor", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "seekTo", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setPlaybackRate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setPlaybackQuality", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "selectCaptionTrack", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "checkAuthStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getSecret", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setSecret", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "deleteSecret", returnType: CAPPluginReturnPromise),
    ]

    private let bridgeMessageName = "ytLearnBridge"
    private let defaultHomeUrl = "https://www.youtube.com/"
    private let blankCanvasHtml = "<!doctype html><html><head><meta name='viewport' content='width=device-width,initial-scale=1'></head><body style='margin:0;padding:0;background:#0d0b0a;'></body></html>"
    private let allowedQualities: Set<String> = [
        "auto", "default", "highres", "hd2160", "hd1440", "hd1080", "hd720", "large", "medium", "small", "tiny"
    ]
    // 使用标准桌面 Safari User-Agent，降低 Google OAuth 登录页对内嵌 WebView 的拦截概率
    private let desktopSafariUA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15"

    private var youtubeWebView: WKWebView?
    private var preferOfficialChinese = true
    private var cleanPlayerModeEnabled = false

    override public func load() {
        super.load()
        DispatchQueue.main.async { [weak self] in
            self?.configureTransparentCapacitorWebView()
        }
    }

    private func colorFromHex(_ raw: String) -> UIColor? {
        let cleaned = raw.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: "#", with: "")
        guard cleaned.count == 6, let value = UInt64(cleaned, radix: 16) else {
            return nil
        }
        let r = CGFloat((value >> 16) & 0xff) / 255.0
        let g = CGFloat((value >> 8) & 0xff) / 255.0
        let b = CGFloat(value & 0xff) / 255.0
        return UIColor(red: r, green: g, blue: b, alpha: 1.0)
    }

    private func configureTransparentCapacitorWebView() {
        guard let capWebView = self.bridge?.webView else { return }
        capWebView.isOpaque = false
        capWebView.backgroundColor = .clear
        capWebView.scrollView.isOpaque = false
        capWebView.scrollView.backgroundColor = .clear
        // NOTE: iOS 15+ 需同步清空 underPageBackgroundColor，避免透明页底层仍绘制纯色画布遮住视频
        if #available(iOS 15.0, *) {
            capWebView.underPageBackgroundColor = .clear
        }
        capWebView.superview?.backgroundColor = UIColor(red: 13/255, green: 11/255, blue: 10/255, alpha: 1.0)
    }

    private func isAllowedHttpUrl(_ raw: String) -> URL? {
        guard let url = URL(string: raw),
              let scheme = url.scheme?.lowercased(),
              scheme == "http" || scheme == "https" else {
            return nil
        }
        return url
    }

    private func jsonLiteral(_ value: Any) -> String? {
        guard JSONSerialization.isValidJSONObject([value]),
              let data = try? JSONSerialization.data(withJSONObject: [value]),
              let wrapped = String(data: data, encoding: .utf8),
              wrapped.count >= 2 else {
            return nil
        }
        let start = wrapped.index(after: wrapped.startIndex)
        let end = wrapped.index(before: wrapped.endIndex)
        return String(wrapped[start..<end])
    }

    private func evaluateOnPlayer(_ script: String) {
        DispatchQueue.main.async { [weak self] in
            self?.youtubeWebView?.evaluateJavaScript(script, completionHandler: nil)
        }
    }

    private func ensureWebView(initialUrl: String) -> WKWebView? {
        if let existing = youtubeWebView {
            return existing
        }
        guard let capWebView = bridge?.webView, let container = capWebView.superview else {
            return nil
        }

        let userContentController = WKUserContentController()
        userContentController.add(self, name: bridgeMessageName)
        userContentController.addUserScript(WKUserScript(
            source: YouTubeInjectedScripts.documentStartScript,
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        ))
        userContentController.addUserScript(WKUserScript(
            source: YouTubeInjectedScripts.documentEndScript,
            injectionTime: .atDocumentEnd,
            forMainFrameOnly: true
        ))

        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.userContentController = userContentController
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        if #available(iOS 13.0, *) {
            config.defaultWebpagePreferences.preferredContentMode = .desktop
        }

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.customUserAgent = desktopSafariUA
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.clipsToBounds = true
        webView.backgroundColor = UIColor(red: 11/255, green: 11/255, blue: 14/255, alpha: 1.0)
        webView.scrollView.backgroundColor = webView.backgroundColor
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.isHidden = true

        container.insertSubview(webView, belowSubview: capWebView)
        youtubeWebView = webView

        if initialUrl.isEmpty || initialUrl == "about:blank" {
            webView.loadHTMLString(blankCanvasHtml, baseURL: nil)
        } else if let url = isAllowedHttpUrl(initialUrl) ?? isAllowedHttpUrl(defaultHomeUrl) {
            webView.load(URLRequest(url: url, cachePolicy: .useProtocolCachePolicy, timeoutInterval: 20))
        }
        return webView
    }

    // MARK: - WebView 挂载与布局

    @objc func mount(_ call: CAPPluginCall) {
        let initialUrl = call.getString("initialUrl") ?? defaultHomeUrl
        preferOfficialChinese = call.getBool("preferOfficialChinese") ?? true

        DispatchQueue.main.async { [weak self] in
            guard let self else {
                call.reject("插件已释放")
                return
            }
            self.configureTransparentCapacitorWebView()
            guard self.ensureWebView(initialUrl: initialUrl) != nil else {
                call.reject("无法初始化 YouTube WebView 容器")
                return
            }
            self.evaluateOnPlayer("window.__ytLearn && window.__ytLearn.setPreferOfficialChinese(\(self.preferOfficialChinese ? "true" : "false"));")
            self.inspectAuthCookies { isSignedIn in
                self.notifyListeners("authStatusChanged", data: ["isSignedIn": isSignedIn])
            }
            call.resolve()
        }
    }

    @objc func updateFrame(_ call: CAPPluginCall) {
        let x = call.getDouble("x") ?? 0
        let y = call.getDouble("y") ?? 0
        let width = call.getDouble("width") ?? 0
        let height = call.getDouble("height") ?? 0
        let cornerRadius = call.getDouble("cornerRadius") ?? 0
        let visible = call.getBool("visible") ?? true
        let layer = call.getString("layer") ?? "front"

        DispatchQueue.main.async { [weak self] in
            guard let self,
                  let webView = self.youtubeWebView,
                  let capWebView = self.bridge?.webView,
                  let container = capWebView.superview else {
                call.resolve()
                return
            }

            let originOffset = capWebView.frame.origin
            webView.isHidden = !visible || width <= 1 || height <= 1
            webView.frame = CGRect(
                x: originOffset.x + x,
                y: originOffset.y + y,
                width: width,
                height: height
            )
            webView.layer.cornerRadius = CGFloat(max(0, cornerRadius))
            webView.layer.masksToBounds = cornerRadius > 0
            webView.setNeedsLayout()
            webView.layoutIfNeeded()

            if layer == "back" {
                self.configureTransparentCapacitorWebView()
                container.insertSubview(webView, belowSubview: capWebView)
            } else {
                container.insertSubview(webView, aboveSubview: capWebView)
            }
            call.resolve()
        }
    }

    @objc func setCleanPlayerMode(_ call: CAPPluginCall) {
        let enabled = call.getBool("enabled") ?? false
        cleanPlayerModeEnabled = enabled
        evaluateOnPlayer("window.__ytLearn && window.__ytLearn.setCleanPlayerMode(\(enabled ? "true" : "false"));")
        call.resolve()
    }

    @objc func setPreferences(_ call: CAPPluginCall) {
        preferOfficialChinese = call.getBool("preferOfficialChinese") ?? true
        evaluateOnPlayer("window.__ytLearn && window.__ytLearn.setPreferOfficialChinese(\(preferOfficialChinese ? "true" : "false"));")
        call.resolve()
    }

    @objc func loadUrl(_ call: CAPPluginCall) {
        guard let raw = call.getString("url"), let url = isAllowedHttpUrl(raw) else {
            call.reject("仅支持有效的 HTTP/HTTPS 地址")
            return
        }
        DispatchQueue.main.async { [weak self] in
            self?.youtubeWebView?.load(URLRequest(url: url, cachePolicy: .useProtocolCachePolicy, timeoutInterval: 20))
            call.resolve()
        }
    }

    @objc func goBack(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            if self?.youtubeWebView?.canGoBack == true {
                self?.youtubeWebView?.goBack()
            }
            call.resolve()
        }
    }

    @objc func goForward(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            if self?.youtubeWebView?.canGoForward == true {
                self?.youtubeWebView?.goForward()
            }
            call.resolve()
        }
    }

    @objc func reload(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            self?.youtubeWebView?.reload()
            call.resolve()
        }
    }

    @objc func clearWebData(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            let dataStore = WKWebsiteDataStore.default()
            let types = WKWebsiteDataStore.allWebsiteDataTypes()
            dataStore.removeData(ofTypes: types, modifiedSince: .distantPast) {
                if let url = self?.isAllowedHttpUrl(self?.defaultHomeUrl ?? "https://www.youtube.com/") {
                    self?.youtubeWebView?.load(URLRequest(url: url))
                }
                call.resolve()
            }
        }
    }

    // MARK: - 播放控制

    @objc func play(_ call: CAPPluginCall) {
        evaluateOnPlayer("window.__ytLearn && window.__ytLearn.play();")
        call.resolve()
    }

    @objc func pause(_ call: CAPPluginCall) {
        evaluateOnPlayer("window.__ytLearn && window.__ytLearn.pause();")
        call.resolve()
    }

    @objc func togglePlay(_ call: CAPPluginCall) {
        evaluateOnPlayer("window.__ytLearn && window.__ytLearn.togglePlay();")
        call.resolve()
    }

    @objc func toggleMute(_ call: CAPPluginCall) {
        evaluateOnPlayer("window.__ytLearn && window.__ytLearn.toggleMute();")
        call.resolve()
    }

    @objc func stopPlayback(_ call: CAPPluginCall) {
        cleanPlayerModeEnabled = false
        DispatchQueue.main.async { [weak self] in
            guard let self else {
                call.resolve()
                return
            }
            if let webView = self.youtubeWebView {
                webView.evaluateJavaScript("window.__ytLearn && window.__ytLearn.pause(); window.__ytLearn && window.__ytLearn.setCleanPlayerMode(false);", completionHandler: nil)
                webView.isHidden = true
                // 卸载当前视频页彻底止音，同时保留 WKWebsiteDataStore 中的登录 Cookie
                webView.loadHTMLString(self.blankCanvasHtml, baseURL: nil)
            }
            call.resolve()
        }
    }

    @objc func setCanvasColor(_ call: CAPPluginCall) {
        let rawHex = call.getString("hex") ?? "#0d0b0a"
        DispatchQueue.main.async { [weak self] in
            guard let self, let capWebView = self.bridge?.webView else {
                call.resolve()
                return
            }
            if let color = self.colorFromHex(rawHex) {
                capWebView.superview?.backgroundColor = color
                self.youtubeWebView?.backgroundColor = color
                self.youtubeWebView?.scrollView.backgroundColor = color
            }
            call.resolve()
        }
    }

    @objc func seekTo(_ call: CAPPluginCall) {
        let time = max(0, call.getDouble("time") ?? 0)
        evaluateOnPlayer("window.__ytLearn && window.__ytLearn.seekTo(\(time));")
        call.resolve()
    }

    @objc func setPlaybackRate(_ call: CAPPluginCall) {
        let rate = max(0.5, min(2.0, call.getDouble("rate") ?? 1.0))
        evaluateOnPlayer("window.__ytLearn && window.__ytLearn.setPlaybackRate(\(rate));")
        call.resolve()
    }

    @objc func setPlaybackQuality(_ call: CAPPluginCall) {
        let rawQuality = (call.getString("quality") ?? "auto").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        // NOTE: 白名单校验防止非法字符串直接拼接进 evaluateJavaScript
        guard allowedQualities.contains(rawQuality),
              let qualityJson = jsonLiteral(rawQuality) else {
            call.reject("画质参数无效")
            return
        }
        evaluateOnPlayer("window.__ytLearn && window.__ytLearn.setPlaybackQuality(\(qualityJson));")
        call.resolve()
    }

    @objc func selectCaptionTrack(_ call: CAPPluginCall) {
        guard let languageCode = call.getString("languageCode"),
              let baseUrl = call.getString("baseUrl"),
              isAllowedHttpUrl(baseUrl) != nil,
              let langJson = jsonLiteral(languageCode),
              let urlJson = jsonLiteral(baseUrl) else {
            call.reject("字幕轨道参数无效")
            return
        }
        evaluateOnPlayer("window.__ytLearn && window.__ytLearn.selectCaptionTrack(\(langJson), \(urlJson));")
        call.resolve()
    }

    // MARK: - 登录态 Cookie 检测

    private func inspectAuthCookies(completion: @escaping (Bool) -> Void) {
        let authCookieNames: Set<String> = [
            "SAPISID",
            "__Secure-3PAPISID",
            "SID",
            "__Secure-3PSID",
            "LOGIN_INFO",
        ]
        WKWebsiteDataStore.default().httpCookieStore.getAllCookies { cookies in
            let now = Date()
            let signedIn = cookies.contains { cookie in
                let domain = cookie.domain.lowercased()
                let isTargetDomain = domain.contains("youtube.com") || domain.contains("google.com")
                guard isTargetDomain, authCookieNames.contains(cookie.name) else {
                    return false
                }
                if let expires = cookie.expiresDate, expires <= now {
                    return false
                }
                if cookie.name == "LOGIN_INFO" {
                    return cookie.value.count > 20
                }
                return !cookie.value.isEmpty
            }
            DispatchQueue.main.async {
                completion(signedIn)
            }
        }
    }

    @objc func checkAuthStatus(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self else {
                call.resolve(["isSignedIn": false])
                return
            }
            self.inspectAuthCookies { isSignedIn in
                self.notifyListeners("authStatusChanged", data: ["isSignedIn": isSignedIn])
                call.resolve(["isSignedIn": isSignedIn])
            }
        }
    }

    // MARK: - Keychain 密钥安全存储

    @objc func getSecret(_ call: CAPPluginCall) {
        guard let key = call.getString("key"), !key.isEmpty else {
            call.resolve(["value": NSNull()])
            return
        }
        if let value = KeychainHelper.read(key: key) {
            call.resolve(["value": value])
        } else {
            call.resolve(["value": NSNull()])
        }
    }

    @objc func setSecret(_ call: CAPPluginCall) {
        guard let key = call.getString("key"), !key.isEmpty,
              let value = call.getString("value") else {
            call.reject("密钥参数无效")
            return
        }
        if KeychainHelper.save(key: key, value: value) {
            call.resolve()
        } else {
            call.reject("写入系统钥匙串失败")
        }
    }

    @objc func deleteSecret(_ call: CAPPluginCall) {
        guard let key = call.getString("key"), !key.isEmpty else {
            call.resolve()
            return
        }
        _ = KeychainHelper.delete(key: key)
        call.resolve()
    }

    // MARK: - WKScriptMessageHandler

    public func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == bridgeMessageName,
              let body = message.body as? [String: Any],
              let type = body["type"] as? String,
              let payload = body["payload"] as? [String: Any] else {
            return
        }

        switch type {
        case "routeChanged":
            var event = payload
            event["canGoBack"] = youtubeWebView?.canGoBack ?? false
            event["canGoForward"] = youtubeWebView?.canGoForward ?? false
            notifyListeners("routeChanged", data: event)
        case "playbackState":
            notifyListeners("playbackState", data: payload)
        case "tracksLoaded":
            notifyListeners("tracksLoaded", data: payload)
        case "subtitlesLoaded":
            notifyListeners("subtitlesLoaded", data: payload)
        case "officialTranslationLoaded":
            notifyListeners("officialTranslationLoaded", data: payload)
        case "qualityChanged":
            notifyListeners("qualityChanged", data: payload)
        default:
            break
        }
    }

    // MARK: - WKNavigationDelegate & WKUIDelegate

    public func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        // NOTE: 停止播放后会加载 about:blank 空白页，必须跳过路由刷新，避免把真实登录状态误覆盖为 false
        guard let url = webView.url,
              let scheme = url.scheme?.lowercased(),
              scheme == "http" || scheme == "https" else {
            return
        }
        let cleanFlag = cleanPlayerModeEnabled ? "true" : "false"
        let zhFlag = preferOfficialChinese ? "true" : "false"
        evaluateOnPlayer("window.__ytLearn && window.__ytLearn.setPreferOfficialChinese(\(zhFlag)); window.__ytLearn && window.__ytLearn.setCleanPlayerMode(\(cleanFlag)); window.__ytLearn && window.__ytLearn.refreshRoute();")
        let host = url.host?.lowercased() ?? ""
        if host.contains("youtube.com") || host.contains("google.com") {
            inspectAuthCookies { [weak self] isSignedIn in
                self?.notifyListeners("authStatusChanged", data: ["isSignedIn": isSignedIn])
            }
        }
    }

    public func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        reportLoadError(error, url: webView.url?.absoluteString)
    }

    public func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        reportLoadError(error, url: webView.url?.absoluteString)
    }

    private func reportLoadError(_ error: Error, url: String?) {
        let nsError = error as NSError
        // 用户主动取消导航或新请求覆盖旧请求不属于真实超时错误
        if nsError.code == NSURLErrorCancelled {
            return
        }
        var data: [String: Any] = [
            "message": nsError.localizedDescription,
            "code": nsError.code,
        ]
        if let url {
            data["url"] = url
        }
        notifyListeners("loadError", data: data)
    }

    public func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        // NOTE: Google 登录过程中常通过 target="_blank" 弹窗跳回，直接在当前 WebView 打开以保留完整 Cookie
        if navigationAction.targetFrame == nil, let url = navigationAction.request.url {
            webView.load(URLRequest(url: url))
        }
        return nil
    }
}
