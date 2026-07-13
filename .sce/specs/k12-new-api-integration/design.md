# K12 核心能力整合 - 技术设计

## 1. 架构概览

```text
Browser
  -> New API React/Classic UI
  -> /api/k12/* (session, RBAC, audit)
  -> Go allowlist proxy
  -> internal bearer token
  -> k12-worker:8796 (Node.js, no host port, no legacy UI)
  -> K12 JSON queue/data + OpenAI/mail/workspace integrations

K12 credential output
  -> /api/channel/codex/import
  -> New API SQL channel pool
```

## 2. 核心实现原则

_Requirements: 3.1, 3.2, 3.3, 3.5_

- 不重写已验证的 OpenAI/邮箱/Workspace 执行链，先把它收敛为内部 Worker。
- 不使用通配反向代理；每个外部可达路由都必须显式登记权限。
- 浏览器永远不知道 `K12_INTERNAL_TOKEN`，Worker 永远不接受 New API 用户令牌。
- 风险能力以 `K12_AUTOMATION_ENABLED` 和 `K12_SENTINEL_ENABLED` 双开关控制，默认 false。
- New API 是唯一用户控制面，K12 Vue 页面不进入镜像。

## 3. 组件设计

### 3.1 Worker

- 路径：`services/k12-worker`
- 来源：`BFanSYe/K12-Space-Automation@b941a443`
- 进程：Node.js 22 + `tsx`
- 健康检查：无敏感信息的 `/healthz`
- 业务 API：带内部 Bearer token 的 `/api/*`
- 持久化：`/worker/data` 与 `/worker/json`

### 3.2 Go 控制面

- `service/authz/resources_k12.go` 定义四级权限。
- `router/k12-router.go` 维护路由白名单。
- `controller/k12.go` 负责目标校验、令牌注入、超时、响应头过滤和故障转换。

### 3.3 Web 控制台

- `/k12-automation` 为单页工作区。
- 标签页：概览、邮箱池、任务、配置。
- 5 秒轮询摘要和活跃任务；突变完成后主动刷新缓存。
- Root 才显示敏感配置和完整备份操作。

## 4. 数据流

1. 用户请求经 New API session 鉴权。
2. `AdminAuth` 建立审计上下文，`RequirePermission` 检查能力。
3. 控制面将白名单路径映射为 Worker `/api/*` 并注入内部令牌。
4. Worker 读写本地队列，返回已脱敏对象。
5. 任务成功产出的凭据通过 New API Codex 导入合同进入渠道池。

## 5. 错误处理

- 未配置 Worker：503。
- Worker 连接失败：502。
- Worker 超时：504。
- 内部鉴权失败：Worker 401；不得自动降级为无鉴权。
- 风险开关关闭：Worker 403，并返回 capability 状态供 UI 禁用操作。
- 下载仅透传 `Content-Type`、`Content-Disposition`，其它内部头丢弃。

## 6. 测试策略

_Requirements: 3.1-3.6_

- Go 单元测试：路由权限矩阵、目标 URL 映射、故障和响应透传。
- Worker 测试：无令牌拒绝启动、错误令牌 401、开关关闭 403、旧 UI 404。
- 前端：TypeScript、构建、API mock 下的关键页面状态。
- Compose：`docker compose config`、Worker 镜像构建和健康检查。
- 集成：New API 登录会话 -> `/api/k12/status` -> Worker，全链路无宿主端口。
