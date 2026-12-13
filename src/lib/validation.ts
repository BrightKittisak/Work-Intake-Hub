import { z } from 'zod';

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

export const createRequestSchema = z.object({
  employeeName: z
    .string()
    .trim()
    .min(2, 'กรุณาระบุชื่อ-นามสกุลพนักงาน (อย่างน้อย 2 ตัวอักษร)'),
  employeeDepartment: z
    .string()
    .trim()
    .min(2, 'กรุณาเลือกแผนกของพนักงาน'),
  title: z
    .string()
    .trim()
    .min(4, 'กรุณาระบุหัวข้อคำขอ (อย่างน้อย 4 ตัวอักษร)')
    .max(120, 'หัวข้อคำขอต้องไม่เกิน 120 ตัวอักษร'),
  description: z
    .string()
    .trim()
    .min(10, 'กรุณาอธิบายรายละเอียดปัญหาหรือคำขออย่างน้อย 10 ตัวอักษร'),
  category: requestCategorySchema.optional(),
  priority: prioritySchema.optional(),
});

export const editRequestSchema = z.object({
  title: z
    .string()
    .trim()
    .min(4, 'กรุณาระบุหัวข้อคำขอ (อย่างน้อย 4 ตัวอักษร)')
    .max(120, 'หัวข้อคำขอต้องไม่เกิน 120 ตัวอักษร'),
  description: z
    .string()
    .trim()
    .min(10, 'กรุณาอธิบายรายละเอียดคำขออย่างน้อย 10 ตัวอักษร'),
  category: requestCategorySchema,
  priority: prioritySchema,
  status: statusSchema,
  assignedDepartment: z.string().trim().min(1, 'กรุณาระบุหน่วยงานผู้รับผิดชอบ'),
  assignedStaff: z.string().trim(),
});

export const commentSchema = z.object({
  content: z
    .string()
    .trim()
    .min(2, 'กรุณากรอกข้อความความคิดเห็นก่อนส่ง')
    .max(600, 'ความคิดเห็นต้องไม่เกิน 600 ตัวอักษร'),
});

export const sopDraftSchema = z.object({
  topic: z
    .string()
    .trim()
    .min(4, 'กรุณาระบุชื่อหัวข้อหรือกระบวนการที่ต้องการร่าง SOP'),
  category: requestCategorySchema,
  context: z.string().trim().optional(),
});

export type CreateRequestInput = z.infer<typeof createRequestSchema>;
export type EditRequestInput = z.infer<typeof editRequestSchema>;
