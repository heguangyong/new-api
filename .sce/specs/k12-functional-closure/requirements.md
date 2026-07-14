# K12 核心功能闭环

## 1. 概述

在已上线的“New API 单一控制面 + 内部 K12 Worker”基础上，补齐配置就绪度、任务启动前置校验、数据生命周期测试、重启恢复测试和凭据导入渠道测试，使核心链路具备可诊断、可阻断、可恢复和可重复验证的闭环。

## 2. 用户故事

- 作为管理员，我希望在执行前看到明确的就绪检查和阻断原因，而不是启动后才从日志判断失败。
- 作为运维人员，我希望邮箱、配置、任务和备份恢复能由自动测试验证，避免只验证健康接口。
- 作为渠道管理员，我希望成功任务的凭据能幂等导入 New API 渠道池，并有自动化测试证明。
- 作为安全负责人，我希望生产默认配置不包含隐式 Workspace、通用密码或外部 Sub2API 依赖。

## 3. 功能需求

### 3.1 统一 Readiness 合同

**描述**: Worker SHALL 提供只读就绪度响应，并由 New API 白名单路由暴露给管理员。

**验收标准**:
- WHEN 管理员请求 `/api/k12/readiness` THEN 系统返回配置检查、部署开关、阻断项和警告项。
- WHEN Readiness 返回配置详情 THEN 密码、令牌、邮箱刷新令牌和供应商 API Key 不得出现在响应中。
- WHEN 自动化部署开关关闭 THEN Readiness 明确返回 `executionEnabled=false`，但仍允许管理员修复配置。
- WHEN 配置未就绪但部署开关已打开 THEN 新建、重试和补号操作返回 409 及相同阻断项。

### 3.2 显式安全默认值

**描述**: 新安装 SHALL 不携带可误用的 Workspace、通用账号密码或 Sub2API 默认执行策略。

**验收标准**:
- WHEN Worker 首次生成配置 THEN `workspaceIds` 为空、`defaultPassword` 为空、`runSub2Api=false`。
- WHEN 旧配置仍使用历史内置 Workspace 或通用密码 THEN Readiness 将其标记为阻断项。
- WHEN 用户明确配置有效 Workspace 和非通用密码 THEN 对应检查通过。

### 3.3 数据生命周期闭环

**描述**: 邮箱资源、任务状态和备份恢复 SHALL 在隔离临时目录中完成自动化验证。

**验收标准**:
- WHEN 手动邮箱被导入 THEN 邮箱列表只返回脱敏字段且摘要数量更新。
- WHEN 完整数据被导出、清空并恢复 THEN 配置和邮箱数量一致，导入前备份存在。
- WHEN Worker 重启时存在 queued/running 任务 THEN queued 任务保留，running 任务标记失败。
- WHEN 自动化开关关闭 THEN 数据管理可用而任务创建仍返回 403。

### 3.4 凭据交接闭环

**描述**: K12 成功任务产生的凭据 SHALL 通过 New API 渠道导入服务幂等落库。

**验收标准**:
- WHEN Root 导入合法任务凭据 THEN 创建带 `k12` 标签的 Codex 渠道和能力记录。
- WHEN 同一账号再次导入新凭据 THEN 更新原渠道而不是创建重复渠道。
- WHEN 非 Root 或缺少渠道敏感写权限 THEN 导入被拒绝。
- WHEN 浏览器读取任务列表 THEN 原始 access token 不得出现。

### 3.5 管理页面闭环

**描述**: 默认和经典前端 SHALL 显示相同的 Readiness 结论。

**验收标准**:
- WHEN 存在阻断项 THEN 概览显示阻断数量和每项状态，执行按钮保持禁用。
- WHEN 配置已就绪但部署开关关闭 THEN 页面区分“配置就绪”和“执行未启用”。
- WHEN Readiness 请求失败 THEN 页面显示错误状态且不得误报可执行。

## 4. 非功能需求

- Readiness 只检查本地配置和状态，不自动调用付费短信、邮箱、OpenAI 或 Workspace 接口。
- 功能测试使用临时数据目录，不读写开发者或生产运行数据。
- 自动化测试不得创建真实账号、消费短信余额或提交真实 Workspace 请求。
- 新路由继续使用 K12 Read 权限；任务启动继续使用 K12 Operate 权限和 Worker 双开关。
- 生产镜像必须由 GitHub Actions 从同一源码提交构建并以 digest 部署。

## 5. 约束条件

- 真实外部注册成功依赖邮箱来源、代理、Workspace 授权和第三方接口稳定性，不以模拟测试替代真实验收。
- 本 Spec 不自动启用生产 `K12_AUTOMATION_ENABLED` 或 `K12_SENTINEL_ENABLED`。
- 历史数据迁移不得静默删除用户已保存的配置，只通过 Readiness 标记风险值。
