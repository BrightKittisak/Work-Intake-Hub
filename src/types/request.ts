export type UserRole = 'EMPLOYEE' | 'STAFF' | 'ADMIN';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  department: string;
  createdAt: string;
  disabled?: boolean;
  isLocked?: boolean;
}

export interface RuntimeStatus {
  dbMode: 'mongodb' | 'memory';
  aiMode: 'live' | 'demo';
}

export interface PaginatedRequestsResponse {
  requests: EmployeeRequest[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  statusCounts: Record<string, number>;
}

export type RequestCategory =
  | 'IT Support'
  | 'HR & Personnel'
  | 'Accounting & Finance'
  | 'Procurement'
  | 'Maintenance'
  | 'General Administration'
  | 'Other';

export type PriorityLevel = 'High' | 'Medium' | 'Low';

export type RequestStatus =
  | 'รอตรวจสอบ'
  | 'รอมอบหมาย'
  | 'กำลังดำเนินการ'
  | 'รอข้อมูลเพิ่มเติม'
  | 'เสร็จสิ้น'
  | 'ยกเลิก';

export type AIEngineSource = 'demo' | 'live';

export interface AIAnalysisResult {
  category: RequestCategory;
  priority: PriorityLevel;
  summary: string;
  suggestedDepartment: string;
  recommendedAction: string;
  suggestedResponse: string;
  confidence: number;
  matchedKeywords: string[];
  source: AIEngineSource;
  analyzedAt: string;
  redactedFields?: string[];
  injectionDetected?: boolean;
  isUnverifiedSuggestion?: boolean;
}

export interface ActivityItem {
  id: string;
  timestamp: string;
  actor: string;
  role: UserRole | 'SYSTEM';
  action: string;
  detail?: string;
}

export interface CommentItem {
  id: string;
  author: string;
  authorId: string;
  role: UserRole;
  content: string;
  createdAt: string;
}

export interface AttachmentMeta {
  id: string;
  originalName: string;
  sizeBytes: number;
  sizeLabel: string;
  mimeType: string;
  uploadedAt: string;
}

export interface EmployeeRequest {
  id: string;
  title: string;
  description: string;
  employeeId: string;
  employeeName: string;
  employeeDepartment: string;
  category: RequestCategory;
  priority: PriorityLevel;
  status: RequestStatus;
  assignedDepartment: string;
  assignedStaffId: string;
  assignedStaff: string;
  attachment?: AttachmentMeta | null;
  aiAnalysis: AIAnalysisResult;
  aiReviewedByAdmin: boolean;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
  pdpaAnonymizedAt?: string;
  activities: ActivityItem[];
  comments: CommentItem[];
}

export interface NotificationItem {
  id: string;
  requestId: string;
  type:
    | 'new_request'
    | 'assigned'
    | 'status_changed'
    | 'info_requested'
    | 'completed';
  title: string;
  message: string;
  targetUserId?: string;
  targetRole: UserRole | 'ALL';
  read: boolean;
  createdAt: string;
}

export interface SOPItem {
  id: string;
  title: string;
  category: RequestCategory;
  objective: string;
  responsibleDepartment: string;
  steps: string[];
  requiredInfo: string[];
  expectedOutcome: string;
  source: 'standard' | 'demo_ai_draft' | 'live_ai_draft';
  requiresReview: boolean;
  updatedAt: string;
}

export interface CategoryDefinition {
  id: RequestCategory;
  labelTh: string;
  defaultDepartment: string;
  description: string;
  active: boolean;
}

export interface DepartmentDefinition {
  id: string;
  name: string;
  active: boolean;
}

export interface AuditLogEntry {
  id: string;
  userId: string;
  actorName: string;
  actorRole: UserRole | 'ANONYMOUS' | 'SYSTEM';
  action: string;
  resourceType: 'AUTH' | 'REQUEST' | 'ATTACHMENT' | 'CATEGORY' | 'DEPARTMENT' | 'SOP' | 'USER' | 'PDPA' | 'AI';
  resourceId: string;
  timestamp: string;
  previousValue: Record<string, unknown> | string | null;
  newValue: Record<string, unknown> | string | null;
  result: 'SUCCESS' | 'DENIED' | 'ERROR';
  detail?: string;
}

export interface PdpaDataRequest {
  id: string;
  userId: string;
  userDisplayName: string;
  type: 'ACCESS_EXPORT' | 'ERASURE';
  status: 'PENDING' | 'COMPLETED' | 'REJECTED';
  reason: string;
  requestedAt: string;
  processedAt?: string;
  processedBy?: string;
  adminNote?: string;
}

export interface WorkflowStepState {
  stepNumber: number;
  title: string;
  description: string;
  status: 'completed' | 'current' | 'pending' | 'cancelled';
}

export const CATEGORY_LABELS_TH: Record<RequestCategory, string> = {
  'IT Support': 'ฝ่ายไอทีและเทคโนโลยี (IT Support)',
  'HR & Personnel': 'ทรัพยากรบุคคล (HR & Personnel)',
  'Accounting & Finance': 'บัญชีและการเงิน (Accounting & Finance)',
  Procurement: 'จัดซื้อจัดจ้าง (Procurement)',
  Maintenance: 'ซ่อมบำรุงและอาคาร (Maintenance)',
  'General Administration': 'บริหารงานทั่วไป (General Admin)',
  Other: 'อื่นๆ (Other)',
};

export const CATEGORY_SHORT_TH: Record<RequestCategory, string> = {
  'IT Support': 'ไอที (IT)',
  'HR & Personnel': 'บุคคล (HR)',
  'Accounting & Finance': 'บัญชี/การเงิน',
  Procurement: 'จัดซื้อ',
  Maintenance: 'ซ่อมบำรุง',
  'General Administration': 'ธุรการทั่วไป',
  Other: 'อื่นๆ',
};

export const PRIORITY_LABELS_TH: Record<PriorityLevel, string> = {
  High: 'เร่งด่วนสูง',
  Medium: 'ปานกลาง',
  Low: 'ต่ำ',
};

export const REQUEST_STATUSES: RequestStatus[] = [
  'รอตรวจสอบ',
  'รอมอบหมาย',
  'กำลังดำเนินการ',
  'รอข้อมูลเพิ่มเติม',
  'เสร็จสิ้น',
  'ยกเลิก',
];

export const DEPARTMENTS: string[] = [
  'ฝ่ายไอที (IT Department)',
  'ฝ่ายทรัพยากรบุคคล (HR Department)',
  'ฝ่ายบัญชีและการเงิน (Accounting & Finance)',
  'ฝ่ายจัดซื้อจัดจ้าง (Procurement Department)',
  'ฝ่ายอาคารและซ่อมบำรุง (Facilities & Maintenance)',
  'ฝ่ายบริหารงานทั่วไป (General Administration)',
  'ฝ่ายขายและการตลาด (Sales & Marketing)',
  'ฝ่ายปฏิบัติการ (Operations)',
];

export const STAFF_BY_DEPARTMENT: Record<string, string[]> = {
  'ฝ่ายไอที (IT Department)': ['กิตติพงศ์ วัฒนา', 'ธนากร ศรีสุข', 'ณัฐวุฒิ เจริญผล'],
  'ฝ่ายทรัพยากรบุคคล (HR Department)': ['สุภาวดี มณีรัตน์', 'ปิยะนุช วงศ์สุวรรณ'],
  'ฝ่ายบัญชีและการเงิน (Accounting & Finance)': ['พรทิพย์ อินทรโชติ', 'วิภาดา รัตนชัย'],
  'ฝ่ายจัดซื้อจัดจ้าง (Procurement Department)': ['อนุชา ทองดี', 'ศิริพร แก้วมณี'],
  'ฝ่ายอาคารและซ่อมบำรุง (Facilities & Maintenance)': ['สมชาย ช่างศิลป์', 'ประเสริฐ บุญมี'],
  'ฝ่ายบริหารงานทั่วไป (General Administration)': ['นฤมล สุขสันต์', 'วรรณา จันทร์เพ็ญ'],
};
