# 企业级财务模块设计文档

> 日期: 2026-05-18
> 版本: 1.0
> 状态: 已定稿

## 概览

为现有 NestJS ERP 系统扩展企业级财务模块，基于 PostgreSQL + Prisma 技术栈。

### 模块清单

| 模块 | 领域 | 核心职责 |
|------|------|----------|
| Core | 财务基础 | 币种、汇率、成本中心、科目、银行账户 |
| Reimbursement | 报销 | 报销单录入、审批流转、付款 |
| Invoice | 发票 | 发票录入、查验、核销 |
| Budget | 预算 | 预算编制、控制、消耗追踪 |
| Approval | 审批工作流 | 可配置审批流程、待办、抄送 |
| CashFlow | 资金流水 | 付款、收款、银行账户余额管理 |
| Reconciliation | 对账 | 银行流水导入、自动/手动匹配、差异处理 |
| Audit | 审计日志 | 统一变更追踪、数据分区 |

### 架构策略

- **模块化**: 每个子域独立 NestJS Module，共享 FinanceCoreModule
- **金额精度**: 全系统统一 Decimal(18,2)，外币场景三字段存储（原币+汇率+本币）
- **事务**: 单模块用 Prisma 交互式事务，跨模块用事务性 Outbox
- **并发控制**: 关键金额字段带 version 乐观锁
- **审计**: Prisma Middleware + 显式事件，与业务在同一个事务中写入

---

## 数据库设计

### 1. 核心共享模型

#### fin_currency - 币种
| 字段 | 类型 | 说明 |
|------|------|------|
| id | String @id | CUID |
| code | String @unique | CNY, USD, EUR |
| name | String | 人民币, 美元 |
| symbol | String | ¥, $ |
| decimal_places | Int | 2 |
| is_active | Boolean | |
| sort | Int | |

#### fin_exchange_rate - 汇率
| 字段 | 类型 | 说明 |
|------|------|------|
| from_currency | String | 本币（通常CNY） |
| to_currency | String | 目标币种 |
| rate | Decimal(18,8) | 汇率值 |
| effective_date | DateTime | 生效日期 |
| source | String | 央行/手动 |

#### fin_cost_center - 成本中心
| 字段 | 类型 | 说明 |
|------|------|------|
| code | String @unique | 编码 |
| name | String | 名称 |
| parent_id | String? | 树形结构 |
| department_id | String | 所属部门 |
| manager_id | String | 负责人 |

#### fin_bank_account - 银行账户
| 字段 | 类型 | 说明 |
|------|------|------|
| account_name | String | 账户名称 |
| account_no | String @unique | 账号 |
| bank_name | String | 开户行 |
| currency_code | String | 币种 |
| balance | Decimal(18,2) | 余额 |

#### fin_account_subject - 会计科目
| 字段 | 类型 | 说明 |
|------|------|------|
| code | String @unique | 四级编码 |
| name | String | 科目名称 |
| type | String | asset/liability/equity/income/expense |
| parent_id | String? | 树形 |
| level | Int | 层级 |
| is_leaf | Boolean | |

---

### 2. 报销模块

#### fin_reimbursement - 报销单主表
| 字段 | 类型 | 说明 |
|------|------|------|
| id | String @id | CUID |
| request_no | String @unique | 单号 RB202605180001 |
| applicant_id | String → User | 申请人 |
| department_id | String → Department | 所属部门 |
| cost_center_id | String? → CostCenter | 成本中心 |
| project_id | String? | 关联项目 |
| title | String | 报销事由 |
| description | String? | 说明 |
| total_amount | Decimal(18,2) | 总金额 |
| currency_code | String @default("CNY") | 报销币种 |
| status | ReimbursementStatus | DRAFT/PENDING_APPROVAL/APPROVED/REJECTED/PENDING_PAYMENT/PAID/CANCELLED |
| urgent | Boolean @default(false) | 加急 |
| paid_at | DateTime? | 付款日期 |
| paid_amount | Decimal(18,2)? | 实际付款金额 |
| budget_frozen | Boolean @default(false) | 预算是否已冻结 |
| version | Int @default(0) | 乐观锁 |
| created_by | String | 创建人 |
| created_at, updated_at, deleted_at | | |

#### fin_reimbursement_item - 报销明细
| 字段 | 类型 | 说明 |
|------|------|------|
| reimbursement_id | String → Reimbursement | |
| expense_type | String → ExpenseType | 费用类型 |
| original_amount | Decimal(18,2) | 原币金额 |
| original_currency | String | 原币币种 |
| exchange_rate | Decimal(18,8) | 汇率 |
| local_amount | Decimal(18,2) | 本币金额 |
| receipt_date | DateTime | 发生日期 |
| description | String? | |
| invoice_id | String? → Invoice | |
| project_id | String? | |
| quantity | Decimal(18,4)? | |
| unit_price | Decimal(18,4)? | |
| billable | Boolean @default(true) | 是否计入预算 |

#### fin_reimbursement_attachment
| 字段 | 说明 |
|------|------|
| reimbursement_id | |
| file_name, file_url, file_size, file_type | 文件信息 |

#### fin_expense_type - 费用类型字典
| 字段 | 说明 |
|------|------|
| code | 编码 |
| name | 名称 |
| parent_id | 树形分类 |
| has_invoice | 是否需要发票 |
| budget_category | 预算归类 |
| status | 状态 |

---

### 3. 发票模块

#### fin_invoice - 发票主表
| 字段 | 类型 | 说明 |
|------|------|------|
| invoice_no | String | 发票号码 |
| invoice_code | String? | 发票代码 |
| invoice_type | InvoiceType | VAT_SPECIAL/VAT_GENERAL/VAT_ELECTRONIC... |
| issuer_name | String | 开票方 |
| issuer_tax_id | String? | 开票方税号 |
| buyer_name | String | 受票方 |
| buyer_tax_id | String? | 受票方税号 |
| issue_date | DateTime | 开票日期 |
| amount | Decimal(18,2) | 不含税金额 |
| tax_amount | Decimal(18,2) | 税额 |
| total_amount | Decimal(18,2) | 价税合计 |
| tax_rate | Decimal(5,4) | 税率 |
| currency_code | String @default("CNY") | |
| status | InvoiceStatus | NORMAL/VOID/REVERSED |
| verify_status | VerifyStatus | UNVERIFIED/VERIFIED/INCONSISTENT |
| image_url | String? | 影像 |
| @@unique([invoice_no, invoice_code]) | | |

#### fin_invoice_item - 发票明细
| invoice_id | |
| item_name, specification, unit, quantity, unit_price, amount, tax_rate, tax_amount | |

#### fin_invoice_reimbursement_link - 发票报销关联
| invoice_id, reimbursement_id, allocated_amount | 分摊金额 |

#### fin_invoice_write_off - 发票核销
| invoice_id, write_off_type(DEDUCTION/REIMBURSEMENT/TRANSFER), write_off_amount, source_type, source_id | |

---

### 4. 预算模块

#### fin_budget - 预算主表
| 字段 | 说明 |
|------|------|
| fiscal_year | 财年 2026 |
| budget_no @unique | 预算单号 B202605001 |
| department_id | 部门 |
| project_id? | 项目 |
| cost_center_id? | 成本中心 |
| total_amount Decimal(18,2) | 预算总额 |
| currency_code | |
| status | DRAFT/SUBMITTED/APPROVED/REJECTED/FROZEN/CLOSED |
| version | 乐观锁 |

#### fin_budget_item - 预算明细
| 字段 | 说明 |
|------|------|
| budget_id → Budget | |
| expense_type | 费用类型 |
| budget_amount Decimal(18,2) | 预算金额 |
| used_amount Decimal(18,2) | 已使用 |
| frozen_amount Decimal(18,2) | 已冻结 |
| available_amount Decimal(18,2) | 可用金额 |

#### fin_budget_consumption - 预算消耗日志
| 字段 | 说明 |
|------|------|
| budget_id, budget_item_id | |
| source_type | REIMBURSEMENT/PAYMENT/ADVANCE |
| source_id, source_no | 来源单号 |
| action | FREEZE/UNFREEZE/CONSUME/RETURN/ADJUST |
| amount | 操作金额 |
| balance_before, balance_after | 操作前后余额 |

---

### 5. 审批工作流模块

#### fin_approval_workflow - 流程定义
| 字段 | 说明 |
|------|------|
| name | 流程名称 |
| code @unique | 编码 |
| trigger_type | REIMBURSEMENT/INVOICE_VERIFY/BUDGET_APPLY/PAYMENT |
| trigger_condition Json? | 触发条件 |
| is_active | 是否启用 |
| version | 乐观锁 |

#### fin_approval_workflow_node - 流程节点
| 字段 | 说明 |
|------|------|
| workflow_id | |
| parent_node_id? | 父节点（分支） |
| node_type | APPROVER/CC/CONDITION |
| node_name | 节点名称 |
| sort_order | 排序 |
| config Json | 详细配置 |
| - APPROVER: {type: OR|AND, assignee_type: FIXED|ROLE|DEPARTMENT, assignee_ids, timeout_hours} |
| - CONDITION: {conditions: [{field, operator, value}], true_branch, false_branch} |

#### fin_approval_request - 审批请求
| 字段 | 说明 |
|------|------|
| workflow_id | |
| source_type, source_id, source_no | 来源单据 |
| title | 审批标题 |
| applicant_id, department_id | |
| total_amount Decimal(18,2) | 审批金额 |
| status | PENDING/APPROVED/REJECTED/WITHDRAWN |
| current_node_id? | 当前节点 |
| form_data Json? | 表单快照 |

#### fin_approval_record - 审批记录
| request_id, node_id, approver_id, action(APPROVE/REJECT/DELEGATE/ADD_SIGN), comment, delegate_from_id |

---

### 6. 资金流水模块

#### fin_payment - 付款单
| 字段 | 说明 |
|------|------|
| payment_no @unique | 单号 PAY202605180001 |
| source_type, source_id | 来源 |
| payee_name, payee_account_no, payee_bank | 收款方 |
| amount Decimal(18,2) | 金额 |
| currency_code, exchange_rate, local_amount | 币种 |
| bank_account_id | 付款账户 |
| payment_method | ONLINE_BANK/CHEQUE/CASH/ALIPAY/WECHAT |
| status | PENDING/PROCESSING/PAID/FAILED/CANCELLED |
| transaction_no? | 银行流水号 |
| version | 乐观锁 |

#### fin_cash_flow_record - 资金流水
| 字段 | 说明 |
|------|------|
| bank_account_id | 银行账户 |
| transaction_type | INCOME/EXPENSE |
| amount Decimal(18,2) | |
| balance_before, balance_after Decimal(18,2) | 变动前后余额 |
| transaction_date | |
| source_type, source_id | 来源 |
| bank_no? | 银行流水号 |
| matched_status | UNMATCHED/MATCHED/PARTIAL_MATCH |

#### fin_receipt - 收款单
| receipt_no, source_type, payer_name, amount, bank_account_id, status, received_at, transaction_no |

---

### 7. 对账模块

#### fin_bank_statement_import - 导入批次
| bank_account_id, file_name, import_batch_no, total_count, matched_count, unmatched_count, status(IMPORTING/COMPLETED/FAILED) |

#### fin_bank_statement - 银行流水
| import_batch_id, bank_account_id, transaction_date, value_date, amount, balance, description, counterparty_name, counterparty_account, reference_no, raw_data(Json), matched_status |

#### fin_reconciliation_rule - 匹配规则
| name, rule_type(AMOUNT_MATCH/REFERENCE_MATCH/TWO_WAY/THREE_WAY), source_type, config(Json), is_active |

#### fin_reconciliation_match - 匹配结果
| rule_id, match_type(AUTO/MANUAL), source_type, source_id, bank_statement_id, match_status(FULL_MATCH/PARTIAL_MATCH/MISMATCH), amount_difference, matched_by |

#### fin_reconciliation_adjustment - 差异处理
| match_id, adjustment_type(TIMING_DIFF/AMOUNT_DIFF/MISSING_RECORD/DUPLICATE/OTHER), description, amount, resolution(PENDING/RESOLVED/IGNORED) |

---

### 8. 审计日志模块

#### fin_audit_log - 统一审计日志
| 字段 | 说明 |
|------|------|
| audit_no @unique | 编号 |
| action | CREATE/UPDATE/DELETE/APPROVE/REJECT/PAY/FREEZE |
| entity_type | REIMBURSEMENT/PAYMENT/BUDGET/INVOICE |
| entity_id, entity_no? | |
| operator_id, operator_name?, department_id? | 操作人 |
| changes Json? | 变更diff |
| snapshot_before Json?, snapshot_after Json? | 全字段快照 |
| source_ip?, user_agent?, trace_id? | 请求上下文 |
| 索引: [entity_type, entity_id], [operator_id], [action, created_at], [created_at] | |

---

### 9. 事务性 Outbox

#### fin_outbox_message
| 字段 | 说明 |
|------|------|
| aggregate_type, aggregate_id | 聚合标识 |
| event_type | 事件类型 |
| payload Json | 消息体 |
| status | PENDING/SENT/FAILED |
| retry_count, max_retries | 重试 |
| created_at, processed_at | |

---

## 金额字段规范

| 精度级别 | 类型 | 适用场景 |
|----------|------|----------|
| Decimal(18,2) | 标准金额 | 报销/发票/预算/付款/流水 |
| Decimal(5,4) | 税率 | 税率的百分数（0.1300=13%） |
| Decimal(18,8) | 汇率 | 外汇汇率 |
| Decimal(18,4) | 单价/数量 | 明细行单价和数量 |

### 本币金额计算规则

```
本币金额 = 原币金额 × 汇率
```

- 使用 Prisma 的 Decimal 类型（非浮点数）
- 所有计算在数据库层或 Prisma 事务内完成
- 前端传输使用 string 类型防止精度丢失

---

## 事务设计

### 单模块事务
Prisma 交互式事务保证同一模块内多表操作的原子性。

### 跨模块事务
Outbox 模式：业务操作与 outbox 消息在同一事务写入，异步 relay 消费。

### 并发控制
- 所有涉及金额的表带 version 乐观锁
- 更新条件包含 WHERE version = :expected
- 冲突时 Prisma 抛出 P2025 错误，上层 retry

---

## 预算控制流程

```
报销提交 → 预算检查（不阻塞）
审批通过 → FREEZE 预算（available -= amount）
付款完成 → CONSUME 预算（used += amount, frozen -= amount）
驳回/撤销 → UNFREEZE 预算（available += amount）
红冲/退款 → RETURN 预算
```

---

## 审批引擎流程

```
触发 → 匹配 Workflow → 创建 ApprovalRequest
  → 遍历节点树
    → CONDITION: 评估分支条件
    → APPROVER:  等待审批人操作
      → 通过: 检查 AND/OR → 下一节点
      → 驳回: 终止，状态 REJECTED
    → CC: 不阻塞
  → 全通过: 状态 APPROVED → 回调业务逻辑
```

---

## 对账匹配流程

```
导入银行流水 → 自动匹配(按规则)
  ├── 全额匹配 → MATCHED
  ├── 部分匹配 → PARTIAL_MATCH → 人工确认
  └── 未匹配   → UNMATCHED → 人工处理
```

---

## API 路由

详见 API 设计章节，使用统一前缀 `/api/finance/`。

---

## 错误码

| 编码 | 说明 |
|------|------|
| F1001 | 报销单不存在 |
| F1002 | 报销单状态不允许此操作 |
| F1003 | 预算不足 |
| F1004 | 发票已核销 |
| F1005 | 发票查验不一致 |
| F1006 | 审批流程不存在 |
| F1007 | 无权审批 |
| F1008 | 银行账户余额不足 |
| F1009 | 金额精度超限 |
| F1010 | 乐观锁冲突（并发操作） |
