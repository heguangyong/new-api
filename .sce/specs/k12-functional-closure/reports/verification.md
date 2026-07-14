# K12 核心功能闭环验证报告

**验证日期**: 2026-07-14
**分支**: `feat/k12-control-plane`

## 1. 验证结论

代码闭环已通过本机验证：Readiness 可诊断配置与部署策略，任务变更在部署关闭时返回 403、部署开启但配置未就绪时返回 409，数据可备份恢复，重启状态可恢复，成功凭据可幂等导入 New API 渠道池。默认与经典页面均以当前 Readiness 和在线状态作为执行门禁。

真实邮箱、短信、OpenAI、Workspace 和 Sentinel 外部调用未执行，不以隔离测试替代真实注册成功验收。生产发布继续保持 `K12_AUTOMATION_ENABLED=false`、`K12_SENTINEL_ENABLED=false` 和 `K12_WEB_UI_ENABLED=false`。

## 2. 自动化验证

| 范围 | 命令 | 结果 |
| --- | --- | --- |
| Worker 功能与安全 | `npm test` | 9/9 通过 |
| Worker TypeScript | `npm run build` | 通过 |
| Go 控制面 | `go test ./controller ./router ./middleware ./service/authz` | 4 个包通过 |
| 默认前端类型 | `npm run typecheck` | 通过 |
| 默认前端生产构建 | `npm run build` | 通过 |
| 经典前端生产构建 | `npm run build` | 通过 |
| Go 格式与补丁检查 | `gofmt`、`git diff --check` | 通过 |

Worker 测试使用临时数据、兼容配置、JSON 输出和 Sentinel SDK 文件路径；测试期间不下载 Sentinel SDK、不创建真实账号、不消费短信余额。

## 3. 覆盖的闭环

- 安全新安装默认值：空 Workspace、空默认密码、`runSub2Api=false`。
- Readiness：稳定检查项、阻断/警告列表、无秘密字段。
- 策略门禁：双开关关闭为 403；双开关开启但配置阻断为 409。
- 邮箱生命周期：导入、摘要、脱敏、删除、导出、导入前备份和恢复。
- 任务恢复：queued 保留；中断的 running 转为 failed。
- 凭据交接：Root 创建、同账号更新、能力记录生成、无敏感权限拒绝。
- 页面门禁：Readiness 失败或轮询离线时不保留旧的可执行状态。
- CI：镜像发布前执行 Worker 测试与 TypeScript 构建，并冒烟检查 `/api/readiness`。

## 4. CI 与 151 发布

- 源码提交：`b0bb3546487695161b104b7f707cc5c2e3c11926`。
- GitHub Actions：[29305896136](https://github.com/heguangyong/new-api/actions/runs/29305896136)，Worker 验证和双镜像发布全部通过。
- New API：`ghcr.io/heguangyong/new-api@sha256:c757c218d92e87571320e93aab90d21eea0a2fc86b2133b28647026f8ae3cc1c`。
- Worker：`ghcr.io/heguangyong/new-api-k12-worker@sha256:ec2af3cdb6d9702ba96acfabfa15ef22b01f7a92cf41744f47d3c6ac6ff8e22b`。
- 151 运行版本：`k12-b0bb35464876`；Backend、Worker、Proxy 均健康，Cloudflare 容器身份未变化。
- 备份：`/home/zeno-dev/upservice-ai-gateway-backups/20260714-133113-k12-functional-closure`；源库和备份库完整性均为 `ok`。
- 生产 Readiness：接口和内部路由返回 200，`ready=false`、`executionEnabled=false`、`configurationReady=false`。
- 生产阻断项：`deployment_automation`、`deployment_sentinel`、`default_password`、`workspace`、`email_source`、`sub2api`；警告项为 `openai_proxy`。
- 原模型服务：服务 token 返回 25 个模型，默认 `gpt-5.5` 仍存在；数据库渠道数保持 1。
- 回滚：备份 Compose 可渲染，旧双镜像和备份数据库可用，未因验收通过而执行回滚。

## 5. 已知边界

- 默认前端全库 `format:check` 仍包含 20 个与本次无关的既存格式告警；本次修改的 K12 文件已单独格式化并通过类型检查与生产构建。
- 真实外部激活需另行提供经过批准的邮箱、代理、Workspace 和第三方服务配置。
