import React, { useState } from 'react';
import { Paperclip, ShieldAlert, X } from 'lucide-react';
import { api } from '../api/client';
import {
  CATEGORY_LABELS_TH,
  type CategoryDefinition,
  type EmployeeRequest,
  type PriorityLevel,
  type RequestCategory,
} from '../types/request';

interface RequestFormModalProps {
  categories: CategoryDefinition[];
  onClose: () => void;
  onCreated: (request: EmployeeRequest, warning?: string) => void;
}

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'application/pdf']);

export const RequestFormModal: React.FC<RequestFormModalProps> = ({
  categories,
  onClose,
  onCreated,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<RequestCategory | ''>('');
  const [priority, setPriority] = useState<PriorityLevel | ''>('');
  const [file, setFile] = useState<File | null>(null);
  const [aiConsentAccepted, setAiConsentAccepted] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeCategories = categories.filter((c) => c.active);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const selected = e.target.files?.[0] ?? null;
    if (!selected) {
      setFile(null);
      return;
    }
    if (selected.size > MAX_BYTES) {
      setError('ไฟล์แนบต้องมีขนาดไม่เกิน 2 MB');
      e.target.value = '';
      setFile(null);
      return;
    }
    if (!ALLOWED_TYPES.has(selected.type)) {
      setError('อนุญาตเฉพาะไฟล์ภาพ PNG, JPG, WebP หรือเอกสาร PDF เท่านั้น');
      e.target.value = '';
      setFile(null);
      return;
    }
    setFile(selected);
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
      onCreated(res.request, res.providerWarning);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถส่งคำขอได้');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-req-title"
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-[#E5E6DE] rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-[#E5E6DE] pb-4">
          <div>
            <h2 id="create-req-title" className="text-lg font-bold text-[#2A2222]">
              สร้างคำขอรับบริการใหม่
            </h2>
            <p className="text-xs text-[#503B3B] mt-1">
              กรอกรายละเอียดให้ชัดเจน ระบบจะให้ AI ช่วยเสนอหมวดหมู่เบื้องต้นโดยรอผู้ดูแลตรวจสอบยืนยัน
            </p>
          </div>
          <button
            type="button"
            aria-label="ปิดหน้าต่างสร้างคำขอ"
            onClick={onClose}
            className="p-1.5 text-[#503B3B] hover:text-[#2A2222] rounded-lg hover:bg-[#F8F9F4]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-800 text-xs px-3.5 py-2.5 rounded-lg">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="req-title" className="block text-xs font-medium text-[#2A2222] mb-1.5">
              หัวข้อคำขอ (4–120 ตัวอักษร)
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
              className="w-full px-3 py-2 text-sm bg-white border border-[#E5E6DE] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#75B900]/40"
            />
          </div>

          <div>
            <label htmlFor="req-desc" className="block text-xs font-medium text-[#2A2222] mb-1.5">
              รายละเอียดปัญหาหรือสิ่งที่ต้องการดำเนินการ (อย่างน้อย 10 ตัวอักษร)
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
              className="w-full px-3 py-2 text-sm bg-white border border-[#E5E6DE] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#75B900]/40"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="req-cat" className="block text-xs font-medium text-[#2A2222] mb-1.5">
                หมวดหมู่ (ไม่บังคับ — ให้ AI เสนออัตโนมัติได้)
              </label>
              <select
                id="req-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as RequestCategory | '')}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E5E6DE] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#75B900]/40"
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
              <label htmlFor="req-prio" className="block text-xs font-medium text-[#2A2222] mb-1.5">
                ระดับความเร่งด่วน (ไม่บังคับ)
              </label>
              <select
                id="req-prio"
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel | '')}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E5E6DE] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#75B900]/40"
              >
                <option value="">ให้ AI ช่วยประเมินความเร่งด่วน</option>
                <option value="High">เร่งด่วนสูง (High)</option>
                <option value="Medium">ปานกลาง (Medium)</option>
                <option value="Low">ต่ำ (Low)</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="req-file" className="block text-xs font-medium text-[#2A2222] mb-1.5">
              ไฟล์แนบประกอบคำขอ (PNG, JPG, WebP, PDF ไม่เกิน 2 MB)
            </label>
            <div className="flex items-center gap-3 border border-[#E5E6DE] rounded-lg p-3 bg-[#F8F9F4]">
              <Paperclip className="w-4 h-4 text-[#503B3B] shrink-0" />
              <input
                id="req-file"
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.pdf"
                onChange={handleFileChange}
                className="text-xs text-[#503B3B] file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-[#E5E6DE] file:bg-white file:text-xs file:font-medium file:text-[#2A2222]"
              />
            </div>
            {file && (
              <p className="mt-1.5 text-xs text-[#4B7A00]">
                เลือกไฟล์แล้ว: {file.name} ({Math.max(1, Math.round(file.size / 1024))} KB)
              </p>
            )}
          </div>

          <div className="bg-[#F8F9F4] border border-[#E5E6DE] rounded-lg p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#2A2222]">
              <ShieldAlert className="w-4 h-4 text-[#4B7A00] shrink-0" />
              <span>การปกป้องข้อมูลส่วนบุคคลก่อนประมวลผลด้วย AI</span>
            </div>
            <p className="text-xs text-[#503B3B] leading-relaxed">
              ระบบจะตัดข้อมูลส่วนบุคคล (เลขบัตรประชาชน อีเมล เบอร์โทร และรหัสลับ) ออกก่อนส่งให้ AI วิเคราะห์
              ผลวิเคราะห์จาก AI เป็นเพียงข้อเสนอแนะและไม่สามารถอนุมัติหรือปิดคำขอได้จนกว่าผู้ดูแลจะยืนยัน
            </p>
            <label className="flex items-center gap-2 text-xs text-[#2A2222] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={aiConsentAccepted}
                onChange={(e) => setAiConsentAccepted(e.target.checked)}
                className="rounded border-[#E5E6DE]"
              />
              <span>รับทราบการคัดกรองเบื้องต้นด้วย AI ภายใต้มาตรการปิดบังข้อมูลส่วนบุคคล</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#E5E6DE]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-[#503B3B] hover:text-[#2A2222] border border-[#E5E6DE] rounded-lg"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#4B7A00] hover:bg-[#3D6400] disabled:opacity-60 rounded-lg"
            >
              {submitting ? 'กำลังส่งและคัดกรองคำขอ...' : 'ส่งคำขอเข้าสู่ระบบ'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
