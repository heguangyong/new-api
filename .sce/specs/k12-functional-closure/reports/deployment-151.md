# K12 核心功能闭环 151 发布记录

**发布日期**: 2026-07-14

## 发布结果

`b0bb35464876` 对应的 New API 与 K12 Worker 镜像已按不可变摘要部署到 151。部署遵循本机验证、GitHub 推送、CI 双镜像构建、生产备份、摘要发布和发布后验证顺序。

## 安全状态

- `K12_AUTOMATION_ENABLED=false`
- `K12_SENTINEL_ENABLED=false`
- `K12_WEB_UI_ENABLED=false`
- Worker `8796` 未发布到宿主机。
- 未登录 `/api/k12/readiness` 返回 401。
- Worker Readiness 不返回秘密值，并明确报告尚未满足的外部配置。

## 验证状态

- Backend、Worker 和 Proxy 健康，Cloudflare connector 保持原容器身份。
- Worker 内部 Readiness 和 Backend 到 Worker 直连均返回 200。
- 数据库 `integrity_check=ok`，渠道数保持 1。
- 本地与公网 `/api/status` 返回 200。
- 原服务 token 的 `/v1/models` 返回 25 个模型，默认 `gpt-5.5` 存在。
- 近 10 分钟 Worker、Backend 和 Proxy 告警日志计数均为 0。

## 激活边界

本次发布完成代码与只读运维闭环，没有执行真实邮箱注册、短信消费、OpenAI 注册、Workspace 加入或 Sentinel 自动化。生产 `ready=false` 是预期的安全状态，需在外部依赖获批并配置完成后单独验收激活。

## 2026-07-15 激活记录

- 用户明确批准开启生产自动化和 Sentinel。
- 首次预检发现 151 直连 `chatgpt.com` 超时，激活脚本在修改开关前停止，未留下半激活状态。
- 已恢复本机 `127.0.0.1:7890` 到 151 `172.29.0.1:17891` 的反向 SSH 代理链路，并写入 K12 OpenAI 代理配置。
- 激活前备份：`/home/zeno-dev/upservice-ai-gateway-backups/20260715-093747-before-k12-proxy-activation`。
- `K12_AUTOMATION_ENABLED=true`、`K12_SENTINEL_ENABLED=true`，旧 Worker UI 继续关闭。
- Worker 已通过代理下载并缓存 Sentinel SDK，容器健康。
- 生产 Readiness 为 `ready=true`、`configurationReady=true`、`executionEnabled=true`，无阻断项，仅保留 Workspace 加入关闭警告。
- New API 登录会话读取到相同状态，激活过程没有创建注册任务。
- Windows 登录自启动任务 `Upservice-K12-OutboundProxy` 用于恢复隧道；外部调用仍依赖本机代理和网络可用性。
