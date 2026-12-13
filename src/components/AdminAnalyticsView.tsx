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
import { Download, Lightbulb } from 'lucide-react';
import { downloadRequestsCsv } from '../lib/csv';
import { computeSlaSummary } from '../lib/sla';
import type { OperationalInsights } from '../lib/aiEngine';
import type { EmployeeRequest } from '../types/request';

interface AdminAnalyticsViewProps {
  insights: OperationalInsights | null;
  requests: EmployeeRequest[];
}

const CHART_COLORS = ['#75B900', '#4B7A00', '#503B3B', '#A3A899', '#D97706', '#0F766E', '#64748B'];

export const AdminAnalyticsView: React.FC<AdminAnalyticsViewProps> = ({
  insights,
  requests,
}) => {
  if (!insights) {
    return (
      <div className="bg-white border border-[#E5E6DE] rounded-xl p-8 text-center text-xs text-[#503B3B]">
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

  const hasDemoOnly = requests.every((r) => r.aiAnalysis.source === 'demo');
  const slaSummary = computeSlaSummary(requests);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#2A2222]">แดชบอร์ดวิเคราะห์และรายงานเชิงลึก (AI Insights)</h2>
          <p className="text-xs text-[#503B3B] mt-0.5">
            สรุปภาพรวมคำขอ ภาระงานรายแผนก ปัญหาที่เกิดซ้ำ และข้อเสนอแนะเชิงกระบวนการ{' '}
            <span className="font-semibold text-[#4B7A00]">
              ({hasDemoOnly ? 'ข้อมูลวิเคราะห์จาก Demo Data & Rule-Based Insights' : 'รวมผลวิเคราะห์ Live AI'})
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => downloadRequestsCsv(requests)}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#2A2222] hover:bg-black rounded-lg whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>ส่งออกรายงาน CSV</span>
        </button>
      </div>

      {/* 5 Summary KPI Cards + Average Resolution + AI Rate */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-[#E5E6DE] rounded-xl p-4">
          <div className="text-xs text-[#503B3B]">คำขอทั้งหมด</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#2A2222] mt-1">
            {insights.summary.total}
          </div>
        </div>
        <div className="bg-white border border-[#E5E6DE] rounded-xl p-4">
          <div className="text-xs text-[#503B3B]">รอดำเนินการ / รอมอบหมาย</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
            {insights.summary.pending}
          </div>
        </div>
        <div className="bg-white border border-[#E5E6DE] rounded-xl p-4">
          <div className="text-xs text-[#503B3B]">กำลังดำเนินการ</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#4B7A00] mt-1">
            {insights.summary.inProgress}
          </div>
        </div>
        <div className="bg-white border border-[#E5E6DE] rounded-xl p-4">
          <div className="text-xs text-[#503B3B]">เสร็จสิ้นแล้ว</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {insights.summary.completed}
          </div>
        </div>
        <div className="bg-white border border-[#E5E6DE] rounded-xl p-4">
          <div className="text-xs text-[#503B3B]">เร่งด่วนสูงที่ยังไม่ปิด</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-red-700 mt-1">
            {insights.summary.highPriority}
          </div>
        </div>
      </div>

      {/* Key Operational Highlights & SLA */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-[#E5E6DE] rounded-xl p-4">
          <div className="text-xs text-[#503B3B]">หมวดหมู่ที่แจ้งบ่อยที่สุด</div>
          <div className="text-sm font-bold text-[#2A2222] mt-1">
            {insights.topCategory
              ? `${insights.topCategory.category} (${insights.topCategory.count} รายการ)`
              : '—'}
          </div>
        </div>
        <div className="bg-white border border-[#E5E6DE] rounded-xl p-4">
          <div className="text-xs text-[#503B3B]">แผนกที่ยื่นคำขอสูงสุด</div>
          <div className="text-sm font-bold text-[#2A2222] mt-1 truncate">
            {insights.topDepartmentByVolume
              ? `${insights.topDepartmentByVolume.department.replace(/\s*\(.*?\)\s*/g, '')} (${insights.topDepartmentByVolume.count})`
              : '—'}
          </div>
        </div>
        <div className="bg-white border border-[#E5E6DE] rounded-xl p-4">
          <div className="text-xs text-[#503B3B]">เวลาเฉลี่ยในการปิดงาน</div>
          <div className="text-sm font-bold font-mono tabular-nums text-[#2A2222] mt-1">
            {insights.summary.avgResolutionHours} ชั่วโมง
          </div>
        </div>
        <div className="bg-white border border-[#E5E6DE] rounded-xl p-4">
          <div className="text-xs text-[#503B3B]">อัตราการยืนยันผล AI โดยผู้ดูแล</div>
          <div className="text-sm font-bold font-mono tabular-nums text-[#4B7A00] mt-1">
            {insights.summary.aiReviewedRate}%
          </div>
        </div>
        <div className="bg-white border border-[#E5E6DE] rounded-xl p-4">
          <div className="text-xs text-[#503B3B]">ปิดงานทันตาม SLA</div>
          <div className="text-sm font-bold font-mono tabular-nums text-[#2A2222] mt-1">
            {slaSummary.slaComplianceRate}%{' '}
            <span className="text-[11px] font-normal text-red-700">
              (ค้างเกิน {slaSummary.breachedCount})
            </span>
          </div>
        </div>
      </div>

      {/* Charts Grid: Category Pie + Department Workload + Monthly Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-[#E5E6DE] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#2A2222]">สัดส่วนหมวดหมู่คำขอ</h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={insights.categoryBreakdown}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="44%"
                  innerRadius={42}
                  outerRadius={72}
                  paddingAngle={2}
                >
                  {insights.categoryBreakdown.map((entry, idx) => (
                    <Cell key={entry.category} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend
                  verticalAlign="bottom"
                  iconSize={8}
                  wrapperStyle={{ fontSize: '11px', lineHeight: '16px' }}
                  formatter={(value: string) => {
                    const match = insights.categoryBreakdown.find((c) => c.name === value);
                    return match ? `${value} (${match.count})` : value;
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#E5E6DE] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#2A2222]">ภาระงานตามหน่วยงานรับผิดชอบ</h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={insights.departmentWorkload} margin={{ bottom: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E6DE" />
                <XAxis
                  dataKey="shortName"
                  interval={0}
                  angle={-20}
                  textAnchor="end"
                  height={48}
                  tick={{ fontSize: 10, fill: '#503B3B' }}
                />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#503B3B' }} />
                <Tooltip />
                <Legend verticalAlign="top" iconSize={8} wrapperStyle={{ fontSize: '11px', paddingBottom: '6px' }} />
                <Bar dataKey="active" name="กำลังค้าง/ดำเนินการ" fill="#D97706" radius={[4, 4, 0, 0]} />
                <Bar dataKey="completed" name="เสร็จสิ้นแล้ว" fill="#75B900" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#E5E6DE] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#2A2222]">แนวโน้มคำขอรายเดือน</h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={insights.monthlyTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E6DE" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#503B3B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#503B3B' }} />
                <Tooltip />
                <Legend verticalAlign="top" iconSize={8} wrapperStyle={{ fontSize: '11px', paddingBottom: '6px' }} />
                <Line
                  type="monotone"
                  dataKey="requests"
                  name="คำขอใหม่"
                  stroke="#2A2222"
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="completed"
                  name="ปิดงานแล้ว"
                  stroke="#4B7A00"
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recurring Issues + Operational Recommendations + Recent Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E5E6DE] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#2A2222] flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-[#4B7A00]" />
              <span>ปัญหาที่เกิดซ้ำและข้อเสนอแนะเชิงกระบวนการ</span>
            </h3>
            <span className="text-[11px] font-mono text-[#503B3B]">Demo Insights</span>
          </div>

          {insights.operationalRecommendations.length > 0 && (
            <ul className="space-y-2 text-xs text-[#2A2222] bg-[#F8F9F4] border border-[#E5E6DE] rounded-lg p-3.5 list-disc pl-6">
              {insights.operationalRecommendations.map((rec) => (
                <li key={rec}>{rec}</li>
              ))}
            </ul>
          )}

          {insights.recurringIssues.length === 0 ? (
            <p className="text-xs text-[#503B3B]">ยังไม่มีกลุ่มปัญหาซ้ำที่ถึงเกณฑ์เฝ้าระวัง</p>
          ) : (
            <div className="divide-y divide-[#E5E6DE]">
              {insights.recurringIssues.map((cluster) => (
                <div key={cluster.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#2A2222]">
                    <span>{cluster.label}</span>
                    <span className="font-mono tabular-nums text-[#4B7A00]">
                      {cluster.count} รายการ
                    </span>
                  </div>
                  <p className="text-xs text-[#503B3B]">{cluster.recommendation}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E5E6DE] rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#2A2222]">ความเคลื่อนไหวล่าสุดในระบบ</h3>
          <div className="divide-y divide-[#E5E6DE]">
            {recentActivities.map((act) => (
              <div key={act.id} className="py-2.5 first:pt-0 last:pb-0 text-xs space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-[#4B7A00]">{act.requestId}</span>
                  <span className="font-mono tabular-nums text-[11px] text-[#503B3B]">
                    {new Date(act.timestamp).toLocaleString('th-TH', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </span>
                </div>
                <div className="font-medium text-[#2A2222]">{act.action}</div>
                <div className="text-[11px] text-[#503B3B] truncate">
                  {act.actor} · {act.requestTitle}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
