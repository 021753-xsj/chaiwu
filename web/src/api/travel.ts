import api from './index';
import type { TravelApplication, TravelApproval, TravelBudget, PaginatedResult, TravelStats, QueryParams } from '../types/travel';

export async function getApplications(params: QueryParams): Promise<PaginatedResult<TravelApplication>> {
  const res: any = await api.get('/travel/applications', { params });
  return res;
}

export async function getApplication(id: string): Promise<TravelApplication> {
  const res: any = await api.get(`/travel/applications/${id}`);
  return res;
}

export async function createApplication(data: any): Promise<TravelApplication> {
  const res: any = await api.post('/travel/applications', data);
  return res;
}

export async function updateApplication(id: string, data: any): Promise<TravelApplication> {
  const res: any = await api.patch(`/travel/applications/${id}`, data);
  return res;
}

export async function deleteApplication(id: string): Promise<void> {
  await api.delete(`/travel/applications/${id}`);
}

export async function submitApplication(id: string): Promise<TravelApplication> {
  const res: any = await api.post(`/travel/applications/${id}/submit`);
  return res;
}

export async function cancelApplication(id: string): Promise<void> {
  await api.post(`/travel/applications/${id}/cancel`);
}

export async function getApprovals(applicationId: string): Promise<TravelApproval[]> {
  const res: any = await api.get(`/travel/applications/${applicationId}/approvals`);
  return res;
}

export async function createApproval(data: { applicationId: string; status: 'APPROVED' | 'REJECTED'; comment?: string }): Promise<TravelApproval> {
  const res: any = await api.post('/travel/approvals', data);
  return res;
}

export async function getBudgets(applicationId: string): Promise<TravelBudget[]> {
  const res: any = await api.get(`/travel/applications/${applicationId}/budgets`);
  return res;
}

export async function updateBudget(budgetId: string, data: { actualAmount?: number; description?: string }): Promise<TravelBudget> {
  const res: any = await api.patch(`/travel/budgets/${budgetId}`, data);
  return res;
}

export async function getStats(): Promise<TravelStats> {
  const res: any = await api.get('/travel/applications/stats');
  return res;
}
