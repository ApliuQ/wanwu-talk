# 万物识（Wanwu Talk）

> 看见它，认识它，读懂名字里的故事。

一款面向 **iOS / Android** 的万物识别与观察手册应用：拍照或从相册选图识别植物、动物、食物、日用品等万物，给出克制清晰的百科简介与**命名来源**，并自动沉淀为本机离线可读的万物图鉴。

> 当前仓库为**设计方案与文档资料定稿阶段**（尚未开始业务代码开发）。

---

## 技术路线总览

- **目标平台**：iOS + Android（无 Web 版）
- **V1 范围**：拍照 / 系统单选相册 → 图片确认与可选裁剪 → 分阶段识别 → 观察手册简介（含**命名来源**）→ 本地万物图鉴（搜索、分类、收藏、删除）+ 基础设置；V1 **不含对话、不含语音**、无登录、无云同步
- **客户端框架**：React Native + Expo（SDK 52+，New Architecture）+ Expo Router + TypeScript + `expo-sqlite`
- **轻量后端代理**：Node.js（TypeScript）+ Hono，部署于自建 **Ubuntu VPS（Node.js + Nginx 反代）**，对接 DeepSeek `POST /v1/chat/completions`（兼容自定义 OpenAI 兼容接口）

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
