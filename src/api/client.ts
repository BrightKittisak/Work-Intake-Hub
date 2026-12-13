import type {
  AuditLogEntry,
  AuthUser,
  CategoryDefinition,
  DepartmentDefinition,
  EmployeeRequest,
  NotificationItem,
  PaginatedRequestsResponse,
  PdpaDataRequest,
  PriorityLevel,
  RequestCategory,
  RequestStatus,
  RuntimeStatus,
  SOPItem,
  UserRole,
} from '../types/request';
import type { OperationalInsights } from '../lib/aiEngine';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

let onUnauthorizedCallback: (() => void) | null = null;

export function setOnUnauthorizedHandler(handler: () => void): void {
  onUnauthorizedCallback = handler;
}

async function apiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = new Headers(init.headers);

  if (method !== 'GET' && method !== 'HEAD') {
    headers.set('X-Requested-With', 'XMLHttpRequest');
    if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
  }

  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers,
      credentials: 'include',
    });
  } catch {
    throw new ApiError(
      0,
      'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ Backend ได้ (โปรดตรวจสอบเครือข่ายหรือสถานะเซิร์ฟเวอร์)',
    );
  }

  const contentType = res.headers.get('content-type') ?? '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    if (res.status === 401 && onUnauthorizedCallback && !url.startsWith('/api/auth/')) {
      onUnauthorizedCallback();
    }
    throw new ApiError(
      res.status,
      data?.error ??
        (isJson
          ? `เกิดข้อผิดพลาดจากเซิร์ฟเวอร์ (HTTP ${res.status})`
          : `ไม่สามารถเชื่อมต่อ API Backend ได้ (HTTP ${res.status} — เซิร์ฟเวอร์ไม่ตอบกลับเป็น JSON)`),
    );
  }

  if (!isJson) {
    throw new ApiError(
      res.status,
      'เซิร์ฟเวอร์ปลายทางไม่ตอบกลับเป็น API JSON (โปรดตรวจสอบว่า Backend Server กำลังทำงานอยู่)',
    );
  }

  return data as T;
}

export const api = {
  // Health & Auth
  getHealth: () =>
    apiFetch<{ ok: boolean; dbMode: RuntimeStatus['dbMode']; aiMode: RuntimeStatus['aiMode'] }>(
      '/api/health',
    ),

  getAuthStatus: () =>
    apiFetch<{
      workspaceInitialized: boolean;
      authenticated: boolean;
      user: AuthUser | null;
      departments: string[];
      runtimeStatus?: RuntimeStatus;
    }>('/api/auth/status'),

  setupWorkspace: (payload: {
    adminDisplayName: string;
    adminEmail: string;
    adminPassword: string;
    provisionDemoAccounts?: boolean;
    demoStaffPassword?: string;
    demoEmployeePassword?: string;
  }) =>
    apiFetch<{ user: AuthUser; provisionedAccounts: Array<{ email: string; role: string }> }>(
      '/api/auth/setup',
      { method: 'POST', body: JSON.stringify(payload) },
    ),

  register: (payload: {
    email: string;
    displayName: string;
    department: string;
    password: string;
    pdpaConsent: true;
  }) =>
    apiFetch<{ user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    apiFetch<{ user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () => apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    apiFetch<{ ok: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Metadata & Notifications
  getMetadata: () =>
    apiFetch<{
      categories: CategoryDefinition[];
      departments: DepartmentDefinition[];
      allDepartments?: DepartmentDefinition[];
      staffDirectory?: Array<{ id: string; displayName: string; department: string }>;
    }>('/api/metadata'),

  getNotifications: () =>
    apiFetch<{ notifications: NotificationItem[] }>('/api/notifications'),

  markNotificationRead: (id: string) =>
    apiFetch<{ notification: NotificationItem }>(`/api/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
    }),

  markAllNotificationsRead: () =>
    apiFetch<{ ok: boolean; updatedCount: number }>('/api/notifications/read-all', {
      method: 'POST',
    }),

  getSops: () => apiFetch<{ sops: SOPItem[] }>('/api/sops'),

  // Requests
  getRequests: (query?: {
    page?: number;
    pageSize?: number;
    search?: string;
    status?: string;
    category?: string;
    priority?: string;
    department?: string;
    dateFrom?: string;
    dateTo?: string;
    sort?: 'newest' | 'oldest';
  }) => {
    const params = new URLSearchParams();
    if (query?.page !== undefined) params.set('page', String(query.page));
    if (query?.pageSize !== undefined) params.set('pageSize', String(query.pageSize));
    if (query?.search) params.set('search', query.search);
    if (query?.status && query.status !== 'ALL') params.set('status', query.status);
    if (query?.category && query.category !== 'ALL') params.set('category', query.category);
    if (query?.priority && query.priority !== 'ALL') params.set('priority', query.priority);
    if (query?.department && query.department !== 'ALL') params.set('department', query.department);
    if (query?.dateFrom) params.set('dateFrom', query.dateFrom);
    if (query?.dateTo) params.set('dateTo', query.dateTo);
    if (query?.sort) params.set('sort', query.sort);
    const qs = params.toString();
    return apiFetch<PaginatedRequestsResponse>(`/api/requests${qs ? `?${qs}` : ''}`);
  },

  getRequest: (id: string) =>
    apiFetch<{ request: EmployeeRequest }>(`/api/requests/${encodeURIComponent(id)}`),

  createRequest: (payload: {
    title: string;
    description: string;
    category?: RequestCategory;
    priority?: PriorityLevel;
    aiConsentAccepted: boolean;
    attachment?: File | null;
  }) => {
    const form = new FormData();
    form.append('title', payload.title);
    form.append('description', payload.description);
    if (payload.category) form.append('category', payload.category);
    if (payload.priority) form.append('priority', payload.priority);
    form.append('aiConsentAccepted', String(payload.aiConsentAccepted));
    if (payload.attachment) {
      form.append('attachment', payload.attachment);
    }
    return apiFetch<{ request: EmployeeRequest; providerWarning?: string }>('/api/requests', {
      method: 'POST',
      body: form,
    });
  },

  updateRequestByEmployee: (id: string, payload: { title: string; description: string }) =>
    apiFetch<{ request: EmployeeRequest }>(`/api/requests/${encodeURIComponent(id)}/employee`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  updateRequestByStaff: (
    id: string,
    payload: { status: 'กำลังดำเนินการ' | 'รอข้อมูลเพิ่มเติม' | 'เสร็จสิ้น'; note?: string },
  ) =>
    apiFetch<{ request: EmployeeRequest }>(`/api/requests/${encodeURIComponent(id)}/staff`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  manageRequestByAdmin: (
    id: string,
    payload: {
      category?: RequestCategory;
      priority?: PriorityLevel;
      status?: RequestStatus;
      assignedDepartment?: string;
      assignedStaffId?: string;
      confirmAiSuggestion?: boolean;
      note?: string;
    },
  ) =>
    apiFetch<{ request: EmployeeRequest }>(`/api/requests/${encodeURIComponent(id)}/admin`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  reanalyzeRequest: (id: string) =>
    apiFetch<{ request: EmployeeRequest; providerWarning?: string }>(
      `/api/requests/${encodeURIComponent(id)}/reanalyze`,
      { method: 'POST' },
    ),

  deleteRequest: (id: string) =>
    apiFetch<{ ok: boolean; deletedId: string }>(`/api/requests/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  addComment: (id: string, content: string) =>
    apiFetch<{ request: EmployeeRequest }>(`/api/requests/${encodeURIComponent(id)}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),

  // PDPA
  getPdpaPolicy: () =>
    apiFetch<{
      controllerName: string;
      dataCollected: string[];
      aiProcessingPurpose: string;
      retentionPolicy: string;
      rights: string[];
    }>('/api/pdpa/policy'),

  exportMyData: () => apiFetch<Record<string, unknown>>('/api/pdpa/my-data'),

  getMyPdpaRequests: () => apiFetch<{ requests: PdpaDataRequest[] }>('/api/pdpa/requests'),

  submitPdpaRequest: (payload: { type: 'ACCESS_EXPORT' | 'ERASURE'; reason: string }) =>
    apiFetch<{ pdpaRequest: PdpaDataRequest }>('/api/pdpa/requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Admin
  getAdminAnalytics: () =>
    apiFetch<{ insights: OperationalInsights }>('/api/admin/analytics'),

  getAuditLogs: (filters?: { result?: string; resourceType?: string }) => {
    const params = new URLSearchParams();
    if (filters?.result) params.set('result', filters.result);
    if (filters?.resourceType) params.set('resourceType', filters.resourceType);
    const qs = params.toString();
    return apiFetch<{ auditLogs: AuditLogEntry[] }>(
      `/api/admin/audit-logs${qs ? `?${qs}` : ''}`,
    );
  },

  getAdminUsers: () => apiFetch<{ users: AuthUser[] }>('/api/admin/users'),

  createAdminUser: (payload: {
    email: string;
    displayName: string;
    department: string;
    role: UserRole;
    password: string;
  }) =>
    apiFetch<{ user: AuthUser }>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAdminUserStatus: (id: string, payload: { disabled?: boolean; unlock?: boolean }) =>
    apiFetch<{ user: AuthUser }>(`/api/admin/users/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  resetAdminUserPassword: (id: string, newPassword: string) =>
    apiFetch<{ ok: boolean; user: AuthUser }>(
      `/api/admin/users/${encodeURIComponent(id)}/reset-password`,
      {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      },
    ),

  updateCategory: (category: CategoryDefinition) =>
    apiFetch<{ category: CategoryDefinition }>(
      `/api/admin/categories/${encodeURIComponent(category.id)}`,
      { method: 'PUT', body: JSON.stringify(category) },
    ),

  createDepartment: (name: string) =>
    apiFetch<{ department: DepartmentDefinition }>('/api/admin/departments', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),

  updateDepartment: (id: string, payload: { active: boolean; name?: string }) =>
    apiFetch<{ department: DepartmentDefinition }>(
      `/api/admin/departments/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
    ),

  createSopDraft: (payload: { topic: string; category: RequestCategory; context?: string }) =>
    apiFetch<{ sop: SOPItem; providerWarning?: string }>('/api/admin/sops/draft', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  approveSop: (id: string) =>
    apiFetch<{ sop: SOPItem }>(`/api/admin/sops/${encodeURIComponent(id)}/approve`, {
      method: 'PATCH',
    }),

  getAdminPdpaRequests: () =>
    apiFetch<{ requests: PdpaDataRequest[] }>('/api/admin/pdpa/requests'),

  processPdpaRequest: (id: string, payload: { action: 'COMPLETE' | 'REJECT'; adminNote?: string }) =>
    apiFetch<{ pdpaRequest: PdpaDataRequest }>(
      `/api/admin/pdpa/requests/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
    ),

  runPdpaRetention: () =>
    apiFetch<{
      ok: boolean;
      anonymizedRequests: number;
      prunedAuditLogs: number;
      clearedAttachments: number;
    }>('/api/admin/pdpa/retention-run', { method: 'POST' }),
};
