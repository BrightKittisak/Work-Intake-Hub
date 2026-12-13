import { EmployeeRequest, WorkflowStepState } from '../types/request';

/**
 * Computes the 8-step automated request lifecycle state for visual progress tracking.
 */
export function getWorkflowProgress(request: EmployeeRequest): WorkflowStepState[] {
  const isCancelled = request.status === 'ยกเลิก';
  const isCompleted = request.status === 'เสร็จสิ้น';
  const isInProgress =
    request.status === 'กำลังดำเนินการ' || request.status === 'รอข้อมูลเพิ่มเติม';
  const hasAssignedDepartment = Boolean(request.assignedDepartment?.trim());
  const hasAssignedStaff = Boolean(request.assignedStaff?.trim());
  const adminReviewed = request.aiReviewedByAdmin || request.status !== 'รอตรวจสอบ';

  const stepDefinitions: Array<{ title: string; description: string }> = [
    {
      title: 'พนักงานส่งคำขอ',
      description: 'บันทึกคำขอเข้าสู่ระบบพร้อมรายละเอียดและไฟล์แนบ',
    },
    {
      title: 'AI วิเคราะห์และจำแนกประเภท',
      description: 'วิเคราะห์หมวดหมู่ ความเร่งด่วน และสรุปใจความสำคัญอัตโนมัติ',
    },
    {
      title: 'ระบบเสนอหน่วยงานผู้รับผิดชอบ',
      description: `แนะนำหน่วยงาน: ${request.aiAnalysis.suggestedDepartment}`,
    },
    {
      title: 'ผู้ดูแลระบบตรวจสอบและยืนยัน',
      description: 'ตรวจสอบผลการจำแนกของ AI และอนุมัติแผนกผู้รับผิดชอบ',
    },
    {
      title: 'มอบหมายงานให้หน่วยงาน',
      description: hasAssignedStaff
        ? `มอบหมายให้ ${request.assignedStaff}`
        : 'ระบุเจ้าหน้าที่ผู้รับผิดชอบดำเนินการ',
    },
    {
      title: 'เจ้าหน้าที่อัปเดตสถานะ',
      description:
        request.status === 'รอข้อมูลเพิ่มเติม'
          ? 'ขอข้อมูลเพิ่มเติมจากพนักงาน'
          : 'กำลังแก้ไขปัญหาหรือดำเนินการตามคำขอ',
    },
    {
      title: 'แจ้งเตือนความคืบหน้าให้พนักงาน',
      description: 'ส่งการแจ้งเตือนอัปเดตสถานะไปยังพนักงานผู้แจ้ง',
    },
    {
      title: 'ปิดงานเสร็จสิ้น',
      description: 'ดำเนินการครบถ้วนและบันทึกประวัติลงฐานข้อมูล',
    },
  ];

  // Determine highest completed step index (1-based)
  let completedUpTo = 3; // Steps 1-3 happen upon submission + AI analysis

  if (adminReviewed) {
    completedUpTo = 4;
  }
  if (hasAssignedDepartment && hasAssignedStaff) {
    completedUpTo = 5;
  }
  if (isInProgress) {
    completedUpTo = 7;
  }
  if (isCompleted) {
    completedUpTo = 8;
  }

  return stepDefinitions.map((def, idx) => {
    const stepNumber = idx + 1;
    if (isCancelled) {
      return {
        stepNumber,
        title: def.title,
        description: def.description,
        status: stepNumber <= Math.min(completedUpTo, 5) ? 'completed' : 'cancelled',
      };
    }

    if (stepNumber <= completedUpTo) {
      return {
        stepNumber,
        title: def.title,
        description: def.description,
        status: 'completed',
      };
    }

    if (stepNumber === completedUpTo + 1) {
      return {
        stepNumber,
        title: def.title,
        description: def.description,
        status: 'current',
      };
    }

    return {
      stepNumber,
      title: def.title,
      description: def.description,
      status: 'pending',
    };
  });
}
