import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Lightbulb, Sparkles } from 'lucide-react';
import { downloadRequestsCsv } from '../lib/csv';
import { computeSlaSummary } from '../lib/sla';
import type { OperationalInsights } from '../lib/aiEngine';
import type { EmployeeRequest } from '../types/request';

interface AdminAnalyticsViewProps {
  insights: OperationalInsights | null;
  requests: EmployeeRequest[];
}

const CHART_COLORS = [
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

export const AdminAnalyticsView: React.FC<AdminAnalyticsViewProps> = ({
  insights,
  requests,
}) => {
  if (!insights) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-[13px] text-slate-500 shadow-xs">
        กำลังโหลดข้อมูลวิเคราะห์...
      </div>
    );
  }

  const recentActivities = requests
    .flatMap((r) =>
      r.activities.map((a) => ({
        ...a,
        requestId: r.id,
        requestTitle: r.title,
      })),
    )
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 6);

  const hasLiveAi = requests.some((r) => r.aiAnalysis.source === 'live');
  const slaSummary = computeSlaSummary(requests);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[13px] font-medium text-indigo-700 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>
              {requests.length === 0
                ? 'ยังไม่มีข้อมูลคำร้อง'
                : hasLiveAi
                  ? 'รวมผลวิเคราะห์ Live AI และ Rule-Based'
                  : 'ข้อมูลวิเคราะห์จาก Demo Data & Rule-Based Insights'}
            </span>
          </div>
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 leading-[1.25]">
            AI Insights & รายงานเชิงลึก
          </h1>
          <p className="text-[14px] text-slate-600">
            สรุปภาพรวมคำร้อง ภาระงานรายแผนก ปัญหาที่เกิดซ้ำ และข้อเสนอแนะเชิงกระบวนการ
          </p>
        </div>
        <button
          type="button"
          onClick={() => downloadRequestsCsv(requests)}
          className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-[13px] font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl whitespace-nowrap shrink-0 transition-colors shadow-xs"
        >
          <Download className="w-4 h-4" />
          <span>ส่งออกรายงาน CSV</span>
        </button>
      </div>

      {/* 5 Summary KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-4 sm:p-5 space-y-2.5">
          <div className="text-[13px] font-semibold text-slate-600">คำร้องทั้งหมด</div>
          <div className="text-[30px] font-semibold font-mono tabular-nums text-slate-900 leading-none">
            {insights.summary.total}
          </div>
          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-slate-800 rounded-full w-full" />
          </div>
          {insights.summary.cancelled > 0 && (
            <div className="text-xs text-slate-500">
              รวมยกเลิก {insights.summary.cancelled} รายการ
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-4 sm:p-5 space-y-2.5">
          <div className="text-[13px] font-semibold text-slate-600">รอดำเนินการ / รอมอบหมาย</div>
          <div className="text-[30px] font-semibold font-mono tabular-nums text-amber-700 leading-none">
            {insights.summary.pending}
          </div>
          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-amber-500 rounded-full"
              style={{
                width: `${Math.min(100, Math.round((insights.summary.pending / Math.max(1, insights.summary.total)) * 100))}%`,
              }}
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-4 sm:p-5 space-y-2.5">
          <div className="text-[13px] font-semibold text-slate-600">กำลังดำเนินการ</div>
          <div className="text-[30px] font-semibold font-mono tabular-nums text-indigo-600 leading-none">
            {insights.summary.inProgress}
          </div>
          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-indigo-600 rounded-full"
              style={{
                width: `${Math.min(100, Math.round((insights.summary.inProgress / Math.max(1, insights.summary.total)) * 100))}%`,
              }}
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-4 sm:p-5 space-y-2.5">
          <div className="text-[13px] font-semibold text-slate-600">ดำเนินการสำเร็จ</div>
          <div className="text-[30px] font-semibold font-mono tabular-nums text-emerald-600 leading-none">
            {insights.summary.completed}
          </div>
          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-600 rounded-full"
              style={{
                width: `${Math.min(100, Math.round((insights.summary.completed / Math.max(1, insights.summary.total)) * 100))}%`,
              }}
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-4 sm:p-5 space-y-2.5 col-span-2 md:col-span-1">
          <div className="text-[13px] font-semibold text-slate-600">เร่งด่วนสูงที่ยังไม่ปิด</div>
          <div className="text-[30px] font-semibold font-mono tabular-nums text-red-600 leading-none">
            {insights.summary.highPriority}
          </div>
          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-red-600 rounded-full"
              style={{
                width: `${Math.min(100, Math.round((insights.summary.highPriority / Math.max(1, insights.summary.total)) * 100))}%`,
              }}
            />
          </div>
        </div>
      </div>

      {/* Key Operational Highlights & SLA (Single Hairline Strip) */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500">หมวดหมู่ที่แจ้งบ่อยที่สุด</div>
          <div className="text-[14px] font-semibold text-slate-900 mt-1">
            {insights.topCategory
              ? `${insights.topCategory.category} (${insights.topCategory.count} รายการ)`
              : '—'}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500">แผนกที่ยื่นคำร้องสูงสุด</div>
          <div className="text-[14px] font-semibold text-slate-900 mt-1 truncate">
            {insights.topDepartmentByVolume
              ? `${insights.topDepartmentByVolume.department.replace(/\s*\(.*?\)\s*/g, '')} (${insights.topDepartmentByVolume.count})`
              : '—'}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500">เวลาเฉลี่ยในการปิดงาน</div>
          <div className="text-[14px] font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {insights.summary.avgResolutionHours} ชั่วโมง
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500">อัตราการยืนยันผล AI โดยผู้ดูแล</div>
          <div className="text-[14px] font-semibold font-mono tabular-nums text-indigo-700 mt-1">
            {insights.summary.aiReviewedRate}%
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500">ปิดงานทันตาม SLA</div>
          <div className="text-[14px] font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {slaSummary.slaComplianceRate}%{' '}
            <span className="text-xs font-normal text-red-600">
              (ค้างเกิน {slaSummary.breachedCount})
            </span>
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-3">
          <h3 className="text-[15px] font-semibold text-slate-900">สัดส่วนหมวดหมู่คำร้อง</h3>
          <div className="h-80 w-full">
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
                    cy="40%"
                    innerRadius={42}
                    outerRadius={68}
                    paddingAngle={2}
                  >
                    {insights.categoryBreakdown.map((entry, idx) => (
                      <Cell key={entry.category} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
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
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-3">
          <h3 className="text-[15px] font-semibold text-slate-900">ภาระงานตามหน่วยงานรับผิดชอบ</h3>
          <div className="h-80 w-full">
            {insights.departmentWorkload.length === 0 ? (
              <div className="h-full flex items-center justify-center text-[13px] text-slate-500 bg-slate-50 rounded-xl">
                ยังไม่มีข้อมูลภาระงานหน่วยงาน
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={insights.departmentWorkload} margin={{ top: 8, right: 8, left: -12, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="shortName"
                    interval={0}
                    angle={-25}
                    textAnchor="end"
                    height={64}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend verticalAlign="top" iconSize={8} wrapperStyle={{ fontSize: '12px', paddingBottom: '6px' }} />
                  <Bar dataKey="active" name="กำลังค้าง/ดำเนินการ" fill="#D97706" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="completed" name="เสร็จสิ้นแล้ว" fill="#4F46E5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-3">
          <h3 className="text-[15px] font-semibold text-slate-900">แนวโน้มคำร้องรายเดือน</h3>
          <div className="h-80 w-full">
            {insights.monthlyTrends.length === 0 ? (
              <div className="h-full flex items-center justify-center text-[13px] text-slate-500 bg-slate-50 rounded-xl">
                ยังไม่มีข้อมูลแนวโน้มรายเดือน
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={insights.monthlyTrends} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="month"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend verticalAlign="top" iconSize={8} wrapperStyle={{ fontSize: '12px', paddingBottom: '6px' }} />
                  <Line
                    type="monotone"
                    dataKey="requests"
                    name="คำร้องใหม่"
                    stroke="#0F172A"
                    strokeWidth={2.25}
                  />
                  <Line
                    type="monotone"
                    dataKey="completed"
                    name="ปิดงานแล้ว"
                    stroke="#4F46E5"
                    strokeWidth={2.5}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Recurring Issues + Operational Recommendations + Recent Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3.5">
            <h3 className="text-[15px] font-semibold text-slate-900 flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>ปัญหาที่เกิดซ้ำและข้อเสนอแนะเชิงกระบวนการ</span>
            </h3>
            <span className="text-xs font-medium text-indigo-700">AI-generated insight</span>
          </div>

          {insights.operationalRecommendations.length > 0 && (
            <ul className="space-y-2 text-[13px] text-slate-800 list-disc pl-5 pb-3 border-b border-slate-200 leading-relaxed">
              {insights.operationalRecommendations.map((rec) => (
                <li key={rec}>{rec}</li>
              ))}
            </ul>
          )}

          {insights.recurringIssues.length === 0 ? (
            <p className="text-[13px] text-slate-500">ยังไม่มีกลุ่มปัญหาซ้ำที่ถึงเกณฑ์เฝ้าระวัง</p>
          ) : (
            <div className="divide-y divide-slate-200">
              {insights.recurringIssues.map((cluster) => (
                <div key={cluster.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[13px] font-semibold text-slate-900">
                    <span>{cluster.label}</span>
                    <span className="font-mono tabular-nums text-indigo-700 shrink-0">
                      {cluster.count} รายการ
                    </span>
                  </div>
                  <p className="text-[13px] text-slate-600 leading-relaxed">{cluster.recommendation}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-4">
          <div className="border-b border-slate-200 pb-3.5">
            <h3 className="text-[15px] font-semibold text-slate-900">ความเคลื่อนไหวล่าสุดในระบบ</h3>
          </div>
          {recentActivities.length === 0 ? (
            <p className="text-[13px] text-slate-500 py-4 text-center">ยังไม่มีความเคลื่อนไหวล่าสุด</p>
          ) : (
            <div className="divide-y divide-slate-200">
              {recentActivities.map((act) => (
                <div key={act.id} className="py-3 first:pt-0 last:pb-0 text-[13px] space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-indigo-700">{act.requestId}</span>
                    <span className="font-mono tabular-nums text-xs text-slate-500">
                      {new Date(act.timestamp).toLocaleString('th-TH', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </span>
                  </div>
                  <div className="font-medium text-slate-900">{act.action}</div>
                  <div className="text-xs text-slate-500 truncate">
                    {act.actor} · {act.requestTitle}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
