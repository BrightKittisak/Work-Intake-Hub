import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  MessageSquare,
  ShieldAlert,
  ShieldCheck,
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

  const workflow = getWorkflowProgress(request);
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
      setNotice('บันทึกการแก้ไขรายละเอียดคำขอเรียบร้อยแล้ว');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถแก้ไขคำขอได้');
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
      const res = await api.manageRequestByAdmin(request.id, {
        category: adminCategory,
        priority: adminPriority,
        status: adminStatus,
        assignedDepartment: adminDept,
        assignedStaffId: adminStaffId,
        confirmAiSuggestion: confirmAi,
        note: adminNote || undefined,
      });
      onUpdated(res.request);
      setAdminNote('');
      setNotice(
        confirmAi
          ? 'ยืนยันผลคัดกรองและบันทึกการมอบหมายงานเรียบร้อยแล้ว'
          : 'บันทึกการจัดการคำขอเรียบร้อยแล้ว',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกการจัดการได้');
    } finally {
      setSaving(false);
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
      setError(err instanceof Error ? err.message : 'ไม่สามารถลบคำขอได้');
      setConfirmingDelete(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-req-title"
      className="fixed inset-0 z-50 bg-black/35 flex justify-end"
    >
      <div className="bg-white border-l border-[#E5E6DE] w-full max-w-2xl h-full overflow-y-auto p-6 space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E5E6DE] pb-4">
          <div className="space-y-1">
            <div className="text-xs font-mono tabular-nums text-[#503B3B] flex flex-wrap items-center gap-2">
              <span>{request.id}</span>
              <span aria-hidden="true">·</span>
              <span>{request.status}</span>
              <span aria-hidden="true">·</span>
              <span>{PRIORITY_LABELS_TH[request.priority]}</span>
            </div>
            <h2 id="drawer-req-title" className="text-lg font-bold text-[#2A2222]">
              {request.title}
            </h2>
            <p className="text-xs text-[#503B3B]">
              ผู้แจ้ง: {request.employeeName} ({request.employeeDepartment})
            </p>
            <div
              className={`text-[11px] font-mono tabular-nums font-semibold ${
                sla.isBreached
                  ? 'text-red-700'
                  : sla.isAtRisk
                    ? 'text-amber-700'
                    : 'text-[#4B7A00]'
              }`}
            >
              SLA: {sla.status} · {sla.label}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {canDelete && !confirmingDelete && (
              <button
                type="button"
                aria-label="ลบคำขอนี้"
                onClick={() => setConfirmingDelete(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 rounded-lg border border-red-200"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>ลบคำขอ</span>
              </button>
            )}
            <button
              type="button"
              aria-label="ปิดรายละเอียดคำขอ"
              onClick={onClose}
              className="p-1.5 text-[#503B3B] hover:text-[#2A2222] rounded-lg hover:bg-[#F8F9F4]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {confirmingDelete && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <span className="font-semibold text-red-900">
              ยืนยันการลบคำขอ {request.id}? การลบจะถูกบันทึกใน Audit Log และไม่สามารถกู้คืนได้
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmingDelete(false)}
                className="px-3 py-1.5 font-semibold text-[#2A2222] bg-white border border-[#E5E6DE] rounded-md"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleDelete}
                className="px-3 py-1.5 font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md"
              >
                ยืนยันลบคำขอ
              </button>
            </div>
          </div>
        )}

        {error && (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-800 text-xs px-3.5 py-2.5 rounded-lg">
            {error}
          </div>
        )}
        {notice && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-3.5 py-2.5 rounded-lg">
            {notice}
          </div>
        )}

        {/* Description & Safe Attachment */}
        <section className="space-y-3">
          <h3 className="text-xs font-semibold text-[#2A2222]">รายละเอียดคำขอ</h3>
          <p className="text-sm text-[#2A2222] whitespace-pre-wrap leading-relaxed bg-[#F8F9F4] border border-[#E5E6DE] rounded-lg p-3.5">
            {request.description}
          </p>

          {request.attachment && (
            <div className="flex items-center justify-between gap-3 border border-[#E5E6DE] rounded-lg p-3 text-xs">
              <div>
                <div className="font-semibold text-[#2A2222]">{request.attachment.originalName}</div>
                <div className="text-[#503B3B] mt-0.5">
                  {request.attachment.mimeType} · {request.attachment.sizeLabel}
                </div>
              </div>
              <a
                href={`/api/requests/${encodeURIComponent(request.id)}/attachment`}
                download={request.attachment.originalName}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-[#2A2222] bg-[#F8F9F4] border border-[#E5E6DE] rounded-md hover:bg-[#E5E6DE]/40 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>ดาวน์โหลดอย่างปลอดภัย</span>
              </a>
            </div>
          )}
        </section>

        {/* AI Suggestion Box — clearly marked Demo AI vs Live AI and unverified vs confirmed */}
        <section className="border border-[#E5E6DE] rounded-lg p-4 space-y-2.5 bg-[#F8F9F4]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[#2A2222] flex items-center gap-1.5">
              {request.aiReviewedByAdmin ? (
                <ShieldCheck className="w-4 h-4 text-[#4B7A00]" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-amber-700" />
              )}
              <span>
                {request.aiReviewedByAdmin
                  ? 'ผลการคัดกรองที่ผู้ดูแลระบบยืนยันแล้ว'
                  : 'คำแนะนำจาก AI (ยังไม่ได้รับการยืนยันจากผู้ดูแลระบบ)'}
              </span>
            </h3>
            <span className="text-[11px] font-mono tabular-nums text-[#503B3B]">
              {request.aiAnalysis.source === 'live' ? 'Live AI (Gemini)' : 'Demo AI (Rule-Based)'} · ความมั่นใจ{' '}
              {Math.round(request.aiAnalysis.confidence * 100)}%
            </span>
          </div>

          <p className="text-xs text-[#2A2222] leading-relaxed">{request.aiAnalysis.summary}</p>
          <div className="text-xs text-[#503B3B] space-y-1.5">
            <div>
              <strong>หน่วยงานที่ AI เสนอ:</strong> {request.aiAnalysis.suggestedDepartment}
            </div>
            <div>
              <strong>แนวทางแนะนำถัดไป:</strong> {request.aiAnalysis.recommendedAction}
            </div>
            <div>
              <strong>ข้อความตอบกลับที่แนะนำ:</strong> &ldquo;{request.aiAnalysis.suggestedResponse}&rdquo;
            </div>
            {request.aiAnalysis.matchedKeywords.length > 0 && (
              <div>
                <strong>คำสำคัญที่ตรวจพบ:</strong> {request.aiAnalysis.matchedKeywords.join(', ')}
              </div>
            )}
          </div>

          {request.aiAnalysis.redactedFields && request.aiAnalysis.redactedFields.length > 0 && (
            <div className="text-[11px] text-[#4B7A00] pt-1">
              ระบบตัดข้อมูลอ่อนไหวก่อนส่งให้ AI แล้ว: {request.aiAnalysis.redactedFields.join(', ')}
            </div>
          )}
          {request.aiAnalysis.injectionDetected && (
            <div className="text-[11px] text-red-700 pt-1">
              ตรวจพบรูปแบบข้อความคล้าย Prompt Injection — ระบบประมวลผลเป็นข้อความธรรมดาและไม่ดำเนินการตามคำสั่งแฝง
            </div>
          )}
        </section>

        {/* Role-Specific Actions */}
        {canEmployeeEdit && (
          <form onSubmit={handleEmployeeSave} className="border border-[#E5E6DE] rounded-lg p-4 space-y-3">
            <h3 className="text-xs font-semibold text-[#2A2222]">
              แก้ไขข้อมูลคำขอที่ได้รับอนุญาต (สิทธิ์ EMPLOYEE)
            </h3>
            <div>
              <label htmlFor="emp-edit-title" className="block text-xs text-[#503B3B] mb-1">
                หัวข้อคำขอ
              </label>
              <input
                id="emp-edit-title"
                type="text"
                required
                minLength={4}
                maxLength={120}
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#E5E6DE] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="emp-edit-desc" className="block text-xs text-[#503B3B] mb-1">
                รายละเอียดเพิ่มเติม
              </label>
              <textarea
                id="emp-edit-desc"
                required
                minLength={10}
                rows={3}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#E5E6DE] rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#4B7A00] hover:bg-[#3D6400] rounded-lg"
            >
              {saving ? 'กำลังบันทึก...' : 'บันทึกการแก้ไข'}
            </button>
          </form>
        )}

        {currentUser.role === 'STAFF' && (
          <form onSubmit={handleStaffSave} className="border border-[#E5E6DE] rounded-lg p-4 space-y-3">
            <h3 className="text-xs font-semibold text-[#2A2222]">
              อัปเดตสถานะงานที่ได้รับมอบหมาย (สิทธิ์ STAFF)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="staff-status" className="block text-xs text-[#503B3B] mb-1">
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
                  className="w-full px-3 py-2 text-xs border border-[#E5E6DE] rounded-lg"
                >
                  <option value="กำลังดำเนินการ">กำลังดำเนินการ</option>
                  <option value="รอข้อมูลเพิ่มเติม">รอข้อมูลเพิ่มเติม</option>
                  <option value="เสร็จสิ้น">เสร็จสิ้น</option>
                </select>
              </div>
              <div>
                <label htmlFor="staff-note" className="block text-xs text-[#503B3B] mb-1">
                  บันทึกผลการดำเนินงาน (ไม่บังคับ)
                </label>
                <input
                  id="staff-note"
                  type="text"
                  value={staffNote}
                  onChange={(e) => setStaffNote(e.target.value)}
                  placeholder="เช่น เปลี่ยนอุปกรณ์แล้วเสร็จ"
                  className="w-full px-3 py-2 text-xs border border-[#E5E6DE] rounded-lg"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#4B7A00] hover:bg-[#3D6400] rounded-lg"
            >
              {saving ? 'กำลังบันทึก...' : 'อัปเดตสถานะงาน'}
            </button>
          </form>
        )}

        {currentUser.role === 'ADMIN' && (
          <div className="border border-[#E5E6DE] rounded-lg p-4 space-y-3">
            <h3 className="text-xs font-semibold text-[#2A2222]">
              การคัดกรองและมอบหมายงาน (สิทธิ์ ADMIN — ยืนยันโดยมนุษย์)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="adm-cat" className="block text-xs text-[#503B3B] mb-1">
                  หมวดหมู่
                </label>
                <select
                  id="adm-cat"
                  value={adminCategory}
                  onChange={(e) => setAdminCategory(e.target.value as RequestCategory)}
                  className="w-full px-3 py-2 text-xs border border-[#E5E6DE] rounded-lg"
                >
                  {Object.entries(CATEGORY_LABELS_TH).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="adm-prio" className="block text-xs text-[#503B3B] mb-1">
                  ความเร่งด่วน
                </label>
                <select
                  id="adm-prio"
                  value={adminPriority}
                  onChange={(e) => setAdminPriority(e.target.value as PriorityLevel)}
                  className="w-full px-3 py-2 text-xs border border-[#E5E6DE] rounded-lg"
                >
                  <option value="High">เร่งด่วนสูง</option>
                  <option value="Medium">ปานกลาง</option>
                  <option value="Low">ต่ำ</option>
                </select>
              </div>
              <div>
                <label htmlFor="adm-dept" className="block text-xs text-[#503B3B] mb-1">
                  หน่วยงานรับผิดชอบ
                </label>
                <select
                  id="adm-dept"
                  value={adminDept}
                  onChange={(e) => setAdminDept(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-[#E5E6DE] rounded-lg"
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
                <label htmlFor="adm-staff" className="block text-xs text-[#503B3B] mb-1">
                  มอบหมายเจ้าหน้าที่ (STAFF)
                </label>
                <select
                  id="adm-staff"
                  value={adminStaffId}
                  onChange={(e) => setAdminStaffId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-[#E5E6DE] rounded-lg"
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
                <label htmlFor="adm-status" className="block text-xs text-[#503B3B] mb-1">
                  สถานะคำขอ
                </label>
                <select
                  id="adm-status"
                  value={adminStatus}
                  onChange={(e) => setAdminStatus(e.target.value as RequestStatus)}
                  className="w-full px-3 py-2 text-xs border border-[#E5E6DE] rounded-lg"
                >
                  {REQUEST_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="adm-note" className="block text-xs text-[#503B3B] mb-1">
                  หมายเหตุผู้ดูแล
                </label>
                <input
                  id="adm-note"
                  type="text"
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  placeholder="เหตุผลการมอบหมายหรือเปลี่ยนแปลง"
                  className="w-full px-3 py-2 text-xs border border-[#E5E6DE] rounded-lg"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleAdminSave(true)}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#4B7A00] hover:bg-[#3D6400] rounded-lg"
              >
                ยืนยันคำแนะนำ AI และบันทึกการมอบหมาย
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleAdminSave(false)}
                className="px-4 py-2 text-xs font-semibold text-[#2A2222] border border-[#E5E6DE] hover:bg-[#F8F9F4] rounded-lg"
              >
                บันทึกการเปลี่ยนแปลงเท่านั้น
              </button>
            </div>
          </div>
        )}

        {/* Workflow Stepper */}
        <section className="space-y-3">
          <h3 className="text-xs font-semibold text-[#2A2222]">ความคืบหน้าเวิร์กโฟลว์ 8 ขั้นตอน</h3>
          <ol className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {workflow.map((step) => (
              <li
                key={step.stepNumber}
                className={`p-2.5 rounded-lg border ${
                  step.status === 'completed'
                    ? 'border-emerald-200 bg-emerald-50/40'
                    : step.status === 'current'
                      ? 'border-[#75B900] bg-[#75B900]/10'
                      : 'border-[#E5E6DE] bg-white'
                }`}
              >
                <div className="font-semibold text-[#2A2222] flex items-center gap-1.5">
                  <span className="font-mono tabular-nums">{step.stepNumber}.</span>
                  <span>{step.title}</span>
                  {step.status === 'completed' && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 ml-auto shrink-0" />
                  )}
                </div>
                <p className="text-[11px] text-[#503B3B] mt-0.5">{step.description}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Activity Timeline */}
        <section className="space-y-3 border-t border-[#E5E6DE] pt-4">
          <h3 className="text-xs font-semibold text-[#2A2222] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            <span>ประวัติการดำเนินงาน ({request.activities.length})</span>
          </h3>
          {request.activities.length === 0 ? (
            <p className="text-xs text-[#503B3B]">ยังไม่มีประวัติกิจกรรม</p>
          ) : (
            <ol className="space-y-2 text-xs">
              {request.activities.map((act) => (
                <li
                  key={act.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 bg-[#F8F9F4] border border-[#E5E6DE] rounded-lg px-3 py-2"
                >
                  <div>
                    <span className="font-semibold text-[#2A2222]">{act.actor}</span>
                    <span className="mx-1.5 text-[#503B3B]">·</span>
                    <span className="text-[#2A2222]">{act.action}</span>
                    {act.detail && (
                      <div className="text-[11px] text-[#503B3B] mt-0.5">{act.detail}</div>
                    )}
                  </div>
                  <span className="font-mono tabular-nums text-[11px] text-[#503B3B] shrink-0">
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

        {/* Comments */}
        <section className="space-y-3 border-t border-[#E5E6DE] pt-4">
          <h3 className="text-xs font-semibold text-[#2A2222] flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5" />
            <span>บันทึกการสื่อสาร ({request.comments.length})</span>
          </h3>
          <div className="space-y-2">
            {request.comments.length === 0 ? (
              <p className="text-xs text-[#503B3B]">ยังไม่มีข้อความสื่อสารในคำขอนี้</p>
            ) : (
              request.comments.map((c) => (
                <div key={c.id} className="bg-[#F8F9F4] border border-[#E5E6DE] rounded-lg p-3 text-xs">
                  <div className="flex items-center justify-between text-[11px] text-[#503B3B] mb-1">
                    <span className="font-semibold text-[#2A2222]">
                      {c.author} ({c.role})
                    </span>
                    <span className="font-mono tabular-nums">
                      {new Date(c.createdAt).toLocaleString('th-TH', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </span>
                  </div>
                  <p className="text-[#2A2222] whitespace-pre-wrap">{c.content}</p>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleCommentSubmit} className="flex gap-2">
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
              className="flex-1 px-3 py-2 text-xs border border-[#E5E6DE] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#75B900]/40"
            />
            <button
              type="submit"
              disabled={saving || commentText.trim().length < 2}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#2A2222] hover:bg-black disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0"
            >
              ส่งข้อความ
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
