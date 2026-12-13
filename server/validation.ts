import { z } from 'zod';
import { validatePasswordStrength } from './security';

export const userRoleSchema = z.enum(['EMPLOYEE', 'STAFF', 'ADMIN']);

export const requestCategorySchema = z.enum([
  'IT Support',
  'HR & Personnel',
  'Accounting & Finance',
  'Procurement',
  'Maintenance',
  'General Administration',
  'Other',
]);

export const prioritySchema = z.enum(['High', 'Medium', 'Low']);

export const statusSchema = z.enum([
  'รอตรวจสอบ',
  'รอมอบหมาย',
  'กำลังดำเนินการ',
  'รอข้อมูลเพิ่มเติม',
  'เสร็จสิ้น',
  'ยกเลิก',
]);

export const staffAllowedStatusSchema = z.enum([
  'กำลังดำเนินการ',
  'รอข้อมูลเพิ่มเติม',
  'เสร็จสิ้น',
]);

const strongPasswordSchema = z
  .string()
  .superRefine((val, ctx) => {
    const res = validatePasswordStrength(val);
    if (!res.valid) {
      ctx.addIssue({
        code: 'custom',
        message: res.reason ?? 'รหัสผ่านไม่ตรงตามมาตรฐานความปลอดภัย',
      });
    }
  });

export const setupWorkspaceSchema = z
  .object({
    adminDisplayName: z.string().trim().min(2).max(80),
    adminEmail: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง').max(120).toLowerCase(),
    adminPassword: strongPasswordSchema,
    provisionDemoAccounts: z.boolean().optional(),
    demoStaffPassword: z.string().optional(),
    demoEmployeePassword: z.string().optional(),
  })
  .strict();

export const registerSchema = z
  .object({
    email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง').max(120).toLowerCase(),
    displayName: z
      .string()
      .trim()
      .min(2, 'กรุณาระบุชื่อ-นามสกุลอย่างน้อย 2 ตัวอักษร')
      .max(80, 'ชื่อ-นามสกุลต้องไม่เกิน 80 ตัวอักษร'),
    department: z.string().trim().min(2, 'กรุณาเลือกแผนก').max(120),
    password: strongPasswordSchema,
    pdpaConsent: z.literal(true, {
      error: 'กรุณายอมรับนโยบายคุ้มครองข้อมูลส่วนบุคคล (PDPA) ก่อนลงทะเบียน',
    }),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง').max(120).toLowerCase(),
    password: z.string().min(1, 'กรุณากรอกรหัสผ่าน').max(128),
  })
  .strict();

export const createUserByAdminSchema = z
  .object({
    email: z.string().trim().email().max(120).toLowerCase(),
    displayName: z.string().trim().min(2).max(80),
    department: z.string().trim().min(2).max(120),
    role: userRoleSchema,
    password: strongPasswordSchema,
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'กรุณากรอกรหัสผ่านปัจจุบัน').max(128),
    newPassword: strongPasswordSchema,
  })
  .strict();

export const adminUpdateUserStatusSchema = z
  .object({
    disabled: z.boolean().optional(),
    unlock: z.boolean().optional(),
  })
  .strict();

export const adminResetPasswordSchema = z
  .object({
    newPassword: strongPasswordSchema,
  })
  .strict();

export const createRequestSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(4, 'กรุณาระบุหัวข้อคำขอ (อย่างน้อย 4 ตัวอักษร)')
      .max(120, 'หัวข้อคำขอต้องไม่เกิน 120 ตัวอักษร'),
    description: z
      .string()
      .trim()
      .min(10, 'กรุณาอธิบายรายละเอียดปัญหาหรือคำขออย่างน้อย 10 ตัวอักษร')
      .max(2500, 'รายละเอียดต้องไม่เกิน 2,500 ตัวอักษร'),
    category: requestCategorySchema.optional(),
    priority: prioritySchema.optional(),
    aiConsentAccepted: z.boolean().optional(),
  })
  .strict();

export const employeeUpdateRequestSchema = z
  .object({
    title: z.string().trim().min(4).max(120),
    description: z.string().trim().min(10).max(2500),
  })
  .strict();

export const staffUpdateRequestSchema = z
  .object({
    status: staffAllowedStatusSchema,
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export const adminManageRequestSchema = z
  .object({
    category: requestCategorySchema.optional(),
    priority: prioritySchema.optional(),
    status: statusSchema.optional(),
    assignedDepartment: z.string().trim().max(120).optional(),
    assignedStaffId: z.string().trim().max(80).optional(),
    confirmAiSuggestion: z.boolean().optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export const commentSchema = z
  .object({
    content: z
      .string()
      .trim()
      .min(2, 'กรุณากรอกข้อความความคิดเห็นก่อนส่ง')
      .max(600, 'ความคิดเห็นต้องไม่เกิน 600 ตัวอักษร'),
  })
  .strict();

export const categoryUpdateSchema = z
  .object({
    id: requestCategorySchema,
    labelTh: z.string().trim().min(2).max(120),
    defaultDepartment: z.string().trim().min(2).max(120),
    description: z.string().trim().min(4).max(300),
    active: z.boolean(),
  })
  .strict();

export const departmentCreateSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
  })
  .strict();

export const departmentUpdateSchema = z
  .object({
    active: z.boolean(),
    name: z.string().trim().min(2).max(120).optional(),
  })
  .strict();

export const sopDraftSchema = z
  .object({
    topic: z
      .string()
      .trim()
      .min(4, 'กรุณาระบุชื่อหัวข้อหรือกระบวนการที่ต้องการร่าง SOP')
      .max(140),
    category: requestCategorySchema,
    context: z.string().trim().max(600).optional(),
  })
  .strict();

export const pdpaRequestCreateSchema = z
  .object({
    type: z.enum(['ACCESS_EXPORT', 'ERASURE']),
    reason: z.string().trim().min(5, 'กรุณาระบุเหตุผลอย่างน้อย 5 ตัวอักษร').max(500),
  })
  .strict();

export const pdpaRequestProcessSchema = z
  .object({
    action: z.enum(['COMPLETE', 'REJECT']),
    adminNote: z.string().trim().max(500).optional(),
  })
  .strict();
