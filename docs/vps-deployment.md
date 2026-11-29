# Ubuntu VPS 部署方案（Node.js + Nginx + systemd）

轻量后端代理（`apps/api`，Hono + `@hono/node-server`）运行在自建 Ubuntu VPS，由 Nginx 提供 HTTPS 终止与反向代理，由 `systemd` 守护常驻运行。

使用 Node 24 和 pnpm 12.8.1。在仓库根目录执行 `pnpm install --frozen-lockfile` 和 `pnpm --filter @wanwu/api build`，将生成的 `apps/api/dist/index.js` 与 `apps/api/package.json` 分别放在 `/opt/wanwu-api/dist/index.js` 和 `/opt/wanwu-api/package.json`。从 `apps/api/.env.example` 创建下述环境文件，设置实际模型和密钥并限制文件读取权限。服务只监听环回地址，由 Nginx 覆盖 `X-Real-IP`；不要将 Node 监听端口暴露给客户端。

---

## 1. 环境变量（`/opt/wanwu-api/.env`，严禁提交仓库）

```env
PORT=3080
HOST=127.0.0.1
NODE_ENV=production

# 上游大模型配置（默认 DeepSeek 官方，也可切换为自定义 OpenAI 兼容地址）
UPSTREAM_BASE_URL=https://api.deepseek.com/v1
UPSTREAM_API_KEY=
VISION_MODEL=deepseek-flash

# 安全与限流
MAX_IMAGE_BYTES=5242880
UPSTREAM_TIMEOUT_MS=30000
RATE_LIMIT_DEVICE_DAILY=30
RATE_LIMIT_IP_PER_MINUTE=10
```

启动后用 `curl -f https://你的域名/api/v1/health` 验证 HTTPS 代理。客户端打包时用 `EXPO_PUBLIC_API_BASE_URL=https://你的域名`，前端不需要上游密钥。替代上游必须支持 OpenAI 兼容 Chat Completions、图片 data URL 输入和 JSON 输出。当前限流计数在进程内，不记录照片、识别文本或用量日志；重启会清空计数。

---

## 2. Nginx 反向代理配置（关键：关闭 SSE 缓冲）

`/etc/nginx/sites-available/wanwu-api.conf`：

```nginx
server {
    listen 443 ssl http2;
    server_name api.your-domain.com;

    ssl_certificate     /etc/letsencrypt/live/api.your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.your-domain.com/privkey.pem;

    # 允许上传压缩后图片（略高于后端 5MB 上限）
    client_max_body_size 8M;

    location /api/v1/ {
        proxy_pass http://127.0.0.1:3080;
        proxy_http_version 1.1;

        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # SSE 流式响应关键配置：禁止缓冲与压缩
        proxy_buffering off;
        proxy_cache off;
        proxy_set_header Connection "";
        chunked_transfer_encoding on;
        gzip off;

        proxy_connect_timeout 10s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }
}
```

---

## 3. systemd 进程守护配置

`/etc/systemd/system/wanwu-api.service`：

```ini
[Unit]
Description=Wanwu Talk API Proxy
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/opt/wanwu-api
EnvironmentFile=/opt/wanwu-api/.env
ExecStart=/usr/bin/node /opt/wanwu-api/dist/index.js
Restart=always
RestartSec=3
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
```

常用运维命令：
```bash
sudo systemctl daemon-reload
sudo systemctl enable --now wanwu-api
sudo systemctl status wanwu-api
sudo journalctl -u wanwu-api -f
```
