# 财务模块 — 研究发现

## 项目现状

- **技术栈**: NestJS 11 + Prisma 6 + PostgreSQL + JWT Auth
- **现有模块**: User / Role / Department / Menu / Permission / Auth / Travel
- **架构风格**: 每个模块独立 NestJS Module，含 controller/service/dto/
- **Prisma**: 全局 PrismaModule，PrismaService 全局单例
- **公共组件**: JwtAuthGuard / RolesGuard / PermissionGuard / TransformInterceptor / HttpExceptionFilter
- **枚举**: Prisma 枚举定义在 schema.prisma 中，自动生成 TypeScript 枚举

## 代码模式参考（来自 Travel 模块）

1. Service 构造函数注入 PrismaService
2. 软删除使用 `deletedAt` 字段，查询时 `where: { deletedAt: null }`
3. 分页：`findMany({ skip, take })` + `count()`
4. 状态机：用 Record 映射合法状态流转
5. 业务异常：NotFoundException / BadRequestException / ForbiddenException

## 设计决策

1. **多币种**: 三字段存储 (original_amount + exchange_rate + local_amount)，保证可审计追溯
2. **预算控制**: 审批通过时 FREEZE（非提交时），防止草稿占用预算
3. **审批引擎**: 树形节点结构，支持 CONDITION 分支 + AND/OR 会签
4. **余额一致性**: CashFlowRecord 记录的 balance_before/after 可重建账户余额
5. **Outbox**: 只在跨模块场景使用（如付款 → 预算消耗），单模块内用 Prisma 事务

## 潜在风险

1. 审批流程的 CONDITION 节点 JSON 配置复杂度较高，需在前端配合可视化配置
2. 银行对账的导入解析器需对接具体银行格式，初期可先实现 CSV 导入
3. 乐观锁冲突在高并发预算操作时可能出现，需做好重试机制
4. 审计日志表增长快，需提前规划分区策略

## 外部依赖

- 税务发票查验：需对接国家税务总局或第三方查验平台（阶段6）
- 银行流水对账：需对接各银行 API 或 CSV 格式（阶段7）
- 汇率数据源：可选对接央行外汇牌价 API（阶段1）
