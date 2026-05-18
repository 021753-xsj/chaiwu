# 财务模块实施计划

## 目标
基于设计文档 (docs/superpowers/specs/2026-05-18-finance-module-design.md) 实现企业级财务模块，包含 8 个阶段。

## 阶段总览

| 阶段 | 名称 | 文件数 | 依赖 | 状态 |
|------|------|--------|------|------|
| 1 | 财务核心基础设施 | 32 | 无 | completed |
| 2 | 报销模块 | 12 | 阶段1 | completed |
| 3 | 审批工作流 | 14 | 阶段1 | completed |
| 4 | 预算模块 | ~10 | 阶段1+3 | completed |
| 5 | 资金流水 | 12 | 阶段1 | completed |
| 6 | 发票模块 | ~10 | 阶段1+2 | completed |
| 7 | 对账模块 | ~10 | 阶段1+5 | completed |
| 8 | Outbox + 联调 | ~6 | 全部 | completed |

---

## 阶段1：财务核心基础设施

**目标**: 创建共享模块 (FinanceCore)、枚举、通用服务、审计日志中间件

### 文件清单

```
src/modules/finance/
├── finance-core/
│   ├── finance-core.module.ts
│   ├── finance-core.service.ts
│   ├── enums/
│   │   └── index.ts                         # 导出所有枚举（可选，Prisma生成已包含）
│   ├── interfaces/
│   │   ├── amount.interface.ts              # IAmount, IMultiCurrencyAmount
│   │   └── audit.interface.ts               # IAuditLog
│   └── constants/
│       ├── error-codes.constant.ts           # F1001-F1010 错误码
│       └── index.ts
│
├── currency/
│   ├── currency.module.ts
│   ├── currency.service.ts                  # CRUD + 汇率转换
│   ├── currency.controller.ts
│   └── dto/
│       ├── create-currency.dto.ts
│       ├── update-currency.dto.ts
│       └── query-currency.dto.ts
│
├── exchange-rate/
│   ├── exchange-rate.module.ts
│   ├── exchange-rate.service.ts             # 汇率管理 + 按日期查询
│   ├── exchange-rate.controller.ts
│   └── dto/
│       ├── create-exchange-rate.dto.ts
│       └── query-exchange-rate.dto.ts
│
├── cost-center/
│   ├── cost-center.module.ts
│   ├── cost-center.service.ts              # 树形CRUD
│   ├── cost-center.controller.ts
│   └── dto/
│       ├── create-cost-center.dto.ts
│       └── update-cost-center.dto.ts
│
├── expense-type/
│   ├── expense-type.module.ts
│   ├── expense-type.service.ts             # 费用类型字典
│   ├── expense-type.controller.ts
│   └── dto/
│       └── create-expense-type.dto.ts
│
└── audit/
    ├── audit.module.ts
    ├── audit.service.ts                    # 审计日志写入 + 查询
    ├── audit.controller.ts
    └── audit.middleware.ts                 # Prisma middleware 自动拦截
```

### 关键实现要点

1. **Prisma Middleware** (`audit.middleware.ts`)
   - 注册 `prisma.$use` 拦截所有 `update` / `delete` 操作
   - 自动计算 diff 生成 `changes` JSON
   - 需从 AsyncLocalStorage 获取当前用户上下文

2. **FinanceCoreModule**
   - 共享模块，被所有财务子模块引用
   - 导出 PrismaService（复用全局 PrismaModule）
   - 提供 AsyncLocalStorage 工具类获取当前用户

3. **AsyncLocalStorage 工具**
   - 在 AuthGuard 中注入用户信息到 ALS
   - AuditService 从 ALS 读取 operatorId
   - 使审计中间件无需显式传参

### 数据一致性
- 审计日志与业务操作在同一 Prisma 事务
- ALS 的 getStore() 检查确保审计上下文不为空

---

## 阶段2：报销模块

**目标**: 实现报销单 CRUD、状态流转、附件管理

### 文件清单

```
src/modules/finance/reimbursement/
├── reimbursement.module.ts
├── reimbursement.service.ts
├── reimbursement.controller.ts
└── dto/
    ├── create-reimbursement.dto.ts
    ├── update-reimbursement.dto.ts
    ├── query-reimbursement.dto.ts
    └── reimbursement-response.dto.ts
```

### 关键实现要点

1. **状态机** ReimbursementStatus 流转校验
   - DRAFT → PENDING_APPROVAL → APPROVED → PENDING_PAYMENT → PAID
   - 任何状态 → CANCELLED
   - APPROVED/REJECTED 双向

2. **自动编号** `request_no` 生成策略
   - 格式: `RB` + yyyyMMdd + 6位流水号 (RB20260518000001)
   - 使用数据库序列或 `increment` 保证唯一

3. **多币种计算**
   - 总和明细行 `localAmount` 得到报销单 `totalAmount`
   - 汇率引用 `ExchangeRate` 表的当日汇率

4. **事务边界**（单 Prisma 事务）
   - 创建报销单 + 明细行 + 附件记录
   - 提交审批 → 创建审批请求（调用阶段3 的 ApprovalService）

---

## 阶段3：审批工作流

**目标**: 可配置审批流程定义、审批引擎、待办/已办

### 文件清单

```
src/modules/finance/approval/
├── approval.module.ts
├── approval.service.ts                    # 引擎核心逻辑
├── approval.controller.ts
├── approval-workflow.service.ts           # 流程定义管理
├── dto/
│   ├── create-workflow.dto.ts
│   ├── create-workflow-node.dto.ts
│   ├── approve-action.dto.ts
│   └── query-request.dto.ts
└── engines/
    ├── workflow-engine.service.ts          # 节点遍历 + 条件评估
    └── node-resolver.service.ts            # 审批人解析器
```

### 关键实现要点

1. **WorkflowEngine** 核心逻辑
   - `evaluateConditions()`: 解析 CONDITION 节点的 config JSON
   - `resolveAssignees()`: 根据 assignee_type 解析实际审批人
   - `checkNodeCompletion()`: AND/OR 并发审批逻辑

2. **审批人解析器**
   - FIXED: 直接返回 assignee_ids
   - ROLE: 按角色编码查找用户
   - DEPARTMENT: 找部门负责人（parent 递归）
   - FORM: 从 form_data 中提取

3. **回调钩子**
   - 审批通过/驳回后触发回调：
     - `onApproved(sourceType, sourceId)` → 调用业务回调
     - `onRejected(sourceType, sourceId)` → 调用业务回调

### 数据一致性
- 审批请求状态更新与审批记录写入在同一事务
- 回调在事务提交后异步执行（通过 Outbox，但初期可在事务后同步调用）

---

## 阶段4：预算模块

**目标**: 预算编制、预算控制（FREEZE/CONSUME）、预算余额查询

### 文件清单

```
src/modules/finance/budget/
├── budget.module.ts
├── budget.service.ts
├── budget.controller.ts
├── budget-control.service.ts             # 预算检查 + 冻结/消耗引擎
└── dto/
    ├── create-budget.dto.ts
    ├── update-budget.dto.ts
    ├── query-budget.dto.ts
    └── budget-consumption.dto.ts
```

### 关键实现要点

1. **预算控制引擎** (`budget-control.service.ts`)
   ```typescript
   async freeze(budgetId, budgetItemId, amount, source): Promise<void>
   async consume(budgetId, budgetItemId, amount, source): Promise<void>
   async unfreeze(budgetId, budgetItemId, amount, source): Promise<void>
   async checkAvailable(budgetItemId): Promise<boolean>
   ```

2. **乐观锁预算检查**
   ```typescript
   const item = await tx.budgetItem.findUnique({ where: { id } });
   const newAvailable = item.budgetAmount - item.usedAmount - item.frozenAmount - amount;
   if (newAvailable < 0) throw new BadRequestException('预算不足', 'F1003');
   // 带 version 更新
   await tx.budgetItem.update({
     where: { id, version: item.version },
     data: { frozenAmount: item.frozenAmount + amount, availableAmount: newAvailable, version: { increment: 1 } },
   });
   ```

3. **集成审批回调**
   - 审批通过 → ApprovalService 回调 → BudgetControlService.freeze()
   - 驳回 → → BudgetControlService.unfreeze()
   - 付款完成 → BudgetControlService.consume()

---

## 阶段5：资金流水

**目标**: 付款单、收款单、资金流水记录、银行账户余额管理

### 文件清单

```
src/modules/finance/cash-flow/
├── cash-flow.module.ts
├── payment.service.ts                     # 付款单管理
├── payment.controller.ts
├── receipt.service.ts                     # 收款单管理
├── receipt.controller.ts
├── cash-flow.service.ts                   # 资金流水记录
├── cash-flow.controller.ts
├── bank-account.service.ts                # 银行账户CRUD
└── dto/
    ├── create-payment.dto.ts
    ├── query-payment.dto.ts
    ├── create-receipt.dto.ts
    └── query-cash-flow.dto.ts
```

### 关键实现要点

1. **付款执行流程**（事务内）
   ```typescript
   async executePayment(paymentId: string) {
     return this.prisma.$transaction(async (tx) => {
       // 1. 读取付款单 + 银行账户（带锁）
       const payment = await tx.payment.update({
         where: { id: paymentId, status: 'PENDING' },
         data: { status: 'PROCESSING' },
       });
       const account = await tx.bankAccount.findUnique({ where: { id: payment.bankAccountId } });
       
       // 2. 余额检查
       if (account.balance < payment.amount) throw new BadRequestException('余额不足');
       
       // 3. 记录流水
       await tx.cashFlowRecord.create({
         data: {
           bankAccountId: account.id,
           transactionType: 'EXPENSE',
           amount: payment.amount,
           balanceBefore: account.balance,
           balanceAfter: account.balance - payment.amount,
           sourceType: 'PAYMENT',
           sourceId: payment.id,
         },
       });
       
       // 4. 更新账户余额
       await tx.bankAccount.update({
         where: { id: account.id },
         data: { balance: account.balance - payment.amount },
       });
       
       // 5. 更新付款状态
       await tx.payment.update({
         where: { id: paymentId },
         data: { status: 'PAID', paidAt: new Date() },
       });
     });
   }
   ```

2. **余额一致性**
   - 余额 = SUM(收入流水) - SUM(支出流水)，不从余额字段读取
   - 余额字段作为冗余加速查询，定期校验

---

## 阶段6：发票模块

**目标**: 发票录入、查验状态管理、核销处理

### 文件清单

```
src/modules/finance/invoice/
├── invoice.module.ts
├── invoice.service.ts                     # 发票CRUD + 查验
├── invoice.controller.ts
├── invoice-verify.service.ts             # 税务查验对接
├── invoice-write-off.service.ts          # 核销处理
└── dto/
    ├── create-invoice.dto.ts
    ├── update-invoice.dto.ts
    ├── query-invoice.dto.ts
    └── write-off-invoice.dto.ts
```

### 关键实现要点

1. **防重复录入**
   - 通过 `invoice_no` + `invoice_code` 联合唯一检查
   - 创建前先查询是否已存在

2. **查验接口抽象**
   ```typescript
   interface InvoiceVerifier {
     verify(invoice: Invoice): Promise<VerifyResult>;
   }
   ```
   - 具体实现可对接不同税务平台
   - 查验结果缓存到 `verify_result` 字段

3. **核销逻辑**
   - 核销金额不可超过发票剩余金额
   - 记录每笔核销到 `InvoiceWriteOff`

---

## 阶段7：对账模块

**目标**: 银行流水导入、自动匹配、差异处理

### 文件清单

```
src/modules/finance/reconciliation/
├── reconciliation.module.ts
├── reconciliation.service.ts              # 匹配引擎 + 报告
├── reconciliation.controller.ts
├── bank-statement.service.ts              # 导入解析
├── matching-engine.service.ts             # 自动/手动匹配算法
└── dto/
    ├── import-statement.dto.ts
    ├── manual-match.dto.ts
    └── adjustment.dto.ts
```

### 关键实现要点

1. **匹配算法**
   ```typescript
   // 精确匹配: 金额 + 交易流水号 完全一致
   // 模糊匹配: 金额一致但流水号不同（时间窗口±3天）
   // 无匹配: 标记 UNMATCHED 待人工处理
   ```

2. **导入解析器**
   - 支持 CSV / Excel / 银行接口
   - 工厂模式：`BankStatementParserFactory` 根据银行类型返回对应解析器
   - 解析后批量插入 BankStatement

---

## 阶段8：事务性 Outbox + 系统联调

**目标**: 实现 Outbox 模式保障跨模块最终一致性，编写集成测试

### 文件清单

```
src/modules/finance/outbox/
├── outbox.module.ts
├── outbox.service.ts                      # 写入 + 轮询发送 + 重试
└── outbox.relay.ts                        # 后台任务轮询

src/modules/finance/seed/
└── finance-seed.service.ts                # 初始化基础数据

test/
└── finance/
    ├── reimbursement.spec.ts
    ├── budget-control.spec.ts
    └── approval-engine.spec.ts
```

### 关键实现要点

1. **OutboxRelay**
   - 基于 `@Cron` 或 `setInterval` 轮询 `fin_outbox_message`
   - 拉取 PENDING 消息，按聚合类型分发到对应 handler
   - 失败重试（最多3次），超过标记 FAILED
   - 幂等性保证：handler 需实现 idempotency key 检查

2. **AppModule 注册**
   ```typescript
   // app.module.ts 添加 FinanceModule（汇总所有子模块）
   ```

3. **集成测试**
   - 测试报销 → 审批 → 预算冻结 → 付款 → 预算消耗 全链路
   - 测试乐观锁冲突场景
   - 测试多币种计算准确性

---

## 依赖图

```
阶段1 (Core) ───→ 阶段2 (报销) ───→ 阶段6 (发票)
     │                  │
     │                  └──────────┐
     │                              ▼
     ├──→ 阶段3 (审批) ───→ 阶段4 (预算)
     │
     └──→ 阶段5 (资金流水) ───→ 阶段7 (对账)
     
阶段8 (Outbox + 联调) ←─── 全部
```

## 全局约束

1. 所有金额字段使用 Prisma `Decimal` 类型
2. 所有关键业务表带 `version` 乐观锁
3. 审计日志与业务操作在同一事务
4. 遵循现有代码风格：module / service / controller / dto 模式
5. API 统一前缀 `/api/finance/`
6. 复用现有 JWT Auth Guard / Permission Guard
