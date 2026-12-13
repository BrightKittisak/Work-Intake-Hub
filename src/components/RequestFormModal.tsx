import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Paperclip, ShieldAlert, UploadCloud, X } from 'lucide-react';
import { api } from '../api/client';
import { readStorageJson, removeStorageKey, writeStorageJson } from '../lib/storage';
import {
  CATEGORY_LABELS_TH,
  type CategoryDefinition,
  type EmployeeRequest,
  type PriorityLevel,
  type RequestCategory,
} from '../types/request';

interface RequestFormModalProps {
  userId: string;
  categories: CategoryDefinition[];
  onClose: () => void;
  onCreated: (request: EmployeeRequest, warning?: string) => void;
}

interface RequestDraft {
  title: string;
  description: string;
  category: RequestCategory | '';
  priority: PriorityLevel | '';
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

export const RequestFormModal: React.FC<RequestFormModalProps> = ({
  userId,
  categories,
  onClose,
  onCreated,
}) => {
  const draftKey = `rf_request_draft_${userId}`;
  const initialDraft = readStorageJson<RequestDraft>(draftKey, {
    title: '',
    description: '',
    category: '',
    priority: '',
    aiConsentAccepted: true,
  });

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
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeCategories = categories.filter((c) => c.active);

  useEffect(() => {
    writeStorageJson<RequestDraft>(draftKey, {
      title,
      description,
      category,
      priority,
      aiConsentAccepted,
    });
  }, [draftKey, title, description, category, priority, aiConsentAccepted]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const validateFile = (selected: File | null) => {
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
    setAiConsentAccepted(true);
    handleClearFile();
    removeStorageKey(draftKey);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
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
      onCreated(res.request, res.providerWarning);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถส่งคำร้องได้');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-req-title"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <motion.div
        initial={{ y: 24, opacity: 0.9 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl p-5 sm:p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 id="create-req-title" className="text-lg font-semibold text-slate-900">
              สร้างคำร้องด่วน (Quick Request)
            </h2>
            <p className="text-[13px] text-slate-500 mt-1">
              เลือกเทมเพลตด่วนหรือพิมพ์ปัญหาเป็นภาษาไทย ระบบจะให้ AI ช่วยคัดกรองโดยรอผู้ดูแลยืนยัน
            </p>
          </div>
          <button
            type="button"
            aria-label="ปิดหน้าต่างสร้างคำร้อง"
            onClick={onClose}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center text-slate-500 hover:text-slate-900 rounded-xl hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick-Start Templates */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-500">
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
                className="min-h-[36px] px-3 py-1.5 text-[13px] font-medium text-slate-700 bg-slate-50 hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 hover:text-indigo-700 rounded-xl whitespace-nowrap shrink-0 transition-colors"
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-700 text-[13px] px-3.5 py-2.5 rounded-xl">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="req-title" className="block text-[13px] font-semibold text-slate-800 mb-1.5">
              หัวข้อคำร้อง (4–120 ตัวอักษร) <span className="text-red-600">*</span>
            </label>
            <input
              id="req-title"
              type="text"
              required
              minLength={4}
              maxLength={120}
              placeholder="เช่น เครื่องพิมพ์ชั้น 3 พิมพ์ไม่ออก หรือ ขอรีเซ็ตรหัสผ่าน ERP"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 text-[14px] bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors"
            />
          </div>

          <div>
            <label htmlFor="req-desc" className="block text-[13px] font-semibold text-slate-800 mb-1.5">
              รายละเอียดปัญหาหรือสิ่งที่ต้องการดำเนินการ (อย่างน้อย 10 ตัวอักษร){' '}
              <span className="text-red-600">*</span>
            </label>
            <textarea
              id="req-desc"
              required
              minLength={10}
              maxLength={2500}
              rows={4}
              placeholder="อธิบายอาการ สถานที่ หรือกำหนดเวลาที่ต้องการ (หลีกเลี่ยงการกรอกรหัสผ่านส่วนตัวลงในข้อความ)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2.5 text-[14px] bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="req-cat" className="block text-[13px] font-semibold text-slate-800 mb-1.5">
                ประเภทคำร้อง (ไม่บังคับ)
              </label>
              <select
                id="req-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as RequestCategory | '')}
                className="w-full min-h-[44px] px-3.5 py-2 text-[14px] bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors"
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
              <label htmlFor="req-prio" className="block text-[13px] font-semibold text-slate-800 mb-1.5">
                ระดับความเร่งด่วน (ไม่บังคับ)
              </label>
              <select
                id="req-prio"
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel | '')}
                className="w-full min-h-[44px] px-3.5 py-2 text-[14px] bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors"
              >
                <option value="">ให้ AI ช่วยประเมินความเร่งด่วน</option>
                <option value="High">เร่งด่วนสูง (High)</option>
                <option value="Medium">ปานกลาง (Medium)</option>
                <option value="Low">ต่ำ (Low)</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="req-file" className="block text-[13px] font-semibold text-slate-800 mb-1.5">
              ไฟล์แนบประกอบคำร้อง (PNG, JPG, WebP, PDF ไม่เกิน 2 MB)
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
                validateFile(e.dataTransfer.files?.[0] ?? null);
              }}
              className={`flex items-center justify-between gap-3 border-2 border-dashed rounded-xl p-3.5 transition-colors ${
                dragOver
                  ? 'border-indigo-500 bg-indigo-50/70'
                  : 'border-slate-200 bg-slate-50 hover:border-indigo-300'
              }`}
            >
              <div className="flex items-center gap-2.5 text-[13px] text-slate-600">
                <UploadCloud className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>ลากไฟล์มาวาง หรือเลือกไฟล์</span>
              </div>
              <label
                htmlFor="req-file"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 cursor-pointer hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-700 transition-colors"
              >
                <Paperclip className="w-3.5 h-3.5 text-indigo-600" />
                <span>เลือกไฟล์</span>
              </label>
              <input
                ref={fileInputRef}
                id="req-file"
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.pdf"
                onChange={(e) => validateFile(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
            </div>
            {file && (
              <div className="mt-2 flex items-center justify-between gap-2 text-[13px] text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-2">
                <span className="truncate">
                  เลือกไฟล์แล้ว: {file.name} ({Math.max(1, Math.round(file.size / 1024))} KB)
                </span>
                <button
                  type="button"
                  onClick={handleClearFile}
                  className="text-slate-500 hover:text-red-600 underline shrink-0"
                >
                  นำไฟล์ออก
                </button>
              </div>
            )}
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-900">
              <ShieldAlert className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>การปกป้องข้อมูลส่วนบุคคลก่อนประมวลผลด้วย AI</span>
            </div>
            <p className="text-[13px] text-slate-600 leading-relaxed">
              ระบบจะตัดข้อมูลส่วนบุคคล (เลขบัตรประชาชน อีเมล เบอร์โทร และรหัสลับ) ออกก่อนส่งให้ AI วิเคราะห์
              ผลวิเคราะห์จาก AI เป็นเพียงข้อเสนอแนะและไม่สามารถอนุมัติหรือปิดคำร้องได้จนกว่าผู้ดูแลจะยืนยัน
            </p>
            <label className="flex items-center gap-2 text-[13px] text-slate-800 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={aiConsentAccepted}
                onChange={(e) => setAiConsentAccepted(e.target.checked)}
                className="rounded border-slate-300 accent-indigo-600 w-4 h-4"
              />
              <span>รับทราบการคัดกรองเบื้องต้นด้วย AI ภายใต้มาตรการปิดบังข้อมูลส่วนบุคคล</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
            {title || description || category || priority ? (
              <button
                type="button"
                onClick={handleClearDraft}
                className="text-[13px] text-slate-500 hover:text-slate-900 underline"
              >
                ล้างข้อความร่าง
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-4 py-2 text-[13px] font-semibold text-slate-600 hover:text-slate-900 border border-slate-200 hover:bg-slate-50 rounded-xl whitespace-nowrap shrink-0 transition-colors"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[42px] px-4 py-2 text-[13px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-xl whitespace-nowrap shrink-0 transition-colors shadow-xs"
              >
                {submitting ? 'กำลังส่งและคัดกรองคำร้อง...' : 'ส่งคำร้องเข้าสู่ระบบ'}
              </button>
            </div>
          </div>
        </form>
      </motion.div>
    </div>
  );
};
