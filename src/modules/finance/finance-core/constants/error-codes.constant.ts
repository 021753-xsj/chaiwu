export const FINANCE_ERROR = {
  REIMBURSEMENT_NOT_FOUND: { code: 'F1001', message: '报销单不存在' },
  REIMBURSEMENT_INVALID_STATUS: { code: 'F1002', message: '报销单状态不允许此操作' },
  BUDGET_INSUFFICIENT: { code: 'F1003', message: '预算不足' },
  INVOICE_ALREADY_WRITTEN_OFF: { code: 'F1004', message: '发票已核销' },
  INVOICE_VERIFY_FAILED: { code: 'F1005', message: '发票查验不一致' },
  WORKFLOW_NOT_FOUND: { code: 'F1006', message: '审批流程不存在' },
  APPROVAL_UNAUTHORIZED: { code: 'F1007', message: '无权审批' },
  BANK_BALANCE_INSUFFICIENT: { code: 'F1008', message: '银行账户余额不足' },
  AMOUNT_PRECISION_EXCEEDED: { code: 'F1009', message: '金额精度超限' },
  OPTIMISTIC_LOCK_CONFLICT: { code: 'F1010', message: '数据已被其他操作修改，请刷新后重试' },
} as const;

export class FinanceException extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'FinanceException';
  }
}

export function throwFinanceError(error: { code: string; message: string }): never {
  throw new FinanceException(error.code, error.message);
}
