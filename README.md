# 企业财务与差旅管理系统

基于 **NestJS 11** + **Prisma 6** + **PostgreSQL** 构建的企业资源计划（ERP）系统，专注于**财务管理**与**差旅费用管理**。

> 系统包含 13 个财务子模块、完整的 RBAC 权限体系、可配置审批工作流引擎、多币种支持与事务性 Outbox 最终一致性保障。

---

## 目录

- [系统架构](#系统架构)
- [功能模块](#功能模块)
- [核心业务流程](#核心业务流程)
- [快速开始](#快速开始)
- [环境变量](#环境变量)
- [项目结构](#项目结构)
- [数据库模型](#数据库模型)
- [API 文档](#api-文档)
- [测试](#测试)
- [开发规范](#开发规范)
- [Docker 部署](#docker-部署)
- [故障排查](#故障排查)

---

## 系统架构

### 分层架构

```mermaid
graph TB
    subgraph 客户端
        WEB[React SPA<br/>Ant Design 6]
    end

    subgraph 网关层
        JWT[JwtAuthGuard]
        ROL[RolesGuard]
        PER[PermissionGuard]
        ACI[AuditContextInterceptor]
        TF[TransformInterceptor]
        EXC[HttpExceptionFilter]
    end

    subgraph 业务层
        AUTH[Auth Module]
        USER[Users Module]
        DEPT[Departments Module]
        TRAVEL[Travel Module]
        FINANCE[Finance Module]
    end

    subgraph 数据访问
        PRISMA[Prisma ORM]
    end

    subgraph 存储
        PG[(PostgreSQL)]
    end

    WEB --> JWT --> ROL --> PER --> ACI --> TF
    ACI --> AUTH & USER & DEPT & TRAVEL & FINANCE
    TF --> EXC
    AUTH --> PRISMA
    FINANCE --> PRISMA
    PRISMA --> PG
```

### 模块依赖关系

```mermaid
graph LR
    subgraph 基础模块
        AUTH[Auth]
        USER[Users]
        ROLE[Roles]
        DEPT[Departments]
        MENU[Menus]
        PERM[Permissions]
    end

    subgraph 业务模块
        TRAVEL[Travel]
        FINANCE[Finance]
    end

    subgraph 财务子模块
        CORE[FinanceCore]
        CUR[Currency]
        ER[ExchangeRate]
        CC[CostCenter]
        ET[ExpenseType]
        AUDIT[Audit]
        REIMB[Reimbursement]
        APPR[Approval]
        BUDG[Budget]
        CASH[CashFlow]
        INV[Invoice]
        RECON[Reconciliation]
        OUT[Outbox]
        VOUCH[Voucher]
    end

    AUTH --> USER & ROLE
    ROLE --> MENU & PERM
    DEPT --> USER
    TRAVEL --> AUTH & DEPT
    FINANCE --> AUTH & DEPT
    CORE --> REIMB & APPR & BUDG & CASH & INV & RECON & OUT & VOUCH
    CUR --> ER
    REIMB --> APPR
    APPR --> BUDG
    CASH --> BUDG & INV
    RECON --> CASH & INV
    VOUCH --> REIMB & APPR
    OUT --> BUDG & CASH
```

### 请求处理管道

```mermaid
sequenceDiagram
    participant C as 客户端
    participant JG as JwtAuthGuard
    participant RG as RolesGuard
    participant PG as PermissionGuard
    participant AI as AuditContextInterceptor
    participant TI as TransformInterceptor
    participant Ctrl as Controller
    participant Svc as Service
    participant DB as PostgreSQL

    C->>JG: HTTP 请求 (Bearer Token)
    JG->>JG: 验证 JWT 签名与过期
    alt 标记为 @Public()
        JG-->>C: 放行（user=null）
    else 无效令牌
        JG-->>C: 401 Unauthorized
    end

    JG->>RG: 请求进入
    RG->>RG: 检查 @Roles() 装饰器
    alt 无角色要求 or 超级管理员
        RG-->>PG: 放行
    else 角色不匹配
        RG-->>C: 403 Forbidden
    end

    PG->>PG: 检查 @Permissions() 装饰器
    alt 无权限要求 or 有权限
        PG-->>AI: 放行
    else 权限不足
        PG-->>C: 403 Forbidden
    end

    AI->>AI: AsyncLocalStorage 注入当前用户
    AI->>TI: 进入

    TI->>Ctrl: 转发请求
    Ctrl->>Svc: 调用业务逻辑
    Svc->>DB: Prisma 查询/事务
    DB-->>Svc: 返回数据
    Svc-->>Ctrl: 返回结果
    Ctrl-->>TI: 返回数据

    TI->>TI: 包装为 {code, data, msg}
    TI-->>C: JSON 响应
```

---

## 功能模块

### 基础架构

| 模块 | 功能 | 关键实现 |
|------|------|----------|
| **Auth** | 用户认证 | JWT 双令牌（Access 15min + Refresh 7d）、bcrypt 密码哈希、令牌轮换 |
| **Users** | 用户管理 | 部门关联、角色分配、软删除 |
| **Roles** | 角色管理 | 菜单+权限批量分配、RBAC 三级模型 |
| **Departments** | 部门管理 | 树形结构、parent-children 递归 |
| **Menus** | 菜单管理 | 类型区分（目录/菜单/按钮）、动态路由 |
| **Permissions** | 权限管理 | 树形权限码、method+path 资源标识 |

### 财务管理（13 子模块）

```mermaid
mindmap
  root((财务管理))
    基础数据
      币种 Currency
      汇率 ExchangeRate
      成本中心 CostCenter
      费用类型 ExpenseType
    费用控制
      报销 Reimbursement
      预算 Budget
      审批 Approval
    资金管理
      银行账户 BankAccount
      付款 Payment
      收款 Receipt
      资金流水 CashFlow
    发票税务
      发票 Invoice
      核销 WriteOff
    对账
      银行对账 Reconciliation
      自动匹配 MatchingEngine
    会计
      凭证 Voucher
      科目 AccountSubject
      会计期 FiscalPeriod
    基础设施
      审计日志 AuditLog
      事务性Outbox Outbox
```

#### 子模块详表

| 模块 | 说明 | 关键文件 |
|------|------|----------|
| **FinanceCore** | 单号生成（DB 序列）、乐观锁工具、请求上下文 | `finance-core.service.ts` |
| **Currency** | 币种 CRUD、激活/停用 | — |
| **ExchangeRate** | 按日期汇率、多币种转换 | — |
| **CostCenter** | 树形成本中心维护 | — |
| **ExpenseType** | 费用类型字典树 | — |
| **Reimbursement** | 报销全生命周期：DRAFT→已提交→审批→付款→核销；多币种金额本币折算 | `reimbursement.service.ts` |
| **Approval** | 可配置审批流引擎：AND/OR 会签、条件分支、4 种审批人解析 | `workflow-engine.service.ts` |
| **Budget** | 预算编制→审批→关闭；乐观锁并发控制 | `budget-control.service.ts` |
| **CashFlow** | 银行账户 CRUD、付款执行（事务内余额校验 + 流水记录）、收款管理 | `payment.service.ts` |
| **Invoice** | 防重复录入、剩余金额核销、查验状态跟踪 | `invoice.service.ts` |
| **Reconciliation** | 银行流水导入、3 种自动匹配策略（精确/金额窗口/付款人）、差异调整 | `matching-engine.service.ts` |
| **Outbox** | 事务性发件箱模式，跨模块最终一致性 | `outbox.relay.ts` |
| **Voucher** | 会计凭证编制/审核/冲销、科目树、会计期管理 | `voucher.service.ts` |

### 差旅管理

- 申请单 CRUD（标题、目的地、时间、交通方式）
- 状态机：DRAFT → PENDING → APPROVED / REJECTED / CANCELLED → SETTLED
- 差旅预算明细项（预估金额、实际金额）
- 审批记录（多级审批，按 level 排序）

---

## 核心业务流程

### 报销审批预算全链路

```mermaid
stateDiagram-v2
    [*] --> DRAFT: 创建报销单
    DRAFT --> PENDING_APPROVAL: 提交
    PENDING_APPROVAL --> APPROVED: 审批通过
    PENDING_APPROVAL --> REJECTED: 驳回
    REJECTED --> DRAFT: 撤回修改
    APPROVED --> PENDING_PAYMENT: 触发预算冻结
    PENDING_PAYMENT --> PAID: 执行付款(触发预算消耗)
    PAID --> [*]
    DRAFT --> CANCELLED: 撤销
    PENDING_APPROVAL --> CANCELLED: 撤销
    APPROVED --> CANCELLED: 撤销
    PENDING_PAYMENT --> CANCELLED: 撤销(触发预算解冻)

    note right of APPROVED: 审批通过回调冻结预算
    note right of PAID: 付款完成回调消耗预算
```

### 审批工作流引擎

```mermaid
flowchart TB
    START([开始]) --> MATCH{匹配工作流}
    MATCH -->|按 triggerType| WF[(工作流定义)]
    WF --> ROOT[根审批节点]
    ROOT --> ACTION{审批操作}

    ACTION -->|驳回| REJECT[终止流程]
    ACTION -->|通过| CHECK{节点类型}

    CHECK -->|OR 签| PASS_OR[一人通过即可]
    CHECK -->|AND 会签| CHECK_ALL{所有审批人<br/>都已通过?}

    CHECK_ALL -->|否| WAIT[等待其他人]
    CHECK_ALL -->|是| PASS_ALL[节点完成]

    PASS_OR --> NEXT{有子节点?}
    PASS_ALL --> NEXT

    NEXT -->|条件分支| COND{条件评估}
    COND -->|符合条件A| BRANCH_A[分支A]
    COND -->|符合条件B| BRANCH_B[分支B]
    COND -->|默认| DEFAULT[默认分支]

    BRANCH_A --> ACTION
    BRANCH_B --> ACTION
    DEFAULT --> ACTION

    NEXT -->|无子节点| DONE[审批完成]
    DONE --> CALLBACK[回调: 更新状态/冻结预算]
    CALLBACK --> END([结束])
```

### 预算控制流程

```mermaid
flowchart LR
    subgraph 审批通过时冻结
        A1[审批完成] --> A2[budgetControl.freeze]
        A2 --> A3{frozenAmount += amount<br/>availableAmount -= amount}
    end

    subgraph 付款完成时消耗
        B1[付款执行] --> B2[budgetControl.consume]
        B2 --> B3{usedAmount += amount<br/>frozenAmount -= amount}
    end

    subgraph 驳回/撤销时解冻
        C1[驳回/撤销] --> C2[budgetControl.unfreeze]
        C2 --> C3{frozenAmount -= amount<br/>availableAmount += amount}
    end

    subgraph 退单/退款时退回
        D1[红冲/退款] --> D2[budgetControl.return_]
        D2 --> D3{usedAmount -= amount<br/>availableAmount += amount}
    end

    A3 --> |version 乐观锁| CHK{version 匹配?}
    CHK -->|是| OK[提交成功]
    CHK -->|否| FAIL[F1010 乐观锁冲突]
    B3 --> CHK
    C3 --> CHK
    D3 --> CHK
```

---

## 快速开始

### 前置要求

- **Node.js** 20+
- **PostgreSQL** 16+
- **npm** 10+

### 本地开发

```bash
# 1. 克隆仓库
git clone <repo-url>
cd erp-finance-travel

# 2. 安装依赖
npm install
cd web && npm install && cd ..

# 3. 配置环境变量
cp .env.example .env
# 编辑 .env 填入数据库连接信息

# 4. 创建数据库
createdb erp_finance

# 5. 数据库迁移 + 种子数据
npx prisma migrate dev
npx prisma db seed

# 6. 启动后端（热重载）
npm run start:dev

# 7. 新终端 → 启动前端
cd web && npm run dev
```

### 测试数据

种子脚本默认创建：

| 用户名 | 密码 | 角色 | 说明 |
|--------|------|------|------|
| `admin` | `admin123` | admin | 超级管理员，拥有所有权限 |
| `user` | `user123` | user | 普通用户 |

---

## 环境变量

| 变量名 | 必填 | 默认值 | 说明 |
|--------|------|--------|------|
| `DATABASE_URL` | 是 | — | PostgreSQL 连接字符串 `postgresql://user:pass@host:5432/db?schema=public` |
| `JWT_SECRET` | 是 | — | JWT 签名密钥（生产环境务必更换） |
| `JWT_REFRESH_SECRET` | 是 | — | Refresh Token 签名密钥 |
| `JWT_EXPIRES_IN` | 否 | `15m` | Access Token 有效期 |
| `JWT_REFRESH_EXPIRES_IN` | 否 | `7d` | Refresh Token 有效期 |
| `NODE_ENV` | 否 | `development` | 运行环境 |
| `PORT` | 否 | `3000` | 监听端口 |

---

## 项目结构

```text
.
├── prisma/
│   ├── schema.prisma          # 28 个数据模型, 30+ 枚举
│   └── seed.ts                # 种子数据（用户、角色、菜单、权限）
│
├── src/
│   ├── main.ts                # 应用入口（全局前缀 /api, CORS, ValidationPipe）
│   ├── app.module.ts          # 根模块（全局守卫/拦截器/过滤器注册）
│   ├── common/                # 公共基础设施
│   │   ├── constants/         # 装饰器元数据键
│   │   ├── decorators/        # @CurrentUser, @Public, @Roles, @Permissions
│   │   ├── dto/               # 通用分页 DTO
│   │   ├── filters/           # HttpExceptionFilter（统一错误响应）
│   │   ├── guards/            # JwtAuthGuard, RolesGuard, PermissionGuard
│   │   └── interceptors/      # TransformInterceptor, AuditContextInterceptor
│   ├── prisma/                # Prisma 全局模块（单例）
│   └── modules/
│       ├── auth/              # 认证（JWT 双令牌、密码验证）
│       ├── users/             # 用户管理
│       ├── roles/             # 角色管理
│       ├── departments/       # 部门树管理
│       ├── menus/             # 菜单管理
│       ├── permissions/       # 权限管理
│       ├── travel/            # 差旅管理
│       └── finance/           # 财务管理（13 子模块）
│
├── web/                       # React 19 + Vite 8 + Ant Design 6
│   ├── src/
│   │   ├── api/               # Axios 实例（拦截器注入 Token）
│   │   ├── pages/travel/      # 差旅管理页面（列表/表单/详情）
│   │   └── types/             # TypeScript 类型定义
│   └── vite.config.ts         # 开发代理 /api → localhost:3000
│
├── test/                      # E2E 测试
├── docker-compose.yml         # 三容器编排（DB + API + Web）
├── Dockerfile                 # 后端多阶段构建
├── docker-entrypoint.sh       # 容器启动脚本（自动迁移）
└── .env.example               # 环境变量模板
```

---

## 数据库模型

系统共 **28 个数据模型**，涵盖四大领域：

### 系统权限（`sys_*`）

```mermaid
erDiagram
    sys_user ||--o{ sys_user_role : has
    sys_role ||--o{ sys_user_role : has
    sys_role ||--o{ sys_role_menu : has
    sys_role ||--o{ sys_role_permission : has
    sys_menu ||--o{ sys_role_menu : has
    sys_permission ||--o{ sys_role_permission : has
    sys_department ||--o{ sys_user : belongs_to
    sys_department ||--o{ sys_department : tree

    sys_user {
        string id PK
        string username UK
        string password
        string realName
        int status "1=启用 0=停用"
        string departmentId FK
        datetime deletedAt
    }

    sys_role {
        string id PK
        string name UK
        string code
    }
```

### 差旅管理（`travel_*`）

```mermaid
erDiagram
    travel_application ||--o{ travel_approval : has
    travel_application ||--o{ travel_budget : has

    travel_application {
        string id PK
        string applicantId FK
        string status "DRAFT/PENDING/APPROVED/REJECTED/CANCELLED/SETTLED"
        datetime deletedAt
    }

    travel_approval {
        string id PK
        string applicationId FK
        string approverId FK
        string status "PENDING/APPROVED/REJECTED"
        int level
        text comment
    }

    travel_budget {
        string id PK
        string applicationId FK
        string category
        float estimatedAmount
        float actualAmount
    }
```

### 财务管理（`fin_*`）

核心模型关系：

```mermaid
erDiagram
    fin_reimbursement ||--o{ fin_reimbursement_item : contains
    fin_reimbursement ||--o{ fin_reimbursement_attachment : attaches
    fin_reimbursement ||--|| fin_approval_request : triggers
    fin_approval_workflow ||--o{ fin_approval_workflow_node : defines
    fin_approval_request ||--o{ fin_approval_record : records
    fin_budget ||--o{ fin_budget_item : has
    fin_budget_item ||--o{ fin_budget_consumption : logs
    fin_bank_account ||--o{ fin_payment : pays
    fin_payment ||--|| fin_cash_flow_record : records
    fin_invoice ||--o{ fin_invoice_item : has
    fin_invoice ||--o{ fin_invoice_write_off : written_off
    fin_voucher ||--o{ fin_voucher_entry : entries
```

| 表名 | 说明 | 关键字段 |
|------|------|----------|
| `fin_reimbursement` | 报销单主表 | status（状态机）、totalAmount、currencyCode、budgetFrozen |
| `fin_reimbursement_item` | 报销明细 | originalAmount、localAmount、exchangeRate、expenseType |
| `fin_approval_workflow` | 审批流程定义 | triggerType、triggerCondition、isActive |
| `fin_approval_workflow_node` | 流程节点 | nodeType（ROOT/APPROVER/CONDITION）、config（JSON）、parentNodeId |
| `fin_approval_request` | 审批请求 | sourceType、currentNodeId、formData（JSON） |
| `fin_budget` | 预算主表 | fiscalYear、totalAmount、status |
| `fin_budget_item` | 预算明细 | budgetAmount、usedAmount、frozenAmount、availableAmount、**version（乐观锁）** |
| `fin_bank_account` | 银行账户 | **balance（当前余额）**、currencyCode |
| `fin_cash_flow_record` | 资金流水 | transactionType、balanceBefore、balanceAfter |
| `fin_invoice` | 发票 | invoiceNo+invoiceCode 防重复、verifyStatus、totalAmount |
| `fin_voucher` | 会计凭证 | periodId、postDate、status（DRAFT/POSTED/REVERSED） |
| `fin_outbox_message` | Outbox 消息 | eventType、payload（JSON）、retryCount、status |

### 关键枚举

```text
ReimbursementStatus: DRAFT → PENDING_APPROVAL → APPROVED → PENDING_PAYMENT → PAID | REJECTED | CANCELLED
TravelStatus:       DRAFT → PENDING → APPROVED → SETTLED | REJECTED | CANCELLED
BudgetStatus:       DRAFT → SUBMITTED → APPROVED → CLOSED
ApprovalNodeType:   ROOT | APPROVER | CONDITION
AssigneeType:       FIXED | ROLE | DEPARTMENT | FORM
```

---

## API 文档

### 认证

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| `POST` | `/api/auth/login` | 用户登录 | @Public |
| `POST` | `/api/auth/refresh` | 刷新令牌 | @Public |
| `POST` | `/api/auth/logout` | 退出登录 | JWT |
| `GET` | `/api/auth/me` | 获取当前用户信息（含菜单+权限） | JWT |

请求/响应示例：

```bash
# 登录
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username": "admin", "password": "admin123"}'

# 响应
# { "code": 200, "data": { "accessToken": "...", "refreshToken": "...", "user": {...} }, "msg": "success" }

# 后续请求携带 Token
curl http://localhost:3000/api/auth/me \
  -H "Authorization: Bearer <accessToken>"
```

### 用户管理

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| `POST` | `/api/users` | 创建用户 | 用户管理-创建 |
| `GET` | `/api/users` | 用户列表（分页+筛选） | 用户管理-查询 |
| `GET` | `/api/users/:id` | 用户详情 | 用户管理-查询 |
| `PATCH` | `/api/users/:id` | 编辑用户 | 用户管理-编辑 |
| `DELETE` | `/api/users/:id` | 删除用户（软删） | 用户管理-删除 |
| `PATCH` | `/api/users/:id/status` | 启用/停用 | 用户管理-编辑 |
| `PATCH` | `/api/users/:id/roles` | 分配角色 | 用户管理-编辑 |

### 差旅管理

| 方法 | 路径 | 说明 |
|------|------|------|
| `POST` | `/api/travel/applications` | 创建申请单 |
| `GET` | `/api/travel/applications` | 申请单列表（支持 keyword/status/日期筛选） |
| `GET` | `/api/travel/applications/stats` | 统计数据（各状态数量） |
| `GET` | `/api/travel/applications/:id` | 申请单详情 |
| `PATCH` | `/api/travel/applications/:id` | 编辑申请单 |
| `DELETE` | `/api/travel/applications/:id` | 删除申请单 |
| `POST` | `/api/travel/applications/:id/submit` | 提交审批 |
| `POST` | `/api/travel/applications/:id/cancel` | 撤销申请 |
| `POST` | `/api/travel/approvals` | 审批操作（通过/驳回） |
| `GET` | `/api/travel/applications/:id/approvals` | 审批记录列表 |
| `GET` | `/api/travel/applications/:id/budgets` | 预算明细 |

### 财务管理

详细端点见各 Controller：

| 前缀 | 模块 | 主要端点 |
|------|------|----------|
| `/api/finance/reimbursements` | 报销管理 | CRUD + submit + approve |
| `/api/finance/approval-workflows` | 工作流定义 | CRUD |
| `/api/finance/approval-requests` | 审批请求 | 待办列表、历史、审批操作 |
| `/api/finance/budgets` | 预算管理 | CRUD + submit + approve + close + report |
| `/api/finance/bank-accounts` | 银行账户 | CRUD + 余额查询 |
| `/api/finance/payments` | 付款管理 | CRUD + executePayment（执行付款）+ cancel |
| `/api/finance/receipts` | 收款管理 | CRUD |
| `/api/finance/cash-flows` | 资金流水 | 查询 + 汇总统计 |
| `/api/finance/invoices` | 发票管理 | CRUD + writeOff + void + verifyStatus |
| `/api/finance/reconciliation` | 银行对账 | 导入流水 + 自动/手动匹配 + 报告 |
| `/api/finance/audit-logs` | 审计日志 | 查询列表 |
| `/api/finance/vouchers` | 会计凭证 | CRUD + post + reverse |
| `/api/finance/account-subjects` | 会计科目 | CRUD 树形结构 |
| `/api/finance/fiscal-periods` | 会计期 | CRUD + open/close |

### 统一响应格式

```typescript
// 成功
{ "code": 200, "data": T, "msg": "success" }

// 分页
{ "code": 200, "data": { "list": T[], "total": number, "page": number, "pageSize": number }, "msg": "success" }

// 错误
{ "code": 401, "data": null, "msg": "无效的访问令牌" }
{ "code": 403, "data": null, "msg": "权限不足" }
{ "code": 500, "data": null, "msg": "服务器内部错误" }
```

---

## 测试

```bash
# 单元测试
npm run test

# 带覆盖率
npm run test:cov

# E2E 测试（需启动 PostgreSQL）
npm run test:e2e

# 仅执行财务模块集成测试
npx jest test/finance/reimbursement-flow.spec.ts
```

测试覆盖范围：

- **预算乐观锁并发控制** — 验证 version 冲突检测
- **资金流水余额一致性** — 付款流水记录 + 余额扣减
- **发票防重复录入** — 相同 invoiceNo+invoiceCode 拦截

---

## 开发规范

### 代码风格

- **Prettier**：单引号、尾逗号、LF 换行
- **ESLint**：TypeScript 严格模式、浮点 Promise 警告、无 `any` 限制
- **EditorConfig**：2 空格缩进、UTF-8 编码

### 事务原则

```typescript
// ✅ 正确：跨表写操作使用 $transaction
await this.prisma.$transaction(async (tx) => {
  await tx.reimbursement.create({ ... });
  await this.audit.log({ ... }, tx);  // 审计日志加入同一事务
});

// ❌ 错误：事务外执行关联写操作
await this.prisma.a.deleteMany({ ... });  // 事务外
await this.prisma.b.update({ ... });
```

### 审计要求

所有财务数据变更必须记录审计日志：

```typescript
await this.audit.log({
  action: 'PAY',                              // 操作类型
  entityType: 'PAYMENT',                      // 实体类型
  entityId: payment.id,                       // 实体 ID
  entityNo: payment.paymentNo,                // 业务单号
  snapshotBefore: { status: 'PENDING' },      // 变更前快照
  snapshotAfter: { status: 'PAID' },          // 变更后快照
}, tx);                                       // 事务内写入
```

### 状态机迁移

必须使用显式迁移表，不允许随意跳转状态：

```typescript
private readonly validTransitions: Record<Status, Status[]> = {
  [Status.DRAFT]: [Status.PENDING],
  [Status.PENDING]: [Status.APPROVED, Status.REJECTED, Status.CANCELLED],
  // ...
};

private assertTransition(current: Status, next: Status) {
  if (!this.validTransitions[current]?.includes(next)) {
    throw new BadRequestException(`状态不能从 ${current} 变更为 ${next}`);
  }
}
```

### 提交规范

遵循 Conventional Commits：

```text
feat: 新功能
fix: Bug 修复
refactor: 重构
perf: 性能优化
test: 测试
docs: 文档
chore: 构建/工具
```

---

## Docker 部署

### 前提

确保已安装 Docker Engine 24+ 和 Docker Compose v2+。

### 一键启动

```bash
# 构建并启动所有服务
docker compose up -d

# 查看实时日志
docker compose logs -f api

# 检查服务状态
docker compose ps

# 停止并清除
docker compose down -v
```

### 服务访问

| 服务 | 地址 | 说明 |
|------|------|------|
| 后端 API | `http://localhost:3000/api` | NestJS 服务 |
| 前端页面 | `http://localhost:5173` | React SPA |
| PostgreSQL | `localhost:5432` | 数据库（仅宿主机可访问） |

### 构建自定义

```bash
# 仅构建后端镜像
docker compose build api

# 使用生产环境变量
docker compose --env-file .env.production up -d
```

---

## 故障排查

### Prisma 连接失败

```bash
# 确认 PostgreSQL 运行中
pg_isready -h localhost -p 5432

# 测试连接字符串
npx prisma db execute --stdin <<< "SELECT 1"
```

### 迁移冲突

```bash
# 重置数据库（清空数据！）
npx prisma migrate reset

# 重新生成 Prisma Client
npx prisma generate
```

### 端口占用

```bash
# 查找端口占用进程
netstat -ano | findstr :3000
# 或 Linux/Mac
lsof -i :3000
```

### JWT 认证失败

- 确认 `JWT_SECRET` 在 `.env` 中正确配置
- 确认 Token 未过期（Access: 15min, Refresh: 7d）
- 确认请求头格式为 `Authorization: Bearer <token>`

---

## 技术栈

| 层级 | 技术 | 版本 |
|------|------|------|
| **运行时** | Node.js / TypeScript | 20 / 5.7 |
| **后端框架** | NestJS | 11 |
| **ORM** | Prisma | 6 |
| **数据库** | PostgreSQL | 16 |
| **认证** | passport-jwt / bcryptjs | — |
| **校验** | class-validator / class-transformer | — |
| **前端框架** | React | 19 |
| **UI 库** | Ant Design | 6 |
| **构建工具** | Vite | 8 |
| **HTTP 客户端** | Axios | — |
| **日期处理** | dayjs | — |
| **容器化** | Docker / docker-compose | — |

---

## License

MIT
