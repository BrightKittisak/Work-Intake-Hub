import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { api } from '../api/client';
import {
  CATEGORY_LABELS_TH,
  CATEGORY_SHORT_TH,
  type RequestCategory,
  type SOPItem,
  type UserRole,
} from '../types/request';

interface SopKnowledgeViewProps {
  sops: SOPItem[];
  userRole: UserRole;
  onRefresh: () => Promise<void>;
}

export const SopKnowledgeView: React.FC<SopKnowledgeViewProps> = ({
  sops,
  userRole,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [selectedSopId, setSelectedSopId] = useState<string>(sops[0]?.id ?? '');

  // Admin draft form state
  const [showDraftForm, setShowDraftForm] = useState(false);
  const [topic, setTopic] = useState('');
  const [draftCategory, setDraftCategory] = useState<RequestCategory>('IT Support');
  const [context, setContext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const filteredSops = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sops.filter((sop) => {
      if (categoryFilter !== 'ALL' && sop.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        sop.id.toLowerCase().includes(q) ||
        sop.title.toLowerCase().includes(q) ||
        sop.objective.toLowerCase().includes(q) ||
        sop.responsibleDepartment.toLowerCase().includes(q)
      );
    });
  }, [sops, search, categoryFilter]);

  const activeSop =
    filteredSops.find((s) => s.id === selectedSopId) ?? filteredSops[0] ?? null;

  const handleCreateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await api.createSopDraft({
        topic,
        category: draftCategory,
        context: context || undefined,
      });
      setTopic('');
      setContext('');
      setShowDraftForm(false);
      await onRefresh();
      setSelectedSopId(res.sop.id);
      setNotice(
        res.providerWarning
          ? `${res.providerWarning} (สร้างฉบับร่างแล้ว ต้องรอผู้ดูแลอนุมัติก่อนเผยแพร่)`
          : 'สร้างร่าง SOP ด้วย AI เรียบร้อยแล้ว สถานะปัจจุบัน: รอผู้ดูแลอนุมัติก่อนเผยแพร่',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถสร้างร่าง SOP ได้');
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = async (id: string) => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await api.approveSop(id);
      await onRefresh();
      setNotice(`อนุมัติเผยแพร่คู่มือ ${id} ให้พนักงานและเจ้าหน้าที่เข้าดูได้เรียบร้อยแล้ว`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถอนุมัติ SOP ได้');
    } finally {
      setBusy(false);
    }
  };

  const getSourceLabel = (sop: SOPItem) => {
    if (sop.requiresReview) {
      return sop.source === 'live_ai_draft'
        ? 'ร่างจาก Live AI · รอผู้ดูแลอนุมัติ'
        : 'ร่างจาก Demo AI · รอผู้ดูแลอนุมัติ';
    }
    if (sop.source === 'standard') return 'คู่มือมาตรฐานองค์กร';
    if (sop.source === 'live_ai_draft') return 'ร่าง AI (ผู้ดูแลอนุมัติแล้ว)';
    return 'ร่าง Demo AI (ผู้ดูแลอนุมัติแล้ว)';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#2A2222] flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#4B7A00]" />
            <span>ฐานความรู้และขั้นตอนปฏิบัติงานมาตรฐาน (SOP Knowledge Base)</span>
          </h1>
          <p className="text-xs text-[#503B3B] mt-1">
            รวบรวมขั้นตอนการขอรับบริการ ข้อมูลที่ต้องเตรียมล่วงหน้า และแนวทางปฏิบัติของแต่ละแผนก
            {userRole === 'ADMIN'
              ? ' (ผู้ดูแลระบบสามารถใช้ AI ช่วยร่าง SOP ใหม่และตรวจสอบอนุมัติก่อนเผยแพร่)'
              : ' (แสดงเฉพาะคู่มือที่ผ่านการอนุมัติเผยแพร่แล้ว)'}
          </p>
        </div>

        {userRole === 'ADMIN' && (
          <button
            type="button"
            onClick={() => setShowDraftForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#4B7A00] hover:bg-[#3D6400] rounded-lg whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{showDraftForm ? 'ซ่อนฟอร์มร่าง SOP' : 'ร่าง SOP ใหม่ด้วย AI'}</span>
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 text-red-800 text-xs px-4 py-3 rounded-lg"
        >
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-3 rounded-lg">
          {notice}
        </div>
      )}

      {userRole === 'ADMIN' && showDraftForm && (
        <form
          onSubmit={handleCreateDraft}
          className="bg-white border border-[#E5E6DE] rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#E5E6DE] pb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#2A2222]">
                ผู้ช่วยร่างขั้นตอนปฏิบัติงาน (AI SOP Generator)
              </h2>
              <p className="text-[11px] text-[#503B3B]">
                AI จะสร้างเพียงฉบับร่างเท่านั้น พนักงานจะยังไม่เห็นเอกสารจนกว่าผู้ดูแลจะกดยืนยันอนุมัติเผยแพร่
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label
                htmlFor="kb-sop-topic"
                className="block text-xs font-medium text-[#503B3B] mb-1"
              >
                หัวข้อกระบวนการทำงาน
              </label>
              <input
                id="kb-sop-topic"
                type="text"
                required
                minLength={4}
                maxLength={140}
                placeholder="เช่น ขั้นตอนขอเบิกอุปกรณ์สำนักงานฉุกเฉิน หรือ การตั้งค่า VPN สำหรับพนักงานใหม่"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#E5E6DE] rounded-lg"
              />
            </div>

            <div>
              <label
                htmlFor="kb-sop-cat"
                className="block text-xs font-medium text-[#503B3B] mb-1"
              >
                หมวดหมู่คำขอ
              </label>
              <select
                id="kb-sop-cat"
                value={draftCategory}
                onChange={(e) => setDraftCategory(e.target.value as RequestCategory)}
                className="w-full px-3 py-2 text-xs border border-[#E5E6DE] rounded-lg"
              >
                {Object.entries(CATEGORY_LABELS_TH).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="kb-sop-context"
              className="block text-xs font-medium text-[#503B3B] mb-1"
            >
              บริบทเพิ่มเติมหรือเงื่อนไขภายในแผนก (ไม่บังคับ)
            </label>
            <textarea
              id="kb-sop-context"
              rows={2}
              maxLength={600}
              placeholder="ระบุข้อกำหนดเฉพาะ เช่น ต้องมีหัวหน้าแผนกอนุมัติ หรือกำหนดระยะเวลา SLA..."
              value={context}
              onChange={(e) => setContext(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-[#E5E6DE] rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowDraftForm(false)}
              className="px-4 py-2 text-xs font-semibold text-[#503B3B] border border-[#E5E6DE] rounded-lg hover:bg-[#F8F9F4]"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#4B7A00] hover:bg-[#3D6400] rounded-lg disabled:opacity-50"
            >
              {busy ? 'กำลังร่างเอกสาร...' : 'สร้างร่าง SOP'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Category Filter */}
      <div className="bg-white border border-[#E5E6DE] rounded-xl p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#503B3B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label="ค้นหาคู่มือ SOP"
            placeholder="ค้นหาด้วยรหัส SOP ชื่อขั้นตอน วัตถุประสงค์ หรือแผนกผู้รับผิดชอบ..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs border border-[#E5E6DE] rounded-lg bg-[#F8F9F4] focus:bg-white focus:outline-none focus:border-[#4B7A00]"
          />
        </div>
        <select
          aria-label="กรอง SOP ตามหมวดหมู่"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-[#E5E6DE] rounded-lg bg-white text-[#2A2222]"
        >
          <option value="ALL">หมวดหมู่: ทั้งหมด ({sops.length})</option>
          {Object.entries(CATEGORY_SHORT_TH).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {/* Master-Detail Knowledge Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-[#E5E6DE] rounded-xl divide-y divide-[#E5E6DE]">
          {filteredSops.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#503B3B]">
              ไม่พบคู่มือ SOP ที่ตรงกับเงื่อนไขการค้นหา
            </div>
          ) : (
            filteredSops.map((sop) => {
              const selected = activeSop?.id === sop.id;
              return (
                <button
                  key={sop.id}
                  type="button"
                  onClick={() => setSelectedSopId(sop.id)}
                  className={`w-full text-left p-4 transition-colors ${
                    selected
                      ? 'bg-[#75B900]/10'
                      : 'hover:bg-[#F8F9F4]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono font-semibold text-[#4B7A00]">{sop.id}</span>
                    <span
                      className={`font-semibold ${
                        sop.requiresReview ? 'text-amber-700' : 'text-[#503B3B]'
                      }`}
                    >
                      {sop.requiresReview ? 'รอผู้ดูแลอนุมัติ' : CATEGORY_SHORT_TH[sop.category]}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-[#2A2222] mt-1">{sop.title}</div>
                  <div className="text-[11px] text-[#503B3B] mt-1 line-clamp-2">
                    {sop.responsibleDepartment}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-7 bg-white border border-[#E5E6DE] rounded-xl p-6 space-y-5">
          {!activeSop ? (
            <div className="text-center py-12 text-xs text-[#503B3B]">
              เลือกรายการคู่มือจากด้านซ้ายเพื่ออ่านรายละเอียดขั้นตอนปฏิบัติงาน
            </div>
          ) : (
            <>
              <div className="border-b border-[#E5E6DE] pb-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="font-mono font-bold text-[#4B7A00]">{activeSop.id}</span>
                    <span className="text-[#503B3B]">·</span>
                    <span className="font-semibold text-[#503B3B]">
                      {CATEGORY_LABELS_TH[activeSop.category]}
                    </span>
                  </div>
                  <h2 className="text-base font-bold text-[#2A2222]">{activeSop.title}</h2>
                  <p className="text-[11px] text-[#503B3B] font-mono tabular-nums">
                    {getSourceLabel(activeSop)} · อัปเดตล่าสุด{' '}
                    {new Date(activeSop.updatedAt).toLocaleDateString('th-TH', {
                      dateStyle: 'medium',
                    })}
                  </p>
                </div>

                {userRole === 'ADMIN' && activeSop.requiresReview ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleApprove(activeSop.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2A2222] hover:bg-black rounded-lg shrink-0"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>อนุมัติเผยแพร่ SOP</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>พร้อมใช้งาน</span>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="bg-[#F8F9F4] border border-[#E5E6DE] rounded-lg p-3.5">
                  <div className="text-[11px] font-semibold text-[#503B3B]">วัตถุประสงค์ของกระบวนการ</div>
                  <p className="text-[#2A2222] mt-1 leading-relaxed">{activeSop.objective}</p>
                </div>
                <div className="bg-[#F8F9F4] border border-[#E5E6DE] rounded-lg p-3.5">
                  <div className="text-[11px] font-semibold text-[#503B3B]">หน่วยงานผู้รับผิดชอบหลัก</div>
                  <p className="text-[#2A2222] font-semibold mt-1">{activeSop.responsibleDepartment}</p>
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-[#2A2222] flex items-center gap-1.5">
                  <ClipboardList className="w-4 h-4 text-[#4B7A00]" />
                  <span>ขั้นตอนการปฏิบัติงาน (Step-by-Step)</span>
                </h3>
                <ol className="space-y-2">
                  {activeSop.steps.map((step, index) => (
                    <li
                      key={`${activeSop.id}-step-${index}`}
                      className="flex items-start gap-3 text-xs text-[#2A2222] bg-[#F8F9F4]/60 border border-[#E5E6DE] rounded-lg p-3"
                    >
                      <span className="font-mono tabular-nums font-bold text-[#4B7A00] shrink-0">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="leading-relaxed">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs border-t border-[#E5E6DE] pt-4">
                <div className="space-y-2">
                  <h3 className="font-semibold text-[#2A2222]">ข้อมูลที่พนักงานต้องระบุในคำขอ</h3>
                  <ul className="space-y-1.5 text-[#503B3B] list-disc pl-4">
                    {activeSop.requiredInfo.map((info, index) => (
                      <li key={`${activeSop.id}-req-${index}`}>{info}</li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-2">
                  <h3 className="font-semibold text-[#2A2222]">ผลลัพธ์และเกณฑ์การปิดงาน</h3>
                  <p className="text-[#503B3B] leading-relaxed bg-[#F8F9F4] border border-[#E5E6DE] rounded-lg p-3">
                    {activeSop.expectedOutcome}
                  </p>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
