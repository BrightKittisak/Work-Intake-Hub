import { EmployeeRequest } from '../types/request';

function escapeCsvCell(value: string): string {
  const clean = value.replace(/\r?\n/g, ' ').replace(/"/g, '""');
  return `"${clean}"`;
}

export function buildRequestsCsv(requests: EmployeeRequest[]): string {
  const headers = [
    'รหัสคำขอ',
    'หัวข้อคำขอ',
    'ผู้แจ้ง',
    'แผนกผู้แจ้ง',
    'หมวดหมู่',
    'ระดับความเร่งด่วน',
    'สถานะ',
    'หน่วยงานที่รับผิดชอบ',
    'เจ้าหน้าที่ผู้ดำเนินการ',
    'แหล่งวิเคราะห์ AI',
    'สรุปจาก AI',
    'วันที่สร้าง',
    'วันที่อัปเดตล่าสุด',
  ];

  const rows = requests.map((req) => [
    req.id,
    req.title,
    req.employeeName,
    req.employeeDepartment,
    req.category,
    req.priority,
    req.status,
    req.assignedDepartment || '-',
    req.assignedStaff || '-',
    req.aiAnalysis.source === 'live' ? 'Live AI' : 'Demo AI',
    req.aiAnalysis.summary,
    req.createdAt,
    req.updatedAt,
  ]);

  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];

  // UTF-8 BOM for clean Thai display in Microsoft Excel
  return '\uFEFF' + csvLines.join('\n');
}

export function downloadRequestsCsv(requests: EmployeeRequest[], filename?: string): void {
  const csvContent = buildRequestsCsv(requests);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateTag = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = filename ?? `employee-requests-report-${dateTag}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
