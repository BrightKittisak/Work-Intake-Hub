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
  '#76B900',
  '#426B00',
  '#503D3D',
  '#4787C7',
  '#E6A23C',
  '#2E9B62',
  '#737373',
];

const TOOLTIP_STYLE = {
  backgroundColor: '#FFFFFF',
  border: '1px solid #E7E9E1',
  borderRadius: '12px',
  fontSize: '12px',
  color: '#262626',
  boxShadow: '0 8px 24px rgba(38, 38, 38, 0.08)',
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
      { name: 'ปิดงานทัน SLA', count: slaSummary.closedOnTimeCount, fill: '#2E9B62' },
      { name: 'ดำเนินการปกติ', count: slaSummary.onTrackCount, fill: '#76B900' },
      { name: 'ใกล้เกิน SLA', count: slaSummary.atRiskCount, fill: '#E6A23C' },
      { name: 'เกิน SLA', count: slaSummary.breachedCount, fill: '#DC5555' },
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
      accentClass: 'text-[#503D3D]',
      barClass: 'bg-[#503D3D]',
    },
    {
      label: 'รอตรวจสอบ',
      value: insights.summary.pending,
      ratio: Math.round((insights.summary.pending / totalBase) * 100),
      subtext: `รอตรวจสอบเบื้องต้น ${metrics.reviewPendingCount} รายการ`,
      delta: metrics.deltas.pending,
      Icon: Clock,
      accentClass: 'text-[#9A630E]',
      barClass: 'bg-[#E6A23C]',
    },
    {
      label: 'กำลังดำเนินการ',
      value: insights.summary.inProgress,
      ratio: Math.round((insights.summary.inProgress / totalBase) * 100),
      subtext: 'เจ้าหน้าที่กำลังแก้ไขงาน',
      delta: metrics.deltas.inProgress,
      Icon: Activity,
      accentClass: 'text-[#426B00]',
      barClass: 'bg-[#76B900]',
    },
    {
      label: 'ดำเนินการสำเร็จ',
      value: insights.summary.completed,
      ratio: Math.round((insights.summary.completed / totalBase) * 100),
      subtext: `เวลาปิดงานเฉลี่ย ${insights.summary.avgResolutionHours} ชม.`,
      delta: metrics.deltas.completed,
      Icon: CheckCircle2,
      accentClass: 'text-[#2E9B62]',
      barClass: 'bg-[#2E9B62]',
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
      accentClass: 'text-[#DC5555]',
      barClass: 'bg-[#DC5555]',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-medium text-[#737373]">
            {userName} · บทบาท {userRole}
          </div>
          <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-tight text-[#262626] leading-[1.2]">
            ภาพรวมการจัดการคำร้อง
          </h1>
          <p className="text-sm text-[#5C6258]">
            ติดตามคำร้อง วิเคราะห์ปัญหา และเพิ่มประสิทธิภาพการทำงานด้วย AI
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {requests.length > 0 && (
            <button
              type="button"
              onClick={() => downloadRequestsCsv(requests)}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-[13px] font-semibold text-[#262626] bg-white border border-[#E7E9E1] hover:bg-[#F5F6F0] rounded-xl shadow-[0_1px_2px_rgba(38,38,38,0.04)] transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4 text-[#503D3D]" />
              <span>ส่งออก CSV</span>
            </button>
          )}
          {(userRole === 'EMPLOYEE' || userRole === 'ADMIN') && onNavigateCreate && (
            <button
              type="button"
              onClick={onNavigateCreate}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-[13px] font-semibold text-white bg-[#426B00] hover:bg-[#355600] rounded-xl shadow-[0_1px_2px_rgba(66,107,0,0.22)] transition-colors whitespace-nowrap shrink-0"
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
              className="bg-white border border-[#E7E9E1] rounded-2xl p-5 space-y-3 shadow-[0_1px_3px_rgba(38,38,38,0.04)]"
            >
              <div className="h-3.5 w-24 bg-[#F5F6F0] rounded" />
              <div className="h-8 w-16 bg-[#EDF5DE] rounded" />
              <div className="h-3 w-32 bg-[#F5F6F0] rounded" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {kpiCards.map(({ label, value, ratio, subtext, delta, Icon, accentClass, barClass }) => (
            <div
              key={label}
              className="bg-white border border-[#E7E9E1] rounded-2xl p-5 flex flex-col justify-between gap-3.5 shadow-[0_1px_3px_rgba(38,38,38,0.04)] hover:border-[#CFE4A8] transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-[#5C6258]">{label}</span>
                <Icon className={`w-4 h-4 shrink-0 ${accentClass}`} />
              </div>

              <div className="space-y-2">
                <div className="text-[32px] font-semibold font-mono tabular-nums text-[#262626] leading-none">
                  {value}
                </div>
                <div className="h-1 w-full bg-[#F5F6F0] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${barClass}`}
                    style={{ width: `${Math.min(100, Math.max(value > 0 ? 6 : 0, ratio))}%` }}
                  />
                </div>
                <div className="text-xs text-[#737373] leading-snug">{subtext}</div>
              </div>

              <div className="pt-2.5 border-t border-[#F5F6F0] flex items-center gap-1.5 text-xs font-medium text-[#737373]">
                {delta.direction === 'up' && (
                  <TrendingUp className="w-3.5 h-3.5 text-[#426B00] shrink-0" />
                )}
                {delta.direction === 'down' && (
                  <TrendingDown className="w-3.5 h-3.5 text-[#4787C7] shrink-0" />
                )}
                <span className="truncate">{delta.label}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* AI Insights Operational Summary */}
      <section className="bg-white border border-[#E7E9E1] rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(38,38,38,0.04)]">
        <div className="h-1 bg-gradient-to-r from-[#426B00] via-[#76B900] to-[#503D3D]" />
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E7E9E1]">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#426B00]">
              <Sparkles className="w-3.5 h-3.5 text-[#76B900] shrink-0" />
              <span>AI-generated suggestion · วิเคราะห์จาก {insights.summary.total} คำร้อง</span>
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-[#262626]">
              AI Insights — สรุปประเด็นสำคัญและข้อเสนอแนะเชิงกระบวนการ
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {userRole === 'ADMIN' && onNavigateAnalytics && (
              <button
                type="button"
                onClick={onNavigateAnalytics}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[13px] font-semibold text-[#426B00] bg-[#EDF5DE] hover:bg-[#E1EEC8] border border-[#CFE4A8] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <span>ดูรายงานเชิงลึก</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onNavigateSops}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[13px] font-semibold text-[#262626] bg-[#F5F6F0] hover:bg-[#EAECE3] border border-[#E7E9E1] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <span>เปิดคู่มือ SOP</span>
            </button>
          </div>
        </div>

        {/* Hairline 3-column insight strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#E7E9E1]">
          <div className="p-5 space-y-1.5">
            <div className="text-xs font-medium text-[#737373]">หมวดหมู่ที่พบบ่อยที่สุด</div>
            <div className="text-[15px] font-semibold text-[#262626]">
              {insights.topCategory
                ? `${insights.topCategory.category} (${insights.topCategory.count} รายการ)`
                : 'ยังไม่มีข้อมูลเพียงพอ'}
            </div>
            <div className="text-[13px] text-[#5C6258]">
              อัตราตรวจสอบผล AI โดยผู้ดูแล {insights.summary.aiReviewedRate}%
            </div>
          </div>

          <div className="p-5 space-y-1.5">
            <div className="text-xs font-medium text-[#737373]">แผนกที่ส่งคำร้องสูงสุด</div>
            <div className="text-[15px] font-semibold text-[#262626] truncate">
              {insights.topDepartmentByVolume
                ? `${insights.topDepartmentByVolume.department.replace(/\s*\(.*?\)\s*/g, '')} (${insights.topDepartmentByVolume.count} รายการ)`
                : 'ยังไม่มีข้อมูลเพียงพอ'}
            </div>
            <div className="text-[13px] text-[#5C6258]">
              อัตราปิดงานทัน SLA {slaSummary.slaComplianceRate}%
            </div>
          </div>

          <div className="p-5 space-y-1.5 bg-[#EDF5DE]/55">
            <div className="text-xs font-semibold text-[#426B00] flex items-center gap-1.5">
              <Lightbulb className="w-3.5 h-3.5 shrink-0" />
              <span>ข้อแนะนำเพื่อปรับปรุงกระบวนการ</span>
            </div>
            <p className="text-[13px] text-[#262626] leading-relaxed">
              {insights.operationalRecommendations[0] ??
                'ระบบพร้อมติดตามปริมาณคำร้องและแจ้งเตือนปัญหาซ้ำซ้อนโดยอัตโนมัติ'}
            </p>
          </div>
        </div>

        {insights.recurringIssues.length > 0 && (
          <div className="border-t border-[#E7E9E1] px-5 sm:px-6 py-4 grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 bg-[#F5F6F0]">
            {insights.recurringIssues.slice(0, 2).map((cluster) => (
              <div key={cluster.id} className="space-y-1 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#262626]">{cluster.label}</span>
                  <span className="font-mono tabular-nums text-xs font-semibold text-[#426B00] shrink-0">
                    {cluster.count} เรื่องซ้ำ
                  </span>
                </div>
                <p className="text-[#5C6258] leading-relaxed">{cluster.recommendation}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4 Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Request Volume Trend */}
        <section className="bg-white border border-[#E7E9E1] rounded-2xl p-5 sm:p-6 space-y-4 shadow-[0_1px_3px_rgba(38,38,38,0.04)]">
          <div>
            <h2 className="text-base font-semibold text-[#262626]">
              แนวโน้มปริมาณคำร้อง (Request Volume Trend)
            </h2>
            <p className="text-[13px] text-[#737373] mt-0.5">
              เปรียบเทียบคำร้องเข้าใหม่กับงานที่ปิดสำเร็จรายเดือน
            </p>
          </div>
          <div className="h-72 w-full">
            {insights.monthlyTrends.length === 0 ? (
              <div className="h-full flex items-center justify-center text-[13px] text-[#737373] bg-[#F5F6F0] rounded-xl">
                ยังไม่มีข้อมูลแนวโน้มรายเดือน
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={insights.monthlyTrends} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="reqVolumeFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#76B900" stopOpacity={0.26} />
                      <stop offset="95%" stopColor="#76B900" stopOpacity={0.01} />
                    </linearGradient>
                    <linearGradient id="reqTotalFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#503D3D" stopOpacity={0.14} />
                      <stop offset="95%" stopColor="#503D3D" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E9E1" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#737373' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#737373' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend verticalAlign="top" iconSize={8} wrapperStyle={{ fontSize: '12px', paddingBottom: '10px' }} />
                  <Area
                    type="monotone"
                    dataKey="requests"
                    name="คำร้องใหม่"
                    stroke="#503D3D"
                    fill="url(#reqTotalFill)"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="completed"
                    name="ดำเนินการสำเร็จ"
                    stroke="#76B900"
                    fill="url(#reqVolumeFill)"
                    strokeWidth={2.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* 2. Request Categories */}
        <section className="bg-white border border-[#E7E9E1] rounded-2xl p-5 sm:p-6 space-y-4 shadow-[0_1px_3px_rgba(38,38,38,0.04)]">
          <div>
            <h2 className="text-base font-semibold text-[#262626]">
              สัดส่วนประเภทคำร้อง (Request Categories)
            </h2>
            <p className="text-[13px] text-[#737373] mt-0.5">
              การกระจายตัวของคำร้องแยกตามหมวดหมู่งาน
            </p>
          </div>
          <div className="h-72 w-full">
            {insights.categoryBreakdown.length === 0 ? (
              <div className="h-full flex items-center justify-center text-[13px] text-[#737373] bg-[#F5F6F0] rounded-xl">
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
        <section className="bg-white border border-[#E7E9E1] rounded-2xl p-5 sm:p-6 space-y-4 shadow-[0_1px_3px_rgba(38,38,38,0.04)]">
          <div>
            <h2 className="text-base font-semibold text-[#262626]">
              ภาระงานตามแผนก (Department Workload)
            </h2>
            <p className="text-[13px] text-[#737373] mt-0.5">
              เปรียบเทียบคำร้องค้างดำเนินการกับที่ปิดงานแล้ว
            </p>
          </div>
          <div className="h-72 w-full">
            {insights.departmentWorkload.length === 0 ? (
              <div className="h-full flex items-center justify-center text-[13px] text-[#737373] bg-[#F5F6F0] rounded-xl">
                ยังไม่มีข้อมูลภาระงานแผนก
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={insights.departmentWorkload}
                  margin={{ top: 10, right: 10, left: -12, bottom: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E9E1" vertical={false} />
                  <XAxis
                    dataKey="shortName"
                    interval={0}
                    angle={-20}
                    textAnchor="end"
                    height={56}
                    tick={{ fontSize: 11, fill: '#737373' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#737373' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend verticalAlign="top" iconSize={8} wrapperStyle={{ fontSize: '12px', paddingBottom: '8px' }} />
                  <Bar dataKey="active" name="รอดำเนินการ/กำลังทำ" fill="#E6A23C" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="completed" name="ดำเนินการสำเร็จ" fill="#76B900" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* 4. Resolution Performance */}
        <section className="bg-white border border-[#E7E9E1] rounded-2xl p-5 sm:p-6 space-y-4 shadow-[0_1px_3px_rgba(38,38,38,0.04)]">
          <div>
            <h2 className="text-base font-semibold text-[#262626]">
              ประสิทธิภาพการปิดงานและ SLA (Resolution Performance)
            </h2>
            <p className="text-[13px] text-[#737373] mt-0.5">
              เวลาปิดงานเฉลี่ย {insights.summary.avgResolutionHours} ชม. · ปิดงานทัน SLA {slaSummary.slaComplianceRate}%
            </p>
          </div>
          <div className="h-72 w-full">
            {!hasSlaChartActivity ? (
              <div className="h-full flex items-center justify-center text-[13px] text-[#737373] bg-[#F5F6F0] rounded-xl">
                ยังไม่มีข้อมูลผลการดำเนินงาน SLA
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={slaChartData}
                  margin={{ top: 12, right: 12, left: -12, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E9E1" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#737373' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#737373' }} axisLine={false} tickLine={false} />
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
      <section className="bg-white border border-[#E7E9E1] rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(38,38,38,0.04)]">
        <div className="p-5 sm:p-6 border-b border-[#E7E9E1] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#262626]">
              คำร้องล่าสุด (Recent Requests)
            </h2>
            <p className="text-[13px] text-[#737373] mt-0.5">
              คลิกที่รายการเพื่อเปิดดูรายละเอียด ผลวิเคราะห์ AI และดำเนินการต่อ
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateRequests}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[13px] font-semibold text-[#426B00] bg-[#EDF5DE] hover:bg-[#E1EEC8] border border-[#CFE4A8] rounded-xl transition-colors whitespace-nowrap self-start sm:self-auto shrink-0"
          >
            <span>ดูคำร้องทั้งหมด</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentRequests.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-[#262626]">ยังไม่มีรายการคำร้องในระบบ</p>
            <p className="text-[13px] text-[#737373]">
              เมื่อพนักงานส่งคำร้องใหม่ รายการล่าสุดและสถานะ AI จะปรากฏที่นี่ทันที
            </p>
            {(userRole === 'EMPLOYEE' || userRole === 'ADMIN') && onNavigateCreate && (
              <button
                type="button"
                onClick={onNavigateCreate}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold text-white bg-[#426B00] hover:bg-[#355600] rounded-xl transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>สร้างคำร้องแรกของคุณ</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-[#E7E9E1]">
              {recentRequests.map((req) => {
                const { Icon, className } = getStatusVisual(req.status);
                const sla = evaluateRequestSla(req);
                return (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => onSelectRequest(req)}
                    className="w-full text-left p-4 space-y-2 hover:bg-[#F5F6F0] transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono tabular-nums font-semibold text-[#503D3D]">
                        {req.id}
                      </span>
                      <span className={`inline-flex items-center gap-1 font-semibold ${className}`}>
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{req.status}</span>
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-[#262626] leading-snug">
                      {req.title}
                    </div>
                    <div className="text-xs text-[#737373]">
                      {req.employeeName} · {req.employeeDepartment.replace(/\s*\(.*?\)\s*/g, '')} ·{' '}
                      {CATEGORY_SHORT_TH[req.category]}
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1">
                      <span className={sla.isBreached ? 'text-[#DC5555] font-semibold' : 'text-[#737373]'}>
                        {PRIORITY_LABELS_TH[req.priority]} · {sla.status}
                      </span>
                      <span className="font-mono tabular-nums text-[#737373]">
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
                  <tr className="border-b border-[#E7E9E1] bg-[#F5F6F0] text-xs font-semibold text-[#5C6258]">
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
                <tbody className="divide-y divide-[#E7E9E1] text-[13px]">
                  {recentRequests.map((req) => {
                    const { Icon, className } = getStatusVisual(req.status);
                    const sla = evaluateRequestSla(req);
                    return (
                      <tr
                        key={req.id}
                        onClick={() => onSelectRequest(req)}
                        className="cursor-pointer hover:bg-[#F5F6F0] transition-colors"
                      >
                        <td className="py-4 px-4 font-mono tabular-nums text-xs font-semibold text-[#503D3D] whitespace-nowrap">
                          {req.id}
                        </td>
                        <td className="py-4 px-4 max-w-xs">
                          <div className="font-semibold text-[#262626] truncate text-sm">{req.title}</div>
                          <div className="text-xs text-[#737373] mt-0.5">
                            {CATEGORY_SHORT_TH[req.category]} · {req.aiReviewedByAdmin ? 'ยืนยันผล AI แล้ว' : 'รอตรวจสอบ'}
                          </div>
                        </td>
                        <td className="py-4 px-4 text-[#262626] whitespace-nowrap">
                          {req.employeeName}
                        </td>
                        <td className="py-4 px-4 text-[#5C6258] whitespace-nowrap">
                          {req.employeeDepartment.replace(/\s*\(.*?\)\s*/g, '')}
                        </td>
                        <td className="py-4 px-4 whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              req.priority === 'High'
                                ? 'text-[#DC5555]'
                                : req.priority === 'Medium'
                                  ? 'text-[#9A630E]'
                                  : 'text-[#737373]'
                            }`}
                          >
                            {PRIORITY_LABELS_TH[req.priority]}
                          </span>
                          {sla.isBreached && (
                            <span className="block text-xs font-mono text-[#DC5555]">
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
                            onClick={() => onSelectRequest(req)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#262626] bg-white border border-[#E7E9E1] hover:bg-[#EDF5DE] hover:border-[#CFE4A8] hover:text-[#426B00] rounded-lg transition-colors whitespace-nowrap shrink-0"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#426B00]" />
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
