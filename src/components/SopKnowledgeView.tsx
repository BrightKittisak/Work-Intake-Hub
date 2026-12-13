import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { api } from '../api/client';
import { readStorageJson, writeStorageJson } from '../lib/storage';
import {
  CATEGORY_LABELS_TH,
  CATEGORY_SHORT_TH,
  type RequestCategory,
  type SOPItem,
  type UserRole,
} from '../types/request';

interface SopKnowledgeViewProps {
  userId: string;
  sops: SOPItem[];
  userRole: UserRole;
  onRefresh: () => Promise<void>;
}

interface PersistedSopState {
  search: string;
  categoryFilter: string;
  selectedSopId: string;
}

export const SopKnowledgeView: React.FC<SopKnowledgeViewProps> = ({
  userId,
  sops,
  userRole,
  onRefresh,
}) => {
  const storageKey = `rf_sop_state_${userId}`;
  const initialSaved = readStorageJson<PersistedSopState>(storageKey, {
    search: '',
    categoryFilter: 'ALL',
    selectedSopId: sops[0]?.id ?? '',
  });

  const [search, setSearch] = useState(initialSaved.search ?? '');
  const [categoryFilter, setCategoryFilter] = useState<string>(initialSaved.categoryFilter ?? 'ALL');
  const [selectedSopId, setSelectedSopId] = useState<string>(
    initialSaved.selectedSopId || sops[0]?.id || '',
  );

  // Admin draft form state
  const [showDraftForm, setShowDraftForm] = useState(false);
  const [topic, setTopic] = useState('');
  const [draftCategory, setDraftCategory] = useState<RequestCategory>('IT Support');
  const [context, setContext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const detailPaneRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const saved = readStorageJson<PersistedSopState>(storageKey, {
      search: '',
      categoryFilter: 'ALL',
      selectedSopId: sops[0]?.id ?? '',
    });
    setSearch(saved.search ?? '');
    setCategoryFilter(saved.categoryFilter ?? 'ALL');
    setSelectedSopId(saved.selectedSopId || sops[0]?.id || '');
  }, [storageKey]);

  useEffect(() => {
    writeStorageJson<PersistedSopState>(storageKey, {
      search,
      categoryFilter,
      selectedSopId,
    });
  }, [storageKey, search, categoryFilter, selectedSopId]);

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
      setSearch('');
      setCategoryFilter('ALL');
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
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-[#262626] flex items-center gap-2.5">
            <BookOpen className="w-6 h-6 text-[#76B900] shrink-0" />
            <span>SOP & Knowledge Base</span>
          </h1>
          <p className="text-[14px] text-[#5C6258] mt-1">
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
            className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold text-white bg-[#426B00] hover:bg-[#355600] rounded-xl whitespace-nowrap shrink-0 transition-colors shadow-xs"
          >
            <Sparkles className="w-4 h-4" />
            <span>{showDraftForm ? 'ซ่อนฟอร์มร่าง SOP' : 'ร่าง SOP ใหม่ด้วย AI'}</span>
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="bg-[#FDF1F1] border border-[#F3C5C5] text-[#B33A3A] text-[13px] px-4 py-3 rounded-xl"
        >
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-[#EDF5DE] border border-[#CFE4A8] text-[#426B00] text-[13px] px-4 py-3 rounded-xl">
          {notice}
        </div>
      )}

      {userRole === 'ADMIN' && showDraftForm && (
        <form
          onSubmit={handleCreateDraft}
          className="bg-white border border-[#E7E9E1] rounded-2xl shadow-[0_1px_3px_rgba(38,38,38,0.04)] p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#E7E9E1] pb-3.5">
            <div>
              <h2 className="text-[15px] font-semibold text-[#262626]">
                ผู้ช่วยร่างขั้นตอนปฏิบัติงาน (AI SOP Generator)
              </h2>
              <p className="text-[13px] text-[#737373] mt-0.5">
                AI จะสร้างเพียงฉบับร่างเท่านั้น พนักงานจะยังไม่เห็นเอกสารจนกว่าผู้ดูแลจะกดยืนยันอนุมัติเผยแพร่
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label
                htmlFor="kb-sop-topic"
                className="block text-[13px] font-semibold text-[#262626] mb-1.5"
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
                className="w-full min-h-[42px] px-3.5 py-2 text-[13px] bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[#262626] placeholder:text-[#737373] focus:outline-none focus:border-[#426B00] focus:ring-2 focus:ring-[#76B900]/20 transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="kb-sop-cat"
                className="block text-[13px] font-semibold text-[#262626] mb-1.5"
              >
                หมวดหมู่คำร้อง
              </label>
              <select
                id="kb-sop-cat"
                value={draftCategory}
                onChange={(e) => setDraftCategory(e.target.value as RequestCategory)}
                className="w-full min-h-[42px] px-3.5 py-2 text-[13px] bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[#262626] focus:outline-none focus:border-[#426B00] focus:ring-2 focus:ring-[#76B900]/20 transition-colors"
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
              className="block text-[13px] font-semibold text-[#262626] mb-1.5"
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
              className="w-full px-3.5 py-2.5 text-[13px] bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[#262626] placeholder:text-[#737373] focus:outline-none focus:border-[#426B00] focus:ring-2 focus:ring-[#76B900]/20 transition-colors"
            />
          </div>

          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setShowDraftForm(false)}
              className="min-h-[42px] px-4 py-2 text-[13px] font-semibold text-[#5C6258] border border-[#E7E9E1] rounded-xl hover:bg-[#F5F6F0] whitespace-nowrap shrink-0 transition-colors"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[42px] px-4 py-2 text-[13px] font-semibold text-white bg-[#426B00] hover:bg-[#355600] rounded-xl disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors shadow-xs"
            >
              {busy ? 'กำลังร่างเอกสาร...' : 'สร้างร่าง SOP'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Category Filter */}
      <div className="bg-white border border-[#E7E9E1] rounded-2xl shadow-[0_1px_3px_rgba(38,38,38,0.04)] p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#737373] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label="ค้นหาคู่มือ SOP"
            placeholder="ค้นหาด้วยรหัส SOP ชื่อขั้นตอน วัตถุประสงค์ หรือแผนกผู้รับผิดชอบ..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full min-h-[42px] pl-10 pr-3.5 py-2 text-[13px] border border-[#E7E9E1] rounded-xl bg-[#F5F6F0] focus:bg-white text-[#262626] placeholder:text-[#737373] focus:outline-none focus:border-[#426B00] focus:ring-2 focus:ring-[#76B900]/20 transition-colors"
          />
        </div>
        <select
          aria-label="กรอง SOP ตามหมวดหมู่"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="min-h-[42px] px-3.5 py-2 text-[13px] border border-[#E7E9E1] rounded-xl bg-[#F5F6F0] focus:bg-white text-[#262626] focus:outline-none focus:border-[#426B00] transition-colors"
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
        <div className="lg:col-span-5 bg-white border border-[#E7E9E1] rounded-2xl shadow-[0_1px_3px_rgba(38,38,38,0.04)] divide-y divide-[#E7E9E1] overflow-hidden">
          {filteredSops.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-[#737373] space-y-2.5">
              <p>ไม่พบคู่มือ SOP ที่ตรงกับเงื่อนไขการค้นหา</p>
              {(search || categoryFilter !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setCategoryFilter('ALL');
                  }}
                  className="min-h-[40px] px-4 py-2 text-[13px] font-semibold text-[#262626] bg-[#F5F6F0] border border-[#E7E9E1] rounded-xl hover:bg-[#EDF5DE] hover:border-[#CFE4A8] transition-colors"
                >
                  ล้างตัวกรอง SOP
                </button>
              )}
            </div>
          ) : (
            filteredSops.map((sop) => {
              const selected = activeSop?.id === sop.id;
              return (
                <button
                  key={sop.id}
                  type="button"
                  onClick={() => {
                    setSelectedSopId(sop.id);
                    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                      setTimeout(() => {
                        detailPaneRef.current?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'start',
                        });
                      }, 40);
                    }
                  }}
                  className={`w-full text-left p-4 transition-colors ${
                    selected ? 'bg-[#EDF5DE]' : 'hover:bg-[#F5F6F0]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#503D3D]">{sop.id}</span>
                    <span
                      className={`font-semibold ${
                        sop.requiresReview ? 'text-[#9A630E]' : 'text-[#426B00]'
                      }`}
                    >
                      {sop.requiresReview ? 'รอผู้ดูแลอนุมัติ' : CATEGORY_SHORT_TH[sop.category]}
                    </span>
                  </div>
                  <div className="text-[14px] font-semibold text-[#262626] mt-1">{sop.title}</div>
                  <div className="text-xs text-[#737373] mt-1 line-clamp-2">
                    {sop.responsibleDepartment}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div
          ref={detailPaneRef}
          className="lg:col-span-7 bg-white border border-[#E7E9E1] rounded-2xl shadow-[0_1px_3px_rgba(38,38,38,0.04)] p-5 sm:p-6 space-y-5 scroll-mt-20"
        >
          {!activeSop ? (
            <div className="text-center py-12 text-[13px] text-[#737373]">
              เลือกรายการคู่มือจากรายการเพื่ออ่านรายละเอียดขั้นตอนปฏิบัติงาน
            </div>
          ) : (
            <>
              <div className="border-b border-[#E7E9E1] pb-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#503D3D]">{activeSop.id}</span>
                    <span className="text-[#737373]">·</span>
                    <span className="font-semibold text-[#426B00]">
                      {CATEGORY_LABELS_TH[activeSop.category]}
                    </span>
                  </div>
                  <h2 className="text-lg font-semibold text-[#262626]">{activeSop.title}</h2>
                  <p className="text-xs text-[#737373] font-mono tabular-nums">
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
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold text-white bg-[#503D3D] hover:bg-[#3B2C2C] rounded-xl shrink-0 transition-colors shadow-xs"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>อนุมัติเผยแพร่ SOP</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#2E9B62] shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>พร้อมใช้งาน</span>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pb-5 border-b border-[#E7E9E1] text-[13px]">
                <div>
                  <div className="text-xs font-semibold text-[#737373]">วัตถุประสงค์ของกระบวนการ</div>
                  <p className="text-[14px] text-[#262626] mt-1 leading-relaxed">{activeSop.objective}</p>
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#737373]">หน่วยงานผู้รับผิดชอบหลัก</div>
                  <p className="text-[14px] text-[#262626] font-semibold mt-1">{activeSop.responsibleDepartment}</p>
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-[14px] font-semibold text-[#262626] flex items-center gap-1.5">
                  <ClipboardList className="w-4 h-4 text-[#76B900] shrink-0" />
                  <span>ขั้นตอนการปฏิบัติงาน (Step-by-Step)</span>
                </h3>
                <ol className="border border-[#E7E9E1] rounded-xl divide-y divide-[#E7E9E1] overflow-hidden">
                  {activeSop.steps.map((step, index) => (
                    <li
                      key={`${activeSop.id}-step-${index}`}
                      className="flex items-start gap-3 text-[14px] text-[#262626] bg-white px-4 py-3.5"
                    >
                      <span className="font-mono tabular-nums font-semibold text-[#426B00] shrink-0">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="leading-relaxed">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-[13px] border-t border-[#E7E9E1] pt-5">
                <div className="space-y-2">
                  <h3 className="font-semibold text-[#262626]">ข้อมูลที่พนักงานต้องระบุในคำร้อง</h3>
                  <ul className="space-y-1.5 text-[#5C6258] list-disc pl-4 leading-relaxed">
                    {activeSop.requiredInfo.map((info, index) => (
                      <li key={`${activeSop.id}-req-${index}`}>{info}</li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-2">
                  <h3 className="font-semibold text-[#262626]">ผลลัพธ์และเกณฑ์การปิดงาน</h3>
                  <p className="text-[#5C6258] leading-relaxed">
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
