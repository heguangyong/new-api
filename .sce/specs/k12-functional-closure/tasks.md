# K12 核心功能闭环 - 实现任务

## 阶段一：审计与 Spec

### 任务 1.1：建立闭环缺口矩阵
**Validates: Requirements 1, 5**
- [x] 1.1.1 对照原 K12、现有 Worker、New API 控制面和生产运行状态。
- [x] 1.1.2 区分代码闭环、运维闭环和真实外部激活。
- [x] 1.1.3 识别隐式 Workspace、通用密码和 Sub2API 默认开启风险。

### 任务 1.2：创建功能闭环 Spec
**Validates: Requirements 3.1-3.5**
- [x] 1.2.1 创建 requirements、design、tasks 和缺口报告。
- [x] 1.2.2 完成实现后更新验证报告。

## 阶段二：Readiness 与安全默认值

### 任务 2.1：实现 Worker Readiness
**Validates: Requirements 3.1, 3.2**
- [x] 2.1.1 实现稳定的 Readiness 检查结构。
- [x] 2.1.2 添加 `/api/readiness`。
- [x] 2.1.3 将配置阻断接入任务启动门禁。
- [x] 2.1.4 移除新安装隐式 Workspace、通用密码和 Sub2API 默认开启。

### 任务 2.2：接入 New API 和页面
**Validates: Requirements 3.1, 3.5**
- [x] 2.2.1 添加只读 RBAC 路由。
- [x] 2.2.2 默认前端显示 Readiness。
- [x] 2.2.3 经典前端显示 Readiness。

## 阶段三：自动化闭环测试

### 任务 3.1：Worker 数据生命周期测试
**Validates: Requirements 3.3**
- [x] 3.1.1 支持测试路径隔离和状态初始化。
- [x] 3.1.2 覆盖邮箱导入、脱敏、摘要和策略阻断。
- [x] 3.1.3 覆盖导出、导入前备份和恢复。
- [x] 3.1.4 覆盖 queued/running 重启恢复。

### 任务 3.2：凭据交接测试
**Validates: Requirements 3.4**
- [x] 3.2.1 覆盖 Root 首次创建渠道。
- [x] 3.2.2 覆盖同账号凭据幂等更新。
- [x] 3.2.3 覆盖无权限拒绝和浏览器令牌脱敏。

## 阶段四：验证与发布

### 任务 4.1：本机与 CI 验证
**Validates: Requirements 4**
- [x] 4.1.1 Worker TypeScript 和测试通过。
- [x] 4.1.2 K12 Go 聚焦测试通过。
- [x] 4.1.3 两套前端类型检查和构建通过。
- [x] 4.1.4 更新验证报告并推送 GitHub。

### 任务 4.2：151 只读发布验证
**Validates: Requirements 3.1-3.5, 4, 5**
- [x] 4.2.1 记录镜像 digest 并备份当前运行时。
- [x] 4.2.2 部署固定摘要且保持自动化关闭。
- [x] 4.2.3 验证生产 Readiness、内部网络、原模型服务和回滚点。
