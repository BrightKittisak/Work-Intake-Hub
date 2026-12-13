import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  Paperclip,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { readStorageJson, removeStorageKey, writeStorageJson } from '../lib/storage';
import {
  CATEGORY_LABELS_TH,
  PRIORITY_LABELS_TH,
  type AuthUser,
  type CategoryDefinition,
  type DepartmentDefinition,
  type EmployeeRequest,
  type PriorityLevel,
  type RequestCategory,
} from '../types/request';

interface CreateRequestViewProps {
  currentUser: AuthUser;
  categories: CategoryDefinition[];
  departments: DepartmentDefinition[];
  onCreated: (request: EmployeeRequest, warning?: string) => void;
  onViewRequest: (request: EmployeeRequest) => void;
  onNavigateRequests: () => void;
}

interface RequestDraft {
  title: string;
  description: string;
  category: RequestCategory | '';
  priority: PriorityLevel | '';
  department: string;
  aiConsentAccepted: boolean;
}

const QUICK_STARTERS: Array<{
  label: string;
  title: string;
  description: string;
  category: RequestCategory;
}> = [
  {
    label: 'แจ้งซ่อมคอม / Wi-Fi',
    title: 'อุปกรณ์คอมพิวเตอร์หรืออินเทอร์เน็ตใช้งานไม่ได้',
    description: 'สถานที่/ชั้น: ... อาการที่พบ: ... เวลาที่เริ่มเกิดปัญหา: ...',
    category: 'IT Support',
  },
  {
    label: 'เบิกค่าใช้จ่าย',
    title: 'ขอเบิกจ่ายค่าใช้จ่ายปฏิบัติงานและแนบใบเสร็จ',
    description: 'รายการค่าใช้จ่าย: ... วันที่เกิดรายการ: ... ยอดเงินรวมและเอกสารแนบ: ...',
    category: 'Accounting & Finance',
  },
  {
    label: 'ขอวันลา / เอกสาร HR',
    title: 'ขออนุมัติวันลาหรือหนังสือรับรองการทำงาน',
    description: 'ประเภทคำขอ: ... ช่วงวันที่ต้องการ: ... เหตุผลหรือภาษาเอกสารที่ต้องการ: ...',
    category: 'HR & Personnel',
  },
  {
    label: 'ซ่อมแอร์ / อาคาร',
    title: 'แจ้งซ่อมระบบปรับอากาศหรืออุปกรณ์ภายในอาคาร',
    description: 'โซน/ห้องที่พบปัญหา: ... ลักษณะอาการ: ... ระดับผลกระทบต่อการทำงาน: ...',
    category: 'Maintenance',
  },
];

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'application/pdf']);
const ALLOWED_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.pdf'];

const AI_PIPELINE_STEPS = [
  'รับข้อความคำร้องและตรวจสอบไฟล์แนบ (Magic Bytes)',
  'ตัดข้อมูลส่วนบุคคล (PII Redaction) ก่อนส่งประมวลผล',
  'จำแนกประเภทคำร้องและประเมินความเร่งด่วนตาม SLA',
  'สร้างสรุปปัญหา แผนกที่แนะนำ และร่างคำตอบเบื้องต้น',
  'ส่งต่อผู้ดูแลระบบตรวจสอบยืนยัน (Human-in-the-Loop)',
];

export const CreateRequestView: React.FC<CreateRequestViewProps> = ({
  currentUser,
  categories,
  departments,
  onCreated,
  onViewRequest,
  onNavigateRequests,
}) => {
  const draftKey = `rf_request_draft_${currentUser.id}`;
  const initialDraft = readStorageJson<RequestDraft>(draftKey, {
    title: '',
    description: '',
    category: '',
    priority: '',
    department: currentUser.department,
    aiConsentAccepted: true,
  });

  const [requesterDept, setRequesterDept] = useState(
    initialDraft.department || currentUser.department,
  );
  const [title, setTitle] = useState(initialDraft.title ?? '');
  const [description, setDescription] = useState(initialDraft.description ?? '');
  const [category, setCategory] = useState<RequestCategory | ''>(initialDraft.category ?? '');
  const [priority, setPriority] = useState<PriorityLevel | ''>(initialDraft.priority ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [aiConsentAccepted, setAiConsentAccepted] = useState(
    initialDraft.aiConsentAccepted ?? true,
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedRequest, setSubmittedRequest] = useState<EmployeeRequest | null>(null);
  const [providerWarning, setProviderWarning] = useState<string | undefined>(undefined);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeCategories = categories.filter((c) => c.active);
  const deptOptions = departments.length > 0
    ? departments.map((d) => d.name)
    : [currentUser.department];

  useEffect(() => {
    writeStorageJson<RequestDraft>(draftKey, {
      title,
      description,
      category,
      priority,
      department: requesterDept,
      aiConsentAccepted,
    });
  }, [draftKey, title, description, category, priority, requesterDept, aiConsentAccepted]);

  const validateAndSelectFile = (selected: File | null) => {
    setError(null);
    if (!selected) {
      setFile(null);
      return;
    }
    if (selected.size > MAX_BYTES) {
      setError('ไฟล์แนบต้องมีขนาดไม่เกิน 2 MB');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setFile(null);
      return;
    }
    const lowerName = selected.name.toLowerCase();
    const hasAllowedExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    const typeAllowed = ALLOWED_TYPES.has(selected.type) || (selected.type === '' && hasAllowedExt);
    if (!typeAllowed) {
      setError('อนุญาตเฉพาะไฟล์ภาพ PNG, JPG, WebP หรือเอกสาร PDF เท่านั้น');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setFile(null);
      return;
    }
    setFile(selected);
  };

  const handleClearFile = () => {
    setFile(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleClearDraft = () => {
    setTitle('');
    setDescription('');
    setCategory('');
    setPriority('');
    setRequesterDept(currentUser.department);
    setAiConsentAccepted(true);
    handleClearFile();
    removeStorageKey(draftKey);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (title.trim().length < 4) {
      setError('กรุณาระบุหัวข้อคำร้องอย่างน้อย 4 ตัวอักษร');
      return;
    }
    if (description.trim().length < 10) {
      setError('กรุณาระบุรายละเอียดปัญหาอย่างน้อย 10 ตัวอักษร');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.createRequest({
        title,
        description,
        category: category || undefined,
        priority: priority || undefined,
        aiConsentAccepted,
        attachment: file,
      });
      removeStorageKey(draftKey);
      setSubmittedRequest(res.request);
      setProviderWarning(res.providerWarning);
      onCreated(res.request, res.providerWarning);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถส่งคำร้องได้');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateAnother = () => {
    setSubmittedRequest(null);
    setProviderWarning(undefined);
    handleClearDraft();
  };

  if (submittedRequest) {
    return (
      <div className="max-w-3xl mx-auto bg-white border border-[#E7E9E1] rounded-2xl shadow-[0_1px_3px_rgba(38,38,38,0.04)] p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-3.5 border-b border-[#E7E9E1] pb-5">
          <div className="w-11 h-11 rounded-xl bg-[#EDF5DE] border border-[#CFE4A8] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5 text-[#426B00]" />
          </div>
          <div className="space-y-1">
            <div className="text-[13px] font-mono font-semibold text-[#503D3D]">
              บันทึกคำร้องสำเร็จ · {submittedRequest.id}
            </div>
            <h1 className="text-xl font-semibold text-[#262626]">
              ระบบได้รับคำร้องและวิเคราะห์เบื้องต้นด้วย AI เรียบร้อยแล้ว
            </h1>
            <p className="text-[13px] text-[#737373]">
              คำร้องถูกส่งเข้าคิวรอผู้ดูแลระบบตรวจสอบยืนยันคำแนะนำ AI และมอบหมายเจ้าหน้าที่ที่เกี่ยวข้อง
            </p>
          </div>
        </div>

        {providerWarning && (
          <div className="bg-[#FDF6EB] border border-[#F2D9B1] text-[#9A630E] text-[13px] px-4 py-3 rounded-xl">
            {providerWarning}
          </div>
        )}

        <div className="border border-[#E7E9E1] rounded-xl overflow-hidden text-[13px] divide-y divide-[#E7E9E1]">
          <div className="bg-[#EDF5DE]/60 p-4 sm:p-5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[#262626] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#76B900] shrink-0" />
                <span>ผลการคัดกรองเบื้องต้น (AI-generated suggestion)</span>
              </span>
              <span className="font-mono tabular-nums text-xs text-[#5C6258]">
                ความมั่นใจ {Math.round(submittedRequest.aiAnalysis.confidence * 100)}%
              </span>
            </div>
            <p className="text-[14px] text-[#262626] leading-relaxed">
              {submittedRequest.aiAnalysis.summary}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 bg-[#E7E9E1] gap-px">
            <div className="bg-white p-4">
              <div className="text-xs text-[#737373]">หมวดหมู่ที่แนะนำ</div>
              <div className="font-semibold text-[#262626] mt-1">
                {CATEGORY_LABELS_TH[submittedRequest.aiAnalysis.category]}
              </div>
            </div>
            <div className="bg-white p-4">
              <div className="text-xs text-[#737373]">ระดับความเร่งด่วน</div>
              <div className="font-semibold text-[#262626] mt-1">
                {PRIORITY_LABELS_TH[submittedRequest.aiAnalysis.priority]}
              </div>
            </div>
            <div className="bg-white p-4">
              <div className="text-xs text-[#737373]">หน่วยงานที่ AI เสนอ</div>
              <div className="font-semibold text-[#262626] mt-1">
                {submittedRequest.aiAnalysis.suggestedDepartment.replace(/\s*\(.*?\)\s*/g, '')}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={handleCreateAnother}
            className="min-h-[42px] px-4 py-2 text-[13px] font-semibold text-[#262626] bg-[#F5F6F0] hover:bg-[#EAECE3] border border-[#E7E9E1] rounded-xl transition-colors"
          >
            สร้างคำร้องใหม่อีกครั้ง
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onNavigateRequests}
              className="min-h-[42px] px-4 py-2 text-[13px] font-semibold text-[#262626] bg-white border border-[#E7E9E1] hover:bg-[#F5F6F0] rounded-xl transition-colors"
            >
              ดูคำร้องทั้งหมด
            </button>
            <button
              type="button"
              onClick={() => onViewRequest(submittedRequest)}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold text-white bg-[#426B00] hover:bg-[#355600] rounded-xl transition-colors shadow-xs"
            >
              <span>เปิดดูรายละเอียดคำร้อง</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-[#262626] leading-tight">
          สร้างคำร้องใหม่
        </h1>
        <p className="text-[14px] text-[#5C6258] mt-1">
          กรอกข้อมูลปัญหาหรือความต้องการเป็นภาษาไทย ระบบ AI จะช่วยคัดกรองและสรุปประเด็นก่อนผู้ดูแลตรวจสอบยืนยัน
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form Card */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 bg-white border border-[#E7E9E1] rounded-2xl shadow-[0_1px_3px_rgba(38,38,38,0.04)] p-5 sm:p-6 space-y-5"
        >
          {/* Quick Starters */}
          <div className="space-y-2.5 pb-4 border-b border-[#E7E9E1]">
            <div className="text-[13px] font-semibold text-[#5C6258]">
              เทมเพลตเริ่มเรื่องด่วน (คลิกเพื่อเติมโครงข้อความอัตโนมัติ)
            </div>
            <div className="flex flex-wrap gap-2">
              {QUICK_STARTERS.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => {
                    setTitle(tpl.title);
                    setDescription(tpl.description);
                    setCategory(tpl.category);
                  }}
                  className="min-h-[36px] px-3.5 py-1.5 text-[13px] font-medium text-[#262626] bg-[#F5F6F0] hover:bg-[#EDF5DE] border border-[#E7E9E1] hover:border-[#CFE4A8] hover:text-[#426B00] rounded-xl whitespace-nowrap shrink-0 transition-colors"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="bg-[#FDF1F1] border border-[#F3C5C5] text-[#B33A3A] text-[13px] px-4 py-3 rounded-xl"
            >
              {error}
            </div>
          )}

          {/* Field 1 & 2: ชื่อผู้แจ้ง & แผนก */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="create-requester-name" className="block text-[13px] font-semibold text-[#262626] mb-1.5">
                ชื่อผู้แจ้ง <span className="text-[#DC5555]">*</span>
              </label>
              <input
                id="create-requester-name"
                type="text"
                value={currentUser.displayName}
                readOnly
                className="w-full min-h-[44px] px-3.5 py-2 text-[14px] bg-[#F5F6F0] border border-[#E7E9E1] rounded-xl text-[#262626] cursor-default"
              />
              <p className="text-xs text-[#737373] mt-1">ผูกกับบัญชีองค์กรที่ยืนยันตัวตนแล้ว</p>
            </div>

            <div>
              <label htmlFor="create-requester-dept" className="block text-[13px] font-semibold text-[#262626] mb-1.5">
                แผนก <span className="text-[#DC5555]">*</span>
              </label>
              <select
                id="create-requester-dept"
                value={requesterDept}
                onChange={(e) => setRequesterDept(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-[14px] bg-[#F5F6F0] border border-[#E7E9E1] rounded-xl text-[#262626] focus:bg-white focus:outline-none focus:border-[#426B00] focus:ring-2 focus:ring-[#76B900]/20 transition-colors"
              >
                {deptOptions.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Field 3: หัวข้อคำร้อง */}
          <div>
            <label htmlFor="create-title" className="block text-[13px] font-semibold text-[#262626] mb-1.5">
              หัวข้อคำร้อง <span className="text-[#DC5555]">*</span>
            </label>
            <input
              id="create-title"
              type="text"
              required
              minLength={4}
              maxLength={120}
              placeholder="เช่น เครื่องพิมพ์ชั้น 3 พิมพ์ไม่ออก หรือ ขอรีเซ็ตรหัสผ่าน ERP"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 text-[14px] bg-[#F5F6F0] border border-[#E7E9E1] rounded-xl text-[#262626] placeholder:text-[#737373] focus:bg-white focus:outline-none focus:border-[#426B00] focus:ring-2 focus:ring-[#76B900]/20 transition-colors"
            />
            <div className="flex justify-between text-xs text-[#737373] mt-1">
              <span>ระบุ 4–120 ตัวอักษร</span>
              <span className="font-mono tabular-nums">{title.length}/120</span>
            </div>
          </div>

          {/* Field 4: รายละเอียดปัญหา */}
          <div>
            <label htmlFor="create-desc" className="block text-[13px] font-semibold text-[#262626] mb-1.5">
              รายละเอียดปัญหา <span className="text-[#DC5555]">*</span>
            </label>
            <textarea
              id="create-desc"
              required
              minLength={10}
              maxLength={2500}
              rows={5}
              placeholder="อธิบายอาการ สถานที่/ห้องประชุม หรือกำหนดเวลาที่ต้องการ (หลีกเลี่ยงการกรอกรหัสผ่านส่วนตัวลงในข้อความ)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2.5 text-[14px] bg-[#F5F6F0] border border-[#E7E9E1] rounded-xl text-[#262626] placeholder:text-[#737373] focus:bg-white focus:outline-none focus:border-[#426B00] focus:ring-2 focus:ring-[#76B900]/20 transition-colors"
            />
            <div className="flex justify-between text-xs text-[#737373] mt-1">
              <span>ระบุอย่างน้อย 10 ตัวอักษร</span>
              <span className="font-mono tabular-nums">{description.length}/2500</span>
            </div>
          </div>

          {/* Field 5 & 6: ประเภทคำร้อง & ระดับความเร่งด่วน */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="create-cat" className="block text-[13px] font-semibold text-[#262626] mb-1.5">
                ประเภทคำร้อง
              </label>
              <select
                id="create-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as RequestCategory | '')}
                className="w-full min-h-[44px] px-3.5 py-2 text-[14px] bg-[#F5F6F0] border border-[#E7E9E1] rounded-xl text-[#262626] focus:bg-white focus:outline-none focus:border-[#426B00] focus:ring-2 focus:ring-[#76B900]/20 transition-colors"
              >
                <option value="">ให้ AI ช่วยจำแนกอัตโนมัติ</option>
                {activeCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {CATEGORY_LABELS_TH[c.id]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="create-prio" className="block text-[13px] font-semibold text-[#262626] mb-1.5">
                ระดับความเร่งด่วน
              </label>
              <select
                id="create-prio"
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel | '')}
                className="w-full min-h-[44px] px-3.5 py-2 text-[14px] bg-[#F5F6F0] border border-[#E7E9E1] rounded-xl text-[#262626] focus:bg-white focus:outline-none focus:border-[#426B00] focus:ring-2 focus:ring-[#76B900]/20 transition-colors"
              >
                <option value="">ให้ AI ช่วยประเมินตามผลกระทบ</option>
                <option value="High">เร่งด่วนสูง (High · SLA 4 ชม.)</option>
                <option value="Medium">ปานกลาง (Medium · SLA 24 ชม.)</option>
                <option value="Low">ต่ำ (Low · SLA 72 ชม.)</option>
              </select>
            </div>
          </div>

          {/* Field 7: ไฟล์แนบ Drag-and-Drop */}
          <div>
            <label htmlFor="create-file" className="block text-[13px] font-semibold text-[#262626] mb-1.5">
              ไฟล์แนบ (PNG, JPG, WebP หรือ PDF ไม่เกิน 2 MB)
            </label>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const dropped = e.dataTransfer.files?.[0] ?? null;
                validateAndSelectFile(dropped);
              }}
              className={`border-2 border-dashed rounded-xl p-5 text-center transition-colors ${
                dragOver
                  ? 'border-[#76B900] bg-[#EDF5DE]'
                  : 'border-[#E7E9E1] bg-[#F5F6F0] hover:border-[#CFE4A8]'
              }`}
            >
              <UploadCloud className="w-6 h-6 text-[#426B00] mx-auto mb-2" />
              <p className="text-[13px] font-medium text-[#262626]">
                ลากไฟล์มาวางที่นี่ หรือเลือกไฟล์จากเครื่องของคุณ
              </p>
              <p className="text-xs text-[#737373] mt-1">
                เซิร์ฟเวอร์ตรวจสอบ Magic Bytes เพื่อป้องกันไฟล์ปลอมแปลงทุกครั้ง
              </p>
              <div className="mt-3 flex justify-center">
                <label
                  htmlFor="create-file"
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[13px] font-semibold text-[#262626] bg-white border border-[#E7E9E1] hover:bg-[#EDF5DE] hover:border-[#CFE4A8] rounded-lg cursor-pointer transition-colors"
                >
                  <Paperclip className="w-3.5 h-3.5 text-[#426B00]" />
                  <span>เลือกไฟล์แนบ</span>
                </label>
                <input
                  ref={fileInputRef}
                  id="create-file"
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.pdf"
                  onChange={(e) => validateAndSelectFile(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
              </div>
            </div>

            {file && (
              <div className="mt-2.5 flex items-center justify-between gap-3 bg-[#EDF5DE] border border-[#CFE4A8] rounded-xl px-3.5 py-2.5 text-[13px]">
                <div className="flex items-center gap-2 min-w-0 text-[#426B00] font-medium">
                  <FileText className="w-4 h-4 shrink-0" />
                  <span className="truncate">{file.name}</span>
                  <span className="font-mono text-xs shrink-0">
                    ({Math.max(1, Math.round(file.size / 1024))} KB)
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="นำไฟล์แนบออก"
                  onClick={handleClearFile}
                  className="text-[#737373] hover:text-[#DC5555] p-1 rounded"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Consent & Actions */}
          <div className="bg-[#F5F6F0] border border-[#E7E9E1] rounded-xl p-4 space-y-2 text-[13px]">
            <label className="flex items-start gap-2.5 text-[#262626] cursor-pointer leading-relaxed">
              <input
                type="checkbox"
                checked={aiConsentAccepted}
                onChange={(e) => setAiConsentAccepted(e.target.checked)}
                className="mt-0.5 rounded border-[#E7E9E1] w-4 h-4 accent-[#426B00]"
              />
              <span>
                รับทราบการให้ AI ช่วยคัดกรองและสรุปประเด็นเบื้องต้น โดยระบบจะตัดข้อมูลส่วนบุคคลอัตโนมัติและต้องผ่านการยืนยันจากผู้ดูแลระบบทุกครั้ง
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E7E9E1]">
            {title || description || category || priority ? (
              <button
                type="button"
                onClick={handleClearDraft}
                className="text-[13px] font-medium text-[#737373] hover:text-[#262626] underline"
              >
                ล้างข้อความร่าง
              </button>
            ) : (
              <span className="text-xs text-[#737373]">บันทึกร่างอัตโนมัติในเบราว์เซอร์</span>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-semibold text-white bg-[#426B00] hover:bg-[#355600] disabled:opacity-60 rounded-xl transition-colors shadow-xs"
            >
              <Sparkles className="w-4 h-4" />
              <span>{submitting ? 'กำลังส่งและให้ AI วิเคราะห์...' : 'ส่งคำร้องเข้าสู่ระบบ'}</span>
            </button>
          </div>
        </form>

        {/* Right Side: AI Assistance Panel */}
        <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
          <div className="bg-white border border-[#E7E9E1] rounded-2xl shadow-[0_1px_3px_rgba(38,38,38,0.04)] p-5 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-[#E7E9E1] pb-3.5">
              <Sparkles className="w-4 h-4 text-[#76B900] shrink-0" />
              <div>
                <h2 className="text-[15px] font-semibold text-[#262626]">
                  AI Analysis Pipeline
                </h2>
                <p className="text-xs text-[#737373] mt-0.5">
                  ขั้นตอนการคัดกรองอัตโนมัติเมื่อคุณกดส่งคำร้อง
                </p>
              </div>
            </div>

            <ol className="divide-y divide-[#E7E9E1]">
              {AI_PIPELINE_STEPS.map((step, index) => {
                const active = submitting && index <= 2;
                return (
                  <li
                    key={step}
                    className={`flex items-start gap-2.5 py-2.5 px-2 -mx-2 rounded-lg text-[13px] transition-colors ${
                      active
                        ? 'bg-[#EDF5DE] text-[#262626]'
                        : 'text-[#5C6258]'
                    }`}
                  >
                    <span className="font-mono tabular-nums font-semibold text-[#426B00] shrink-0">
                      0{index + 1}
                    </span>
                    <span className="leading-relaxed">{step}</span>
                  </li>
                );
              })}
            </ol>

            <div className="border-t border-[#E7E9E1] pt-3.5 space-y-1.5 text-[13px]">
              <div className="flex items-center gap-1.5 font-semibold text-[#426B00]">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>มาตรฐานความปลอดภัย PDPA & AI</span>
              </div>
              <p className="text-[#5C6258] leading-relaxed text-[13px]">
                ระบบปิดบังเบอร์โทร อีเมล เลขบัตรประชาชน และรหัสลับโดยอัตโนมัติก่อนส่งให้ AI
                และผลจาก AI เป็นเพียงคำแนะนำเพื่อให้ผู้ดูแลระบบตัดสินใจยืนยันเท่านั้น
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
