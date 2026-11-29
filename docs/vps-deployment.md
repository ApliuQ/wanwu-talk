# Ubuntu VPS 部署方案（Node.js + Nginx + systemd）

轻量后端代理（`apps/api`，Hono + `@hono/node-server`）运行在自建 Ubuntu VPS，由 Nginx 提供 HTTPS 终止与反向代理，由 `systemd` 守护常驻运行。

---

## 1. 环境变量（`/opt/wanwu-api/.env`，严禁提交仓库）

```env
PORT=3080
HOST=127.0.0.1
NODE_ENV=production

# 上游大模型配置（默认 DeepSeek 官方，也可切换为自定义 OpenAI 兼容地址）
UPSTREAM_BASE_URL=https://api.deepseek.com/v1
UPSTREAM_API_KEY=sk-xxxxxxxxxxxxxxxx
VISION_MODEL=deepseek-chat

# 安全与限流
SERVER_SALT=replace-with-random-32-bytes-hex
MAX_IMAGE_BYTES=5242880
UPSTREAM_TIMEOUT_MS=30000
RATE_LIMIT_DEVICE_DAILY=30
RATE_LIMIT_IP_PER_MINUTE=10
```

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
