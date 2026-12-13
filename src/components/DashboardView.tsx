import React, { useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  HelpCircle,
  Inbox,
  Lightbulb,
  Plus,
  Sparkles,
  TrendingDown,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { computeOperationalInsights, type OperationalInsights } from '../lib/aiEngine';
import { downloadRequestsCsv } from '../lib/csv';
import { computeSlaSummary, evaluateRequestSla } from '../lib/sla';
import {
  CATEGORY_SHORT_TH,
  PRIORITY_LABELS_TH,
  type EmployeeRequest,
  type RequestStatus,
  type UserRole,
} from '../types/request';

interface DashboardViewProps {
  userRole: UserRole;
  userName: string;
  requests: EmployeeRequest[];
  adminInsights: OperationalInsights | null;
  loading?: boolean;
  onSelectRequest: (req: EmployeeRequest) => void;
  onNavigateRequests: () => void;
  onNavigateCreate?: () => void;
  onNavigateAnalytics?: () => void;
  onNavigateSops: () => void;
}

const CHART_PALETTE = [
  '#4F46E5',
  '#0EA5E9',
  '#0F172A',
  '#16A34A',
  '#D97706',
  '#6366F1',
  '#64748B',
];

const TOOLTIP_STYLE = {
  backgroundColor: '#FFFFFF',
  border: '1px solid #E2E8F0',
  borderRadius: '12px',
  fontSize: '12px',
  color: '#0F172A',
  boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.08)',
};

function formatDelta(current: number, previous: number): {
  label: string;
  direction: 'up' | 'down' | 'neutral';
} {
  if (previous === 0 && current === 0) {
    return { label: 'คงที่จาก 30 วันก่อนหน้า', direction: 'neutral' };
  }
  if (previous === 0) {
    return { label: `+${current} เทียบ 30 วันก่อนหน้า`, direction: 'up' };
  }
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) {
    return { label: '0% เทียบ 30 วันก่อนหน้า', direction: 'neutral' };
  }
  return {
    label: `${pct > 0 ? '+' : ''}${pct}% เทียบ 30 วันก่อนหน้า`,
    direction: pct > 0 ? 'up' : 'down',
  };
}

function getStatusVisual(status: RequestStatus) {
  switch (status) {
    case 'เสร็จสิ้น':
      return { Icon: CheckCircle2, className: 'text-emerald-600' };
    case 'กำลังดำเนินการ':
      return { Icon: Clock, className: 'text-indigo-600' };
    case 'รอข้อมูลเพิ่มเติม':
      return { Icon: HelpCircle, className: 'text-amber-600' };
    case 'ยกเลิก':
      return { Icon: XCircle, className: 'text-slate-500' };
    default:
      return { Icon: AlertTriangle, className: 'text-slate-700' };
  }
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  userRole,
  userName,
  requests,
  adminInsights,
  loading = false,
  onSelectRequest,
  onNavigateRequests,
  onNavigateCreate,
  onNavigateAnalytics,
  onNavigateSops,
}) => {
  const insights = useMemo(
    () => adminInsights ?? computeOperationalInsights(requests),
    [adminInsights, requests],
  );

  const slaSummary = useMemo(() => computeSlaSummary(requests), [requests]);

  const metrics = useMemo(() => {
    const now = Date.now();
    const day30 = 30 * 24 * 3600 * 1000;
    const currentWindowStart = now - day30;
    const prevWindowStart = now - day30 * 2;

    const currentSlice = requests.filter((r) => {
      const t = new Date(r.createdAt).getTime();
      return Number.isFinite(t) && t >= currentWindowStart;
    });
    const prevSlice = requests.filter((r) => {
      const t = new Date(r.createdAt).getTime();
      return Number.isFinite(t) && t >= prevWindowStart && t < currentWindowStart;
    });

    const isPendingReview = (r: EmployeeRequest) =>
      r.status === 'รอตรวจสอบ' || r.status === 'รอมอบหมาย' || r.status === 'รอข้อมูลเพิ่มเติม';
    const isUrgent = (r: EmployeeRequest) =>
      (r.priority === 'High' || evaluateRequestSla(r).isBreached) &&
      r.status !== 'เสร็จสิ้น' &&
      r.status !== 'ยกเลิก';

    const reviewPendingCount = requests.filter((r) => r.status === 'รอตรวจสอบ').length;
    const urgentCount = requests.filter(isUrgent).length;

    return {
      reviewPendingCount,
      urgentCount,
      deltas: {
        total: formatDelta(currentSlice.length, prevSlice.length),
        pending: formatDelta(
          currentSlice.filter(isPendingReview).length,
          prevSlice.filter(isPendingReview).length,
        ),
        inProgress: formatDelta(
          currentSlice.filter((r) => r.status === 'กำลังดำเนินการ').length,
          prevSlice.filter((r) => r.status === 'กำลังดำเนินการ').length,
        ),
        completed: formatDelta(
          currentSlice.filter((r) => r.status === 'เสร็จสิ้น').length,
          prevSlice.filter((r) => r.status === 'เสร็จสิ้น').length,
        ),
        urgent: formatDelta(
          currentSlice.filter(isUrgent).length,
          prevSlice.filter(isUrgent).length,
        ),
      },
    };
  }, [requests]);

  const slaChartData = useMemo(
    () => [
      { name: 'ปิดงานทัน SLA', count: slaSummary.closedOnTimeCount, fill: '#16A34A' },
      { name: 'ดำเนินการปกติ', count: slaSummary.onTrackCount, fill: '#4F46E5' },
      { name: 'ใกล้เกิน SLA', count: slaSummary.atRiskCount, fill: '#D97706' },
      { name: 'เกิน SLA', count: slaSummary.breachedCount, fill: '#DC2626' },
    ],
    [slaSummary],
  );

  const hasSlaChartActivity = useMemo(
    () => slaChartData.some((d) => d.count > 0),
    [slaChartData],
  );

  const recentRequests = useMemo(
    () =>
      [...requests]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 6),
    [requests],
  );

  const totalBase = Math.max(1, insights.summary.total);
  const kpiCards = [
    {
      label: 'คำร้องทั้งหมด',
      value: insights.summary.total,
      ratio: insights.summary.total > 0 ? 100 : 0,
      subtext:
        insights.summary.cancelled > 0
          ? `รวมยกเลิก ${insights.summary.cancelled} รายการ`
          : 'คำร้องทั้งหมดในขอบเขตสิทธิ์',
      delta: metrics.deltas.total,
      Icon: Inbox,
      accentClass: 'text-slate-700',
      iconBg: 'bg-slate-100',
      barClass: 'bg-slate-800',
    },
    {
      label: 'รอตรวจสอบ',
      value: insights.summary.pending,
      ratio: Math.round((insights.summary.pending / totalBase) * 100),
      subtext: `รอตรวจสอบเบื้องต้น ${metrics.reviewPendingCount} รายการ`,
      delta: metrics.deltas.pending,
      Icon: Clock,
      accentClass: 'text-amber-600',
      iconBg: 'bg-amber-50',
      barClass: 'bg-amber-500',
    },
    {
      label: 'กำลังดำเนินการ',
      value: insights.summary.inProgress,
      ratio: Math.round((insights.summary.inProgress / totalBase) * 100),
      subtext: 'เจ้าหน้าที่กำลังแก้ไขงาน',
      delta: metrics.deltas.inProgress,
      Icon: Activity,
      accentClass: 'text-indigo-600',
      iconBg: 'bg-indigo-50',
      barClass: 'bg-indigo-600',
    },
    {
      label: 'ดำเนินการสำเร็จ',
      value: insights.summary.completed,
      ratio: Math.round((insights.summary.completed / totalBase) * 100),
      subtext: `เวลาปิดงานเฉลี่ย ${insights.summary.avgResolutionHours} ชม.`,
      delta: metrics.deltas.completed,
      Icon: CheckCircle2,
      accentClass: 'text-emerald-600',
      iconBg: 'bg-emerald-50',
      barClass: 'bg-emerald-600',
    },
    {
      label: 'คำร้องเร่งด่วน',
      value: metrics.urgentCount,
      ratio: Math.round((metrics.urgentCount / totalBase) * 100),
      subtext:
        slaSummary.breachedCount > 0
          ? `ค้างเกิน SLA ${slaSummary.breachedCount} รายการ`
          : 'High Priority / Critical SLA',
      delta: metrics.deltas.urgent,
      Icon: AlertTriangle,
      accentClass: 'text-red-600',
      iconBg: 'bg-red-50',
      barClass: 'bg-red-600',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-medium text-slate-500">
            {userName} · บทบาท {userRole}
          </div>
          <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-tight text-slate-900 leading-[1.2]">
            ภาพรวมการจัดการคำร้อง
          </h1>
          <p className="text-sm text-slate-600">
            ติดตามคำร้อง วิเคราะห์ปัญหา และเพิ่มประสิทธิภาพการทำงานด้วย AI
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {requests.length > 0 && (
            <button
              type="button"
              onClick={() => downloadRequestsCsv(requests)}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-[13px] font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4 text-slate-500" />
              <span>ส่งออก CSV</span>
            </button>
          )}
          {(userRole === 'EMPLOYEE' || userRole === 'ADMIN') && onNavigateCreate && (
            <button
              type="button"
              onClick={onNavigateCreate}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-[13px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>สร้างคำร้องใหม่</span>
            </button>
          )}
        </div>
      </div>

      {/* 5 KPI Cards */}
      {loading && requests.length === 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-xs"
            >
              <div className="h-3.5 w-24 bg-slate-100 rounded" />
              <div className="h-8 w-16 bg-indigo-50 rounded" />
              <div className="h-3 w-32 bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {kpiCards.map(({ label, value, ratio, subtext, delta, Icon, accentClass, iconBg, barClass }) => (
            <div
              key={label}
              className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-3.5 shadow-xs hover:border-indigo-200 hover:shadow-sm transition-all"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-slate-600">{label}</span>
                <span className={`w-8 h-8 rounded-lg ${iconBg} flex items-center justify-center shrink-0`}>
                  <Icon className={`w-4 h-4 ${accentClass}`} />
                </span>
              </div>

              <div className="space-y-2">
                <div className="text-[32px] font-semibold font-mono tabular-nums text-slate-900 leading-none">
                  {value}
                </div>
                <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${barClass}`}
                    style={{ width: `${Math.min(100, Math.max(value > 0 ? 6 : 0, ratio))}%` }}
                  />
                </div>
                <div className="text-xs text-slate-500 leading-snug">{subtext}</div>
              </div>

              <div className="pt-2.5 border-t border-slate-100 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                {delta.direction === 'up' && (
                  <TrendingUp className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                )}
                {delta.direction === 'down' && (
                  <TrendingDown className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                )}
                <span className="truncate">{delta.label}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* AI Insights Operational Summary */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="h-1 bg-gradient-to-r from-indigo-600 via-sky-500 to-slate-900" />
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-indigo-700">
              <Sparkles className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>AI-generated suggestion · วิเคราะห์จาก {insights.summary.total} คำร้อง</span>
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-900">
              AI Insights — สรุปประเด็นสำคัญและข้อเสนอแนะเชิงกระบวนการ
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {userRole === 'ADMIN' && onNavigateAnalytics && (
              <button
                type="button"
                onClick={onNavigateAnalytics}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[13px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <span>ดูรายงานเชิงลึก</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onNavigateSops}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[13px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200/70 border border-slate-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <span>เปิดคู่มือ SOP</span>
            </button>
          </div>
        </div>

        {/* Hairline 3-column insight strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200">
          <div className="p-5 space-y-1.5">
            <div className="text-xs font-medium text-slate-500">หมวดหมู่ที่พบบ่อยที่สุด</div>
            <div className="text-[15px] font-semibold text-slate-900">
              {insights.topCategory
                ? `${insights.topCategory.category} (${insights.topCategory.count} รายการ)`
                : 'ยังไม่มีข้อมูลเพียงพอ'}
            </div>
            <div className="text-[13px] text-slate-600">
              อัตราตรวจสอบผล AI โดยผู้ดูแล {insights.summary.aiReviewedRate}%
            </div>
          </div>

          <div className="p-5 space-y-1.5">
            <div className="text-xs font-medium text-slate-500">แผนกที่ส่งคำร้องสูงสุด</div>
            <div className="text-[15px] font-semibold text-slate-900 truncate">
              {insights.topDepartmentByVolume
                ? `${insights.topDepartmentByVolume.department.replace(/\s*\(.*?\)\s*/g, '')} (${insights.topDepartmentByVolume.count} รายการ)`
                : 'ยังไม่มีข้อมูลเพียงพอ'}
            </div>
            <div className="text-[13px] text-slate-600">
              อัตราปิดงานทัน SLA {slaSummary.slaComplianceRate}%
            </div>
          </div>

          <div className="p-5 space-y-1.5 bg-indigo-50/60">
            <div className="text-xs font-semibold text-indigo-700 flex items-center gap-1.5">
              <Lightbulb className="w-3.5 h-3.5 shrink-0" />
              <span>ข้อแนะนำเพื่อปรับปรุงกระบวนการ</span>
            </div>
            <p className="text-[13px] text-slate-800 leading-relaxed">
              {insights.operationalRecommendations[0] ??
                'ระบบพร้อมติดตามปริมาณคำร้องและแจ้งเตือนปัญหาซ้ำซ้อนโดยอัตโนมัติ'}
            </p>
          </div>
        </div>

        {insights.recurringIssues.length > 0 && (
          <div className="border-t border-slate-200 px-5 sm:px-6 py-4 grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 bg-slate-50">
            {insights.recurringIssues.slice(0, 2).map((cluster) => (
              <div key={cluster.id} className="space-y-1 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{cluster.label}</span>
                  <span className="font-mono tabular-nums text-xs font-semibold text-indigo-700 shrink-0">
                    {cluster.count} เรื่องซ้ำ
                  </span>
                </div>
                <p className="text-slate-600 leading-relaxed">{cluster.recommendation}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4 Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Request Volume Trend */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              แนวโน้มปริมาณคำร้อง (Request Volume Trend)
            </h2>
            <p className="text-[13px] text-slate-500 mt-0.5">
              เปรียบเทียบคำร้องเข้าใหม่กับงานที่ปิดสำเร็จรายเดือน
            </p>
          </div>
          <div className="h-72 w-full">
            {insights.monthlyTrends.length === 0 ? (
              <div className="h-full flex items-center justify-center text-[13px] text-slate-500 bg-slate-50 rounded-xl">
                ยังไม่มีข้อมูลแนวโน้มรายเดือน
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={insights.monthlyTrends} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="reqVolumeFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.24} />
                      <stop offset="95%" stopColor="#4F46E5" stopOpacity={0.01} />
                    </linearGradient>
                    <linearGradient id="reqTotalFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0F172A" stopOpacity={0.12} />
                      <stop offset="95%" stopColor="#0F172A" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend verticalAlign="top" iconSize={8} wrapperStyle={{ fontSize: '12px', paddingBottom: '10px' }} />
                  <Area
                    type="monotone"
                    dataKey="requests"
                    name="คำร้องใหม่"
                    stroke="#0F172A"
                    fill="url(#reqTotalFill)"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="completed"
                    name="ดำเนินการสำเร็จ"
                    stroke="#4F46E5"
                    fill="url(#reqVolumeFill)"
                    strokeWidth={2.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* 2. Request Categories */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              สัดส่วนประเภทคำร้อง (Request Categories)
            </h2>
            <p className="text-[13px] text-slate-500 mt-0.5">
              การกระจายตัวของคำร้องแยกตามหมวดหมู่งาน
            </p>
          </div>
          <div className="h-72 w-full">
            {insights.categoryBreakdown.length === 0 ? (
              <div className="h-full flex items-center justify-center text-[13px] text-slate-500 bg-slate-50 rounded-xl">
                ยังไม่มีข้อมูลหมวดหมู่คำร้อง
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={insights.categoryBreakdown}
                    dataKey="count"
                    nameKey="name"
                    cx="50%"
                    cy="43%"
                    innerRadius={48}
                    outerRadius={80}
                    paddingAngle={2.5}
                  >
                    {insights.categoryBreakdown.map((entry, idx) => (
                      <Cell key={entry.category} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend
                    verticalAlign="bottom"
                    iconSize={8}
                    wrapperStyle={{ fontSize: '12px', lineHeight: '18px', paddingTop: '8px' }}
                    formatter={(value: string) => {
                      const match = insights.categoryBreakdown.find((c) => c.name === value);
                      return match ? `${value} (${match.count})` : value;
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* 3. Department Workload */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              ภาระงานตามแผนก (Department Workload)
            </h2>
            <p className="text-[13px] text-slate-500 mt-0.5">
              เปรียบเทียบคำร้องค้างดำเนินการกับที่ปิดงานแล้ว
            </p>
          </div>
          <div className="h-72 w-full">
            {insights.departmentWorkload.length === 0 ? (
              <div className="h-full flex items-center justify-center text-[13px] text-slate-500 bg-slate-50 rounded-xl">
                ยังไม่มีข้อมูลภาระงานแผนก
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={insights.departmentWorkload}
                  margin={{ top: 10, right: 10, left: -12, bottom: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="shortName"
                    interval={0}
                    angle={-20}
                    textAnchor="end"
                    height={56}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend verticalAlign="top" iconSize={8} wrapperStyle={{ fontSize: '12px', paddingBottom: '8px' }} />
                  <Bar dataKey="active" name="รอดำเนินการ/กำลังทำ" fill="#D97706" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="completed" name="ดำเนินการสำเร็จ" fill="#4F46E5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* 4. Resolution Performance */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              ประสิทธิภาพการปิดงานและ SLA (Resolution Performance)
            </h2>
            <p className="text-[13px] text-slate-500 mt-0.5">
              เวลาปิดงานเฉลี่ย {insights.summary.avgResolutionHours} ชม. · ปิดงานทัน SLA {slaSummary.slaComplianceRate}%
            </p>
          </div>
          <div className="h-72 w-full">
            {!hasSlaChartActivity ? (
              <div className="h-full flex items-center justify-center text-[13px] text-slate-500 bg-slate-50 rounded-xl">
                ยังไม่มีข้อมูลผลการดำเนินงาน SLA
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={slaChartData}
                  margin={{ top: 12, right: 12, left: -12, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="count" name="จำนวนคำร้อง" radius={[6, 6, 0, 0]}>
                    {slaChartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>

      {/* Recent Requests Table */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="p-5 sm:p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              คำร้องล่าสุด (Recent Requests)
            </h2>
            <p className="text-[13px] text-slate-500 mt-0.5">
              คลิกที่รายการเพื่อเปิดดูรายละเอียด ผลวิเคราะห์ AI และดำเนินการต่อ
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateRequests}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[13px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition-colors whitespace-nowrap self-start sm:self-auto shrink-0"
          >
            <span>ดูคำร้องทั้งหมด</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentRequests.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-900">ยังไม่มีรายการคำร้องในระบบ</p>
            <p className="text-[13px] text-slate-500">
              เมื่อพนักงานส่งคำร้องใหม่ รายการล่าสุดและสถานะ AI จะปรากฏที่นี่ทันที
            </p>
            {(userRole === 'EMPLOYEE' || userRole === 'ADMIN') && onNavigateCreate && (
              <button
                type="button"
                onClick={onNavigateCreate}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>สร้างคำร้องแรกของคุณ</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-slate-200">
              {recentRequests.map((req) => {
                const { Icon, className } = getStatusVisual(req.status);
                const sla = evaluateRequestSla(req);
                return (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => onSelectRequest(req)}
                    className="w-full text-left p-4 space-y-2 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono tabular-nums font-semibold text-slate-700">
                        {req.id}
                      </span>
                      <span className={`inline-flex items-center gap-1 font-semibold ${className}`}>
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{req.status}</span>
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 leading-snug">
                      {req.title}
                    </div>
                    <div className="text-xs text-slate-500">
                      {req.employeeName} · {req.employeeDepartment.replace(/\s*\(.*?\)\s*/g, '')} ·{' '}
                      {CATEGORY_SHORT_TH[req.category]}
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1">
                      <span className={sla.isBreached ? 'text-red-600 font-semibold' : 'text-slate-500'}>
                        {PRIORITY_LABELS_TH[req.priority]} · {sla.status}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {new Date(req.createdAt).toLocaleDateString('th-TH', { dateStyle: 'short' })}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3.5 px-4 whitespace-nowrap">Request ID</th>
                    <th className="py-3.5 px-4">หัวข้อคำร้อง (Subject)</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">ผู้แจ้ง (Employee)</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">แผนก (Department)</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">ความเร่งด่วน</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">สถานะ</th>
                    <th className="py-3.5 px-4 whitespace-nowrap text-right">วันที่สร้าง</th>
                    <th className="py-3.5 px-4 whitespace-nowrap text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-[13px]">
                  {recentRequests.map((req) => {
                    const { Icon, className } = getStatusVisual(req.status);
                    const sla = evaluateRequestSla(req);
                    return (
                      <tr
                        key={req.id}
                        onClick={() => onSelectRequest(req)}
                        className="cursor-pointer hover:bg-slate-50/90 transition-colors"
                      >
                        <td className="py-4 px-4 font-mono tabular-nums text-xs font-semibold text-slate-700 whitespace-nowrap">
                          {req.id}
                        </td>
                        <td className="py-4 px-4 max-w-xs">
                          <div className="font-semibold text-slate-900 truncate text-sm">{req.title}</div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {CATEGORY_SHORT_TH[req.category]} · {req.aiReviewedByAdmin ? 'ยืนยันผล AI แล้ว' : 'รอตรวจสอบ'}
                          </div>
                        </td>
                        <td className="py-4 px-4 text-slate-900 whitespace-nowrap">
                          {req.employeeName}
                        </td>
                        <td className="py-4 px-4 text-slate-600 whitespace-nowrap">
                          {req.employeeDepartment.replace(/\s*\(.*?\)\s*/g, '')}
                        </td>
                        <td className="py-4 px-4 whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              req.priority === 'High'
                                ? 'text-red-600'
                                : req.priority === 'Medium'
                                  ? 'text-amber-700'
                                  : 'text-slate-500'
                            }`}
                          >
                            {PRIORITY_LABELS_TH[req.priority]}
                          </span>
                          {sla.isBreached && (
                            <span className="block text-xs font-mono text-red-600">
                              เกิน SLA
                            </span>
                          )}
                        </td>
                        <td className="py-4 px-4 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 font-semibold ${className}`}>
                            <Icon className="w-4 h-4 shrink-0" />
                            <span>{req.status}</span>
                          </span>
                        </td>
                        <td className="py-4 px-4 text-right font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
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
                            onClick={() => onSelectRequest(req)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                          >
                            <Eye className="w-3.5 h-3.5 text-indigo-600" />
                            <span>เปิดดู</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
};
