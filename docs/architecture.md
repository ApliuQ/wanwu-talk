# 万物识（Wanwu Talk）V1 最终详细技术方案

> 仓库：`ApliuQ/wanwu-talk`（当前为空仓库，方案确认后分阶段实施）
> 目标平台：**iOS + Android**（无 Web 版）
> 产品定位：**看见它，认识它，读懂名字里的故事** — 拍照/选图识别万物 → 百科简介与「命名来源」→ 本地万物图鉴（V1 **不含对话、不含语音**、无登录、无云同步）
> 技术路线：**React Native + Expo（SDK 52+，New Architecture）** + **Hono（TypeScript）轻量后端代理** → **DeepSeek `POST /v1/chat/completions`**

---

## 1. 系统总体架构

```mermaid
flowchart LR
    subgraph Mobile["iOS / Android 客户端 (Expo + React Native)"]
        UI["Expo Router 页面<br/>首页 / 相机 / 确认 / 详情 / 图鉴 / 设置"]
        CAM["原生媒体层<br/>expo-camera / image-picker / manipulator"]
        API_C["SSE 识别客户端<br/>AbortController + 重试"]
        DB["本地持久层<br/>expo-sqlite + FileSystem"]
        UI --> CAM
        UI --> API_C
        UI --> DB
    end

    subgraph Proxy["轻量后端代理 (Hono / TypeScript)"]
        MW["安全与限流中间件<br/>X-Device-Id + IP 限流 / MIME & 5MB 校验"]
        ROUTE["业务路由<br/>/identify (SSE) / /profile / /health"]
        PROMPT["Prompt 模板与结果校验<br/>Zod Schema + 置信度分级 + 食用安全规则"]
        LOG["脱敏用量监控 (可选)<br/>KV 限流 + D1/SQLite 日志"]
        MW --> ROUTE --> PROMPT
        ROUTE -.-> LOG
    end

    subgraph Upstream["大模型上游"]
        DS["DeepSeek API<br/>POST /v1/chat/completions<br/>(兼容自定义 OpenAI 接口)"]
    end

    API_C -- "HTTPS (multipart / JSON / SSE)" --> MW
    PROMPT -- "HTTPS (image_url base64 + JSON Mode)" --> DS
```

### 架构核心原则
1. **隐私与零云存储**：用户照片、图鉴与设置全部保存在本机（`expo-sqlite` + App 持久目录）；后端代理**不落盘用户照片与识别文本**，仅转发请求并记录脱敏指标（耗时、Token、错误码）。
2. **全栈 TypeScript 共享契约**：客户端与后端共用 `packages/shared` 中的 API 请求/响应类型、Zod 校验 Schema、SSE 事件解析器与错误码枚举，消除前后端字段漂移。
3. **上游模型解耦**：后端通过环境变量配置 `UPSTREAM_BASE_URL`、`UPSTREAM_API_KEY`、`VISION_MODEL`，默认对接 DeepSeek 官方 `POST /v1/chat/completions`，随时可无缝切到自定义 OpenAI 兼容中转（如 `https://api.apliu.xyz/v1`）。

---

## 2. Monorepo 目录结构与技术栈清单

### 2.1 仓库目录结构（pnpm workspace）

```text
wanwu-talk/
├── pnpm-workspace.yaml
├── package.json
├── design-system/
│   └── wanwu/
│       ├── MASTER.md                 # UI 设计 Bot 定稿的 iOS/Android 视觉与交互规范
│       └── tokens.json / tokens.ts   # 浅色（画廊白）/ 深色（深墨黑）+ 钴蓝语义 Token
├── packages/
│   └── shared/                       # 前后端共享包
│       └── src/
│           ├── schemas/              # Zod: IdentifyResponse, ObjectIdentity, ObjectProfile, NamingOrigin
│           ├── sse/                  # SSE 行解析与事件类型定义（借鉴 deepseek-ai-chat）
│           ├── constants/            # 分类枚举、置信度等级、错误码映射
│           └── index.ts
├── apps/
│   ├── app/                          # Expo (iOS + Android) 客户端
│   │   ├── app.config.ts             # iOS/Android 权限文案、Bundle ID、EAS 配置
│   │   ├── eas.json                  # development / preview / production 构建配置
│   │   ├── app/                      # Expo Router 文件路由
│   │   │   ├── _layout.tsx           # 根布局（ThemeProvider / GestureHandler / SafeArea / SQLite 初始化）
│   │   │   ├── (tabs)/
│   │   │   │   ├── _layout.tsx       # 两项底栏：识别 / 图鉴
│   │   │   │   ├── index.tsx         # 识别首页（满屏摄影主视觉 + 拍一张 / 选图 / 最近认识）
│   │   │   │   └── atlas.tsx         # 本地万物图鉴（画廊排版、搜索、分类、收藏）
│   │   │   ├── camera.tsx            # 全屏相机取景页（无底栏，后置拍摄、闪光、相册）
│   │   │   ├── confirm.tsx           # 图片确认与可选裁剪页 + 分阶段识别 Bottom Sheet
│   │   │   ├── objects/[id].tsx      # 物体详情页（满屏出血照片 + 大字物体名 + 命名来源 + 观察要点）
│   │   │   └── settings.tsx          # 基础设置（外观深浅色、本地空间管理、隐私说明、关于）
│   │   └── src/
│   │       ├── theme/                # 语义 Token 映射 + useTheme Hook（跟随系统 / 浅 / 深）
│   │       ├── components/           # 通用按钮、BottomSheet 封装、置信度提示、命名来源区块、图鉴项
│   │       ├── services/
│   │       │   ├── api/              # identifyStream(), retryProfile(), fetchHealth(), 错误脱敏
│   │       │   ├── media/            # 相机权限引导、图片压缩 (≤1280px)、持久目录拷贝与缩略图生成
│   │       │   └── storage/          # SQLite DAO（objectsRepo, settingsRepo, schema migrations）
│   │       └── stores/               # Zustand: useSettingsStore, useIdentifyTaskStore, useAtlasFilterStore
│   └── api/                          # 轻量后端代理（Hono + TypeScript）
│       ├── wrangler.toml             # Cloudflare Workers 部署配置
│       ├── Dockerfile                # 自建 VPS / Docker Node.js 部署配置
│       └── src/
│           ├── index.ts              # Hono 应用入口（兼容 Workers fetch & Node serve）
│           ├── config.ts             # 环境变量读取与校验
│           ├── middleware/           # rateLimit.ts, validateImage.ts, errorHandler.ts
│           ├── prompts/              # identifyPrompt.ts（含命名来源与食用安全约束）
│           ├── services/             # deepseekClient.ts（OpenAI 兼容 /v1/chat/completions 调用）
│           └── routes/               # identify.ts, profile.ts, health.ts
└── docs/
    └── architecture.md               # 最终方案存档
```

### 2.2 第三方组件与依赖清单

| 模块 | 推荐库 | 用途与说明 |
|---|---|---|
| **应用框架** | `expo` (SDK 52+), `react-native`, `expo-router` | 原生 iOS/Android 渲染与文件路由 |
| **状态管理** | `zustand` | 轻量状态管理（识别任务状态、图鉴筛选、外观设置） |
| **相机与相册** | `expo-camera`, `expo-image-picker`, `expo-image-manipulator` | 原生后置取景、系统单选相册（无需全库权限）、发图前压缩与生成缩略图 |
| **本地存储** | `expo-sqlite`, `expo-file-system`, `expo-crypto` | SQLite 关系查询 + 持久图片文件目录 + 匿名 `device_id` / 记录 UUID |
| **抽屉与动效** | `@gorhom/bottom-sheet`, `react-native-reanimated`, `react-native-gesture-handler`, `react-native-safe-area-context` | 识别进度、候选切换、分类筛选抽屉与系统安全区适配 |
| **图标与视觉** | `lucide-react-native`, `expo-image`, `expo-haptics`, `expo-status-bar` | 统一线性图标、高性能图片缓存加载、轻触觉反馈、满屏透明状态栏 |
| **后端代理** | `hono`, `@hono/node-server`, `zod` | 极轻量 Web Standard 路由，Workers 与 Node.js 同码双部署 |
| **构建与发布** | `eas-cli` (EAS Build + EAS Update) | 云端打包 iOS `.ipa` / Android `.apk/.aab` 及 JS 层热更新 |

---

## 3. 核心业务流程图与状态机

### 3.1 端到端业务流程图

```mermaid
flowchart TD
    A[识别首页 /identify] --> B1[点击拍一张 -> 相机权限说明/系统授权]
    A --> B2[从相册选图 -> 系统单选照片选择器]
    A --> B3[点击最近认识] --> G

    B1 -->|已授权| B1a[全屏相机取景 /camera<br/>后置拍摄 / 闪光 / 相册入口]
    B1 -->|拒绝权限| B1b[展示原因 + 去系统设置 或 改从相册选图]
    B1a --> C[图片确认页 /confirm<br/>完整预览 / 可选手动裁剪]
    B2 --> C

    C -->|重拍/换图| A
    C -->|识别这张图| D[客户端压缩 ≤1280px JPEG 0.82<br/>弹出识别中 Bottom Sheet<br/>POST /api/v1/identify SSE]

    D --> E{SSE 结果判定}
    E -->|用户取消 / 超时 / 断网| E1[Abort 请求并失效 taskId<br/>保留原图 + 内联错误原位重试]
    E -->|status = unrecognized| E2[提示换角度或靠近一点重拍<br/>不落库]
    E -->|status = matched| F[拷贝原图与缩略图至持久目录<br/>写入本地 SQLite objects 表]

    F --> G[物体详情页 /objects/:id<br/>满屏出血照片 + 大字物体名/学名<br/>置信度 + 概述 + 命名来源 + 观察要点 + 安全提示]
    G -->|多候选/识别不对 -> 候选抽屉| G1[用户单选新候选 -> POST /api/v1/profile<br/>更新本地记录并标“由你选择”] --> G
    G -->|简介阶段失败| G2[保留已识别名称 -> 原位重试 /api/v1/profile] --> G
    G -->|底栏切换| H[本地万物图鉴 /atlas<br/>画廊排版 / 搜索 / 分类 / 收藏 / 删除]
    H -->|点任意记录| G
```

### 3.2 识别任务防串写与取消状态机

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Compressing: 点击“识别这张图” (生成 taskId)
    Compressing --> Identifying: 上传图片 (SSE 连接建立)
    Identifying --> WritingProfile: 收到 identity 事件 (先展示名称)
    WritingProfile --> SavingLocal: 收到 profile 事件
    SavingLocal --> Succeeded: 图片持久化 + SQLite 事务成功
    Identifying --> Unrecognized: status=unrecognized (不落库)
    Identifying --> Failed: 网络错误 / 超时(30s) / 429 / 5xx
    WritingProfile --> PartialSaved: 简介失败但名称已得 (先落库, 可单独重试 profile)
    Compressing --> Cancelled: 用户取消或返回
    Identifying --> Cancelled: AbortController.abort() + taskId 失效
    WritingProfile --> Cancelled: AbortController.abort() + taskId 失效
    Failed --> Compressing: 原位重试 (保留图片)
    PartialSaved --> WritingProfile: 重试 POST /api/v1/profile
    Cancelled --> Idle
    Unrecognized --> Idle
    Succeeded --> [*]
```

---

## 4. API 设计（轻量后端代理完整契约）

基础路径：`/api/v1`

通用请求头：
- `X-Device-Id`: 本机持久化匿名 UUID（`expo-crypto` 生成，存 `app_settings`，仅用于限流与脱敏统计）
- `X-App-Platform`: `ios` | `android`
- `X-App-Version`: 如 `1.0.0`

### 4.1 `POST /api/v1/identify`（识图 + 简介与命名来源，SSE 分阶段）

- **Request**：`multipart/form-data`
  - `image`: 图片二进制（仅允许 `image/jpeg`、`image/png`、`image/webp`，最大 `5 MB`，后端校验文件头魔数防伪造）
  - `task_id`: 客户端任务 UUID
  - `locale`: 默认 `zh-CN`
- **Response**：`Content-Type: text/event-stream; charset=utf-8`

| SSE Event | Payload 示例 | 前端处理 |
|---|---|---|
| `stage` | `{"step":"identifying"}` 或 `{"step":"writing_profile"}` | 更新 Bottom Sheet 真实阶段文案 |
| `identity` | 见下方 JSON Schema | 名称先到可先更新标题；若 `status="unrecognized"` 则提示重拍并结束 |
| `profile` | 见下方 JSON Schema（含 `namingOrigin`） | 与 `identity` 合并写入本地 SQLite 并跳转 `/objects/:id` |
| `done` | `{"requestId":"req_01J...","latencyMs":2480}` | 关闭流并清理任务状态 |
| `error` | `{"code":"RATE_LIMITED","message":"今日识别次数已达上限，明天再来试试","retryable":false}` | 展示内联错误与重试按钮 |

**`identity` 事件结构：**
```json
{
  "status": "matched",
  "primary": {
    "name": "龟背竹",
    "alias": "蓬莱蕉",
    "scientificName": "Monstera deliciosa",
    "category": "plant",
    "categoryPath": ["植物", "观叶植物"],
    "confidenceLevel": "high",
    "confidenceSource": "model_self",
    "evidence": ["叶片大型呈心形", "叶缘具典型羽状深裂与穿孔"],
    "confusableWith": ["春羽", "姬龟背"]
  },
  "candidates": [
    {
      "name": "春羽",
      "category": "plant",
      "distinguishingPoint": "叶裂更深更细，通常无闭合叶孔"
    }
  ]
}
```
> 枚举约束：
> - `category`: `plant`（含树木）\| `animal` \| `food` \| `daily` \| `other`
> - `confidenceLevel`: `high`（较有把握）\| `medium`（可能是）\| `low`（暂不确定）\| `broad`（仅能识别大类，不编造物种级简介）
> - `confidenceSource`: `calibrated` \| `model_self` \| `user_selected`

**`profile` 事件结构（含「命名来源」）：**
```json
{
  "summary": "叶片上的天然裂口与穿孔，是它最醒目的标志。",
  "namingOrigin": {
    "chineseOrigin": "成熟叶片叶脉裂纹形似龟甲、茎干有节如竹，故常见中文名作「龟背竹」。",
    "scientificOrigin": "属名 Monstera 词源尚无定论（常见解释与拉丁语“奇异/特殊”相关，指其奇特叶形）；种加词 deliciosa 意为“美味的”，源于其完全成熟的果序可食用（未熟部分含草酸钙不可生食）。",
    "sources": ["中国植物志（FRPS）", "Kew Plants of the World Online"],
    "certainty": "documented"
  },
  "traits": [
    { "label": "叶形", "value": "幼叶多为完整心形，随植株成熟逐渐出现对称羽状裂口与叶孔。" },
    { "label": "环境", "value": "原生于中美洲热带雨林下层，喜温暖湿润与明亮散射光。" },
    { "label": "观察", "value": "节间常生出粗壮气生根，用于攀附支撑物并吸收空气湿度。" }
  ],
  "extraNote": "汁液含草酸钙针晶，接触皮肤可能引起轻微刺激，养宠家庭需防误食。",
  "safetyNotice": null
}
```
> **命名来源诚实策略（Prompt 硬约束）**：
> - `certainty` 分为 `documented`（有常见词源/形态依据）、`folklore`（民间俗称/流传说法）、`unknown`（暂无明确考据）。
> - 当 `certainty = "unknown"` 或某项考据不确切时，必须明确写“尚无定论 / 暂无可靠命名考据”，严禁编造文献出处或历史典故。
> - 当识别对象涉及**野生菌类、野生植物果实、食物/药材**时，`safetyNotice` 强制返回 `"不能仅凭照片判断能否食用，请勿直接采食或作为医疗依据。"`。

### 4.2 `POST /api/v1/profile`（简介重试 / 切换候选后重生成）
- **Request** (`application/json`)：
  ```json
  {
    "name": "春羽",
    "scientificName": "Thaumatophyllum bipinnatifidum",
    "category": "plant",
    "categoryPath": ["植物", "观叶植物"],
    "evidence": ["叶裂更深更细"],
    "locale": "zh-CN"
  }
  ```
- **Response** (`application/json`)：返回完整 `profile` JSON（与上文 `event: profile` 相同）。

### 4.3 `GET /api/v1/health`
- **Response** (`application/json`)：
  ```json
  {
    "ok": true,
    "version": "1.0.0",
    "limits": {
      "maxImageBytes": 5242880,
      "maxImageEdgePx": 1280,
      "timeoutMs": 30000,
      "acceptedMime": ["image/jpeg", "image/png", "image/webp"]
    }
  }
  ```

### 4.4 统一错误码规范
| HTTP Status | `code` | 用户友好提示 | `retryable` |
|---|---|---|---|
| 400 | `INVALID_IMAGE` | 图片格式不支持或文件已损坏，请换一张图片 | `false` |
| 413 | `IMAGE_TOO_LARGE` | 图片体积过大，请重新选择或裁剪后再试 | `false` |
| 429 | `RATE_LIMITED` | 请求过于频繁或今日额度已用完，请稍后再试 | `true` |
| 502 / 504 | `UPSTREAM_TIMEOUT` | 识别服务响应超时，你的照片已保留，可直接重试 | `true` |
| 500 | `UPSTREAM_ERROR` | 识别服务暂时不可用，请稍后重试 | `true` |

---

## 5. 数据库与本地文件存储设计

### 5.1 客户端本地文件存储（`expo-file-system`）
- 持久目录：`${FileSystem.documentDirectory}wanwu-images/`（不受系统清理临时缓存影响）
- 每次识别成功写入本地前，将确认页图片拷贝并生成两份文件：
  - 原图（已压缩，长边 ≤1280px）：`wanwu-images/{objectId}.jpg`
  - 缩略图（宽 360px，JPEG 0.75，供图鉴画廊流畅滚动）：`wanwu-images/{objectId}_thumb.jpg`
- **清理策略**：
  - 删除单条记录：事务删除 SQLite 行 + 清理对应原图与缩略图文件。
  - 「清除缓存」：仅清理 `FileSystem.cacheDirectory` 临时拍照/裁剪缓存，**绝不删除** `wanwu-images/` 和 SQLite。
  - 「清空图鉴」：二次确认后清空 `objects` 表并删除 `wanwu-images/` 全部图片。

### 5.2 客户端 SQLite 表结构（`expo-sqlite`，共 2 张表）

```sql
-- 1. 万物图鉴主表
CREATE TABLE IF NOT EXISTS objects (
  id TEXT PRIMARY KEY NOT NULL,                      -- UUID v4
  image_path TEXT NOT NULL,                          -- 相对路径: wanwu-images/{id}.jpg
  thumb_path TEXT NOT NULL,                          -- 相对路径: wanwu-images/{id}_thumb.jpg
  image_status TEXT NOT NULL DEFAULT 'ok',           -- ok | missing
  name TEXT NOT NULL,                                -- 物体中文主名称
  alias TEXT,                                        -- 别名
  scientific_name TEXT,                              -- 拉丁学名（可靠时才有）
  user_note_name TEXT,                               -- 用户自定义备注名（不覆盖事实 name）
  category TEXT NOT NULL,                            -- plant | animal | food | daily | other
  category_path_json TEXT NOT NULL,                  -- JSON: ["植物","观叶植物"]
  confidence_level TEXT NOT NULL,                    -- high | medium | low | broad
  confidence_source TEXT NOT NULL,                   -- calibrated | model_self | user_selected
  candidates_json TEXT,                              -- JSON: Candidate[] (最多 3 项)
  evidence_json TEXT,                                -- JSON: { evidence: string[], confusableWith: string[] }
  profile_status TEXT NOT NULL DEFAULT 'ready',      -- pending | ready | failed
  summary TEXT,                                      -- 一句话概述（图鉴列表/画廊直接展示）
  naming_origin_json TEXT,                           -- JSON: NamingOrigin (中文名/学名/出处/certainty)
  traits_json TEXT,                                  -- JSON: Array<{ label: string, value: string }>
  extra_note TEXT,                                   -- 补充说明
  safety_notice TEXT,                                -- 食用/安全提示（仅相关品类）
  is_favorite INTEGER NOT NULL DEFAULT 0,            -- 0 | 1
  created_at INTEGER NOT NULL,                       -- 识别时间戳 (ms)
  updated_at INTEGER NOT NULL                        -- 更新时间戳 (ms)
);

CREATE INDEX IF NOT EXISTS idx_objects_created ON objects (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_objects_category ON objects (category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_objects_favorite ON objects (is_favorite, created_at DESC);

-- 2. 本机应用设置表
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY NOT NULL,                     -- theme | device_id | atlas_view_mode | seen_upload_notice | custom_api_url
  value TEXT NOT NULL
);
```

> 注：`image_path` 存相对路径（如 `wanwu-images/{id}.jpg`），读取时动态拼接当前 `FileSystem.documentDirectory`，避免 iOS App 重装/升级后沙盒绝对路径 UUID 变化导致图片失效！

### 5.3 后端轻量存储（可选，仅限流与脱敏监控）
- **限流**：按 `device_id`（默认 30 次/天）与 IP（默认 10 次/分钟）做滑动窗口限流（Cloudflare KV / Rate Limiting 或内存/Redis）。
- **脱敏用量日志表 `api_usage_logs`**（Cloudflare D1 / SQLite，可选）：
```sql
CREATE TABLE IF NOT EXISTS api_usage_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id TEXT NOT NULL,
  device_hash TEXT NOT NULL,       -- SHA-256(device_id + salt)
  platform TEXT NOT NULL,          -- ios | android
  endpoint TEXT NOT NULL,          -- /api/v1/identify | /api/v1/profile
  model TEXT NOT NULL,
  prompt_tokens INTEGER,
  completion_tokens INTEGER,
  latency_ms INTEGER NOT NULL,
  status_code INTEGER NOT NULL,
  error_code TEXT,
  created_at INTEGER NOT NULL
);
```

---

## 6. 移动端专项工程要点与上架准备

1. **相机生命周期与权限**：
   - 使用 `useIsFocused()` + `AppState` 监听：切后台、跳确认页、切图鉴 Tab 时立即暂停相机释放电量与硬件占用。
   - iOS `Info.plist` 配置清晰中文 `NSCameraUsageDescription`（“用于拍摄你想识别的植物、动物或物品”）；相册使用系统 `PHPicker`（`expo-image-picker` 默认模式），无需申请全相册访问权限；**不声明麦克风权限**。
2. **满屏摄影出血与安全区**：
   - 首页、相机页、详情页顶部采用 `edges={['bottom']}` + 透明 `StatusBar`，照片直抵 `y = 0`；返回/收藏/闪光按钮采用高对比实底圆形承载并避开刘海/灵动岛安全区。
3. **DeepSeek 上游调用策略**：
   - 后端调用 `POST ${UPSTREAM_BASE_URL}/chat/completions`，图片以 `data:image/jpeg;base64,...` 传入 `image_url`，`detail: "auto"`，结合 `response_format: { type: "json_object" }` 与 Zod 严格校验；若模型输出含多余 Markdown 包裹（```` ```json ````），服务端自动剥离并兜底解析，解析失败再做一次轻量修复或返回明确可重试错误。
4. **商店审核合规（App Store / Google Play）**：
   - 提供可访问的隐私政策链接（明确说明图片仅发送至识别服务用于即时识别，后端不留存照片，图鉴数据仅存本机）。
   - 首次识别前展示清晰的联网上传说明；食用/菌类结果强制附带安全免责提示。

---

## 7. 后端部署与客户端发版方案

- **轻量后端部署（主力：自建 Ubuntu VPS）**：
  - **主力方案：Ubuntu VPS（Node.js + Nginx + systemd）** — 通过 `@hono/node-server` 运行于本机 `127.0.0.1:3080`，Nginx 配置 HTTPS 反代并关闭 SSE 缓冲（`proxy_buffering off`），详见 `docs/vps-deployment.md`。
  - **备选兼容**：Hono 基于 Web Standards，后续如需迁移 Cloudflare Workers 无需重写业务路由。
- **客户端打包与分发**：
  - 开发期：Expo Go / EAS Development Build 真机扫码联调。
  - 测试分发：EAS Build `preview` profile 直接产出 Android APK 与 iOS TestFlight 包。
  - 正式上架：EAS Submit 提交 App Store Connect 与 Google Play Console；日常小修通过 EAS Update 热推。

---

## 8. 分阶段研发里程碑（确认后开工）

| 阶段 | 目标与交付物 | 验收标准 |
|---|---|---|
| **阶段 1：工程初始化与主题系统** | 初始化 `ApliuQ/wanwu-talk` Monorepo（Expo + Hono + Shared），落盘 `MASTER.md` 与 `tokens.ts`，搭建 SQLite + 持久文件目录 | Android/iOS 构建通过，浅色（画廊白）/ 深色（深墨黑）双主题切换正常，本地 CRUD 单测通过 |
| **阶段 2：轻量后端代理与 DeepSeek 联调** | 实现 `/identify` (SSE)、`/profile`、`/health`、限流、图片校验与含「命名来源」的结构化 Prompt | 用真实植物/动物/食物照片实测通过，返回合法 JSON、命名来源与食用安全提示，异常错误脱敏 |
| **阶段 3：核心识别闭环** | 识别首页、全屏相机与权限引导、图片确认/裁剪、分阶段识别抽屉、含「命名来源」的物体详情页、候选切换与重试 | 拍照/选图 → 取消/失败重试 → 识别落库 → 详情阅读 → 候选切换全流程跑通 |
| **阶段 4：画廊图鉴、设置与收尾验收** | 本地万物图鉴（画廊排版、搜索、分类、收藏、删除）、设置页（深浅色、清缓存/清空图鉴、隐私说明）、双端打包配置 | 离线浏览图鉴无异常、图片路径升级不丢失、EAS preview 构建配置就绪 |
