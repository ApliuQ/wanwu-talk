# 数据库与本地存储设计

V1 采用**本地优先、后端零照片留存**策略：
- **客户端（iOS / Android）**：使用 `expo-sqlite` 存储图鉴元数据与本机设置，`expo-file-system` 持久化存储原图与缩略图，离线即可完整浏览。
- **后端代理（Ubuntu VPS）**：**不存储用户照片与识别内容**，仅做内存/SQLite 限流及可选的脱敏用量日志。

---

## 1. 客户端本地文件目录策略

- **持久图片目录**：`${FileSystem.documentDirectory}wanwu-images/`（不受系统自动清理缓存影响）。
- **写入规则**：识别成功落库前，将确认页图片生成两份持久文件：
  - 原图（长边 ≤ 1280px，JPEG 0.82）：`wanwu-images/{objectId}.jpg`
  - 缩略图（宽 360px，JPEG 0.75，用于图鉴画廊流畅滚动）：`wanwu-images/{objectId}_thumb.jpg`
- **相对路径存储**：数据库仅存相对路径（`wanwu-images/{id}.jpg`），读取时动态拼接当前 `FileSystem.documentDirectory`，避免 iOS 应用升级后沙盒容器 UUID 变化导致图片失效。
- **清理边界**：
  - 删除单条记录：事务删除 `objects` 记录并删除对应原图与缩略图。
  - 设置页「清除缓存」：仅清空 `FileSystem.cacheDirectory` 临时拍照/裁剪缓存，**不删除** `wanwu-images/` 和 SQLite。
  - 设置页「清空图鉴」：二次确认后清空 `objects` 表并删除 `wanwu-images/` 下全部图片。

---

## 2. 客户端 SQLite 表结构（`expo-sqlite`）

```sql
PRAGMA journal_mode = WAL;

-- 表 1：万物图鉴主表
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
  naming_origin_json TEXT,                           -- JSON: NamingOrigin (chineseOrigin/scientificOrigin/sources/certainty)
  traits_json TEXT,                                  -- JSON: Array<{ label: string, value: string }>
  extra_note TEXT,                                   -- 补充说明
  safety_notice TEXT,                                -- 食用/安全提示（仅相关品类）
  is_favorite INTEGER NOT NULL DEFAULT 0,            -- 0 未收藏 | 1 已收藏
  created_at INTEGER NOT NULL,                       -- 识别时间戳 (ms)
  updated_at INTEGER NOT NULL                        -- 更新时间戳 (ms)
);

CREATE INDEX IF NOT EXISTS idx_objects_created ON objects (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_objects_category ON objects (category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_objects_favorite ON objects (is_favorite, created_at DESC);

-- 表 2：本机应用设置表
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY NOT NULL,                     -- theme | device_id | atlas_view_mode | seen_upload_notice | custom_api_url
  value TEXT NOT NULL
);
```

### 字段说明要点
- `user_note_name` 与 `name` 分离：用户自定义备注不修改模型识别出的事实身份。
- `image_status = 'missing'`：若因极端情况本地图片文件丢失，仍保留名称、简介和命名来源，展示固定比例占位图。
- 预留 V2 扩展：未来如需云同步，仅需对 `objects` 增加 `sync_version` 与 `deleted_at` 列即可平滑迁移。

---

## 3. 后端脱敏用量日志表（可选，Ubuntu VPS 本地 SQLite）

用于排查线上超时、统计每日 Token 消耗与错误分布，**严禁记录图片内容、物体名称或用户明文标识**：

```sql
CREATE TABLE IF NOT EXISTS api_usage_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id TEXT NOT NULL,
  device_hash TEXT NOT NULL,       -- SHA-256(X-Device-Id + SERVER_SALT)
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

CREATE INDEX IF NOT EXISTS idx_usage_created ON api_usage_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_usage_device_day ON api_usage_logs (device_hash, created_at DESC);
```
