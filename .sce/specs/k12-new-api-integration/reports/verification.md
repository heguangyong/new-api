# K12 与 New API 整合验证报告

**日期**: 2026-07-13
**分支**: `feat/k12-control-plane`
**基线**: `ea6a625`
**生产状态**: `192.168.1.151` 未改动

## 1. 范围与代码量

迁移采用“New API 单一控制面 + 内部 K12 Worker”，不部署 K12 独立页面。

按实现源码统计，排除 `node_modules`、构建产物、锁文件和测试数据：

| 范围 | 行数 |
| --- | ---: |
| K12 Worker TypeScript/JavaScript | 26,600 |
| New API Go 控制面 | 278 |
| 默认与经典 K12 页面 | 2,279 |
| **合计** | **29,157** |

结果低于 50,000 行执行门槛。

## 2. 自动验证

| 检查 | 结果 |
| --- | --- |
| Worker TypeScript `tsc --noEmit` | 通过 |
| Worker 安全回归测试 | 6/6 通过 |
| Worker `npm audit --omit=dev` | 0 个漏洞 |
| 默认主题 TypeScript | 通过 |
| 默认主题生产构建 | 通过 |
| 经典主题生产构建 | 通过 |
| Go `middleware/controller/router/service/authz` 聚焦测试 | 通过 |
| Compose 结构化 YAML 解析 | 两份文件通过 |
| Compose K12 profile、`expose: 8796`、无 `ports` | 通过 |
| `git diff --check` | 通过 |

全量 `go test ./...` 中，K12 相关包均通过；`service/channel_affinity_usage_cache` 的两个既有测试在全包顺序下受共享状态影响失败，单独执行均通过。该基线问题与 K12 改动无代码路径交集。

## 3. 本地链路

- Worker: `127.0.0.1:8796`，`/healthz` 返回 200。
- New API: `127.0.0.1:33081`，使用独立 SQLite 测试库。
- New API `/api/k12/summary`、`tasks`、`emails`、`sub2api/refill/status` 经内部令牌代理到 Worker，均返回 200。
- 自动化与 Sentinel 双开关保持关闭；页面显示只读，危险任务入口被禁用。
- 浏览器未接触 `K12_INTERNAL_TOKEN`，完整任务 access token 不进入任务列表。

## 4. 页面验收

- 默认主题 `/k12-automation` 在 390 x 844 视口下标题完整可见。
- 移动端 `innerWidth=390`、`scrollWidth=390`，无横向溢出。
- 备份和恢复在移动端收为带可访问名称的图标按钮。
- 经典主题 `/console/k12-automation` 页面可用。
- 经典主题移动侧栏包含 `K12 Automation -> /console/k12-automation`，不受旧模块配置误过滤。
- 验收结束后主题恢复为 `default`，浏览器视口恢复默认尺寸。

## 5. 发布边界

本机没有 Docker CLI，因此未在本机执行 Worker 镜像构建；Dockerfile、两份 Compose 已通过源码和结构化配置验证。镜像构建、健康检查、备份和回滚演练必须在 canary 环境完成后才能发布到 151。

当前结论：代码整合与本地控制面验证完成，可以提交分支；生产发布尚未授权，不能直接切换 151。

## 6. SCE Gate 状态

执行 `sce spec gate run --spec k12-new-api-integration --json` 后，SCE 返回 `No active scene session found`。随后分别尝试：

1. `sce studio plan` 显式绑定 `scene.k12-new-api-integration`、Spec 和协作通道。
2. `sce session start` 显式创建同一 scene/spec 的 Codex session。

两条命令都持续高 CPU 运行超过两分钟，未输出结果、未生成 scene/session 状态，已终止对应进程。Spec 的 requirements、design、tasks、runbook 和本报告均已保留；最终 gate 不标记为通过。此问题属于本机 SCE 运行时阻塞，不能用跳过参数替代。

`sce doctor --docs` 的 Spec 内违规已修复：部署手册移动到 `docs/runbook.md`。剩余 8 个根目录 Markdown 告警来自上游仓库既有的代理说明、多语言 README 和第三方许可证，不在本次整合中搬动或删除。
