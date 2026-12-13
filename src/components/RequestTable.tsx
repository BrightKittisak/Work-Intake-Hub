import React from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  HelpCircle,
  Search,
  XCircle,
} from 'lucide-react';
import { evaluateRequestSla } from '../lib/sla';
import {
  CATEGORY_LABELS_TH,
  CATEGORY_SHORT_TH,
  PRIORITY_LABELS_TH,
  REQUEST_STATUSES,
  type EmployeeRequest,
  type PriorityLevel,
  type RequestCategory,
  type RequestStatus,
  type UserRole,
} from '../types/request';

export interface RequestTableQuery {
  page: number;
  pageSize: number;
  search: string;
  status: 'ALL' | RequestStatus;
  category: 'ALL' | RequestCategory;
  priority: 'ALL' | PriorityLevel;
  department: string;
  sort: 'newest' | 'oldest';
}

interface RequestTableProps {
  requests: EmployeeRequest[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  statusCounts: Record<string, number>;
  departments: string[];
  query: RequestTableQuery;
  loading?: boolean;
  userRole: UserRole;
  selectedId?: string;
  onQueryChange: (patch: Partial<RequestTableQuery>) => void;
  onSelect: (req: EmployeeRequest) => void;
}

function getStatusVisual(status: RequestStatus) {
  switch (status) {
    case 'เสร็จสิ้น':
      return { Icon: CheckCircle2, className: 'text-emerald-700' };
    case 'กำลังดำเนินการ':
      return { Icon: Clock, className: 'text-[#4B7A00]' };
    case 'รอข้อมูลเพิ่มเติม':
      return { Icon: HelpCircle, className: 'text-amber-700' };
    case 'ยกเลิก':
      return { Icon: XCircle, className: 'text-slate-500' };
    default:
      return { Icon: AlertTriangle, className: 'text-amber-700' };
  }
}

export const RequestTable: React.FC<RequestTableProps> = ({
  requests,
  total,
  page,
  pageSize,
  totalPages,
  statusCounts,
  departments,
  query,
  loading = false,
  userRole,
  selectedId,
  onQueryChange,
  onSelect,
}) => {
  const startIndex = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIndex = Math.min(total, page * pageSize);

  return (
    <div className="bg-white border border-[#E5E6DE] rounded-xl overflow-hidden">
      {/* Search + Status Tabs */}
      <div className="p-4 border-b border-[#E5E6DE] space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#503B3B] absolute left-3 top-1/2 -translate-y-1/2" />
            <label htmlFor="req-search" className="sr-only">
              ค้นหาคำขอ
            </label>
            <input
              id="req-search"
              type="search"
              placeholder="ค้นหาด้วยรหัสคำขอ หัวข้อ ผู้แจ้ง หรือผู้รับผิดชอบ..."
              value={query.search}
              onChange={(e) => onQueryChange({ search: e.target.value, page: 1 })}
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8F9F4] border border-[#E5E6DE] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#75B900]/40"
            />
          </div>

          <div className="flex items-center gap-1 overflow-x-auto p-1 bg-[#F8F9F4] border border-[#E5E6DE] rounded-lg">
            <button
              type="button"
              onClick={() => onQueryChange({ status: 'ALL', page: 1 })}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                query.status === 'ALL'
                  ? 'bg-white text-[#2A2222] border border-[#E5E6DE]'
                  : 'text-[#503B3B] hover:text-[#2A2222]'
              }`}
            >
              ทั้งหมด ({statusCounts.ALL ?? total})
            </button>
            {REQUEST_STATUSES.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => onQueryChange({ status: st, page: 1 })}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                  query.status === st
                    ? 'bg-white text-[#2A2222] border border-[#E5E6DE]'
                    : 'text-[#503B3B] hover:text-[#2A2222]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {/* Secondary Filter Bar: Category, Department, Priority, Sort */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <label htmlFor="filter-cat" className="sr-only">
            กรองหมวดหมู่
          </label>
          <select
            id="filter-cat"
            value={query.category}
            onChange={(e) =>
              onQueryChange({ category: e.target.value as 'ALL' | RequestCategory, page: 1 })
            }
            className="px-2.5 py-1.5 text-xs bg-[#F8F9F4] border border-[#E5E6DE] rounded-lg text-[#2A2222]"
          >
            <option value="ALL">ทุกหมวดหมู่</option>
            {Object.entries(CATEGORY_LABELS_TH).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

          <label htmlFor="filter-dept" className="sr-only">
            กรองแผนกผู้แจ้ง
          </label>
          <select
            id="filter-dept"
            value={query.department}
            onChange={(e) => onQueryChange({ department: e.target.value, page: 1 })}
            className="px-2.5 py-1.5 text-xs bg-[#F8F9F4] border border-[#E5E6DE] rounded-lg text-[#2A2222] max-w-[220px]"
          >
            <option value="ALL">ทุกแผนกผู้แจ้ง</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <label htmlFor="filter-prio" className="sr-only">
            กรองความเร่งด่วน
          </label>
          <select
            id="filter-prio"
            value={query.priority}
            onChange={(e) =>
              onQueryChange({ priority: e.target.value as 'ALL' | PriorityLevel, page: 1 })
            }
            className="px-2.5 py-1.5 text-xs bg-[#F8F9F4] border border-[#E5E6DE] rounded-lg text-[#2A2222]"
          >
            <option value="ALL">ทุกระดับความเร่งด่วน</option>
            <option value="High">เร่งด่วนสูง (SLA 4 ชม.)</option>
            <option value="Medium">ปานกลาง (SLA 24 ชม.)</option>
            <option value="Low">ต่ำ (SLA 72 ชม.)</option>
          </select>

          <button
            type="button"
            onClick={() =>
              onQueryChange({
                sort: query.sort === 'newest' ? 'oldest' : 'newest',
                page: 1,
              })
            }
            className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2A2222] bg-[#F8F9F4] border border-[#E5E6DE] rounded-lg hover:bg-[#E5E6DE]/40 whitespace-nowrap shrink-0"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span>{query.sort === 'newest' ? 'เรียง: ใหม่ล่าสุดก่อน' : 'เรียง: เก่าสุดก่อน'}</span>
          </button>
        </div>
      </div>

      {/* Table */}
      {loading && requests.length === 0 ? (
        <div className="p-10 text-center text-xs text-[#503B3B]">กำลังโหลดรายการคำขอ...</div>
      ) : requests.length === 0 ? (
        <div className="p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-[#2A2222]">ไม่พบรายการคำขอที่ตรงกับเงื่อนไข</p>
          <p className="text-xs text-[#503B3B]">
            {userRole === 'EMPLOYEE'
              ? 'คุณสามารถกดปุ่ม "สร้างคำขอใหม่" ด้านบนเพื่อส่งคำขอแรกของคุณ'
              : userRole === 'STAFF'
                ? 'ยังไม่มีคำขอที่ได้รับมอบหมายตรงกับตัวกรองนี้'
                : 'ลองล้างตัวกรองสถานะหรือคำค้นหาเพื่อดูรายการทั้งหมด'}
          </p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E6DE] bg-[#F8F9F4] text-xs font-semibold text-[#503B3B]">
                  <th className="py-3 px-4 whitespace-nowrap">รหัสคำขอ</th>
                  <th className="py-3 px-4">หัวข้อคำขอและผู้แจ้ง</th>
                  <th className="py-3 px-4 whitespace-nowrap">ความเร่งด่วน / SLA</th>
                  <th className="py-3 px-4 whitespace-nowrap">สถานะ</th>
                  <th className="py-3 px-4 whitespace-nowrap">หน่วยงาน / ผู้รับผิดชอบ</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">วันที่สร้าง</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E6DE] text-xs">
                {requests.map((req) => {
                  const { Icon, className } = getStatusVisual(req.status);
                  const sla = evaluateRequestSla(req);
                  const isSelected = req.id === selectedId;
                  return (
                    <tr
                      key={req.id}
                      className={`transition-colors ${
                        isSelected ? 'bg-[#75B900]/10' : 'hover:bg-[#F8F9F4]/80'
                      }`}
                    >
                      <td className="py-3 px-4 font-mono tabular-nums font-semibold text-[#2A2222] whitespace-nowrap">
                        {req.id}
                      </td>
                      <td className="py-3 px-4 max-w-md">
                        <div className="font-semibold text-[#2A2222] truncate">{req.title}</div>
                        <div className="text-[11px] text-[#503B3B] mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span>{CATEGORY_SHORT_TH[req.category]}</span>
                          <span aria-hidden="true">·</span>
                          <span>{req.employeeName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{req.employeeDepartment.replace(/\s*\(.*?\)\s*/g, '')}</span>
                          <span aria-hidden="true">·</span>
                          <span>{req.aiReviewedByAdmin ? 'ยืนยันแล้ว' : 'ข้อเสนอ AI'}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div
                          className={`font-medium ${
                            req.priority === 'High'
                              ? 'text-red-700'
                              : req.priority === 'Medium'
                                ? 'text-amber-700'
                                : 'text-[#503B3B]'
                          }`}
                        >
                          {PRIORITY_LABELS_TH[req.priority]}
                        </div>
                        <div
                          className={`text-[11px] font-mono tabular-nums ${
                            sla.isBreached
                              ? 'text-red-700 font-semibold'
                              : sla.isAtRisk
                                ? 'text-amber-700 font-semibold'
                                : 'text-[#503B3B]'
                          }`}
                        >
                          {sla.status}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 font-medium ${className}`}>
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{req.status}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[#503B3B] whitespace-nowrap">
                        <div className="text-[#2A2222]">
                          {req.assignedStaff || 'ยังไม่ได้มอบหมาย'}
                        </div>
                        <div className="text-[11px] text-[#503B3B]">
                          {req.assignedDepartment
                            ? req.assignedDepartment.replace(/\s*\(.*?\)\s*/g, '')
                            : 'รอระบุหน่วยงาน'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#503B3B] whitespace-nowrap">
                        {new Date(req.createdAt).toLocaleString('th-TH', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSelect(req)}
                          aria-label={`ดูรายละเอียดคำขอ ${req.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#2A2222] bg-white border border-[#E5E6DE] rounded-md hover:bg-[#F8F9F4]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>เปิดดู</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Server-side Pagination Bar */}
          <div className="px-4 py-3 border-t border-[#E5E6DE] bg-[#F8F9F4]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#503B3B]">
            <div className="font-mono tabular-nums">
              แสดง {startIndex}–{endIndex} จากทั้งหมด {total} รายการ
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <label htmlFor="req-pagesize" className="text-[11px]">
                  ต่อหน้า:
                </label>
                <select
                  id="req-pagesize"
                  value={pageSize}
                  onChange={(e) =>
                    onQueryChange({ pageSize: Number(e.target.value), page: 1 })
                  }
                  className="px-2 py-1 text-xs bg-white border border-[#E5E6DE] rounded-md text-[#2A2222]"
                >
                  <option value={8}>8</option>
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => onQueryChange({ page: Math.max(1, page - 1) })}
                  aria-label="หน้าก่อนหน้า"
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-[#E5E6DE] rounded-md text-[#2A2222] disabled:opacity-40 hover:bg-[#F8F9F4]"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>ก่อนหน้า</span>
                </button>
                <span className="font-mono tabular-nums px-2 text-[#2A2222] font-semibold">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => onQueryChange({ page: Math.min(totalPages, page + 1) })}
                  aria-label="หน้าถัดไป"
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-[#E5E6DE] rounded-md text-[#2A2222] disabled:opacity-40 hover:bg-[#F8F9F4]"
                >
                  <span>ถัดไป</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
