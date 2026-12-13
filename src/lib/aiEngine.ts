import {
  AIAnalysisResult,
  CATEGORY_SHORT_TH,
  EmployeeRequest,
  PriorityLevel,
  RequestCategory,
  SOPItem,
} from '../types/request';

interface CategoryRule {
  category: RequestCategory;
  department: string;
  keywords: string[];
  actionTemplate: string;
  responseTemplate: string;
}

const CATEGORY_RULES: CategoryRule[] = [
  {
    category: 'IT Support',
    department: 'ฝ่ายไอที (IT Department)',
    keywords: [
      'คอมพิวเตอร์',
      'เปิดไม่ติด',
      'เปิดใช้งานไม่ได้',
      'อินเทอร์เน็ต',
      'wi-fi',
      'wifi',
      'เน็ต',
      'รหัสผ่าน',
      'password',
      'อีเมล',
      'email',
      'ปริ้นเตอร์',
      'เครื่องพิมพ์',
      'vpn',
      'ซอฟต์แวร์',
      'โปรแกรม',
      'หน้าจอ',
      'ค้าง',
      'ช้า',
      'เซิร์ฟเวอร์',
      'ระบบล่ม',
      'โน้ตบุ๊ก',
      'notebook',
      'laptop',
      'printer',
      'network',
      'internet',
      'login',
      'เมาส์',
      'คีย์บอร์ด',
      'it',
      'ไอที',
      'erp',
    ],
    actionTemplate:
      'มอบหมายเจ้าหน้าที่ IT ตรวจสอบอุปกรณ์/ระบบที่เกี่ยวข้องและทดสอบการใช้งานหน้างาน',
    responseTemplate:
      'ได้รับแจ้งปัญหาแล้ว เจ้าหน้าที่ฝ่าย IT จะเข้าตรวจสอบและติดต่อกลับโดยเร็วที่สุด',
  },
  {
    category: 'HR & Personnel',
    department: 'ฝ่ายทรัพยากรบุคคล (HR Department)',
    keywords: [
      'ลางาน',
      'ลาพักร้อน',
      'ลาป่วย',
      'ลากิจ',
      'ลาคลอด',
      'สวัสดิการ',
      'เงินเดือน',
      'รับรองเงินเดือน',
      'สลิป',
      'ประกันสังคม',
      'ประกันกลุ่ม',
      'อบรม',
      'บัตรพนักงาน',
      'สแกนนิ้ว',
      'เข้างาน',
      'โอที',
      'ot',
      'รับรองการทำงาน',
      'พนักงานใหม่',
      'hr',
      'บุคคล',
    ],
    actionTemplate:
      'ส่งต่อเจ้าหน้าที่ฝ่ายบุคคลตรวจสอบสิทธิ์ ข้อมูลทะเบียนประวัติ และอนุมัติตามระเบียบ',
    responseTemplate:
      'ฝ่ายทรัพยากรบุคคลได้รับคำขอแล้ว กำลังตรวจสอบข้อมูลและจะแจ้งผลกลับภายใน 1 วันทำการ',
  },
  {
    category: 'Accounting & Finance',
    department: 'ฝ่ายบัญชีและการเงิน (Accounting & Finance)',
    keywords: [
      'เบิกจ่าย',
      'เบิกเงิน',
      'ใบเสร็จ',
      'ใบกำกับภาษี',
      'ค่าเดินทาง',
      'โอนเงิน',
      'งบประมาณ',
      'บัญชี',
      'ภาษี',
      'วางบิล',
      'เงินยืม',
      'สำรองจ่าย',
      'หัก ณ ที่จ่าย',
      'จ่ายเงิน',
    ],
    actionTemplate:
      'ตรวจสอบความครบถ้วนของเอกสารประกอบการเบิกจ่ายและส่งอนุมัติตามวงเงินที่กำหนด',
    responseTemplate:
      'ฝ่ายบัญชีและการเงินได้รับเอกสารคำขอแล้ว อยู่ระหว่างตรวจสอบความถูกต้องเพื่อดำเนินการตามรอบจ่าย',
  },
  {
    category: 'Procurement',
    department: 'ฝ่ายจัดซื้อจัดจ้าง (Procurement Department)',
    keywords: [
      'สั่งซื้อ',
      'จัดซื้อ',
      'อุปกรณ์สำนักงาน',
      'กระดาษ',
      'หมึกพิมพ์',
      'โทนเนอร์',
      'ใบเสนอราคา',
      'คู่ค้า',
      'พัสดุ',
      'ขอซื้อ',
      'เก้าอี้',
      'โต๊ะทำงาน',
      'เครื่องเขียน',
      'สต็อก',
    ],
    actionTemplate:
      'ตรวจสอบสต็อกคงเหลือ เปรียบเทียบใบเสนอราคาจากคู่ค้า และออกใบสั่งซื้อ (PO)',
    responseTemplate:
      'ฝ่ายจัดซื้อได้รับรายการขอจัดหาแล้ว กำลังตรวจสอบสต็อกและเทียบราคาเพื่อดำเนินการสั่งซื้อ',
  },
  {
    category: 'Maintenance',
    department: 'ฝ่ายอาคารและซ่อมบำรุง (Facilities & Maintenance)',
    keywords: [
      'แอร์',
      'เครื่องปรับอากาศ',
      'ไม่เย็น',
      'น้ำรั่ว',
      'น้ำหยด',
      'ไฟดับ',
      'หลอดไฟ',
      'ปลั๊กไฟ',
      'ห้องน้ำ',
      'ประตู',
      'ลิฟต์',
      'ซ่อม',
      'ชำรุด',
      'พัง',
      'รั่ว',
      'อาคาร',
      'ท่อตัน',
      'กลิ่นเหม็น',
    ],
    actionTemplate:
      'ส่งช่างอาคารเข้าประเมินความเสียหายหน้างาน ตัดแยกความเสี่ยงด้านความปลอดภัย และซ่อมบำรุง',
    responseTemplate:
      'ฝ่ายอาคารและซ่อมบำรุงรับทราบปัญหาแล้ว ช่างเทคนิคจะเข้าตรวจสอบพื้นที่และแจ้งความคืบหน้าให้ทราบ',
  },
  {
    category: 'General Administration',
    department: 'ฝ่ายบริหารงานทั่วไป (General Administration)',
    keywords: [
      'ห้องประชุม',
      'รถบริษัท',
      'ส่งเอกสาร',
      'แมสเซนเจอร์',
      'รับส่ง',
      'แม่บ้าน',
      'ทำความสะอาด',
      'คีย์การ์ด',
      'กุญแจ',
      'ประทับตรา',
      'ที่จอดรถ',
      'ต้อนรับ',
      'รับรองแขก',
    ],
    actionTemplate:
      'ตรวจสอบตารางจอง/คิวบริการงานธุรการ และจัดสรรทรัพยากรหรือพนักงานบริการตามวันเวลาที่ขอ',
    responseTemplate:
      'ฝ่ายบริหารงานทั่วไปได้รับคำขอแล้ว กำลังจัดคิวและประสานงานให้เรียบร้อยตามกำหนด',
  },
];

const HIGH_PRIORITY_KEYWORDS = [
  'เปิดไม่ติด',
  'เปิดใช้งานไม่ได้',
  'ทำงานต่อไม่ได้',
  'ใช้งานไม่ได้',
  'ระบบล่ม',
  'ด่วน',
  'เร่งด่วน',
  'ไฟดับ',
  'น้ำรั่ว',
  'น้ำท่วม',
  'ทั้งแผนก',
  'ลูกค้า',
  'วันนี้',
  'ทันที',
  'เข้าไม่ได้เลย',
  'หยุดชะงัก',
];

const LOW_PRIORITY_KEYWORDS = [
  'สอบถาม',
  'ไม่ด่วน',
  'สัปดาห์หน้า',
  'เดือนหน้า',
  'เพิ่มเติม',
  'สำรอง',
  'ล่วงหน้า',
  'ขอทราบ',
];

function matchesKeyword(text: string, keyword: string): boolean {
  const kw = keyword.toLowerCase();
  if (/^[a-z0-9-]+$/.test(kw)) {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i').test(text);
  }
  return text.includes(kw);
}

export function analyzeRequestWithDemoAI(input: {
  title: string;
  description: string;
  employeeDepartment?: string;
}): AIAnalysisResult {
  const combined = `${input.title} ${input.description}`.toLowerCase();

  let bestRule: CategoryRule | null = null;
  let bestMatches: string[] = [];

  for (const rule of CATEGORY_RULES) {
    const matches = rule.keywords.filter((kw) => matchesKeyword(combined, kw));
    if (matches.length > bestMatches.length) {
      bestMatches = matches;
      bestRule = rule;
    }
  }

  const category: RequestCategory = bestRule ? bestRule.category : 'Other';
  const suggestedDepartment = bestRule
    ? bestRule.department
    : 'ฝ่ายบริหารงานทั่วไป (General Administration)';

  const priorityText = combined.replace(/ไม่\s*เร่งด่วน|ไม่\s*ด่วน/g, ' ');
  const highHits = HIGH_PRIORITY_KEYWORDS.filter((kw) => matchesKeyword(priorityText, kw));
  const lowHits = LOW_PRIORITY_KEYWORDS.filter((kw) => matchesKeyword(combined, kw));

  let priority: PriorityLevel = 'Medium';
  if (highHits.length > 0) {
    priority = 'High';
  } else if (lowHits.length > 0) {
    priority = 'Low';
  }

  const cleanTitle = input.title.trim().replace(/\s+/g, ' ');
  const cleanDesc = input.description.trim().replace(/\s+/g, ' ');
  const descBody =
    cleanDesc.length > 110 ? `${cleanDesc.slice(0, 107)}...` : cleanDesc;
  const summary = descBody
    ? descBody.toLowerCase().startsWith(cleanTitle.toLowerCase())
      ? descBody
      : `${cleanTitle} — ${descBody}`
    : cleanTitle;

  const deptLabel = input.employeeDepartment ? ` (${input.employeeDepartment})` : '';
  const isComputerBootIssue =
    category === 'IT Support' &&
    (combined.includes('เปิดไม่ติด') || combined.includes('เปิดใช้งานไม่ได้')) &&
    (combined.includes('คอมพิวเตอร์') ||
      combined.includes('โน้ตบุ๊ก') ||
      matchesKeyword(combined, 'notebook') ||
      matchesKeyword(combined, 'laptop') ||
      matchesKeyword(combined, 'pc'));

  const enrichedSummary = isComputerBootIssue
    ? `พนักงาน${deptLabel}ไม่สามารถเปิดใช้งานเครื่องคอมพิวเตอร์ได้ ส่งผลให้ไม่สามารถปฏิบัติงานต่อเนื่อง`
    : `สรุปคำขอ${deptLabel}: ${summary}`;

  const recommendedAction = bestRule
    ? `${bestRule.actionTemplate}${priority === 'High' ? ' (แนะนำดำเนินการเร่งด่วนภายใน 2 ชั่วโมง)' : ''}`
    : 'ผู้ดูแลระบบตรวจสอบรายละเอียดเพิ่มเติมและพิจารณาส่งต่อให้หน่วยงานที่เกี่ยวข้อง';

  const suggestedResponse = bestRule
    ? bestRule.responseTemplate
    : 'ได้รับคำขอของคุณเรียบร้อยแล้ว เจ้าหน้าที่ผู้ดูแลจะตรวจสอบและติดต่อกลับโดยเร็ว';

  const allKeywords = Array.from(new Set([...bestMatches, ...highHits, ...lowHits]));
  const confidence = Math.min(0.95, Number((0.68 + allKeywords.length * 0.06).toFixed(2)));

  return {
    category,
    priority,
    summary: enrichedSummary,
    suggestedDepartment,
    recommendedAction,
    suggestedResponse,
    confidence,
    matchedKeywords: allKeywords.slice(0, 6),
    source: 'demo',
    analyzedAt: new Date().toISOString(),
  };
}

export function generateDemoSopDraft(input: {
  topic: string;
  category: RequestCategory;
  context?: string;
}): Omit<SOPItem, 'id' | 'updatedAt'> {
  const deptMap: Record<RequestCategory, string> = {
    'IT Support': 'ฝ่ายไอที (IT Department)',
    'HR & Personnel': 'ฝ่ายทรัพยากรบุคคล (HR Department)',
    'Accounting & Finance': 'ฝ่ายบัญชีและการเงิน (Accounting & Finance)',
    Procurement: 'ฝ่ายจัดซื้อจัดจ้าง (Procurement Department)',
    Maintenance: 'ฝ่ายอาคารและซ่อมบำรุง (Facilities & Maintenance)',
    'General Administration': 'ฝ่ายบริหารงานทั่วไป (General Administration)',
    Other: 'ฝ่ายบริหารงานทั่วไป (General Administration)',
  };

  const dept = deptMap[input.category];
  const extraContext = input.context?.trim()
    ? ` โดยคำนึงถึงบริบท: ${input.context.trim()}`
    : '';

  return {
    title: `ร่าง SOP: ${input.topic.trim()}`,
    category: input.category,
    objective: `กำหนดมาตรฐานขั้นตอนการรับเรื่อง ตรวจสอบ และดำเนินการสำหรับ "${input.topic.trim()}" เพื่อลดระยะเวลารอคอยและให้ตรวจสอบย้อนหลังได้${extraContext}`,
    responsibleDepartment: dept,
    steps: [
      'พนักงานกรอกแบบฟอร์มคำขอในระบบพร้อมระบุรายละเอียดอาการ/ความต้องการและแนบภาพหรือเอกสารประกอบ',
      'ระบบ AI วิเคราะห์หมวดหมู่ ความเร่งด่วน และเสนอหน่วยงานผู้รับผิดชอบอัตโนมัติ',
      `ผู้ดูแลระบบตรวจสอบความถูกต้องและยืนยันมอบหมายงานให้เจ้าหน้าที่${dept}`,
      'เจ้าหน้าที่ผู้รับผิดชอบประเมินงานหน้างานหรือตรวจสอบเอกสาร หากข้อมูลไม่ครบให้เปลี่ยนสถานะเป็น "รอข้อมูลเพิ่มเติม"',
      'ดำเนินการแก้ไขหรือจัดหาให้แล้วเสร็จ บันทึกผลการปฏิบัติงาน และปิดงานเป็นสถานะ "เสร็จสิ้น" พร้อมแจ้งเตือนพนักงาน',
    ],
    requiredInfo: [
      'ชื่อ-นามสกุล และแผนกของพนักงานผู้แจ้ง',
      'รายละเอียดปัญหา สถานที่/หมายเลขอุปกรณ์ หรือวันที่ต้องการใช้งาน',
      'ภาพถ่ายหน้าจอ อาการชำรุด หรือเอกสารอนุมัติประกอบ (ถ้ามี)',
    ],
    expectedOutcome:
      'คำขอได้รับการคัดกรองและมอบหมายอย่างเป็นระบบ มีผู้รับผิดชอบชัดเจน และพนักงานรับทราบความคืบหน้าทุกขั้นตอน',
    source: 'demo_ai_draft',
    requiresReview: true,
  };
}

export interface RecurringIssueCluster {
  id: string;
  label: string;
  category: RequestCategory;
  count: number;
  requestIds: string[];
  departmentsAffected: string[];
  recommendation: string;
}

export interface OperationalInsights {
  summary: {
    total: number;
    pending: number;
    inProgress: number;
    completed: number;
    cancelled: number;
    highPriority: number;
    avgResolutionHours: number;
    aiReviewedRate: number;
  };
  categoryBreakdown: Array<{
    category: RequestCategory;
    name: string;
    count: number;
  }>;
  departmentWorkload: Array<{
    department: string;
    shortName: string;
    total: number;
    active: number;
    completed: number;
  }>;
  monthlyTrends: Array<{
    month: string;
    requests: number;
    completed: number;
  }>;
  recurringIssues: RecurringIssueCluster[];
  topDepartmentByVolume: { department: string; count: number } | null;
  topCategory: { category: string; count: number } | null;
  pendingBreakdown: Array<{ status: string; count: number }>;
  operationalRecommendations: string[];
}

const RECURRING_PATTERNS: Array<{
  id: string;
  label: string;
  category: RequestCategory;
  keywords: string[];
  recommendation: string;
}> = [
  {
    id: 'rec-computer-hardware',
    label: 'คอมพิวเตอร์เปิดไม่ติด / เครื่องค้างทำงานไม่ได้',
    category: 'IT Support',
    keywords: ['คอมพิวเตอร์', 'เปิดไม่ติด', 'เปิดใช้งานไม่ได้', 'ค้าง', 'ช้ามาก'],
    recommendation:
      'พบการแจ้งปัญหาเครื่องคอมพิวเตอร์ซ้ำหลายแผนก ควรจัดรอบตรวจเช็กสุขภาพฮาร์ดแวร์และสำรองเครื่องทดแทนสำหรับงานบัญชีและการเงิน',
  },
  {
    id: 'rec-printer-network',
    label: 'เครื่องพิมพ์ส่วนกลางขัดข้อง / พิมพ์ไม่ออก',
    category: 'IT Support',
    keywords: ['ปริ้นเตอร์', 'เครื่องพิมพ์', 'พิมพ์ไม่ออก', 'กระดาษติด'],
    recommendation:
      'เครื่องพิมพ์ส่วนกลางมีปัญหาซ้ำ ควรทำแผนบำรุงรักษาเชิงป้องกัน (PM) รายเดือนและติดคู่มือแก้ไขเบื้องต้นหน้าจุดพิมพ์',
  },
  {
    id: 'rec-ac-maintenance',
    label: 'ระบบปรับอากาศไม่เย็น / น้ำแอร์หยด',
    category: 'Maintenance',
    keywords: ['แอร์', 'เครื่องปรับอากาศ', 'ไม่เย็น', 'น้ำหยด'],
    recommendation:
      'พบแจ้งซ่อมเครื่องปรับอากาศหลายครั้งในโซนสำนักงาน ควรวางรอบล้างแอร์และตรวจเช็กท่อน้ำทิ้งพร้อมกันทั้งชั้น',
  },
  {
    id: 'rec-expense-reimbursement',
    label: 'เอกสารเบิกจ่าย / ใบกำกับภาษีไม่ครบถ้วน',
    category: 'Accounting & Finance',
    keywords: ['เบิก', 'ใบกำกับภาษี', 'ใบเสร็จ', 'สำรองจ่าย'],
    recommendation:
      'ควรเพิ่มรายการตรวจสอบเอกสารบังคับ (Checklist) ในฟอร์มคำขอบัญชีเพื่อลดการตีกลับเพื่อขอข้อมูลเพิ่มเติม',
  },
];

export function computeOperationalInsights(requests: EmployeeRequest[]): OperationalInsights {
  const total = requests.length;
  const pending = requests.filter(
    (r) => r.status === 'รอตรวจสอบ' || r.status === 'รอมอบหมาย' || r.status === 'รอข้อมูลเพิ่มเติม',
  ).length;
  const inProgress = requests.filter((r) => r.status === 'กำลังดำเนินการ').length;
  const completedList = requests.filter((r) => r.status === 'เสร็จสิ้น');
  const completed = completedList.length;
  const cancelled = requests.filter((r) => r.status === 'ยกเลิก').length;
  const highPriority = requests.filter(
    (r) => r.priority === 'High' && r.status !== 'เสร็จสิ้น' && r.status !== 'ยกเลิก',
  ).length;

  // Average resolution time in hours (only across resolved items that have valid timestamps)
  const resolutionDurations = completedList
    .map((r) => {
      const end = r.resolvedAt ? new Date(r.resolvedAt).getTime() : new Date(r.updatedAt).getTime();
      const start = new Date(r.createdAt).getTime();
      const hours = (end - start) / (1000 * 60 * 60);
      return Number.isFinite(hours) && hours >= 0 ? hours : null;
    })
    .filter((v): v is number => v !== null);

  const avgResolutionHours =
    resolutionDurations.length > 0
      ? Number(
          (
            resolutionDurations.reduce((acc, v) => acc + v, 0) / resolutionDurations.length
          ).toFixed(1),
        )
      : 0;

  const reviewedCount = requests.filter((r) => r.aiReviewedByAdmin).length;
  const aiReviewedRate = total > 0 ? Math.round((reviewedCount / total) * 100) : 0;

  // Category Breakdown
  const catMap = new Map<RequestCategory, number>();
  for (const r of requests) {
    catMap.set(r.category, (catMap.get(r.category) ?? 0) + 1);
  }
  const categoryBreakdown = Array.from(catMap.entries())
    .map(([category, count]) => ({
      category,
      name: CATEGORY_SHORT_TH[category],
      count,
    }))
    .sort((a, b) => b.count - a.count);

  // Department Workload (based on assignedDepartment, fallback to suggestedDepartment)
  const deptMap = new Map<string, { total: number; active: number; completed: number }>();
  for (const r of requests) {
    const dept = r.assignedDepartment || r.aiAnalysis.suggestedDepartment || 'ไม่ระบุหน่วยงาน';
    const curr = deptMap.get(dept) ?? { total: 0, active: 0, completed: 0 };
    curr.total += 1;
    if (r.status === 'เสร็จสิ้น') {
      curr.completed += 1;
    } else if (r.status !== 'ยกเลิก') {
      curr.active += 1;
    }
    deptMap.set(dept, curr);
  }
  const departmentWorkload = Array.from(deptMap.entries())
    .map(([department, counts]) => ({
      department,
      shortName: department.replace(/\s*\(.*?\)\s*/g, '').replace('ฝ่าย', ''),
      ...counts,
    }))
    .sort((a, b) => b.total - a.total);

  // Monthly Trends (grouped by YYYY-MM sorted chronologically)
  const monthNamesTh = [
    'ม.ค.',
    'ก.พ.',
    'มี.ค.',
    'เม.ย.',
    'พ.ค.',
    'มิ.ย.',
    'ก.ค.',
    'ส.ค.',
    'ก.ย.',
    'ต.ค.',
    'พ.ย.',
    'ธ.ค.',
  ];
  const monthMap = new Map<string, { requests: number; completed: number }>();
  for (const r of requests) {
    const d = new Date(r.createdAt);
    if (Number.isNaN(d.getTime())) continue;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const curr = monthMap.get(key) ?? { requests: 0, completed: 0 };
    curr.requests += 1;
    if (r.status === 'เสร็จสิ้น') {
      curr.completed += 1;
    }
    monthMap.set(key, curr);
  }
  const monthlyTrends = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, counts]) => {
      const [yearStr, monthStr] = key.split('-');
      const monthIdx = Number(monthStr) - 1;
      const thaiYearShort = String((Number(yearStr) + 543) % 100);
      return {
        month: `${monthNamesTh[monthIdx] ?? monthStr} ${thaiYearShort}`,
        ...counts,
      };
    });

  // Recurring Issues
  const recurringIssues: RecurringIssueCluster[] = RECURRING_PATTERNS.map((pattern) => {
    const matched = requests.filter((r) => {
      const text = `${r.title} ${r.description}`.toLowerCase();
      return (
        r.category === pattern.category &&
        pattern.keywords.some((kw) => text.includes(kw.toLowerCase()))
      );
    });
    return {
      id: pattern.id,
      label: pattern.label,
      category: pattern.category,
      count: matched.length,
      requestIds: matched.map((m) => m.id),
      departmentsAffected: Array.from(new Set(matched.map((m) => m.employeeDepartment))),
      recommendation: pattern.recommendation,
    };
  })
    .filter((cluster) => cluster.count >= 2)
    .sort((a, b) => b.count - a.count);

  // Employee submitting department volume
  const requesterDeptCounts = new Map<string, number>();
  for (const r of requests) {
    requesterDeptCounts.set(
      r.employeeDepartment,
      (requesterDeptCounts.get(r.employeeDepartment) ?? 0) + 1,
    );
  }
  const topReqDept = Array.from(requesterDeptCounts.entries()).sort((a, b) => b[1] - a[1])[0];

  const pendingStatuses = ['รอตรวจสอบ', 'รอมอบหมาย', 'รอข้อมูลเพิ่มเติม', 'กำลังดำเนินการ'] as const;
  const pendingBreakdown = pendingStatuses.map((st) => ({
    status: st,
    count: requests.filter((r) => r.status === st).length,
  }));

  const operationalRecommendations: string[] = [];
  if (categoryBreakdown[0]) {
    operationalRecommendations.push(
      `พบว่าคำขอหมวด "${categoryBreakdown[0].name}" มีสัดส่วนสูงสุด (${categoryBreakdown[0].count} รายการ) ควรจัดทำคู่มือแก้ไขปัญหาเบื้องต้นแบบ Self-Service เพื่อลดภาระงานซ้ำซ้อน`,
    );
  }
  for (const rec of recurringIssues.slice(0, 2)) {
    operationalRecommendations.push(rec.recommendation);
  }
  if (highPriority > 0) {
    operationalRecommendations.push(
      `มีคำขอความเร่งด่วนสูงที่ยังไม่ปิดงาน ${highPriority} รายการ ควรจัดลำดับคิวให้เจ้าหน้าที่รับเรื่องตรวจสอบภายในวันทำการนี้`,
    );
  }

  return {
    summary: {
      total,
      pending,
      inProgress,
      completed,
      cancelled,
      highPriority,
      avgResolutionHours,
      aiReviewedRate,
    },
    categoryBreakdown,
    departmentWorkload,
    monthlyTrends,
    recurringIssues,
    topDepartmentByVolume: topReqDept
      ? { department: topReqDept[0], count: topReqDept[1] }
      : null,
    topCategory: categoryBreakdown[0]
      ? { category: categoryBreakdown[0].name, count: categoryBreakdown[0].count }
      : null,
    pendingBreakdown,
    operationalRecommendations,
  };
}
