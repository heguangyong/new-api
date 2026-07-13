# K12 Worker 部署与回滚手册

## 1. 配置

生成至少 32 字节随机内部令牌，写入部署目录 `.env`：

```powershell
$bytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
[Convert]::ToHexString($bytes).ToLowerInvariant()
```

```dotenv
K12_INTERNAL_TOKEN=<generated-token>
K12_WORKER_URL=http://k12-worker:8796
K12_WORKER_TIMEOUT=10m
K12_AUTOMATION_ENABLED=false
K12_SENTINEL_ENABLED=false
```

内部令牌必须同时提供给 New API 和 Worker；不得写入前端变量或 URL。Worker 不配置 `ports`，仅在 Compose 网络中 `expose: 8796`。

## 2. 本地启动

```bash
docker compose --profile k12 build k12-worker new-api
docker compose --profile k12 up -d
docker compose ps
docker compose exec k12-worker node -e "fetch('http://127.0.0.1:8796/healthz').then(async r=>console.log(r.status,await r.text()))"
```

访问 New API 后使用管理员账号进入 `K12 Automation`。默认状态为只读；邮箱导入、状态、任务历史、AT 检查和配置读取可用，新建/重试/补号任务被 Worker 拒绝。

## 3. 启用执行

只有在部署负责人确认账号来源、Workspace 授权、第三方接口条款和日志留存要求后，才可同时设置：

```dotenv
K12_AUTOMATION_ENABLED=true
K12_SENTINEL_ENABLED=true
```

重建或重启 Worker：

```bash
docker compose --profile k12 up -d --build k12-worker
```

## 4. 原 K12 数据迁移

1. 在原 K12 控制台导出完整数据包，或保留 `data/config.json`、`data/emails.json`、`data/tasks.json` 和补号历史。
2. 在 New API `K12 Automation` 使用 Root 账号执行 Restore。
3. 检查摘要数量、失败任务、脱敏配置和 Worker 日志。
4. 成功任务通过“导入渠道”动作进入 New API Codex 渠道池，原始 AT 不返回浏览器。

## 5. 备份

应用备份：Root 在 K12 页面执行 Backup。

卷备份：

```bash
docker run --rm -v new-api_k12_data:/source -v "$PWD/backups:/backup" alpine tar czf /backup/k12-data.tgz -C /source .
docker run --rm -v new-api_k12_json:/source -v "$PWD/backups:/backup" alpine tar czf /backup/k12-json.tgz -C /source .
```

同时记录 New API 镜像 digest、Worker 镜像 digest、Compose 文件和 `.env` 的密钥托管版本。

## 6. Canary

生产切换前使用独立项目名和端口启动：

```bash
docker compose -p new-api-k12-canary --profile k12 up -d --build
```

验证项：登录、RBAC、Worker 在线状态、邮箱导入、自动化关闭时 403、任务日志、备份恢复、成功任务导入 Codex 渠道。Canary 不得复用生产 K12 数据卷。

## 7. 回滚

1. 将入口流量切回记录的 New API 镜像 digest。
2. 停止 K12 profile：`docker compose --profile k12 stop k12-worker`。
3. 保留 `k12_data` 和 `k12_json` 卷，不执行 `down -v`。
4. 必要时恢复 New API 数据库备份和两个 K12 卷备份。
5. 验证 `/api/status`、渠道列表和原 Codex 凭据导入功能。
