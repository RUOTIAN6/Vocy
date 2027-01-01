# Vocy（iPad 双语 YouTube 精听学习客户端）

面向 iPad 的 **React 19 + TypeScript + Vite 6 + Capacitor 6（混合原生插件）** YouTube 双语语言学习客户端。无需 Mac，推送至 GitHub 后即可通过 GitHub Actions 云端编译未签名 `.ipa`，再用个人 `.p12` + `.mobileprovision` 自签安装到 iPad。

## 核心功能

- **浏览与播放**：
  - 顶部搜索框支持关键词检索与直接粘贴 YouTube 链接跳转学习；
  - 支持分类切换与实时推荐流刷新、前后历史栈、本地观看历史与官方账号登录引导；
  - iPad 原生端采用持久化 `WKWebView`（桌面 Safari UA，兼容 Google 登录态），桌面预览端采用官方 IFrame 播放器并屏蔽原生全屏。
- **多端自适应布局 & 5 套实时配色**：
  - 横屏左右拖拽分栏（默认 `65% / 35%`）、竖屏上下分栏、Edge-to-Edge 真全屏悬浮字幕；
  - 内置 5 套实时主题（**琥珀曜石 / 静谧深海 / 翡翠森境 / 晨光纸墨 / 经典黑紫**），可在顶栏、`⋮` 菜单与设置中即时切换。
- **双语字幕、单行循环与播放手势**：
  - **五档字幕模式**：`双语` / `仅英` / `仅中` / `盲听` / `无字幕`（遮罩模式支持轻点单句偷看，无字幕模式彻底隐藏画面字幕与台词本）；
  - **单句循环（以单行字幕为单位）**：锁定当前行边界并防相邻紧密字幕越界，显示高亮 `循环本行` 徽标，上一句/下一句与点选字幕可平滑切换锁定行；
  - **直觉手势**：单点视频中央图标播放/暂停、双击画面播停、长按画面 `2.0x` 倍速播放（松手自动恢复原倍速）；全屏单击呼出/隐藏下方进度条，左上角 `×` 退出全屏回到分栏页，右上角 `⚙` 调节画质。
- **离线词典、英美双音标与高频短语标注**：
  - 基于裁剪版 [ECDICT](https://github.com/skywind3000/ECDICT) 核心离线词库（约 5.8 万词，构建期自动生成，不提交入库），长按字幕单词零延迟查词；
  - 支持 **英音（UK）与美音（US）双 IPA 音标**显示与有道双口音真人发音，在线静默补全权威双音标并本地缓存；
  - 内置 140+ 常见短语/俚语下划线标注，单击即可弹出短语释义卡片（与长按查词、单击跳句互不冲突）。
- **双通道字幕与自定义大模型 AI 翻译**：
  - 优先提取官方字幕轨（支持官方中文字幕 `0 Token` 消耗），可随时切换至自定义 OpenAI 兼容 API；
  - 设置页支持先「获取模型」再下拉选择、API Key 明文/密文切换；
  - iPad 原生端通过 `CapacitorHttp`（`URLSession`）请求、本地预览端通过 Vite 代理 `/api/llm-proxy` 请求，避免第三方中转站 CORS 限制；
  - 按当前播放进度窗口按需分批翻译，并按视频 + 轨道 + 模型缓存在本地。
- **画质调节**：
  - iPad 原生端通过 `⋮` / 右上角 `⚙` 直接切换真实可用清晰度并记住偏好；
  - 桌面 Web 预览端点击右上角 `⚙` 进入画质穿透调节模式，引导通过播放器右上角 `⚙` 切换。
- **外接键盘快捷键**：
  - `Space` 播放/暂停、`←`/`→` 上/下一句、`R` 单句循环、`M` 切换字幕模式、`F` 切换全屏/分栏、`Esc` 退出全屏或关闭弹窗。

## 目录结构

```text
Vocy/
├── .github/workflows/build-ios-ipa.yml   # GitHub Actions 云端打包未签名 IPA
├── packages/capacitor-youtube-stage/     # 本地 Capacitor 原生插件（WKWebView + 字幕/画质注入 + Keychain）
│   ├── src/                              # TypeScript 接口定义与 Web 回退实现
│   └── ios/Sources/YouTubeStagePlugin/   # Swift 原生插件实现
├── scripts/build-ecdict.mjs              # 构建期裁剪生成 ECDICT 离线分片词库（public/dict）
├── vite/youtube-dev-proxy.ts             # 本地开发 YouTube 搜索/推荐/字幕代理中间件
└── src/
    ├── components/
    │   ├── browse/                       # 极简浏览顶栏与选片首页
    │   ├── study/                        # 分栏学习、台词本、查词浮卡、全屏悬浮字幕、精听坞、菜单
    │   └── settings/                     # 懒加载设置弹窗（自定义 API / 模型拉取 / 缓存 / 偏好）
    ├── hooks/                            # 设置、视口布局、播放器、字幕、长按倍速、快捷键 Hooks
    ├── services/                         # 词典、短语匹配、单行循环、画质、URL 校验、翻译引擎与缓存
    ├── styles/                           # 5 套 CSS 变量主题系统与全局样式
    └── __tests__/                        # Vitest 核心逻辑单元测试
```

## 本地开发与校验（Windows PowerShell）

> 若本机 PowerShell 限制运行 `.ps1` 脚本，请统一使用 `npm.cmd` 和 `npx.cmd`。

```powershell
# 1. 安装依赖
npm.cmd install

# 2. 生成裁剪版 ECDICT 核心离线词库（约 1.9 MB gzipped，已写入 .gitignore）
npm.cmd run build:dict

# 3. 启动本地开发预览（默认 http://localhost:5173）
npm.cmd run dev

# 4. 类型检查 / 单元测试 / 生产构建
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

## GitHub Actions 云端打包与 iPad 自签安装

1. 打开仓库 [RUOTIAN6/Vocy](https://github.com/RUOTIAN6/Vocy) 的 **Actions** 页面，查看推送自动触发的 **`Build Unsigned iPad IPA`** 工作流（也可手动点击 **Run workflow**）。
2. 构建完成后，在详情页底部的 **Artifacts** 下载 **`YouTubeLearn-unsigned-ipa`**，解压获得 `YouTubeLearn-unsigned.ipa`。
3. 在 iPad 上使用 **Feather / 全能签 / 轻松签** 等工具，导入个人 `.p12` 证书、密码与 `.mobileprovision` 描述文件，选中 `.ipa` 完成自签安装。
4. 首次打开后，在右上角设置中填入你的大模型 `Base URL`、`API Key` 并获取/选择 `Model`，点击「测试连接」确认连通后即可开始学习。

## 安全与免责说明

- **安全实践**：所有外部链接均经过 HTTP/HTTPS 白名单校验；`API Key` 在 iOS 端仅写入系统 **Keychain**（桌面预览模式隔离在 `sessionStorage`）；全项目未使用 `dangerouslySetInnerHTML`；`.gitignore` 已屏蔽 `node_modules/`、`dist/`、`public/dict/`、`ios/`、`*.ipa`、`*.p12`、`*.mobileprovision`、`.env*` 等敏感或构建产物。**切勿将个人 API Key 或签名证书提交至公开仓库。**
- **第三方致谢**：离线词库基于 [skywind3000/ECDICT](https://github.com/skywind3000/ECDICT)（MIT License）在构建期按需下载裁剪生成，本仓库不直接分发原始词库文件；在线音标与发音接口仅作个人学习参考。
- **使用声明**：本项目仅用于个人外语学习与技术研究，请遵守 YouTube 及相关第三方服务的使用条款。

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
