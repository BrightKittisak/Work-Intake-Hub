import React, { useState } from 'react';
import { ShieldCheck, ShieldAlert } from 'lucide-react';
import type { AuditLogEntry } from '../types/request';

interface AuditLogViewProps {
  logs: AuditLogEntry[];
  onRefresh: (filters?: { result?: string; resourceType?: string }) => Promise<void>;
}

export const AuditLogView: React.FC<AuditLogViewProps> = ({ logs, onRefresh }) => {
  const [resultFilter, setResultFilter] = useState('');
  const [resourceFilter, setResourceFilter] = useState('');

  const handleFilterChange = async (nextResult: string, nextResource: string) => {
    setResultFilter(nextResult);
    setResourceFilter(nextResource);
    await onRefresh({
      result: nextResult || undefined,
      resourceType: nextResource || undefined,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#2A2222]">บันทึกการตรวจสอบความปลอดภัย (Audit Logs)</h2>
          <p className="text-xs text-[#503B3B] mt-0.5">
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
            className="px-3 py-1.5 text-xs bg-white border border-[#E5E6DE] rounded-lg"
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
            className="px-3 py-1.5 text-xs bg-white border border-[#E5E6DE] rounded-lg"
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="bg-white border border-[#E5E6DE] rounded-xl p-3.5 flex items-center justify-between">
              <span className="text-[#503B3B]">เหตุการณ์ถูกสกัดกั้น (DENIED)</span>
              <button
                type="button"
                onClick={() => handleFilterChange(resultFilter === 'DENIED' ? '' : 'DENIED', resourceFilter)}
                className="font-mono tabular-nums font-bold text-red-700 underline"
              >
                {deniedCount}
              </button>
            </div>
            <div className="bg-white border border-[#E5E6DE] rounded-xl p-3.5 flex items-center justify-between">
              <span className="text-[#503B3B]">ตรวจจับ Prompt Injection</span>
              <span className="font-mono tabular-nums font-bold text-[#2A2222]">{injectionCount}</span>
            </div>
            <div className="bg-white border border-[#E5E6DE] rounded-xl p-3.5 flex items-center justify-between">
              <span className="text-[#503B3B]">ป้องกันการเข้าถึงข้ามสิทธิ์ (IDOR)</span>
              <span className="font-mono tabular-nums font-bold text-[#2A2222]">{idorCount}</span>
            </div>
          </div>
        );
      })()}

      <div className="bg-white border border-[#E5E6DE] rounded-xl overflow-x-auto">
        {logs.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#503B3B]">
            ยังไม่มีบันทึก Audit Log ที่ตรงกับตัวกรอง
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E5E6DE] bg-[#F8F9F4] text-[#503B3B] font-semibold">
                <th className="py-3 px-4 whitespace-nowrap">เวลา (Timestamp)</th>
                <th className="py-3 px-4 whitespace-nowrap">ผู้กระทำ / User ID</th>
                <th className="py-3 px-4 whitespace-nowrap">การกระทำ (Action)</th>
                <th className="py-3 px-4 whitespace-nowrap">ทรัพยากร</th>
                <th className="py-3 px-4">ค่าเดิม → ค่าใหม่</th>
                <th className="py-3 px-4 whitespace-nowrap">ผลลัพธ์</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E6DE]">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-[#F8F9F4]/60">
                  <td className="py-2.5 px-4 font-mono tabular-nums text-[11px] text-[#503B3B] whitespace-nowrap">
                    {new Date(log.timestamp).toLocaleString('th-TH', {
                      dateStyle: 'short',
                      timeStyle: 'medium',
                    })}
                  </td>
                  <td className="py-2.5 px-4 whitespace-nowrap">
                    <div className="font-semibold text-[#2A2222]">{log.actorName}</div>
                    <div className="font-mono text-[11px] text-[#503B3B]">
                      {log.userId} · {log.actorRole}
                    </div>
                  </td>
                  <td className="py-2.5 px-4 font-mono text-[11px] font-semibold text-[#2A2222] whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-[11px] text-[#503B3B] whitespace-nowrap">
                    {log.resourceType} / {log.resourceId}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-[11px] text-[#503B3B] max-w-xs truncate">
                    {log.previousValue ? JSON.stringify(log.previousValue) : '—'} →{' '}
                    {log.newValue ? JSON.stringify(log.newValue) : '—'}
                  </td>
                  <td className="py-2.5 px-4 whitespace-nowrap">
                    {log.result === 'SUCCESS' ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>SUCCESS</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-red-700 font-semibold">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>{log.result}</span>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
