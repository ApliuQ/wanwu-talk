# API 接口设计文档（轻量后端代理）

基础路径：`/api/v1`  
上游接口：DeepSeek `POST /v1/chat/completions`（通过环境变量 `UPSTREAM_BASE_URL`、`UPSTREAM_API_KEY`、`VISION_MODEL` 配置，天然兼容自定义 OpenAI 兼容接口）。

---

## 1. 通用请求头

| Header | 必填 | 说明 |
|---|---|---|
| `X-Device-Id` | 是 | 本机持久化匿名 UUID（`expo-crypto` 生成，存 `app_settings`），仅用于限流与脱敏统计 |
| `X-App-Platform` | 是 | `ios` \| `android` |
| `X-App-Version` | 是 | 客户端版本号，如 `1.0.0` |

---

## 2. 接口清单

### 2.1 `POST /api/v1/identify`（识图 + 简介与命名来源，SSE 分阶段）

- **Content-Type**：`multipart/form-data`
- **Form 字段**：
  - `image`（必填）：压缩后的图片文件（仅允许 `image/jpeg`、`image/png`、`image/webp`，最大 `5 MB`，服务端校验文件头魔数）
  - `task_id`（必填）：客户端任务 UUID（用于防重复提交与取消追踪）
  - `locale`（可选）：默认 `zh-CN`
- **Response**：`Content-Type: text/event-stream; charset=utf-8`

#### SSE 事件流顺序

| Event | 说明 |
|---|---|
| `stage` | 真实处理阶段：`{"step":"identifying"}` → `{"step":"writing_profile"}` |
| `identity` | 物体身份、分类、置信度、辨识依据与候选列表；若 `status="unrecognized"` 则直接结束不落库 |
| `profile` | 客观概述、**命名来源（`namingOrigin`）**、关键观察要点、补充说明与食用安全提示 |
| `done` | 结束事件：`{"requestId":"req_01J...","latencyMs":2480}` |
| `error` | 错误事件：`{"code":"...","message":"中文提示","retryable":true}` |

#### `identity` 事件 JSON 示例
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

字段枚举约定：
- `status`：`matched` \| `unrecognized`
- `category`：`plant`（含树木）\| `animal` \| `food` \| `daily` \| `other`
- `confidenceLevel`：`high`（较有把握）\| `medium`（可能是）\| `low`（暂不确定）\| `broad`（仅能识别大类，不编造物种级简介）
- `confidenceSource`：`calibrated` \| `model_self` \| `user_selected`

#### `profile` 事件 JSON 示例（含命名来源）
```json
{
  "summary": "叶片上的天然裂口与穿孔，是它最醒目的标志。",
  "namingOrigin": {
    "chineseOrigin": "成熟叶片叶脉裂纹形似龟甲、茎干有节如竹，故常见中文名作「龟背竹」。",
    "scientificOrigin": "属名 Monstera 词源尚无定论（常见解释与拉丁语“奇异/特殊”相关，指其奇特叶形）；种加词 deliciosa 意为“美味的”，源于其完全成熟的果序可食用（未熟部分含草酸钙不可生食）。",
    "sources": [{
      "institution": "University of Oxford",
      "title": "Plants 400 — Monstera deliciosa",
      "url": "https://herbaria.plants.ox.ac.uk/bol/plants400/Profiles/MN/Monstera",
      "claim": "种加词 deliciosa 意为「美味的」，指果实。",
      "checkedAt": null,
      "uncertainty": null
    }],
    "certainty": "documented"
  },
  "traits": [
    { "label": "叶形", "value": "幼叶多为完整心形，随植株成熟逐渐出现对称羽状裂口与叶孔。" },
    { "label": "环境", "value": "原生于中美洲热带雨林下层，喜温暖湿润与明亮散射光。" },
    { "label": "观察", "value": "节间常生出粗壮气生根，用于攀附支撑物并吸收空气湿度。" }
  ],
  "extraNote": "汁液含草酸钙针晶，接触皮肤可能引起轻微刺激，养宠家庭需防误食。",
  "safetyNotice": null,
  "sections": { "summary": "ready", "namingOrigin": "partial", "traits": "ready" }
}
```

> **Prompt 硬约束**：
> 1. `namingOrigin.certainty` 分为 `documented`（有常见词源/形态依据）、`folklore`（民间俗称说法）、`unknown`（暂无明确考据）。资料不可靠时必须诚实注明“尚无定论 / 暂无可靠命名考据”，**严禁编造文献出处或历史典故**。
> 2. 涉及野生菌类、野生植物果实、食物/药材等品类时，`safetyNotice` 强制返回 `"不能仅凭照片判断能否食用，请勿直接采食或作为医疗依据。"`。

若有多个候选或低可信身份，识别流在身份后结束，客户端先让用户确认再请求简介。仅保留符合快照格式的来源，不补造缺失出处；代理未实际核对链接时 `checkedAt` 为 `null`。资料分区区分未知／不可用和错误／中断。

---

### 2.2 `POST /api/v1/profile`（简介重试 / 切换候选身份后重生成）

- **Content-Type**：`application/json`
- **Request Body**：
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
- **Response (`200 OK`)**：返回与 `event: profile` 完全一致的 JSON 对象。
- 可选 `broad: true` 指定只生成大类资料，或传 `section: "summary" | "namingOrigin" | "traits"` 重试单一区，客户端只更新目标分区。

---

### 2.3 `GET /api/v1/health`（健康检查与客户端配置下发）

- **Response (`200 OK`)**：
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

---

## 3. 统一错误码规范

| HTTP Status | `code` | 前端展示文案 | `retryable` |
|---|---|---|---|
| 400 | `INVALID_IMAGE` | 图片格式不支持或文件已损坏，请换一张图片 | `false` |
| 413 | `IMAGE_TOO_LARGE` | 图片体积过大，请重新选择或裁剪后再试 | `false` |
| 429 | `RATE_LIMITED` | 请求过于频繁或今日额度已用完，请稍后再试 | `true` |
| 502 / 504 | `UPSTREAM_TIMEOUT` | 识别服务响应超时，你的照片已保留，可直接重试 | `true` |
| 500 | `UPSTREAM_ERROR` | 识别服务暂时不可用，请稍后重试 | `true` |

---

## 4. 限流与上游取消透传

- **限流默认值**：单 `X-Device-Id` 30 次/天，单 IP 10 次/分钟（可通过环境变量调整）。
- **取消透传**：客户端中断 SSE 连接（`AbortController.abort()`）时，Hono 后端捕获请求中止信号并同步取消对 DeepSeek 的上游 `fetch`，避免浪费 Token。
