# K12 核心功能闭环 - 技术设计

## 1. 架构概览

```text
New API K12 UI
  -> GET /api/k12/readiness
  -> Go RBAC allowlist proxy
  -> Worker /api/readiness
  -> local configuration and state checks

Task mutation
  -> deployment switch gate
  -> readiness gate
  -> task scheduler
  -> credential handoff
  -> New API Codex channel pool
```

## 2. 核心实现原则

_Requirements: 3.1, 3.2, 3.3, 3.4_

- Readiness 是唯一任务前置判定来源，API 与页面不得各自复制判断规则。
- 部署策略关闭使用 403；部署已启用但配置未就绪使用 409。
- Readiness 检查返回稳定 `id`、`status` 和操作域，不返回秘密值。
- 新安装使用空 Workspace、空默认密码和 `runSub2Api=false`；历史值保留但可被阻断。
- Worker 测试通过环境变量重定向数据、兼容配置和 JSON 输出到临时目录。

## 3. Worker 设计

### 3.1 Readiness 结构

```json
{
  "ready": false,
  "configurationReady": false,
  "executionEnabled": false,
  "checks": [
    {"id": "workspace", "status": "block", "domain": "config"}
  ],
  "blockers": ["workspace"],
  "warnings": []
}
```

稳定检查项：

- `deployment_automation`、`deployment_sentinel`
- `default_password`
- `workspace`
- `email_source`
- `sub2api`
- `openai_proxy`

`openai_proxy` 为警告，因为某些环境允许直连。Sub2API 仅在 `runSub2Api=true` 时要求 URL、邮箱和密码；集成模式推荐关闭它并使用 New API 凭据交接。

### 3.2 任务门禁

1. 现有双开关关闭时返回 403。
2. 双开关打开后计算 Readiness。
3. 配置阻断项存在时返回 409，不创建任务、不变更邮箱状态。
4. 通过后进入现有任务调度器。

### 3.3 测试隔离

支持以下仅运行时路径变量：

- `K12_DATA_DIR`
- `K12_COMPAT_CONFIG_FILE`
- `K12_JSON_OUT_DIR`
- `K12_SENTINEL_SDK_FILE`

生产未设置时保持现有 `/worker/data`、兼容配置和 `/worker/json` 行为。

## 4. New API 与页面设计

_Requirements: 3.1, 3.4, 3.5_

- `router/k12-router.go` 增加只读 `/readiness` 白名单。
- 两套前端 API 客户端共享同一 JSON 合同定义。
- 概览区域使用紧凑状态列表显示阻断和警告，不展示配置秘密或使用说明。
- `canRunAutomation` 同时要求 Worker 部署开关和 Readiness `ready=true`。

## 5. 凭据交接测试

- 使用内存 SQLite 自动迁移 `Channel` 与 `Ability`。
- 使用 `httptest` Worker 返回固定测试凭据。
- Root 首次调用断言 created=1；第二次调用断言 updated=1 且渠道总数仍为 1。
- 测试凭据为合成字符串，不读取生产凭据。

## 6. 发布策略

- 本机完成 Worker、Go、前端和静态检查。
- 推送功能分支，GitHub Actions 构建双镜像。
- 记录 digest 后备份生产，再更新 151。
- 生产仍保持自动化关闭，只验证 Readiness 和只读链路。
- 真实外部调用单独形成激活验收，不与代码闭环混为完成。
