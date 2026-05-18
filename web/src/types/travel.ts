export enum TravelStatus {
  DRAFT = 'DRAFT',
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  CANCELLED = 'CANCELLED',
  SETTLED = 'SETTLED',
}

export enum ApprovalStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

export const TravelStatusLabel: Record<TravelStatus, string> = {
  [TravelStatus.DRAFT]: '草稿',
  [TravelStatus.PENDING]: '待审批',
  [TravelStatus.APPROVED]: '已通过',
  [TravelStatus.REJECTED]: '已驳回',
  [TravelStatus.CANCELLED]: '已撤销',
  [TravelStatus.SETTLED]: '已结算',
};

export const TravelStatusColors: Record<string, string> = {
  [TravelStatus.DRAFT]: 'default',
  [TravelStatus.PENDING]: 'processing',
  [TravelStatus.APPROVED]: 'success',
  [TravelStatus.REJECTED]: 'error',
  [TravelStatus.CANCELLED]: 'warning',
  [TravelStatus.SETTLED]: 'purple',
};

export const ApprovalStatusLabel: Record<ApprovalStatus, string> = {
  [ApprovalStatus.PENDING]: '待审批',
  [ApprovalStatus.APPROVED]: '已通过',
  [ApprovalStatus.REJECTED]: '已驳回',
};

export const BudgetCategoryLabel: Record<string, string> = {
  transportation: '交通',
  accommodation: '住宿',
  meal: '餐饮',
  other: '其他',
};

export interface TravelApplication {
  id: string;
  applicantId: string;
  applicant: {
    id: string;
    realName: string;
    username: string;
    department: { id: string; name: string } | null;
  };
  title: string;
  destination: string;
  departureDate: string;
  returnDate: string;
  duration: number;
  transportation: string;
  description?: string;
  status: TravelStatus;
  attachments?: string;
  createdAt: string;
  updatedAt: string;
  approvals: TravelApproval[];
  budgets: TravelBudget[];
}

export interface TravelApproval {
  id: string;
  applicationId: string;
  approverId: string;
  approver: { id: string; realName: string };
  level: number;
  status: ApprovalStatus;
  comment?: string;
  createdAt: string;
}

export interface TravelBudget {
  id: string;
  applicationId: string;
  category: string;
  estimatedAmount: number;
  actualAmount?: number;
  description?: string;
}

export interface PaginatedResult<T> {
  list: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface TravelStats {
  total: number;
  draft: number;
  pending: number;
  approved: number;
  rejected: number;
  cancelled: number;
  settled: number;
}

export interface QueryParams {
  page?: number;
  pageSize?: number;
  keyword?: string;
  status?: TravelStatus;
  applicantId?: string;
  startDate?: string;
  endDate?: string;
}
