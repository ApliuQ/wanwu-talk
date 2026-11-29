# 用 Xcode 在 iPhone 上试用万物识

免费的 Apple 账号可以通过 Xcode 签名，把 App 安装到自己的 iPhone，无需加入付费开发者计划。交付的 `.app.zip` 只适用于模拟器，未签名的 `.ipa` 也不能直接安装到手机；真机请从源码构建。

## 1. 准备 Mac 和项目

1. 在 Mac 上安装 Xcode，首次打开并完成组件安装。Xcode 版本需要支持手机当前的 iOS 版本。在 **Xcode → Settings → Accounts** 登录你的 Apple 账号。
2. 安装 Node.js 24、pnpm 12.8.1 和 CocoaPods。若使用 Homebrew，可运行 `brew install cocoapods`。确认终端能运行 `xcodebuild -version`、`node --version`、`pnpm --version` 和 `pod --version`。
3. 克隆仓库并切换到包含本指南的分支，在仓库根目录运行：

   ```sh
   pnpm install --frozen-lockfile
   ```

## 2. 设置 Bundle ID 和识别服务

在 `apps/app/.env.local` 中写入下面两行，将示例 ID 和域名换成你自己的值。此文件已被 Git 忽略：

```dotenv
IOS_BUNDLE_IDENTIFIER=com.yourname.wanwutalk
EXPO_PUBLIC_API_BASE_URL=https://wanwu-api.example.com
```

- Bundle ID 必须可由你的 Apple 账号注册。如果 Xcode 提示已被占用，把 `yourname` 换成更独特的字母或数字组合，然后重新生成工程。保持同一个 ID 便于覆盖安装并保留已有图鉴。
- HTTPS 地址必须能从 **iPhone** 访问，且证书受信任。变量只填代理地址，不加 `/api/v1`；可先用 iPhone 的 Safari 打开 `https://你的代理域名/api/v1/health`，确认返回 `"ok":true`。部署方式见 [VPS 部署说明](vps-deployment.md)。
- 识别服务地址在构建时写入 App，修改后需重新编译安装。把变量放在 `.env.local` 中，避免依赖 Xcode 从启动它的终端继承环境变量。不要在 `EXPO_PUBLIC_*` 中填写上游密钥。不设 API 地址也能体验相机、选图、图鉴和设置，但无法发起识别。

### 可选：在同一 Wi‑Fi 下用 Mac 的模拟服务

让 iPhone 和 Mac 连接同一局域网（仅在可信网络中操作）。在 Mac 的两个终端分别启动模拟上游和识别代理：

```sh
# 终端 1：模拟上游仅在 Mac 本机运行
pnpm --filter @wanwu/api mock

# 终端 2：让 iPhone 能访问代理端口 3080
HOST=0.0.0.0 UPSTREAM_BASE_URL=http://127.0.0.1:3081/v1 UPSTREAM_API_KEY=mock-only VISION_MODEL=mock-vision pnpm --filter @wanwu/api dev
```

把 `.env.local` 里的 API 地址换成 Mac 的局域网 IPv4 地址（可在 Mac 的 **系统设置 → Wi‑Fi → 详细信息 → TCP/IP** 查看），并增加调试开关：

```dotenv
EXPO_PUBLIC_API_BASE_URL=http://192.168.1.20:3080
WANWU_LOCAL_IOS=1
```

不要用 `localhost` 或 `127.0.0.1`，在 iPhone 上它们指向手机本身。用手机 Safari 访问 `http://你的Mac局域网IP:3080/api/v1/health` 验证连通。首次在 App 内访问时，如出现「本地网络」权限提示，选择允许。

iOS 的 App Transport Security（ATS）默认要求 HTTPS。开启 `WANWU_LOCAL_IOS=1` 后，prebuild 写入本地网络权限说明和 `NSAllowsLocalNetworking`；当 HTTP 地址是私有 IPv4 时，还为该 IP 写入一条例外，不会全局放开 HTTP。切换回 HTTPS 或发布时，移除该开关，用以下命令重新生成干净的 iOS 工程，再执行下一步。注意：`--clean` 会清除生成目录内的手工修改（包括 Xcode 中选过的 Team），但不会删除手机里的 App。

```sh
pnpm --dir apps/app exec expo prebuild --platform ios --clean --no-install
```

## 3. 生成工程并连接手机

从仓库根目录运行：

```sh
pnpm ios:device
```

此命令生成 `apps/app/ios/`、安装 Pods，并用 Xcode 打开生成的 `.xcworkspace`。如果需要手动打开，请打开工作区，不要打开 `.xcodeproj`。生成目录不提交。

用数据线连接并解锁 iPhone。出现「信任此电脑」时点信任并输入手机密码。在 iPhone 的 **设置 → 隐私与安全性 → 开发者模式** 打开开关，按提示重启，再确认开启。如果找不到该选项，先连接 Xcode，在 **Window → Devices and Simulators** 中完成配对。

## 4. 选择免费签名并运行

1. 在 Xcode 项目导航里选中项目，再选 **TARGETS** 下的 App target。进入 **Signing & Capabilities**，勾选 **Automatically manage signing**，在 **Team** 中选择自己的 **Personal Team**。如没看到 Team，先在 **Xcode → Settings → Accounts** 添加 Apple 账号。
2. 确认 **Bundle Identifier** 是上面设置的唯一 ID。已占用时可在这里改，但也要同步修改 `.env.local` 中的 `IOS_BUNDLE_IDENTIFIER`，避免下次生成工程时被覆盖。
3. 在工具栏的运行设备列表里选择自己的 iPhone（不要选模拟器或 **Any iOS Device**）。打开 **Product → Scheme → Edit Scheme → Run → Info**，将 **Build Configuration** 设为 **Release**。Release 将 JS 打进 App，不需要一直运行 Metro。
4. 点击 **Product → Run**（⌘R）。若手机提示「不受信任的开发者」，在 **设置 → 通用 → VPN 与设备管理** 选中该开发者并信任，按系统提示完成验证（某些 iOS 版本会要求重启），再从主屏幕打开 App。如果没有该菜单项，先确认 Xcode 已经把 App 安装到手机上。

## 5. 签名到期和常见问题

| 现象 | 处理方法 |
| --- | --- |
| 免费签名约 7 天后过期，App 打不开 | 连接手机，使用同一 Apple 账号、同一个 Bundle ID 再运行一次，让 Xcode 更新签名并覆盖安装。不要先卸载；卸载会删除本机图鉴。 |
| `Failed to register bundle identifier` | 换一个更独特的 ID，写进 `.env.local` 并重跑 `pnpm ios:device`。 |
| `Signing requires a development team` 或找不到 provisioning profile | 确认已登录、启用了自动管理签名、选中了 Personal Team 和已配对的 iPhone，让 Xcode 联网创建签名。 |
| 找不到设备或提示 iOS 版本不受支持 | 解锁、信任并配对手机，打开开发者模式；若仍不支持，更新 Xcode。 |
| `pod: command not found` 或 Xcode 找不到 Pods | 确认 CocoaPods 在终端的 PATH 上，重跑 `pnpm ios:device`，并打开 `.xcworkspace`。 |
| App 已安装，但无法识别 | 先从手机检查 `/api/v1/health`。局域网测试时确认地址不是 `localhost`、代理绑定 `0.0.0.0`、Mac 防火墙允许访问 3080、两个设备在同一 Wi‑Fi，且 App 已获本地网络权限。HTTP 被 ATS 拒绝时，优先改用 HTTPS；或检查调试开关和私有 IP 并重新 prebuild、编译安装。 |
