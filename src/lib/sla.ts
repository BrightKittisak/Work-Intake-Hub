import type { EmployeeRequest, PriorityLevel } from '../types/request';

export const SLA_HOURS_BY_PRIORITY: Record<PriorityLevel, number> = {
  High: 4,
  Medium: 24,
  Low: 72,
};

export type SlaStatus =
  | 'ปกติ'
  | 'ใกล้เกิน SLA'
  | 'เกิน SLA'
  | 'ปิดงานทัน SLA'
  | 'ปิดงานเกิน SLA'
  | 'ยกเลิก';

export interface SlaEvaluation {
  targetHours: number;
  deadlineAt: string;
  status: SlaStatus;
  isBreached: boolean;
  isAtRisk: boolean;
  elapsedHours: number;
  remainingHours: number;
  label: string;
}

export interface SlaSummary {
  activeCount: number;
  onTrackCount: number;
  atRiskCount: number;
  breachedCount: number;
  closedCount: number;
  closedOnTimeCount: number;
  slaComplianceRate: number;
}

function formatDurationThai(absHours: number): string {
  if (absHours < 1) {
    const mins = Math.max(1, Math.round(absHours * 60));
    return `${mins} นาที`;
  }
  if (absHours < 48) {
    return `${absHours.toFixed(1)} ชม.`;
  }
  const days = Math.floor(absHours / 24);
  const remHours = Math.round(absHours % 24);
  return remHours > 0 ? `${days} วัน ${remHours} ชม.` : `${days} วัน`;
}

export function evaluateRequestSla(
  req: Pick<EmployeeRequest, 'priority' | 'status' | 'createdAt' | 'resolvedAt' | 'updatedAt'>,
  nowMs = Date.now(),
): SlaEvaluation {
  const targetHours = SLA_HOURS_BY_PRIORITY[req.priority] ?? 24;
  const createdMs = new Date(req.createdAt).getTime();
  const safeCreatedMs = Number.isFinite(createdMs) ? createdMs : nowMs;
  const deadlineMs = safeCreatedMs + targetHours * 3600 * 1000;
  const deadlineAt = new Date(deadlineMs).toISOString();

  if (req.status === 'ยกเลิก') {
    return {
      targetHours,
      deadlineAt,
      status: 'ยกเลิก',
      isBreached: false,
      isAtRisk: false,
      elapsedHours: 0,
      remainingHours: 0,
      label: 'ยกเลิกคำขอ',
    };
  }

  if (req.status === 'เสร็จสิ้น') {
    const resolvedMs = new Date(req.resolvedAt ?? req.updatedAt).getTime();
    const safeResolvedMs = Number.isFinite(resolvedMs) ? resolvedMs : nowMs;
    const elapsedHours = Math.max(0, (safeResolvedMs - safeCreatedMs) / (3600 * 1000));
    const remainingHours = (deadlineMs - safeResolvedMs) / (3600 * 1000);
    const onTime = safeResolvedMs <= deadlineMs;
    return {
      targetHours,
      deadlineAt,
      status: onTime ? 'ปิดงานทัน SLA' : 'ปิดงานเกิน SLA',
      isBreached: !onTime,
      isAtRisk: false,
      elapsedHours: Number(elapsedHours.toFixed(1)),
      remainingHours: Number(remainingHours.toFixed(1)),
      label: onTime
        ? `ปิดงานใน ${formatDurationThai(elapsedHours)} (SLA ${targetHours} ชม.)`
        : `ปิดงานช้ากว่ากำหนด ${formatDurationThai(Math.abs(remainingHours))}`,
    };
  }

  const elapsedHours = Math.max(0, (nowMs - safeCreatedMs) / (3600 * 1000));
  const remainingHours = (deadlineMs - nowMs) / (3600 * 1000);

  if (remainingHours < 0) {
    return {
      targetHours,
      deadlineAt,
      status: 'เกิน SLA',
      isBreached: true,
      isAtRisk: false,
      elapsedHours: Number(elapsedHours.toFixed(1)),
      remainingHours: Number(remainingHours.toFixed(1)),
      label: `เกินกำหนด ${formatDurationThai(Math.abs(remainingHours))}`,
    };
  }

  // At risk when <= 25% of SLA window remains
  const riskThresholdHours = targetHours * 0.25;
  const isAtRisk = remainingHours <= riskThresholdHours;

  return {
    targetHours,
    deadlineAt,
    status: isAtRisk ? 'ใกล้เกิน SLA' : 'ปกติ',
    isBreached: false,
    isAtRisk,
    elapsedHours: Number(elapsedHours.toFixed(1)),
    remainingHours: Number(remainingHours.toFixed(1)),
    label: `เหลือเวลา ${formatDurationThai(remainingHours)} (SLA ${targetHours} ชม.)`,
  };
}

export function computeSlaSummary(
  requests: EmployeeRequest[],
  nowMs = Date.now(),
): SlaSummary {
  let activeCount = 0;
  let onTrackCount = 0;
  let atRiskCount = 0;
  let breachedCount = 0;
  let closedCount = 0;
  let closedOnTimeCount = 0;

  for (const req of requests) {
    if (req.status === 'ยกเลิก') continue;
    const evalRes = evaluateRequestSla(req, nowMs);
    if (req.status === 'เสร็จสิ้น') {
      closedCount += 1;
      if (!evalRes.isBreached) closedOnTimeCount += 1;
    } else {
      activeCount += 1;
      if (evalRes.isBreached) {
        breachedCount += 1;
      } else if (evalRes.isAtRisk) {
        atRiskCount += 1;
      } else {
        onTrackCount += 1;
      }
    }
  }

  const slaComplianceRate =
    closedCount === 0 ? 100 : Math.round((closedOnTimeCount / closedCount) * 100);

  return {
    activeCount,
    onTrackCount,
    atRiskCount,
    breachedCount,
    closedCount,
    closedOnTimeCount,
    slaComplianceRate,
  };
}
