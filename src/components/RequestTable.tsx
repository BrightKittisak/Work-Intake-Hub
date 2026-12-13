import React from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  HelpCircle,
  PlusCircle,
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
  dateFrom?: string;
  dateTo?: string;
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
  onCreateNew?: () => void;
}

function getStatusVisual(status: RequestStatus) {
  switch (status) {
    case 'เสร็จสิ้น':
      return { Icon: CheckCircle2, className: 'text-[#2E9B62]' };
    case 'กำลังดำเนินการ':
      return { Icon: Clock, className: 'text-[#426B00]' };
    case 'รอข้อมูลเพิ่มเติม':
      return { Icon: HelpCircle, className: 'text-[#9A630E]' };
    case 'ยกเลิก':
      return { Icon: XCircle, className: 'text-[#737373]' };
    default:
      return { Icon: AlertTriangle, className: 'text-[#503D3D]' };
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
  onCreateNew,
}) => {
  const startIndex = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIndex = Math.min(total, page * pageSize);
  const hasActiveFilters = Boolean(
    query.search.trim() ||
      query.status !== 'ALL' ||
      query.category !== 'ALL' ||
      query.priority !== 'ALL' ||
      query.department !== 'ALL' ||
      Boolean(query.dateFrom) ||
      Boolean(query.dateTo) ||
      query.sort !== 'newest',
  );

  const handleResetFilters = () => {
    onQueryChange({
      page: 1,
      search: '',
      status: 'ALL',
      category: 'ALL',
      priority: 'ALL',
      department: 'ALL',
      dateFrom: '',
      dateTo: '',
      sort: 'newest',
    });
  };

  return (
    <div className="bg-white border border-[#E7E9E1] rounded-2xl shadow-[0_1px_3px_rgba(38,38,38,0.04)] overflow-hidden">
      {/* Search + Segmented Status Tabs */}
      <div className="p-4 sm:p-5 border-b border-[#E7E9E1] space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#737373] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="req-search" className="sr-only">
              ค้นหาคำร้อง
            </label>
            <input
              id="req-search"
              type="search"
              placeholder="ค้นหาด้วยรหัสคำร้อง หัวข้อ รายละเอียด ผู้แจ้ง หรือผู้รับผิดชอบ..."
              value={query.search}
              onChange={(e) => onQueryChange({ search: e.target.value, page: 1 })}
              className="w-full min-h-[42px] pl-10 pr-3.5 py-2 text-[13px] bg-[#F5F6F0] border border-[#E7E9E1] rounded-xl text-[#262626] placeholder:text-[#737373] focus:bg-white focus:outline-none focus:border-[#426B00] focus:ring-2 focus:ring-[#76B900]/20 transition-colors"
            />
          </div>

          <div className="flex items-center gap-1 overflow-x-auto p-1 bg-[#F5F6F0] border border-[#E7E9E1] rounded-xl">
            <button
              type="button"
              onClick={() => onQueryChange({ status: 'ALL', page: 1 })}
              className={`px-3 min-h-[36px] py-1.5 text-[13px] font-semibold rounded-lg whitespace-nowrap shrink-0 transition-all border ${
                query.status === 'ALL'
                  ? 'bg-white text-[#426B00] border-[#CFE4A8] shadow-xs'
                  : 'border-transparent text-[#5C6258] hover:text-[#262626]'
              }`}
            >
              ทั้งหมด ({statusCounts.ALL ?? total})
            </button>
            {REQUEST_STATUSES.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => onQueryChange({ status: st, page: 1 })}
                className={`px-3 min-h-[36px] py-1.5 text-[13px] font-semibold rounded-lg whitespace-nowrap shrink-0 transition-all border ${
                  query.status === st
                    ? 'bg-white text-[#426B00] border-[#CFE4A8] shadow-xs'
                    : 'border-transparent text-[#5C6258] hover:text-[#262626]'
                }`}
              >
                {st} ({statusCounts[st] ?? 0})
              </button>
            ))}
          </div>
        </div>

        {/* Secondary Filter Bar: Category, Department, Priority, Date Range, Sort */}
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <label htmlFor="filter-cat" className="sr-only">
            กรองหมวดหมู่
          </label>
          <select
            id="filter-cat"
            value={query.category}
            onChange={(e) =>
              onQueryChange({ category: e.target.value as 'ALL' | RequestCategory, page: 1 })
            }
            className="min-h-[38px] px-3 py-1.5 text-[13px] bg-[#F5F6F0] border border-[#E7E9E1] rounded-xl text-[#262626] focus:bg-white focus:outline-none focus:border-[#426B00] transition-colors"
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
            className="min-h-[38px] px-3 py-1.5 text-[13px] bg-[#F5F6F0] border border-[#E7E9E1] rounded-xl text-[#262626] max-w-[230px] focus:bg-white focus:outline-none focus:border-[#426B00] transition-colors"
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
            className="min-h-[38px] px-3 py-1.5 text-[13px] bg-[#F5F6F0] border border-[#E7E9E1] rounded-xl text-[#262626] focus:bg-white focus:outline-none focus:border-[#426B00] transition-colors"
          >
            <option value="ALL">ทุกระดับความเร่งด่วน</option>
            <option value="High">เร่งด่วนสูง (SLA 4 ชม.)</option>
            <option value="Medium">ปานกลาง (SLA 24 ชม.)</option>
            <option value="Low">ต่ำ (SLA 72 ชม.)</option>
          </select>

          <div className="flex items-center gap-1.5 bg-[#F5F6F0] border border-[#E7E9E1] focus-within:bg-white focus-within:border-[#426B00] rounded-xl px-3 min-h-[38px] text-[13px] text-[#5C6258] transition-colors">
            <Calendar className="w-3.5 h-3.5 shrink-0 text-[#737373]" />
            <label htmlFor="filter-date-from" className="text-xs font-medium text-[#737373] shrink-0">
              ตั้งแต่
            </label>
            <input
              id="filter-date-from"
              type="date"
              aria-label="ตั้งแต่วันที่"
              value={query.dateFrom ?? ''}
              onChange={(e) => onQueryChange({ dateFrom: e.target.value, page: 1 })}
              className="bg-transparent text-xs text-[#262626] focus:outline-none font-mono tabular-nums"
            />
            <label htmlFor="filter-date-to" className="text-xs font-medium text-[#737373] shrink-0">
              ถึง
            </label>
            <input
              id="filter-date-to"
              type="date"
              aria-label="ถึงวันที่"
              value={query.dateTo ?? ''}
              onChange={(e) => onQueryChange({ dateTo: e.target.value, page: 1 })}
              className="bg-transparent text-xs text-[#262626] focus:outline-none font-mono tabular-nums"
            />
          </div>

          <div className="ml-auto flex items-center gap-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="min-h-[38px] px-3 py-1.5 text-[13px] font-medium text-[#5C6258] hover:text-[#262626] bg-white border border-[#E7E9E1] rounded-xl hover:bg-[#F5F6F0] whitespace-nowrap shrink-0 transition-colors"
              >
                ล้างตัวกรอง
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onQueryChange({
                  sort: query.sort === 'newest' ? 'oldest' : 'newest',
                  page: 1,
                })
              }
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-medium text-[#262626] bg-[#F5F6F0] border border-[#E7E9E1] rounded-xl hover:bg-[#EDF5DE] hover:border-[#CFE4A8] whitespace-nowrap shrink-0 transition-colors"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-[#426B00]" />
              <span>{query.sort === 'newest' ? 'เรียง: ใหม่ล่าสุดก่อน' : 'เรียง: เก่าสุดก่อน'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      {loading && requests.length === 0 ? (
        <div className="divide-y divide-[#E7E9E1]">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="h-[68px] bg-white flex items-center justify-between px-5 gap-4"
            >
              <div className="h-3.5 w-20 bg-[#E7E9E1] rounded shrink-0" />
              <div className="space-y-1.5 flex-1 max-w-md">
                <div className="h-4 w-3/4 bg-[#E7E9E1] rounded" />
                <div className="h-3 w-1/2 bg-[#F5F6F0] rounded" />
              </div>
              <div className="hidden sm:block h-5 w-24 bg-[#EDF5DE] rounded shrink-0" />
              <div className="h-8 w-20 bg-[#F5F6F0] border border-[#E7E9E1] rounded-lg shrink-0" />
            </div>
          ))}
        </div>
      ) : requests.length === 0 ? (
        <div className="p-12 text-center space-y-3">
          <p className="text-[15px] font-semibold text-[#262626]">ไม่พบรายการคำร้องที่ตรงกับเงื่อนไข</p>
          <p className="text-[13px] text-[#737373]">
            {hasActiveFilters
              ? 'ลองล้างตัวกรองหรือคำค้นหาเพื่อดูรายการคำร้องทั้งหมด'
              : userRole === 'EMPLOYEE'
                ? 'คุณสามารถกดปุ่ม "สร้างคำร้องแรกของคุณ" เพื่อส่งคำร้องให้ทีมงานและ AI วิเคราะห์'
                : userRole === 'STAFF'
                  ? 'ยังไม่มีคำร้องที่ได้รับมอบหมายตรงกับตัวกรองนี้'
                  : 'ยังไม่มีรายการคำร้องในระบบ หรือลองปรับเงื่อนไขตัวกรอง'}
          </p>
          <div className="flex items-center justify-center gap-2.5 pt-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center min-h-[40px] px-4 py-2 text-[13px] font-semibold text-[#262626] bg-[#F5F6F0] border border-[#E7E9E1] rounded-xl hover:bg-[#EDF5DE] hover:border-[#CFE4A8] whitespace-nowrap shrink-0 transition-colors"
              >
                ล้างตัวกรองทั้งหมด
              </button>
            )}
            {!hasActiveFilters && onCreateNew && (userRole === 'EMPLOYEE' || userRole === 'ADMIN') && (
              <button
                type="button"
                onClick={onCreateNew}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-[13px] font-semibold text-white bg-[#426B00] hover:bg-[#355600] rounded-xl whitespace-nowrap shrink-0 transition-colors shadow-xs"
              >
                <PlusCircle className="w-4 h-4 shrink-0" />
                <span>สร้างคำร้องแรกของคุณ</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Mobile Tap-Friendly Card List (< md) */}
          <div className="md:hidden divide-y divide-[#E7E9E1]">
            {requests.map((req) => {
              const { Icon, className } = getStatusVisual(req.status);
              const sla = evaluateRequestSla(req);
              const isSelected = req.id === selectedId;
              return (
                <button
                  key={req.id}
                  type="button"
                  onClick={() => onSelect(req)}
                  className={`w-full text-left p-4 space-y-2 transition-colors ${
                    isSelected ? 'bg-[#EDF5DE]' : 'bg-white active:bg-[#F5F6F0]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[13px]">
                    <span className="font-mono tabular-nums font-semibold text-[#503D3D]">
                      {req.id}
                    </span>
                    <span className={`inline-flex items-center gap-1.5 font-semibold ${className}`}>
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{req.status}</span>
                    </span>
                  </div>

                  <div className="text-[14px] font-semibold text-[#262626] leading-snug">
                    {req.title}
                  </div>

                  <div className="text-xs text-[#737373] flex flex-wrap items-center gap-1.5">
                    <span>{CATEGORY_SHORT_TH[req.category]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{req.employeeName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{req.assignedStaff || 'ยังไม่ระบุเจ้าหน้าที่'}</span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                    <span
                      className={`font-mono tabular-nums ${
                        sla.isBreached
                          ? 'text-[#DC5555] font-semibold'
                          : sla.isAtRisk
                            ? 'text-[#9A630E] font-semibold'
                            : 'text-[#737373]'
                      }`}
                    >
                      {sla.isBreached ? 'วิกฤต · ' : ''}
                      {PRIORITY_LABELS_TH[req.priority]} · {sla.status}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#426B00]">
                      <span>เปิดดู</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Desktop High-Density Table (md+) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E7E9E1] bg-[#F5F6F0] text-xs font-semibold text-[#5C6258]">
                  <th className="py-3.5 px-4 whitespace-nowrap">รหัสคำร้อง</th>
                  <th className="py-3.5 px-4">หัวข้อคำร้องและผู้แจ้ง</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">ความเร่งด่วน / SLA</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">สถานะ</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">หน่วยงาน / ผู้รับผิดชอบ</th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-right">วันที่สร้าง</th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E9E1] text-[14px]">
                {requests.map((req) => {
                  const { Icon, className } = getStatusVisual(req.status);
                  const sla = evaluateRequestSla(req);
                  const isSelected = req.id === selectedId;
                  return (
                    <tr
                      key={req.id}
                      onClick={() => onSelect(req)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-[#EDF5DE]' : 'hover:bg-[#F5F6F0]'
                      }`}
                    >
                      <td className="py-4 px-4 font-mono tabular-nums text-[13px] font-semibold text-[#503D3D] whitespace-nowrap">
                        {req.id}
                      </td>
                      <td className="py-4 px-4 max-w-md">
                        <div className="font-semibold text-[#262626] truncate">{req.title}</div>
                        <div className="text-xs text-[#737373] mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span>{CATEGORY_SHORT_TH[req.category]}</span>
                          <span aria-hidden="true">·</span>
                          <span>{req.employeeName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{req.employeeDepartment.replace(/\s*\(.*?\)\s*/g, '')}</span>
                          <span aria-hidden="true">·</span>
                          <span className={req.aiReviewedByAdmin ? 'text-[#426B00] font-medium' : 'text-[#9A630E] font-medium'}>
                            {req.aiReviewedByAdmin ? 'ยืนยันผล AI แล้ว' : 'ข้อเสนอ AI'}
                          </span>
                        </div>
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap text-[13px]">
                        <div
                          className={`font-semibold ${
                            req.priority === 'High'
                              ? 'text-[#DC5555]'
                              : req.priority === 'Medium'
                                ? 'text-[#9A630E]'
                                : 'text-[#737373]'
                          }`}
                        >
                          {sla.isBreached ? 'วิกฤต · ' : ''}
                          {PRIORITY_LABELS_TH[req.priority]}
                        </div>
                        <div
                          className={`text-xs font-mono tabular-nums mt-0.5 ${
                            sla.isBreached
                              ? 'text-[#DC5555] font-semibold'
                              : sla.isAtRisk
                                ? 'text-[#9A630E] font-semibold'
                                : 'text-[#737373]'
                          }`}
                        >
                          {sla.status}
                        </div>
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap text-[13px]">
                        <span className={`inline-flex items-center gap-1.5 font-semibold ${className}`}>
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{req.status}</span>
                        </span>
                      </td>
                      <td className="py-4 px-4 text-[#5C6258] whitespace-nowrap text-[13px]">
                        <div className="text-[#262626] font-medium">
                          {req.assignedStaff || 'ยังไม่ได้มอบหมาย'}
                        </div>
                        <div className="text-xs text-[#737373] mt-0.5">
                          {req.assignedDepartment
                            ? req.assignedDepartment.replace(/\s*\(.*?\)\s*/g, '')
                            : 'รอระบุหน่วยงาน'}
                        </div>
                      </td>
                      <td className="py-4 px-4 text-right font-mono tabular-nums text-xs text-[#737373] whitespace-nowrap">
                        {new Date(req.createdAt).toLocaleString('th-TH', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </td>
                      <td
                        className="py-4 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onSelect(req)}
                          aria-label={`ดูรายละเอียดคำร้อง ${req.id}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-semibold text-[#262626] bg-white border border-[#E7E9E1] rounded-lg hover:bg-[#EDF5DE] hover:border-[#CFE4A8] hover:text-[#426B00] whitespace-nowrap shrink-0 transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#426B00] shrink-0" />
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
          <div className="px-4 sm:px-5 py-3.5 border-t border-[#E7E9E1] bg-[#F5F6F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px] text-[#5C6258]">
            <div className="font-mono tabular-nums text-xs">
              แสดง {startIndex}–{endIndex} จากทั้งหมด {total} รายการ
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3">
              <div className="flex items-center gap-2">
                <label htmlFor="req-pagesize" className="text-xs text-[#737373]">
                  ต่อหน้า:
                </label>
                <select
                  id="req-pagesize"
                  value={pageSize}
                  onChange={(e) =>
                    onQueryChange({ pageSize: Number(e.target.value), page: 1 })
                  }
                  className="min-h-[34px] px-2.5 py-1 text-xs bg-white border border-[#E7E9E1] rounded-lg text-[#262626] focus:outline-none focus:border-[#426B00]"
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
                  className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1 bg-white border border-[#E7E9E1] rounded-lg text-xs font-medium text-[#262626] disabled:opacity-40 hover:bg-[#EDF5DE] hover:border-[#CFE4A8] transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>ก่อนหน้า</span>
                </button>
                <span className="font-mono tabular-nums px-2 text-xs text-[#262626] font-semibold">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => onQueryChange({ page: Math.min(totalPages, page + 1) })}
                  aria-label="หน้าถัดไป"
                  className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1 bg-white border border-[#E7E9E1] rounded-lg text-xs font-medium text-[#262626] disabled:opacity-40 hover:bg-[#EDF5DE] hover:border-[#CFE4A8] transition-colors"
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
