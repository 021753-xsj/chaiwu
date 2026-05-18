export interface IAuditLogInput {
  action: string;
  entityType: string;
  entityId: string;
  entityNo?: string;
  changes?: Record<string, { old: any; new: any }>;
  snapshotBefore?: Record<string, any>;
  snapshotAfter?: Record<string, any>;
}

export type AuditAction =
  | 'CREATE' | 'UPDATE' | 'DELETE'
  | 'APPROVE' | 'REJECT'
  | 'PAY' | 'FREEZE' | 'UNFREEZE' | 'CONSUME'
  | 'SUBMIT' | 'CANCEL' | 'WITHDRAW';
