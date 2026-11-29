# 万物识（Wanwu Talk）

> 看见它，认识它，读懂名字里的故事。

一款面向 **iOS / Android** 的万物识别与观察手册应用：拍照或从相册选图识别植物、动物、食物、日用品等万物，给出克制清晰的百科简介与**命名来源**，并自动沉淀为本机离线可读的万物图鉴。

> 本仓库包含 V1 iOS／Android 应用、共享契约和识别服务代理。

---

## 技术路线总览

- **目标平台**：iOS + Android（无 Web 版）
- **V1 范围**：拍照 / 系统单选相册 → 图片确认 → 分阶段识别 → 观察手册简介（含**命名来源**）→ 本地万物图鉴（搜索、分类、收藏、删除）+ 基础设置；V1 **不含裁剪、对话或语音**，无登录、无云同步
- **客户端框架**：React Native + Expo（SDK 52+，New Architecture）+ Expo Router + TypeScript + `expo-sqlite`
- **轻量后端代理**：Node.js（TypeScript）+ Hono，部署于自建 **Ubuntu VPS（Node.js + Nginx 反代）**，对接 DeepSeek `POST /v1/chat/completions`（兼容自定义 OpenAI 兼容接口）

---

## 开发与打包

使用 Node 24 与 pnpm 12.8.1；原生构建需要 Android SDK／JDK 17，或 macOS／Xcode／CocoaPods。

```sh
pnpm install --frozen-lockfile
pnpm typecheck && pnpm lint && pnpm test
```

开发时可在两个终端分别运行模拟上游和真实代理，再在应用目录启动 Expo：

```sh
pnpm --filter @wanwu/api mock
UPSTREAM_BASE_URL=http://127.0.0.1:3081/v1 UPSTREAM_API_KEY=mock-only VISION_MODEL=mock-vision pnpm --filter @wanwu/api dev
cd apps/app
EXPO_PUBLIC_API_BASE_URL=http://localhost:3080 pnpm start
```

iOS 模拟器可直接访问宿主机的 `localhost`；原生模拟器包使用本地 HTTP 时，在 iOS prebuild 时设置 `WANWU_LOCAL_IOS=1`。Android 模拟器与真机的 `localhost` 不指向宿主机；真机识别应使用可访问的 HTTPS 代理。模拟模型固定返回演示数据，不用于生产。服务配置见 [VPS 部署说明](docs/vps-deployment.md)。

构建生产包前设置 `EXPO_PUBLIC_API_BASE_URL`（仅代理源站地址，不含 `/api/v1`）；隐私政策链接使用 `EXPO_PUBLIC_PRIVACY_POLICY_URL`。没有配置地址的包可使用本地图鉴，但不能发起识别。上游密钥只设置在代理中，**不要**放进任何 `EXPO_PUBLIC_*` 变量。

- **Android**：在 `apps/app` 执行 `pnpm exec expo prebuild --platform android --no-install`，到生成的 `android` 目录执行 `./gradlew assembleRelease`。回仓库根目录，用 `bash scripts/sign-apk.sh apps/app/android/app/build/outputs/apk/release/app-release.apk /绝对路径/wanwu-talk-release.apk` 签名。脚本首次生成本地测试密钥，默认存于 `~/.wanwu-android-signing`；升级同一安装需保留同一密钥。
- **GitHub Actions**：手动运行「构建 Android APK」，完成后下载 `wanwu-talk-apk` artifact。临时 runner 每次生成测试密钥，跨次构建可能需先卸载旧包，卸载会删除图鉴。
- **iOS**：`pnpm exec expo prebuild --platform ios --no-install`，在生成的 `ios` 目录执行 `pod install`，然后从 `apps/app` 运行 `xcodebuild -workspace ios/app.xcworkspace -scheme app -configuration Release -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build` 生成模拟器 `.app`。改用 `-sdk iphoneos -destination 'generic/platform=iOS'` 构建设备版，用 `Payload/*.app` 目录压缩成未签名 IPA；未签名 IPA 不能安装到 iPhone，真机分发须通过 Apple 签名及相应分发渠道。
- **iPhone 真机测试**：用免费的 Apple 账号在 Mac 上通过 Xcode 签名安装，见 [iOS 真机测试指南](docs/ios-device-testing.md)。

---

## 文档与设计资产目录

| 路径 | 内容说明 |
|---|---|
| [`docs/architecture.md`](docs/architecture.md) | 最终详细技术方案（系统总体架构、Monorepo 结构、第三方依赖、业务流程图、识别防串写状态机、上架合规与分阶段里程碑） |
| [`docs/api.md`](docs/api.md) | 轻量后端代理 API 完整契约（`/api/v1/identify` SSE、`/api/v1/profile`、`/api/v1/health`、JSON Schema、命名来源与安全 Prompt 约束、错误码） |
| [`docs/database.md`](docs/database.md) | 数据库表结构与本地文件存储设计（客户端 SQLite `objects` / `app_settings` DDL、相对路径持久图片方案、后端可选脱敏日志表 DDL） |
| [`docs/vps-deployment.md`](docs/vps-deployment.md) | Ubuntu VPS（Node.js + Nginx 反代 + SSE 透传 + systemd）部署方案 |
| [`design-system/wanwu/MASTER.md`](design-system/wanwu/MASTER.md) | 纯 iOS / Android 最终版 UI 与交互设计规范（冷调画廊白 / 深墨黑 / 钴蓝、3 级正文字号、7 页交互状态与异常态矩阵） |
| [`design-system/wanwu/tokens.ts`](design-system/wanwu/tokens.ts) | React Native TypeScript Design Tokens（浅/深双主题、排版、间距、圆角、动效与尺寸常量） |
| [`design-system/wanwu/mockups/`](design-system/wanwu/mockups/) | 已确认的 6 张高清静态效果图（总览 + 首页、相机、结果简介、图鉴、深色模式） |

---

## UI 效果图预览

![万物识五屏总览效果图](design-system/wanwu/mockups/overview.png)

单屏高清稿（`1290×2796`）：
- [识别首页](design-system/wanwu/mockups/home.png)
- [全屏相机](design-system/wanwu/mockups/camera.png)
- [结果简介页（含命名来源）](design-system/wanwu/mockups/detail.png)
- [本地万物图鉴](design-system/wanwu/mockups/atlas.png)
- [深色模式](design-system/wanwu/mockups/dark.png)
