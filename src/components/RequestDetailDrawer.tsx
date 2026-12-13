import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Clock,
  Download,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { evaluateRequestSla } from '../lib/sla';
import { getWorkflowProgress } from '../lib/workflow';
import {
  CATEGORY_LABELS_TH,
  PRIORITY_LABELS_TH,
  REQUEST_STATUSES,
  type AuthUser,
  type DepartmentDefinition,
  type EmployeeRequest,
  type PriorityLevel,
  type RequestCategory,
  type RequestStatus,
} from '../types/request';

interface RequestDetailDrawerProps {
  request: EmployeeRequest;
  currentUser: AuthUser;
  departments: DepartmentDefinition[];
  staffDirectory: Array<{ id: string; displayName: string; department: string }>;
  onClose: () => void;
  onUpdated: (updated: EmployeeRequest) => void;
  onDeleted: (deletedId: string) => void;
}

export const RequestDetailDrawer: React.FC<RequestDetailDrawerProps> = ({
  request,
  currentUser,
  departments,
  staffDirectory,
  onClose,
  onUpdated,
  onDeleted,
}) => {
  const [commentText, setCommentText] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Employee edit state
  const [editTitle, setEditTitle] = useState(request.title);
  const [editDescription, setEditDescription] = useState(request.description);

  // Staff status update state
  const [staffStatus, setStaffStatus] = useState<'กำลังดำเนินการ' | 'รอข้อมูลเพิ่มเติม' | 'เสร็จสิ้น'>(
    request.status === 'เสร็จสิ้น' || request.status === 'รอข้อมูลเพิ่มเติม'
      ? request.status
      : 'กำลังดำเนินการ',
  );
  const [staffNote, setStaffNote] = useState('');

  // Admin manage state
  const [adminCategory, setAdminCategory] = useState<RequestCategory>(request.category);
  const [adminPriority, setAdminPriority] = useState<PriorityLevel>(request.priority);
  const [adminStatus, setAdminStatus] = useState<RequestStatus>(request.status);
  const [adminDept, setAdminDept] = useState(
    request.assignedDepartment || request.aiAnalysis.suggestedDepartment,
  );
  const [adminStaffId, setAdminStaffId] = useState(request.assignedStaffId || '');
  const [adminNote, setAdminNote] = useState('');
  const [downloadingAttachment, setDownloadingAttachment] = useState(false);
  const [reanalyzing, setReanalyzing] = useState(false);

  useEffect(() => {
    setCommentText('');
    setStaffNote('');
    setAdminNote('');
    setConfirmingDelete(false);
    setError(null);
    setNotice(null);
  }, [request.id]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    setEditTitle(request.title);
    setEditDescription(request.description);
    setStaffStatus(
      request.status === 'เสร็จสิ้น' || request.status === 'รอข้อมูลเพิ่มเติม'
        ? request.status
        : 'กำลังดำเนินการ',
    );
    setAdminCategory(request.category);
    setAdminPriority(request.priority);
    setAdminStatus(request.status);
    setAdminDept(request.assignedDepartment || request.aiAnalysis.suggestedDepartment);
    setAdminStaffId(request.assignedStaffId || '');
  }, [
    request.id,
    request.updatedAt,
    request.title,
    request.description,
    request.status,
    request.category,
    request.priority,
    request.assignedDepartment,
    request.assignedStaffId,
    request.aiAnalysis.suggestedDepartment,
  ]);

  const workflow = getWorkflowProgress(request);
  const completedStepsCount = workflow.filter((s) => s.status === 'completed').length;
  const progressPercent = Math.round((completedStepsCount / workflow.length) * 100);
  const sla = evaluateRequestSla(request);

  const canEmployeeEdit =
    currentUser.role === 'EMPLOYEE' &&
    currentUser.id === request.employeeId &&
    (request.status === 'รอตรวจสอบ' || request.status === 'รอข้อมูลเพิ่มเติม');
  const canDelete =
    currentUser.role === 'ADMIN' ||
    (currentUser.role === 'EMPLOYEE' &&
      currentUser.id === request.employeeId &&
      request.status === 'รอตรวจสอบ');

  const aiProcessingSteps = [
    { label: 'รับข้อมูล', done: true },
    { label: 'วิเคราะห์', done: true },
    { label: 'สรุปผล', done: true },
    { label: 'พร้อมแนะนำ', done: true },
    {
      label: request.aiReviewedByAdmin ? 'ผู้ดูแลยืนยันแล้ว' : 'รอผู้ดูแลยืนยัน',
      done: request.aiReviewedByAdmin,
    },
  ];

  const handleEmployeeSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const res = await api.updateRequestByEmployee(request.id, {
        title: editTitle,
        description: editDescription,
      });
      onUpdated(res.request);
      setNotice('บันทึกการแก้ไขรายละเอียดคำร้องเรียบร้อยแล้ว');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถแก้ไขคำร้องได้');
    } finally {
      setSaving(false);
    }
  };

  const handleStaffSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const res = await api.updateRequestByStaff(request.id, {
        status: staffStatus,
        note: staffNote || undefined,
      });
      onUpdated(res.request);
      setStaffNote('');
      setNotice('อัปเดตสถานะงานเรียบร้อยแล้ว');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถอัปเดตสถานะได้');
    } finally {
      setSaving(false);
    }
  };

  const handleAdminSave = async (confirmAi: boolean) => {
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const nextStatus =
        confirmAi && adminStatus === 'รอตรวจสอบ'
          ? adminStaffId
            ? 'กำลังดำเนินการ'
            : 'รอมอบหมาย'
          : adminStatus;
      const res = await api.manageRequestByAdmin(request.id, {
        category: adminCategory,
        priority: adminPriority,
        status: nextStatus,
        assignedDepartment: adminDept,
        assignedStaffId: adminStaffId,
        confirmAiSuggestion: confirmAi,
        note: adminNote || undefined,
      });
      setAdminStatus(res.request.status);
      onUpdated(res.request);
      setAdminNote('');
      setNotice(
        confirmAi
          ? 'ยืนยันผลคัดกรองและบันทึกการมอบหมายงานเรียบร้อยแล้ว'
          : 'บันทึกการจัดการคำร้องเรียบร้อยแล้ว',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกการจัดการได้');
    } finally {
      setSaving(false);
    }
  };

  const handleReanalyze = async () => {
    setError(null);
    setNotice(null);
    setReanalyzing(true);
    try {
      const res = await api.reanalyzeRequest(request.id);
      onUpdated(res.request);
      if (res.providerWarning) {
        setError(res.providerWarning);
      } else {
        setNotice(
          res.request.aiAnalysis.source === 'live'
            ? 'วิเคราะห์คำขอใหม่ด้วย Gemini AI เรียบร้อยแล้ว (รอผู้ดูแลยืนยัน)'
            : 'วิเคราะห์คำขอซ้ำเรียบร้อยแล้ว (รอผู้ดูแลยืนยัน)',
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถวิเคราะห์คำขอซ้ำได้');
    } finally {
      setReanalyzing(false);
    }
  };

  const handleDownloadAttachment = async () => {
    if (!request.attachment) return;
    setError(null);
    setDownloadingAttachment(true);
    try {
      const res = await fetch(`/api/requests/${encodeURIComponent(request.id)}/attachment`, {
        credentials: 'include',
      });
      if (!res.ok) {
        const contentType = res.headers.get('content-type') ?? '';
        const errBody = contentType.includes('application/json') ? await res.json() : null;
        throw new Error(errBody?.error ?? 'ไม่สามารถดาวน์โหลดไฟล์แนบได้');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = request.attachment.originalName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถดาวน์โหลดไฟล์แนบได้');
    } finally {
      setDownloadingAttachment(false);
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setError(null);
    setSaving(true);
    try {
      const res = await api.addComment(request.id, commentText);
      onUpdated(res.request);
      setCommentText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ส่งความคิดเห็นไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setError(null);
    setSaving(true);
    try {
      await api.deleteRequest(request.id);
      onDeleted(request.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถลบคำร้องได้');
      setConfirmingDelete(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-req-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-stretch sm:justify-end"
    >
      <motion.div
        initial={{ y: 36, opacity: 0.9 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 24, opacity: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="bg-slate-50 border-t sm:border-t-0 sm:border-l border-slate-200 rounded-t-2xl sm:rounded-none w-full sm:max-w-5xl max-h-[94vh] sm:max-h-full sm:h-full overflow-y-auto shadow-2xl"
      >
        {/* Sticky Top Header */}
        <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200 px-5 sm:px-6 pt-2.5 sm:pt-4 pb-4">
          <div className="sm:hidden w-10 h-1 bg-slate-200 rounded-full mx-auto mb-3" aria-hidden="true" />
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="text-[13px] font-mono tabular-nums text-slate-500 flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-800">{request.id}</span>
                <span aria-hidden="true">·</span>
                <span className="font-sans font-semibold text-indigo-700">{request.status}</span>
                <span aria-hidden="true">·</span>
                <span className="font-sans font-medium text-slate-900">
                  {PRIORITY_LABELS_TH[request.priority]}
                </span>
              </div>
              <h2 id="drawer-req-title" className="text-lg sm:text-xl font-semibold text-slate-900 leading-snug">
                {request.title}
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {canDelete && !confirmingDelete && (
                <button
                  type="button"
                  aria-label="ลบคำร้องนี้"
                  onClick={() => setConfirmingDelete(true)}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-[13px] font-semibold text-red-700 hover:bg-red-50 rounded-xl border border-red-200 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">ลบคำร้อง</span>
                </button>
              )}
              <button
                type="button"
                aria-label="ปิดรายละเอียดคำร้อง"
                onClick={onClose}
                className="min-w-[38px] min-h-[38px] flex items-center justify-center text-slate-500 hover:text-slate-900 rounded-xl hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Alerts */}
        <div className="p-5 sm:p-6 space-y-5">
          {confirmingDelete && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px]">
              <span className="font-semibold text-red-700">
                ยืนยันการลบคำร้อง {request.id}? การลบจะถูกบันทึกใน Audit Log และไม่สามารถกู้คืนได้
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmingDelete(false)}
                  className="min-h-[36px] px-3.5 py-1.5 font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleDelete}
                  className="min-h-[36px] px-3.5 py-1.5 font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors"
                >
                  ยืนยันลบคำร้อง
                </button>
              </div>
            </div>
          )}

          {error && (
            <div role="alert" className="bg-red-50 border border-red-200 text-red-700 text-[13px] px-4 py-3 rounded-xl">
              {error}
            </div>
          )}
          {notice && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-[13px] px-4 py-3 rounded-xl">
              {notice}
            </div>
          )}

          {/* 2-Column Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN: Request Content, Metadata, Attachments, Comments, Timeline */}
            <div className="lg:col-span-7 space-y-5">
              {/* Description & Requester Meta */}
              <section className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pb-3.5 border-b border-slate-200 text-[13px]">
                  <div>
                    <div className="text-xs text-slate-500">ผู้แจ้ง (Employee)</div>
                    <div className="font-semibold text-slate-900 mt-0.5">{request.employeeName}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">แผนกผู้แจ้ง</div>
                    <div className="font-medium text-slate-900 mt-0.5">
                      {request.employeeDepartment.replace(/\s*\(.*?\)\s*/g, '')}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">วันที่สร้างคำร้อง</div>
                    <div className="font-mono tabular-nums text-slate-900 mt-0.5">
                      {new Date(request.createdAt).toLocaleString('th-TH', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-[13px] font-semibold text-slate-600">รายละเอียดคำร้อง</h3>
                  <p className="text-[14px] text-slate-900 whitespace-pre-wrap leading-relaxed">
                    {request.description}
                  </p>
                </div>

                {request.attachment && (
                  <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-3.5 text-[13px]">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">
                        {request.attachment.originalName}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {request.attachment.mimeType} · {request.attachment.sizeLabel}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={downloadingAttachment}
                      onClick={handleDownloadAttachment}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-700 disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span>{downloadingAttachment ? 'กำลังดาวน์โหลด...' : 'ดาวน์โหลดไฟล์'}</span>
                    </button>
                  </div>
                )}
              </section>

              {/* Comments */}
              <section className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 space-y-3.5">
                <h3 className="text-[15px] font-semibold text-slate-900 flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-indigo-600" />
                  <span>บันทึกการสื่อสาร ({request.comments.length})</span>
                </h3>
                <div className="divide-y divide-slate-200">
                  {request.comments.length === 0 ? (
                    <p className="text-[13px] text-slate-500 py-1">ยังไม่มีข้อความสื่อสารในคำร้องนี้</p>
                  ) : (
                    request.comments.map((c) => (
                      <div key={c.id} className="py-3 first:pt-1 last:pb-1 text-[13px]">
                        <div className="flex items-center justify-between text-xs text-slate-500 mb-1 gap-2">
                          <span className="font-semibold text-slate-900">
                            {c.author} ({c.role})
                          </span>
                          <span className="font-mono tabular-nums shrink-0">
                            {new Date(c.createdAt).toLocaleString('th-TH', {
                              dateStyle: 'short',
                              timeStyle: 'short',
                            })}
                          </span>
                        </div>
                        <p className="text-[14px] text-slate-800 whitespace-pre-wrap leading-relaxed">
                          {c.content}
                        </p>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleCommentSubmit} className="flex gap-2 pt-1">
                  <label htmlFor="comment-input" className="sr-only">
                    เพิ่มความคิดเห็น
                  </label>
                  <input
                    id="comment-input"
                    type="text"
                    maxLength={600}
                    placeholder="พิมพ์ข้อความอัปเดตหรือสอบถามเพิ่มเติม..."
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    className="flex-1 min-h-[42px] px-3.5 py-2 text-[13px] bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors"
                  />
                  <button
                    type="submit"
                    disabled={saving || commentText.trim().length < 2}
                    className="min-h-[42px] px-4 py-2 text-[13px] font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-45 rounded-xl whitespace-nowrap shrink-0 transition-colors"
                  >
                    ส่งข้อความ
                  </button>
                </form>
              </section>

              {/* Activity Timeline */}
              <section className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 space-y-3.5">
                <h3 className="text-[15px] font-semibold text-slate-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-slate-600" />
                  <span>ประวัติการดำเนินงาน ({request.activities.length})</span>
                </h3>
                {request.activities.length === 0 ? (
                  <p className="text-[13px] text-slate-500">ยังไม่มีประวัติกิจกรรม</p>
                ) : (
                  <ol className="divide-y divide-slate-200 text-[13px]">
                    {request.activities.map((act) => (
                      <li
                        key={act.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 py-2.5 first:pt-1 last:pb-1"
                      >
                        <div>
                          <span className="font-semibold text-slate-900">{act.actor}</span>
                          <span className="mx-1.5 text-slate-400">·</span>
                          <span className="text-slate-800">{act.action}</span>
                          {act.detail && (
                            <div className="text-xs text-slate-500 mt-0.5">{act.detail}</div>
                          )}
                        </div>
                        <span className="font-mono tabular-nums text-xs text-slate-500 shrink-0">
                          {new Date(act.timestamp).toLocaleString('th-TH', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            </div>

            {/* RIGHT COLUMN: Current Status, AI Analysis Panel, Role Actions, Workflow */}
            <div className="lg:col-span-5 space-y-5">
              {/* Current Status & Assignment Overview */}
              <section className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 space-y-3 text-[13px]">
                <h3 className="text-[15px] font-semibold text-slate-900">สถานะและการมอบหมายปัจจุบัน</h3>
                <div className="grid grid-cols-2 border border-slate-200 rounded-xl overflow-hidden bg-slate-200 gap-px">
                  <div className="bg-white p-3.5">
                    <div className="text-xs text-slate-500">สถานะปัจจุบัน</div>
                    <div className="font-semibold text-indigo-700 mt-0.5">{request.status}</div>
                  </div>
                  <div className="bg-white p-3.5">
                    <div className="text-xs text-slate-500">ความเร่งด่วน & SLA</div>
                    <div
                      className={`font-semibold mt-0.5 ${
                        sla.isBreached
                          ? 'text-red-600'
                          : sla.isAtRisk
                            ? 'text-amber-700'
                            : 'text-slate-900'
                      }`}
                    >
                      {PRIORITY_LABELS_TH[request.priority]} · {sla.status}
                    </div>
                  </div>
                  <div className="bg-white p-3.5">
                    <div className="text-xs text-slate-500">เจ้าหน้าที่ผู้รับผิดชอบ</div>
                    <div className="font-semibold text-slate-900 mt-0.5">
                      {request.assignedStaff || 'ยังไม่ระบุเจ้าหน้าที่'}
                    </div>
                  </div>
                  <div className="bg-white p-3.5">
                    <div className="text-xs text-slate-500">หน่วยงานรับผิดชอบ</div>
                    <div className="font-semibold text-slate-900 mt-0.5">
                      {request.assignedDepartment
                        ? request.assignedDepartment.replace(/\s*\(.*?\)\s*/g, '')
                        : 'รอระบุหน่วยงาน'}
                    </div>
                  </div>
                </div>
                <div
                  className={`text-xs font-mono tabular-nums pt-0.5 ${
                    sla.isBreached
                      ? 'text-red-600 font-semibold'
                      : sla.isAtRisk
                        ? 'text-amber-700 font-semibold'
                        : 'text-indigo-700'
                  }`}
                >
                  {sla.label}
                </div>
              </section>

              {/* Dedicated AI Analysis Card with 5-State Indicator & Explicit Label */}
              <section className="bg-white border border-indigo-200 rounded-2xl shadow-xs p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3.5">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-[15px] font-semibold text-slate-900">
                      <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span>AI Analysis</span>
                    </div>
                    <div
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                        request.aiReviewedByAdmin ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {request.aiReviewedByAdmin ? (
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>
                        {request.aiReviewedByAdmin
                          ? 'AI-generated recommendation · ตรวจสอบโดยผู้ดูแลแล้ว'
                          : 'AI-generated recommendation – Requires human review'}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      {request.aiAnalysis.source === 'live' ? 'Live Gemini' : 'Demo AI'} ·{' '}
                      {Math.round(request.aiAnalysis.confidence * 100)}%
                    </span>
                    {currentUser.role === 'ADMIN' && (
                      <button
                        type="button"
                        disabled={saving || reanalyzing}
                        onClick={handleReanalyze}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg disabled:opacity-50 transition-colors"
                      >
                        <RefreshCw className={`w-3 h-3 ${reanalyzing ? 'animate-spin' : ''}`} />
                        <span>{reanalyzing ? 'กำลังวิเคราะห์...' : 'วิเคราะห์ซ้ำด้วย AI'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* 5-State AI Processing Indicator */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-left sm:text-center text-xs">
                  {aiProcessingSteps.map((step, idx) => (
                    <div
                      key={step.label}
                      className={`px-2 py-2 rounded-lg border font-medium leading-tight flex sm:block items-center gap-1.5 ${
                        step.done
                          ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                          : 'bg-amber-50 border-amber-200 text-amber-800'
                      }`}
                    >
                      <span className="font-mono tabular-nums text-[11px] shrink-0">0{idx + 1}</span>
                      <span className="sm:block sm:mt-0.5">{step.label}</span>
                    </div>
                  ))}
                </div>

                <div className="divide-y divide-slate-200 text-[13px]">
                  <div className="py-3 first:pt-0">
                    <div className="text-xs font-semibold text-slate-500">สรุปประเด็นปัญหา</div>
                    <p className="text-[14px] text-slate-900 mt-1 leading-relaxed">
                      {request.aiAnalysis.summary}
                    </p>
                  </div>

                  <div className="py-3 grid grid-cols-2 gap-4">
                    <div>
                      <div className="text-xs text-slate-500">ประเภทที่แนะนำ</div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {CATEGORY_LABELS_TH[request.aiAnalysis.category]}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">แผนกที่ควรรับผิดชอบ</div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {request.aiAnalysis.suggestedDepartment.replace(/\s*\(.*?\)\s*/g, '')}
                      </div>
                    </div>
                  </div>

                  <div className="py-3 last:pb-0 space-y-2 text-slate-600">
                    <div>
                      <strong className="text-slate-900">แนวทางดำเนินการที่แนะนำ:</strong>{' '}
                      {request.aiAnalysis.recommendedAction}
                    </div>
                    <div>
                      <strong className="text-slate-900">ร่างข้อความตอบกลับ:</strong> &ldquo;
                      {request.aiAnalysis.suggestedResponse}&rdquo;
                    </div>
                  </div>
                </div>

                {request.aiAnalysis.redactedFields && request.aiAnalysis.redactedFields.length > 0 && (
                  <div className="text-xs text-indigo-700 border-t border-slate-200 pt-3">
                    ตัดข้อมูลส่วนบุคคลก่อนส่ง AI แล้ว: {request.aiAnalysis.redactedFields.join(', ')}
                  </div>
                )}
                {request.aiAnalysis.injectionDetected && (
                  <div className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-lg">
                    ตรวจพบรูปแบบข้อความคล้าย Prompt Injection — ประมวลผลเป็นข้อความธรรมดาเท่านั้น
                  </div>
                )}
              </section>

              {/* Role-Specific Actions */}
              {canEmployeeEdit && (
                <form
                  onSubmit={handleEmployeeSave}
                  className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 space-y-3"
                >
                  <h3 className="text-[14px] font-semibold text-slate-900">
                    แก้ไขข้อมูลคำร้อง (สิทธิ์ EMPLOYEE)
                  </h3>
                  <div>
                    <label htmlFor="emp-edit-title" className="block text-xs font-medium text-slate-600 mb-1">
                      หัวข้อคำร้อง
                    </label>
                    <input
                      id="emp-edit-title"
                      type="text"
                      required
                      minLength={4}
                      maxLength={120}
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 text-[13px] bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="emp-edit-desc" className="block text-xs font-medium text-slate-600 mb-1">
                      รายละเอียดเพิ่มเติม
                    </label>
                    <textarea
                      id="emp-edit-desc"
                      required
                      minLength={10}
                      rows={3}
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      className="w-full px-3 py-2 text-[13px] bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    className="min-h-[42px] px-4 py-2 text-[13px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors"
                  >
                    {saving ? 'กำลังบันทึก...' : 'บันทึกการแก้ไข'}
                  </button>
                </form>
              )}

              {currentUser.role === 'STAFF' && (
                <form
                  onSubmit={handleStaffSave}
                  className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 space-y-3"
                >
                  <h3 className="text-[14px] font-semibold text-slate-900">
                    อัปเดตสถานะงานที่ได้รับมอบหมาย (สิทธิ์ STAFF)
                  </h3>
                  <div className="space-y-3">
                    <div>
                      <label htmlFor="staff-status" className="block text-xs font-medium text-slate-600 mb-1">
                        สถานะการดำเนินงาน
                      </label>
                      <select
                        id="staff-status"
                        value={staffStatus}
                        onChange={(e) =>
                          setStaffStatus(
                            e.target.value as 'กำลังดำเนินการ' | 'รอข้อมูลเพิ่มเติม' | 'เสร็จสิ้น',
                          )
                        }
                        className="w-full min-h-[42px] px-3 py-2 text-[13px] bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:border-indigo-500"
                      >
                        <option value="กำลังดำเนินการ">กำลังดำเนินการ</option>
                        <option value="รอข้อมูลเพิ่มเติม">รอข้อมูลเพิ่มเติม</option>
                        <option value="เสร็จสิ้น">เสร็จสิ้น</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="staff-note" className="block text-xs font-medium text-slate-600 mb-1">
                        บันทึกผลการดำเนินงาน (ไม่บังคับ)
                      </label>
                      <input
                        id="staff-note"
                        type="text"
                        value={staffNote}
                        onChange={(e) => setStaffNote(e.target.value)}
                        placeholder="เช่น เปลี่ยนอุปกรณ์แล้วเสร็จ"
                        className="w-full min-h-[42px] px-3 py-2 text-[13px] bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    className="min-h-[42px] px-4 py-2 text-[13px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors"
                  >
                    {saving ? 'กำลังบันทึก...' : 'อัปเดตสถานะงาน'}
                  </button>
                </form>
              )}

              {currentUser.role === 'ADMIN' && (
                <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 space-y-3.5">
                  <h3 className="text-[14px] font-semibold text-slate-900">
                    ยืนยันผลคัดกรองและมอบหมายงาน (สิทธิ์ ADMIN)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="adm-cat" className="block text-xs font-medium text-slate-600 mb-1">
                        หมวดหมู่
                      </label>
                      <select
                        id="adm-cat"
                        value={adminCategory}
                        onChange={(e) => setAdminCategory(e.target.value as RequestCategory)}
                        className="w-full min-h-[42px] px-3 py-2 text-[13px] bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:border-indigo-500"
                      >
                        {Object.entries(CATEGORY_LABELS_TH).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="adm-prio" className="block text-xs font-medium text-slate-600 mb-1">
                        ความเร่งด่วน
                      </label>
                      <select
                        id="adm-prio"
                        value={adminPriority}
                        onChange={(e) => setAdminPriority(e.target.value as PriorityLevel)}
                        className="w-full min-h-[42px] px-3 py-2 text-[13px] bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:border-indigo-500"
                      >
                        <option value="High">เร่งด่วนสูง</option>
                        <option value="Medium">ปานกลาง</option>
                        <option value="Low">ต่ำ</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="adm-dept" className="block text-xs font-medium text-slate-600 mb-1">
                        หน่วยงานรับผิดชอบ
                      </label>
                      <select
                        id="adm-dept"
                        value={adminDept}
                        onChange={(e) => setAdminDept(e.target.value)}
                        className="w-full min-h-[42px] px-3 py-2 text-[13px] bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:border-indigo-500"
                      >
                        <option value="">เลือกหน่วยงาน</option>
                        {departments.map((d) => (
                          <option key={d.id} value={d.name}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="adm-staff" className="block text-xs font-medium text-slate-600 mb-1">
                        มอบหมายเจ้าหน้าที่ (STAFF)
                      </label>
                      <select
                        id="adm-staff"
                        value={adminStaffId}
                        onChange={(e) => {
                          const nextStaffId = e.target.value;
                          setAdminStaffId(nextStaffId);
                          if (nextStaffId) {
                            const matched = staffDirectory.find((s) => s.id === nextStaffId);
                            if (matched && !adminDept) {
                              setAdminDept(matched.department);
                            }
                            if (adminStatus === 'รอตรวจสอบ' || adminStatus === 'รอมอบหมาย') {
                              setAdminStatus('กำลังดำเนินการ');
                            }
                          }
                        }}
                        className="w-full min-h-[42px] px-3 py-2 text-[13px] bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:border-indigo-500"
                      >
                        <option value="">ยังไม่ระบุเจ้าหน้าที่</option>
                        {staffDirectory.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.displayName} ({s.department})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="adm-status" className="block text-xs font-medium text-slate-600 mb-1">
                        สถานะคำร้อง
                      </label>
                      <select
                        id="adm-status"
                        value={adminStatus}
                        onChange={(e) => setAdminStatus(e.target.value as RequestStatus)}
                        className="w-full min-h-[42px] px-3 py-2 text-[13px] bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:border-indigo-500"
                      >
                        {REQUEST_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="adm-note" className="block text-xs font-medium text-slate-600 mb-1">
                        หมายเหตุผู้ดูแล
                      </label>
                      <input
                        id="adm-note"
                        type="text"
                        value={adminNote}
                        onChange={(e) => setAdminNote(e.target.value)}
                        placeholder="เหตุผลการมอบหมายหรือเปลี่ยนแปลง"
                        className="w-full min-h-[42px] px-3 py-2 text-[13px] bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 pt-1">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleAdminSave(true)}
                      className="min-h-[42px] px-4 py-2 text-[13px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors shadow-xs"
                    >
                      ยืนยันคำแนะนำ AI และบันทึกการมอบหมาย
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleAdminSave(false)}
                      className="min-h-[42px] px-4 py-2 text-[13px] font-semibold text-slate-700 bg-slate-50 border border-slate-200 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-700 rounded-xl transition-colors"
                    >
                      บันทึกการเปลี่ยนแปลงเท่านั้น
                    </button>
                  </div>
                </div>
              )}

              {/* Workflow Progress */}
              <section className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[14px] font-semibold text-slate-900">ความคืบหน้าเวิร์กโฟลว์ 8 ขั้นตอน</h3>
                  <span className="text-xs font-mono tabular-nums font-semibold text-indigo-700">
                    {completedStepsCount} / {workflow.length} ({progressPercent}%)
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-100 border border-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <ol className="border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden text-[13px]">
                  {workflow.map((step) => (
                    <li
                      key={step.stepNumber}
                      className={`p-3 ${
                        step.status === 'completed'
                          ? 'bg-indigo-50/40'
                          : step.status === 'current'
                            ? 'bg-indigo-50'
                            : step.status === 'cancelled'
                              ? 'bg-slate-50 opacity-70'
                              : 'bg-white'
                      }`}
                    >
                      <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                        <span className="font-mono tabular-nums text-indigo-700">
                          {step.stepNumber}.
                        </span>
                        <span>{step.title}</span>
                        {step.status === 'completed' && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 ml-auto shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                        {step.description}
                      </p>
                    </li>
                  ))}
                </ol>
              </section>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};
