import React, { useEffect, useState } from 'react';
import { ShieldCheck, ShieldAlert } from 'lucide-react';
import type { AuditLogEntry } from '../types/request';

interface AuditLogViewProps {
  logs: AuditLogEntry[];
  filters?: { result?: string; resourceType?: string };
  onRefresh: (filters?: { result?: string; resourceType?: string }) => Promise<void>;
}

export const AuditLogView: React.FC<AuditLogViewProps> = ({ logs, filters, onRefresh }) => {
  const [resultFilter, setResultFilter] = useState(filters?.result ?? '');
  const [resourceFilter, setResourceFilter] = useState(filters?.resourceType ?? '');

  useEffect(() => {
    setResultFilter(filters?.result ?? '');
    setResourceFilter(filters?.resourceType ?? '');
  }, [filters?.result, filters?.resourceType]);

  const handleFilterChange = async (nextResult: string, nextResource: string) => {
    setResultFilter(nextResult);
    setResourceFilter(nextResource);
    await onRefresh({
      result: nextResult || undefined,
      resourceType: nextResource || undefined,
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#262626]">บันทึกการตรวจสอบความปลอดภัย (Audit Logs)</h2>
          <p className="text-[13px] text-[#737373] mt-0.5">
            บันทึกเหตุการณ์ด้านสิทธิ์การเข้าถึง การเปลี่ยนแปลงสถานะ และเหตุการณ์ความปลอดภัย (ไม่เก็บรหัสผ่านหรือโทเคน)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="audit-result-filter" className="sr-only">
            กรองตามผลลัพธ์
          </label>
          <select
            id="audit-result-filter"
            value={resultFilter}
            onChange={(e) => handleFilterChange(e.target.value, resourceFilter)}
            className="min-h-[40px] px-3.5 py-2 text-[13px] bg-white border border-[#E7E9E1] rounded-xl text-[#262626] focus:outline-none focus:border-[#426B00]"
          >
            <option value="">ทุกผลลัพธ์</option>
            <option value="SUCCESS">SUCCESS</option>
            <option value="DENIED">DENIED (ถูกปฏิเสธ/สกัดกั้น)</option>
            <option value="ERROR">ERROR</option>
          </select>

          <label htmlFor="audit-res-filter" className="sr-only">
            กรองตามประเภททรัพยากร
          </label>
          <select
            id="audit-res-filter"
            value={resourceFilter}
            onChange={(e) => handleFilterChange(resultFilter, e.target.value)}
            className="min-h-[40px] px-3.5 py-2 text-[13px] bg-white border border-[#E7E9E1] rounded-xl text-[#262626] focus:outline-none focus:border-[#426B00]"
          >
            <option value="">ทุกประเภท</option>
            <option value="AUTH">AUTH</option>
            <option value="REQUEST">REQUEST</option>
            <option value="ATTACHMENT">ATTACHMENT</option>
            <option value="AI">AI</option>
            <option value="PDPA">PDPA</option>
            <option value="USER">USER</option>
          </select>
        </div>
      </div>

      {/* Security Alert Summary */}
      {(() => {
        const deniedCount = logs.filter((l) => l.result === 'DENIED').length;
        const injectionCount = logs.filter((l) => l.action === 'AI_PROMPT_INJECTION_DETECTED').length;
        const idorCount = logs.filter((l) => l.action.startsWith('IDOR_')).length;
        return (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[13px]">
            <div className="bg-white border border-[#E7E9E1] rounded-2xl shadow-[0_1px_3px_rgba(38,38,38,0.04)] p-4 flex items-center justify-between">
              <span className="text-[#5C6258]">เหตุการณ์ถูกสกัดกั้น (DENIED)</span>
              <button
                type="button"
                onClick={() => handleFilterChange(resultFilter === 'DENIED' ? '' : 'DENIED', resourceFilter)}
                className="font-mono tabular-nums font-semibold text-[#DC5555] underline text-base"
              >
                {deniedCount}
              </button>
            </div>
            <div className="bg-white border border-[#E7E9E1] rounded-2xl shadow-[0_1px_3px_rgba(38,38,38,0.04)] p-4 flex items-center justify-between">
              <span className="text-[#5C6258]">ตรวจจับ Prompt Injection</span>
              <span className="font-mono tabular-nums font-semibold text-[#262626] text-base">{injectionCount}</span>
            </div>
            <div className="bg-white border border-[#E7E9E1] rounded-2xl shadow-[0_1px_3px_rgba(38,38,38,0.04)] p-4 flex items-center justify-between">
              <span className="text-[#5C6258]">ป้องกันการเข้าถึงข้ามสิทธิ์ (IDOR)</span>
              <span className="font-mono tabular-nums font-semibold text-[#262626] text-base">{idorCount}</span>
            </div>
          </div>
        );
      })()}

      <div className="bg-white border border-[#E7E9E1] rounded-2xl shadow-[0_1px_3px_rgba(38,38,38,0.04)] overflow-hidden">
        {logs.length === 0 ? (
          <div className="p-8 text-center text-[13px] text-[#737373]">
            ยังไม่มีบันทึก Audit Log ที่ตรงกับตัวกรอง
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-[#E7E9E1]">
              {logs.map((log) => (
                <div key={log.id} className="p-4 space-y-2 text-[13px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#503D3D] break-all">
                      {log.action}
                    </span>
                    {log.result === 'SUCCESS' ? (
                      <span className="inline-flex items-center gap-1 text-[#2E9B62] font-semibold text-xs shrink-0">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>SUCCESS</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#DC5555] font-semibold text-xs shrink-0">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>{log.result}</span>
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#5C6258]">
                    {log.actorName} ({log.actorRole}) ·{' '}
                    <span className="font-mono">
                      {log.resourceType}/{log.resourceId}
                    </span>
                  </div>
                  <div className="font-mono tabular-nums text-xs text-[#737373]">
                    {new Date(log.timestamp).toLocaleString('th-TH', {
                      dateStyle: 'short',
                      timeStyle: 'medium',
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-[#E7E9E1] bg-[#F5F6F0] text-[#5C6258] text-xs font-semibold">
                    <th className="py-3.5 px-4 whitespace-nowrap">เวลา (Timestamp)</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">ผู้กระทำ / User ID</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">การกระทำ (Action)</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">ทรัพยากร</th>
                    <th className="py-3.5 px-4">ค่าเดิม → ค่าใหม่</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">ผลลัพธ์</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E9E1]">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#F5F6F0] transition-colors">
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[#737373] whitespace-nowrap">
                        {new Date(log.timestamp).toLocaleString('th-TH', {
                          dateStyle: 'short',
                          timeStyle: 'medium',
                        })}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-semibold text-[#262626]">{log.actorName}</div>
                        <div className="font-mono text-xs text-[#737373]">
                          {log.userId} · {log.actorRole}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#503D3D] whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#737373] whitespace-nowrap">
                        {log.resourceType} / {log.resourceId}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#737373] max-w-xs truncate">
                        {log.previousValue ? JSON.stringify(log.previousValue) : '—'} →{' '}
                        {log.newValue ? JSON.stringify(log.newValue) : '—'}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                        {log.result === 'SUCCESS' ? (
                          <span className="inline-flex items-center gap-1 text-[#2E9B62] font-semibold">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>SUCCESS</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#DC5555] font-semibold">
                            <ShieldAlert className="w-3.5 h-3.5" />
                            <span>{log.result}</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
