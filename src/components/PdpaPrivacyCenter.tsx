import React, { useEffect, useState } from 'react';
import { Clock, Download, FileCheck2, ShieldCheck } from 'lucide-react';
import { api } from '../api/client';
import type { AuthUser, PdpaDataRequest } from '../types/request';

interface PdpaPrivacyCenterProps {
  currentUser: AuthUser;
}

export const PdpaPrivacyCenter: React.FC<PdpaPrivacyCenterProps> = ({ currentUser }) => {
  const [policy, setPolicy] = useState<{
    controllerName: string;
    dataCollected: string[];
    aiProcessingPurpose: string;
    retentionPolicy: string;
    rights: string[];
  } | null>(null);
  const [myPdpaRequests, setMyPdpaRequests] = useState<PdpaDataRequest[]>([]);
  const [adminPdpaRequests, setAdminPdpaRequests] = useState<PdpaDataRequest[]>([]);

  const [reqType, setReqType] = useState<'ACCESS_EXPORT' | 'ERASURE'>('ACCESS_EXPORT');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const [polRes, myRes] = await Promise.all([api.getPdpaPolicy(), api.getMyPdpaRequests()]);
      setPolicy(polRes);
      setMyPdpaRequests(myRes.requests);
      if (currentUser.role === 'ADMIN') {
        const admRes = await api.getAdminPdpaRequests();
        setAdminPdpaRequests(admRes.requests);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'โหลดข้อมูล PDPA ไม่สำเร็จ');
    }
  };

  useEffect(() => {
    void loadData();
  }, [currentUser.role]);

  const handleExportMyData = async () => {
    setError(null);
    setBusy(true);
    try {
      const exported = await api.exportMyData();
      const blob = new Blob([JSON.stringify(exported, null, 2)], {
        type: 'application/json;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `my-pdpa-data-${currentUser.id}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice('ดาวน์โหลดสำเนาข้อมูลส่วนบุคคลของคุณ (JSON) เรียบร้อยแล้ว');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถส่งออกข้อมูลได้');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitPdpaRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.submitPdpaRequest({ type: reqType, reason });
      setReason('');
      await loadData();
      setNotice('ส่งคำขอใช้สิทธิ PDPA เรียบร้อยแล้ว');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ส่งคำขอ PDPA ไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleProcessPdpa = async (id: string, action: 'COMPLETE' | 'REJECT') => {
    setError(null);
    setBusy(true);
    try {
      await api.processPdpaRequest(id, {
        action,
        adminNote:
          action === 'COMPLETE'
            ? 'ดำเนินการตามสิทธิ PDPA เสร็จสมบูรณ์'
            : 'ไม่สามารถดำเนินการได้ตามเงื่อนไขทางกฎหมาย',
      });
      await loadData();
      setNotice('อัปเดตสถานะคำขอ PDPA เรียบร้อยแล้ว');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ดำเนินการคำขอ PDPA ไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleRunRetention = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await api.runPdpaRetention();
      setNotice(
        `ตรวจสอบข้อมูลครบกำหนด PDPA เรียบร้อย: ทำให้ข้อมูลไม่ระบุตัวตน ${res.anonymizedRequests} คำขอ, ล้างไฟล์แนบ ${res.clearedAttachments} ไฟล์, ลบ Audit Log เกิน 60 เดือน ${res.prunedAuditLogs} รายการ`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถตรวจสอบรอบการจัดเก็บข้อมูล PDPA ได้');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">ศูนย์คุ้มครองข้อมูลส่วนบุคคล (PDPA Privacy Center)</h2>
          <p className="text-[13px] text-slate-500 mt-0.5">
            ตรวจสอบประกาศความเป็นส่วนตัว วัตถุประสงค์การประมวลผล AI นโยบายจัดเก็บ และใช้สิทธิเจ้าของข้อมูล
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={handleExportMyData}
          className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-[13px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl whitespace-nowrap shrink-0 transition-colors shadow-xs"
        >
          <Download className="w-4 h-4" />
          <span>ดาวน์โหลดข้อมูลของฉัน (JSON)</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="bg-red-50 border border-red-200 text-red-700 text-[13px] px-4 py-3 rounded-xl">
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-indigo-50 border border-indigo-200 text-indigo-700 text-[13px] px-4 py-3 rounded-xl">
          {notice}
        </div>
      )}

      {policy && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-4 text-[13px]">
          <div className="flex items-center gap-2 font-semibold text-slate-900">
            <ShieldCheck className="w-4 h-4 text-indigo-600" />
            <span>{policy.controllerName}</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-slate-600">
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-900">ข้อมูลที่จัดเก็บ (Data Minimization)</div>
              <ul className="list-disc pl-4 space-y-1 leading-relaxed">
                {policy.dataCollected.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-900">วัตถุประสงค์การประมวลผล AI</div>
              <p className="leading-relaxed">{policy.aiProcessingPurpose}</p>
            </div>
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-900">นโยบายระยะเวลาจัดเก็บข้อมูล</div>
              <p className="leading-relaxed">{policy.retentionPolicy}</p>
            </div>
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-900">สิทธิของเจ้าของข้อมูล</div>
              <ul className="list-disc pl-4 space-y-1 leading-relaxed">
                {policy.rights.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Submit PDPA Request */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-4">
        <h3 className="text-[15px] font-semibold text-slate-900">ยื่นคำขอใช้สิทธิเจ้าของข้อมูล (Access / Erasure)</h3>
        <form onSubmit={handleSubmitPdpaRequest} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div>
            <label htmlFor="pdpa-type" className="block text-xs font-semibold text-slate-600 mb-1.5">
              ประเภทคำขอ
            </label>
            <select
              id="pdpa-type"
              value={reqType}
              onChange={(e) => setReqType(e.target.value as 'ACCESS_EXPORT' | 'ERASURE')}
              className="w-full min-h-[42px] px-3.5 py-2 text-[13px] bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors"
            >
              <option value="ACCESS_EXPORT">ขอสำเนาข้อมูลส่วนบุคคล (Access Export)</option>
              <option value="ERASURE">ขอลบ/ทำให้ข้อมูลไม่ระบุตัวตน (Erasure)</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label htmlFor="pdpa-reason" className="block text-xs font-semibold text-slate-600 mb-1.5">
              เหตุผลประกอบคำขอ
            </label>
            <input
              id="pdpa-reason"
              type="text"
              required
              minLength={5}
              placeholder="ระบุเหตุผลที่ต้องการขอเข้าถึงหรือขอลบข้อมูล..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full min-h-[42px] px-3.5 py-2 text-[13px] bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[42px] px-4 py-2 text-[13px] font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors"
          >
            ส่งคำขอ PDPA
          </button>
        </form>

        <div className="divide-y divide-slate-200 border-t border-slate-200">
          {myPdpaRequests.length === 0 ? (
            <p className="pt-3 text-[13px] text-slate-500">ยังไม่มีประวัติคำขอ PDPA ของคุณ</p>
          ) : (
            myPdpaRequests.map((item) => (
              <div key={item.id} className="py-3 flex items-center justify-between gap-3 text-[13px]">
                <div>
                  <span className="font-mono font-semibold text-slate-700">{item.type}</span>
                  <span className="mx-2 text-slate-400">·</span>
                  <span className="text-slate-600">{item.reason}</span>
                </div>
                <span className="font-mono font-semibold text-xs text-indigo-600 shrink-0 tabular-nums">{item.status}</span>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Admin PDPA Processing Queue & Retention Enforcement */}
      {currentUser.role === 'ADMIN' && (
        <section className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-[15px] font-semibold text-slate-900 flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-indigo-600" />
                <span>คิวตรวจสอบคำขอ PDPA ของพนักงานทั้งหมด (ADMIN)</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                ระบบล้างข้อมูลส่วนบุคคลของคำขอที่ปิดแล้วเกิน 24 เดือน และบันทึก Audit Log เกิน 60 เดือนโดยอัตโนมัติทุก 6 ชั่วโมง
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleRunRetention}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl whitespace-nowrap transition-colors"
            >
              <Clock className="w-3.5 h-3.5 text-indigo-600" />
              <span>ตรวจสอบข้อมูลครบกำหนด PDPA ทันที</span>
            </button>
          </div>
          {adminPdpaRequests.length === 0 ? (
            <p className="text-[13px] text-slate-500">ยังไม่มีคำขอ PDPA ที่รอดำเนินการ</p>
          ) : (
            <div className="divide-y divide-slate-200">
              {adminPdpaRequests.map((item) => (
                <div
                  key={item.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px]"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {item.userDisplayName} · <span className="font-mono text-xs text-slate-700">{item.type}</span>
                    </div>
                    <div className="text-slate-600 mt-0.5">{item.reason}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.status === 'PENDING' ? (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleProcessPdpa(item.id, 'COMPLETE')}
                          className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors"
                        >
                          อนุมัติและดำเนินการ
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleProcessPdpa(item.id, 'REJECT')}
                          className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-red-700 border border-red-200 hover:bg-red-50 rounded-xl transition-colors"
                        >
                          ปฏิเสธ
                        </button>
                      </>
                    ) : (
                      <span className="font-mono font-semibold text-xs text-slate-500 tabular-nums">{item.status}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
