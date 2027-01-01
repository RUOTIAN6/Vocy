import Foundation

/// 向持久化 YouTube WKWebView 注入的轻量脚本集合
/// NOTE: 所有通信统一经由 webkit.messageHandlers.ytLearnBridge 传回原生插件，避免污染页面全局样式。
enum YouTubeInjectedScripts {
    /// 文档开始时注入：提前拦截 /api/timedtext 字幕请求作为双通道兜底
    static let documentStartScript: String = #"""
    (function () {
      if (window.__ytLearnHooked) return;
      window.__ytLearnHooked = true;

      function post(type, payload) {
        try {
          if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.ytLearnBridge) {
            window.webkit.messageHandlers.ytLearnBridge.postMessage({ type: type, payload: payload });
          }
        } catch (err) {
          // 忽略通信异常，避免影响 YouTube 页面本身运行
        }
      }

      window.__ytLearnPost = post;
      window.__ytLearnState = {
        lastTimedTextUrl: null,
        preferOfficialChinese: true,
        lastVideoId: null,
        lastRouteUrl: '',
        cleanPlayerMode: false,
        preferredQuality: 'auto',
        lastQualitySignature: ''
      };

      function decodeEntities(input) {
        if (!input) return '';
        return input
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;|&apos;/g, "'")
          .replace(/&nbsp;/g, ' ')
          .replace(/&#(\d+);/g, function (_m, dec) {
            var code = Number(dec);
            return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
          });
      }

      function finalizeInterceptedCues(raw, videoId, lang) {
        var cleaned = raw.filter(function (item) { return item && item.text; });
        for (var i = 0; i < cleaned.length - 1; i += 1) {
          if (cleaned[i].endTime > cleaned[i + 1].startTime) {
            cleaned[i].endTime = Math.max(cleaned[i].startTime + 0.3, cleaned[i + 1].startTime - 0.04);
          }
        }
        return cleaned.map(function (item, idx) {
          return {
            id: videoId + '_' + lang + '_' + idx,
            startTime: Number(item.startTime.toFixed(3)),
            endTime: Number(item.endTime.toFixed(3)),
            text: item.text
          };
        });
      }

      function parseInterceptedTimedText(rawText, urlStr) {
        if (!rawText || !rawText.trim()) return;
        var videoId = '';
        var lang = 'en';
        try {
          var u = new URL(urlStr, window.location.origin);
          videoId = u.searchParams.get('v') || '';
          lang = u.searchParams.get('lang') || 'en';
        } catch (err) {}
        if (!videoId) {
          var m = window.location.search.match(/[?&]v=([A-Za-z0-9_-]{11})/);
          videoId = m ? m[1] : '';
        }
        if (!videoId) return;

        var raw = [];
        var trimmed = rawText.trim();
        if (trimmed.charAt(0) === '{') {
          try {
            var json = JSON.parse(trimmed);
            var events = json && Array.isArray(json.events) ? json.events : [];
            for (var i = 0; i < events.length; i += 1) {
              var ev = events[i];
              if (!ev || !Array.isArray(ev.segs)) continue;
              var txt = ev.segs.map(function (s) { return s.utf8 || ''; }).join('').replace(/\s+/g, ' ').trim();
              txt = decodeEntities(txt);
              if (!txt) continue;
              var st = (ev.tStartMs || 0) / 1000;
              var dur = (ev.dDurationMs || 2500) / 1000;
              raw.push({ startTime: st, endTime: Math.max(st + 0.4, st + dur), text: txt });
            }
          } catch (err) {}
        } else if (trimmed.indexOf('<p') !== -1 || trimmed.indexOf('<text') !== -1) {
          var pRe = /<p\b[^>]*\bt="(\d+)"(?:\s+[^>]*?\bd="(\d+)")?[^>]*>([\s\S]*?)<\/p>/g;
          var pm;
          while ((pm = pRe.exec(trimmed)) !== null) {
            var pst = Number(pm[1]) / 1000;
            var pdur = pm[2] ? Number(pm[2]) / 1000 : 2.5;
            var ptxt = decodeEntities(pm[3].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
            if (ptxt) raw.push({ startTime: pst, endTime: Math.max(pst + 0.4, pst + pdur), text: ptxt });
          }
          if (raw.length === 0) {
            var tRe = /<text\b[^>]*\bstart="([\d.]+)"(?:\s+[^>]*?\bdur="([\d.]+)")?[^>]*>([\s\S]*?)<\/text>/g;
            var tm;
            while ((tm = tRe.exec(trimmed)) !== null) {
              var tst = Number(tm[1]);
              var tdur = tm[2] ? Number(tm[2]) : 2.5;
              var ttxt = decodeEntities(tm[3].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
              if (ttxt) raw.push({ startTime: tst, endTime: Math.max(tst + 0.4, tst + tdur), text: ttxt });
            }
          }
        }

        if (raw.length > 0) {
          var cues = finalizeInterceptedCues(raw, videoId, lang);
          if (/^zh/i.test(lang)) {
            post('officialTrackRaw', { videoId: videoId, languageCode: lang, cues: cues });
          } else {
            post('subtitlesLoaded', { videoId: videoId, languageCode: lang, cues: cues });
          }
        }
      }

      // Hook fetch 监听并直接读取 YouTube 自身带 pot= 令牌的 timedtext 字幕响应体
      var origFetch = window.fetch;
      if (typeof origFetch === 'function') {
        window.fetch = function () {
          var req = arguments[0];
          var url = typeof req === 'string' ? req : (req && req.url ? req.url : '');
          var isTimedText = Boolean(url && url.indexOf('/api/timedtext') !== -1);
          if (isTimedText) {
            window.__ytLearnState.lastTimedTextUrl = url;
          }
          var resultPromise = origFetch.apply(this, arguments);
          if (isTimedText && resultPromise && typeof resultPromise.then === 'function') {
            resultPromise.then(function (resp) {
              try {
                if (resp && resp.ok && typeof resp.clone === 'function') {
                  resp.clone().text().then(function (text) {
                    parseInterceptedTimedText(text, url);
                  }).catch(function () {});
                }
              } catch (err) {}
            }).catch(function () {});
          }
          return resultPromise;
        };
      }

      // Hook XMLHttpRequest 作为旧版播放器接口兜底（同样直接读取响应体）
      var origOpen = XMLHttpRequest.prototype.open;
      XMLHttpRequest.prototype.open = function (method, url) {
        if (typeof url === 'string' && url.indexOf('/api/timedtext') !== -1) {
          window.__ytLearnState.lastTimedTextUrl = url;
          this.addEventListener('load', function () {
            try {
              if (this.status >= 200 && this.status < 300 && typeof this.responseText === 'string') {
                parseInterceptedTimedText(this.responseText, url);
              }
            } catch (err) {}
          });
        }
        return origOpen.apply(this, arguments);
      };
    })();
    """#

    /// 文档就绪后注入：路由监听、纯净播放器 CSS、双通道字幕拉取与播放控制
    static let documentEndScript: String = #"""
    (function () {
      if (window.__ytLearnReady) return;
      window.__ytLearnReady = true;

      var post = window.__ytLearnPost || function () {};
      var state = window.__ytLearnState || {
        lastTimedTextUrl: null,
        preferOfficialChinese: true,
        lastVideoId: null,
        lastRouteUrl: '',
        cleanPlayerMode: false,
        preferredQuality: 'auto',
        lastQualitySignature: ''
      };

      var STYLE_ID = 'yt-learn-clean-player-style';

      function extractVideoId(urlStr) {
        try {
          var u = new URL(urlStr || window.location.href);
          if (u.pathname === '/watch') {
            return u.searchParams.get('v');
          }
          var shortsMatch = u.pathname.match(/^\/shorts\/([A-Za-z0-9_-]{11})/);
          if (shortsMatch) return shortsMatch[1];
          return null;
        } catch (err) {
          return null;
        }
      }

      function detectSignedIn() {
        try {
          if (window.ytcfg && typeof window.ytcfg.get === 'function' && window.ytcfg.get('LOGGED_IN') === true) {
            return true;
          }
        } catch (err) {}
        if (document.cookie && /(?:^|;\s*)(?:SAPISID|__Secure-3PAPISID)=[^;]+/.test(document.cookie)) {
          return true;
        }
        return Boolean(
          document.querySelector('button#avatar-btn') ||
          document.querySelector('ytd-topbar-menu-button-renderer img#img')
        );
      }

      function extractTitle() {
        var titleEl =
          document.querySelector('ytd-watch-metadata h1 yt-formatted-string') ||
          document.querySelector('h1.ytd-video-primary-info-renderer');
        if (titleEl && titleEl.textContent && titleEl.textContent.trim()) {
          return titleEl.textContent.trim();
        }
        return (document.title || '').replace(/\s*-\s*YouTube\s*$/i, '').trim();
      }

      function setCleanPlayerMode(enabled) {
        state.cleanPlayerMode = Boolean(enabled);
        var existing = document.getElementById(STYLE_ID);
        if (!state.cleanPlayerMode) {
          if (existing) existing.remove();
          document.documentElement.classList.remove('yt-learn-clean-active');
          return;
        }

        document.documentElement.classList.add('yt-learn-clean-active');
        if (!existing) {
          var style = document.createElement('style');
          style.id = STYLE_ID;
          // NOTE: 仅将 #movie_player 与 video.html5-main-video 固定铺满视口，
          // 切勿给 #columns/#primary/#player-container 加 position:fixed+background:#000 避免产生纯黑层挡住视频画面
          style.textContent = [
            'html.yt-learn-clean-active, html.yt-learn-clean-active body { overflow: hidden !important; background: #000 !important; margin: 0 !important; padding: 0 !important; width: 100vw !important; height: 100vh !important; }',
            'html.yt-learn-clean-active ytd-masthead, html.yt-learn-clean-active #masthead-container, html.yt-learn-clean-active #secondary, html.yt-learn-clean-active #below, html.yt-learn-clean-active #comments, html.yt-learn-clean-active #related, html.yt-learn-clean-active ytd-mini-guide-renderer, html.yt-learn-clean-active tp-yt-app-drawer, html.yt-learn-clean-active ytd-consent-bump-v2-lightbox { display: none !important; }',
            'html.yt-learn-clean-active #movie_player, html.yt-learn-clean-active .html5-video-player { position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; max-width: none !important; max-height: none !important; margin: 0 !important; padding: 0 !important; z-index: 2147483646 !important; background: #000 !important; }',
            'html.yt-learn-clean-active .html5-video-container { position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; background: transparent !important; z-index: 1 !important; }',
            'html.yt-learn-clean-active .ytp-chrome-bottom, html.yt-learn-clean-active .ytp-chrome-top, html.yt-learn-clean-active .ytp-fullscreen-button, html.yt-learn-clean-active .ytp-ce-element, html.yt-learn-clean-active .ytp-caption-window-container, html.yt-learn-clean-active .ytp-cued-thumbnail-overlay, html.yt-learn-clean-active .ytp-pause-overlay, html.yt-learn-clean-active .ytp-watermark, html.yt-learn-clean-active .ytp-gradient-top, html.yt-learn-clean-active .ytp-gradient-bottom, html.yt-learn-clean-active .ytp-spinner { display: none !important; opacity: 0 !important; pointer-events: none !important; }',
            'html.yt-learn-clean-active video.html5-main-video { position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; left: 0 !important; top: 0 !important; object-fit: contain !important; opacity: 1 !important; visibility: visible !important; z-index: 2147483647 !important; }'
          ].join('\n');
          document.head.appendChild(style);
        }
        try {
          window.dispatchEvent(new Event('resize'));
        } catch (err) {
          // 忽略事件派发异常
        }
      }

      function normalizeJson3Url(rawUrl) {
        try {
          var u = new URL(rawUrl, window.location.origin);
          u.searchParams.set('fmt', 'json3');
          return u.toString();
        } catch (err) {
          return rawUrl.indexOf('fmt=') === -1
            ? rawUrl + (rawUrl.indexOf('?') === -1 ? '?' : '&') + 'fmt=json3'
            : rawUrl;
        }
      }

      function parseJson3Cues(data, videoId, lang) {
        var events = data && Array.isArray(data.events) ? data.events : [];
        var raw = [];
        for (var i = 0; i < events.length; i += 1) {
          var ev = events[i];
          if (!ev || !Array.isArray(ev.segs)) continue;
          var text = ev.segs.map(function (s) { return s.utf8 || ''; }).join('').replace(/\s+/g, ' ').trim();
          if (!text) continue;
          var start = (ev.tStartMs || 0) / 1000;
          var dur = (ev.dDurationMs || 2500) / 1000;
          raw.push({
            startTime: start,
            endTime: Math.max(start + 0.4, start + dur),
            text: text
          });
        }
        // 避免相邻字幕重叠导致单句循环跳动
        for (var j = 0; j < raw.length - 1; j += 1) {
          if (raw[j].endTime > raw[j + 1].startTime) {
            raw[j].endTime = Math.max(raw[j].startTime + 0.3, raw[j + 1].startTime - 0.04);
          }
        }
        return raw.map(function (item, idx) {
          return {
            id: videoId + '_' + lang + '_' + idx,
            startTime: Number(item.startTime.toFixed(3)),
            endTime: Number(item.endTime.toFixed(3)),
            text: item.text
          };
        });
      }

      function findPlayerResponse(expectedVideoId) {
        var candidates = [
          document.querySelector('ytd-watch-flexy') && document.querySelector('ytd-watch-flexy').playerData,
          window.ytInitialPlayerResponse,
          document.getElementById('movie_player') &&
            typeof document.getElementById('movie_player').getPlayerResponse === 'function' &&
            document.getElementById('movie_player').getPlayerResponse()
        ];
        for (var i = 0; i < candidates.length; i += 1) {
          var pr = candidates[i];
          if (pr && pr.captions && pr.captions.playerCaptionsTracklistRenderer) {
            var prId = pr.videoDetails && pr.videoDetails.videoId;
            if (!expectedVideoId || !prId || prId === expectedVideoId) {
              return pr;
            }
          }
        }
        return null;
      }

      function pickPreferredTrack(tracks) {
        if (!tracks || tracks.length === 0) return null;
        var manualEn = tracks.find(function (t) { return /^en(-|$)/i.test(t.languageCode) && !t.isAutoGenerated; });
        if (manualEn) return manualEn;
        var autoEn = tracks.find(function (t) { return /^en(-|$)/i.test(t.languageCode); });
        if (autoEn) return autoEn;
        var manualNonZh = tracks.find(function (t) { return !/^zh/i.test(t.languageCode) && !t.isAutoGenerated; });
        if (manualNonZh) return manualNonZh;
        return tracks[0];
      }

      function pickChineseTrack(tracks) {
        if (!tracks || tracks.length === 0) return null;
        return (
          tracks.find(function (t) { return /^zh-(Hans|CN|SG)/i.test(t.languageCode) && !t.isAutoGenerated; }) ||
          tracks.find(function (t) { return /^zh-(Hans|CN|SG)/i.test(t.languageCode); }) ||
          tracks.find(function (t) { return /^zh/i.test(t.languageCode); }) ||
          null
        );
      }

      function alignTranslations(sourceCues, zhCues) {
        var map = {};
        if (!sourceCues.length || !zhCues.length) return map;
        var zhIdx = 0;
        for (var i = 0; i < sourceCues.length; i += 1) {
          var src = sourceCues[i];
          var srcMid = (src.startTime + src.endTime) / 2;
          while (zhIdx < zhCues.length - 1 && zhCues[zhIdx].endTime < src.startTime) {
            zhIdx += 1;
          }
          var best = null;
          var bestDist = Infinity;
          for (var k = Math.max(0, zhIdx - 1); k < Math.min(zhCues.length, zhIdx + 4); k += 1) {
            var zh = zhCues[k];
            var zhMid = (zh.startTime + zh.endTime) / 2;
            var dist = Math.abs(srcMid - zhMid);
            if (dist < bestDist && dist < 3.5) {
              bestDist = dist;
              best = zh;
            }
          }
          if (best && best.text) {
            map[src.id] = best.text;
          }
        }
        return map;
      }

      function fetchTrackCues(videoId, track) {
        var url = normalizeJson3Url(track.baseUrl);
        return fetch(url, { credentials: 'include' })
          .then(function (resp) { return resp.ok ? resp.json() : null; })
          .then(function (json) { return json ? parseJson3Cues(json, videoId, track.languageCode) : []; })
          .catch(function () { return []; });
      }

      function loadSubtitlesForVideo(videoId, retryCount) {
        var retries = retryCount || 0;
        var pr = findPlayerResponse(videoId);
        var rawTracks = pr &&
          pr.captions &&
          pr.captions.playerCaptionsTracklistRenderer &&
          pr.captions.playerCaptionsTracklistRenderer.captionTracks;

        if (!Array.isArray(rawTracks) || rawTracks.length === 0) {
          if (retries < 6) {
            setTimeout(function () {
              if (extractVideoId(window.location.href) === videoId) {
                loadSubtitlesForVideo(videoId, retries + 1);
              }
            }, 650);
          } else if (state.lastTimedTextUrl) {
            // 兜底通道：直接复用页面自身请求过的 timedtext 地址
            var fallbackTrack = { languageCode: 'en', baseUrl: state.lastTimedTextUrl };
            fetchTrackCues(videoId, fallbackTrack).then(function (cues) {
              if (cues.length > 0) {
                post('subtitlesLoaded', { videoId: videoId, languageCode: 'en', cues: cues });
              }
            });
          }
          return;
        }

        var tracks = rawTracks.map(function (t) {
          var nameText = '';
          if (t.name) {
            if (t.name.simpleText) nameText = t.name.simpleText;
            else if (Array.isArray(t.name.runs)) nameText = t.name.runs.map(function (r) { return r.text || ''; }).join('');
          }
          return {
            languageCode: t.languageCode || 'und',
            name: nameText || t.languageCode || '字幕',
            baseUrl: t.baseUrl || '',
            isAutoGenerated: t.kind === 'asr',
            isTranslatable: Boolean(t.isTranslatable)
          };
        }).filter(function (t) { return Boolean(t.baseUrl); });

        post('tracksLoaded', { videoId: videoId, tracks: tracks });

        var preferred = pickPreferredTrack(tracks);
        if (!preferred) return;

        fetchTrackCues(videoId, preferred).then(function (cues) {
          if (extractVideoId(window.location.href) !== videoId) return;
          if (cues.length > 0) {
            post('subtitlesLoaded', { videoId: videoId, languageCode: preferred.languageCode, cues: cues });
          } else {
            // NOTE: 直接 fetch 缺少播放器 pot= 令牌时会返回空体；驱动播放器自行开启隐藏字幕轨以触发拦截器捕获
            try {
              var player = getPlayerApi();
              if (player && typeof player.loadModule === 'function') {
                player.loadModule('captions');
              }
              if (player && typeof player.setOption === 'function') {
                player.setOption('captions', 'track', { languageCode: preferred.languageCode });
              }
            } catch (err) {}
          }

          if (state.preferOfficialChinese && cues.length > 0) {
            var zhTrack = pickChineseTrack(tracks);
            if (zhTrack && zhTrack.baseUrl !== preferred.baseUrl) {
              fetchTrackCues(videoId, zhTrack).then(function (zhCues) {
                var translations = alignTranslations(cues, zhCues);
                if (Object.keys(translations).length > 0) {
                  post('officialTranslationLoaded', {
                    videoId: videoId,
                    languageCode: zhTrack.languageCode,
                    translations: translations
                  });
                }
              });
            }
          }
        });
      }

      function emitRouteIfChanged(force) {
        var href = window.location.href;
        var videoId = extractVideoId(href);
        if (!force && href === state.lastRouteUrl && videoId === state.lastVideoId) {
          return;
        }
        var isNewVideo = videoId && videoId !== state.lastVideoId;
        state.lastRouteUrl = href;
        state.lastVideoId = videoId;

        post('routeChanged', {
          url: href,
          videoId: videoId,
          title: extractTitle(),
          isSignedIn: detectSignedIn(),
          canGoBack: window.history.length > 1,
          canGoForward: false
        });

        if (isNewVideo) {
          state.lastTimedTextUrl = null;
          state.lastQualitySignature = '';
          setTimeout(function () { loadSubtitlesForVideo(videoId, 0); }, 350);
          if (state.preferredQuality && state.preferredQuality !== 'auto' && state.preferredQuality !== 'default') {
            setTimeout(function () {
              if (extractVideoId(window.location.href) === videoId) {
                applyPlaybackQuality(state.preferredQuality);
              }
            }, 850);
          }
        }
      }

      function getPlayerApi() {
        return document.getElementById('movie_player');
      }

      function collectAvailableQualities(player) {
        if (!player) return [];
        var list = [];
        try {
          if (typeof player.getAvailableQualityData === 'function') {
            var data = player.getAvailableQualityData();
            if (Array.isArray(data)) {
              for (var i = 0; i < data.length; i += 1) {
                var item = data[i];
                if (!item || !item.quality || item.isPlayable === false) continue;
                list.push({
                  quality: String(item.quality),
                  label: item.qualityLabel ? String(item.qualityLabel) : String(item.quality)
                });
              }
            }
          }
        } catch (err) {
          // 忽略播放器过渡期异常
        }
        if (list.length === 0) {
          try {
            if (typeof player.getAvailableQualityLevels === 'function') {
              var levels = player.getAvailableQualityLevels();
              if (Array.isArray(levels)) {
                for (var j = 0; j < levels.length; j += 1) {
                  var q = String(levels[j] || '');
                  if (!q || q === 'auto') continue;
                  list.push({ quality: q, label: q });
                }
              }
            }
          } catch (err) {
            // 忽略播放器过渡期异常
          }
        }
        return list;
      }

      function emitQualityState(force) {
        var player = getPlayerApi();
        if (!player) return;
        var currentQuality = '';
        var currentQualityLabel = '';
        try {
          if (typeof player.getPlaybackQuality === 'function') {
            currentQuality = String(player.getPlaybackQuality() || '');
          }
          if (typeof player.getPlaybackQualityLabel === 'function') {
            currentQualityLabel = String(player.getPlaybackQualityLabel() || '');
          }
        } catch (err) {
          return;
        }
        var availableQualities = collectAvailableQualities(player);
        var signature = [
          state.preferredQuality || 'auto',
          currentQuality,
          currentQualityLabel,
          availableQualities.map(function (item) { return item.quality + ':' + item.label; }).join(',')
        ].join('|');

        if (!force && signature === state.lastQualitySignature) {
          return;
        }
        state.lastQualitySignature = signature;
        post('qualityChanged', {
          currentQuality: currentQuality,
          currentQualityLabel: currentQualityLabel,
          preferredQuality: state.preferredQuality || 'auto',
          availableQualities: availableQualities
        });
      }

      function applyPlaybackQuality(quality) {
        var normalized = String(quality || 'auto').trim().toLowerCase();
        state.preferredQuality = normalized === 'default' ? 'auto' : normalized;
        var player = getPlayerApi();
        if (!player) {
          emitQualityState(true);
          return;
        }
        try {
          // NOTE: 同时调用 setPlaybackQualityRange 与 setPlaybackQuality，防止 ABR 策略立即拉回低码率
          if (state.preferredQuality === 'auto') {
            if (typeof player.setPlaybackQualityRange === 'function') {
              player.setPlaybackQualityRange('tiny', 'highres');
            }
            if (typeof player.setPlaybackQuality === 'function') {
              player.setPlaybackQuality('default');
            }
          } else {
            if (typeof player.setPlaybackQualityRange === 'function') {
              player.setPlaybackQualityRange(state.preferredQuality, state.preferredQuality);
            }
            if (typeof player.setPlaybackQuality === 'function') {
              player.setPlaybackQuality(state.preferredQuality);
            }
          }
        } catch (err) {
          // 忽略播放器未就绪异常
        }
        emitQualityState(true);
        setTimeout(function () { emitQualityState(true); }, 600);
      }

      function getVideoEl() {
        return document.querySelector('video.html5-main-video') || document.querySelector('video');
      }

      function emitPlaybackState() {
        var video = getVideoEl();
        var player = getPlayerApi();
        if (!video) return;
        var muted = Boolean(video.muted);
        try {
          if (player && typeof player.isMuted === 'function') {
            muted = Boolean(player.isMuted());
          }
        } catch (err) {
          // 忽略播放器过渡期异常
        }
        post('playbackState', {
          currentTime: Number.isFinite(video.currentTime) ? video.currentTime : 0,
          duration: Number.isFinite(video.duration) ? video.duration : 0,
          isPlaying: !video.paused && !video.ended,
          isMuted: muted,
          playbackRate: video.playbackRate || 1,
          isBuffering: video.readyState < 3
        });
      }

      window.__ytLearn = {
        setCleanPlayerMode: setCleanPlayerMode,
        setPreferOfficialChinese: function (enabled) {
          state.preferOfficialChinese = Boolean(enabled);
        },
        play: function () {
          var player = getPlayerApi();
          if (player && typeof player.playVideo === 'function') {
            try { player.playVideo(); } catch (err) {}
          }
          var v = getVideoEl();
          if (v && v.paused) v.play().catch(function () {});
          emitPlaybackState();
        },
        pause: function () {
          var player = getPlayerApi();
          if (player && typeof player.pauseVideo === 'function') {
            try { player.pauseVideo(); } catch (err) {}
          }
          var v = getVideoEl();
          if (v && !v.paused) v.pause();
          emitPlaybackState();
        },
        togglePlay: function () {
          var player = getPlayerApi();
          var v = getVideoEl();
          if (player && typeof player.getPlayerState === 'function') {
            try {
              var st = player.getPlayerState();
              if (st === 1 || st === 3) player.pauseVideo();
              else player.playVideo();
              emitPlaybackState();
              return;
            } catch (err) {}
          }
          if (!v) return;
          if (v.paused) v.play().catch(function () {});
          else v.pause();
          emitPlaybackState();
        },
        toggleMute: function () {
          var player = getPlayerApi();
          if (player && typeof player.isMuted === 'function') {
            try {
              if (player.isMuted()) player.unMute();
              else player.mute();
              emitPlaybackState();
              return;
            } catch (err) {}
          }
          var v = getVideoEl();
          if (v) {
            v.muted = !v.muted;
            emitPlaybackState();
          }
        },
        seekTo: function (time) {
          if (!Number.isFinite(time)) return;
          var safe = Math.max(0, time);
          var player = getPlayerApi();
          if (player && typeof player.seekTo === 'function') {
            try {
              player.seekTo(safe, true);
              emitPlaybackState();
              return;
            } catch (err) {}
          }
          var v = getVideoEl();
          if (v) {
            v.currentTime = Math.max(0, Math.min(Number.isFinite(v.duration) ? v.duration : safe, safe));
            emitPlaybackState();
          }
        },
        setPlaybackRate: function (rate) {
          if (!Number.isFinite(rate)) return;
          var clamped = Math.max(0.5, Math.min(2.0, rate));
          var player = getPlayerApi();
          if (player && typeof player.setPlaybackRate === 'function') {
            try { player.setPlaybackRate(clamped); } catch (err) {}
          }
          var v = getVideoEl();
          if (v) {
            v.playbackRate = clamped;
          }
          emitPlaybackState();
        },
        setPlaybackQuality: applyPlaybackQuality,
        selectCaptionTrack: function (languageCode, baseUrl) {
          var videoId = extractVideoId(window.location.href);
          if (!videoId || !baseUrl) return;
          fetchTrackCues(videoId, { languageCode: languageCode, baseUrl: baseUrl }).then(function (cues) {
            post('subtitlesLoaded', { videoId: videoId, languageCode: languageCode, cues: cues });
          });
        },
        refreshRoute: function () {
          emitRouteIfChanged(true);
        }
      };

      window.addEventListener('yt-navigate-finish', function () {
        setTimeout(function () {
          if (state.cleanPlayerMode) {
            setCleanPlayerMode(true);
          }
          emitRouteIfChanged(true);
        }, 200);
      });
      window.addEventListener('popstate', function () {
        setTimeout(function () { emitRouteIfChanged(true); }, 150);
      });

      setInterval(function () {
        emitRouteIfChanged(false);
        emitPlaybackState();
        emitQualityState(false);
      }, 150);

      emitRouteIfChanged(true);
    })();
    """#
}
