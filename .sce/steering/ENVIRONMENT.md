# 项目环境配置

- **项目**: New API with K12 automation control plane
- **类型**: AI API gateway and internal automation worker
- **技术栈**: Go 1.26, Gin, GORM, React 19, TypeScript, Node.js, Playwright
- **环境**: Windows 11, PowerShell, Docker Compose
- **仓库**: https://github.com/heguangyong/new-api

**核心目录**:
- `.sce/specs/`
- `.sce/steering/`
- `.sce/tools/`

**发布规则**:
- 使用 GitHub Actions 构建 New API 镜像。
- 生产环境 `192.168.1.151` 只允许部署不可变镜像摘要。
- 发布前必须通过 Go 测试、两个前端构建、Worker 类型检查、Compose 配置检查和 Spec gate。
- K12 Worker 不得映射宿主机端口；内部令牌不得为空或进入前端。

**steering 治理**:
- 详细规范放项目文档，不要堆在 steering 本身
- 周期性运行 `sce spec gate run` 和 `sce status`
