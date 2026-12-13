import React, { useState } from 'react';
import { CheckCircle2, Plus, ShieldCheck } from 'lucide-react';
import { api } from '../api/client';
import {
  CATEGORY_LABELS_TH,
  type AuthUser,
  type CategoryDefinition,
  type DepartmentDefinition,
  type RequestCategory,
  type SOPItem,
  type UserRole,
} from '../types/request';

interface AdminGovernanceViewProps {
  categories: CategoryDefinition[];
  departments: DepartmentDefinition[];
  users: AuthUser[];
  sops: SOPItem[];
  onRefresh: () => Promise<void>;
}

export const AdminGovernanceView: React.FC<AdminGovernanceViewProps> = ({
  categories,
  departments,
  users,
  sops,
  onRefresh,
}) => {
  const [newDeptName, setNewDeptName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('STAFF');
  const [newUserDept, setNewUserDept] = useState(
    departments[0]?.name ?? 'ฝ่ายไอที (IT Department)',
  );
  const [newUserPassword, setNewUserPassword] = useState('');

  const [sopTopic, setSopTopic] = useState('');
  const [sopCategory, setSopCategory] = useState<RequestCategory>('IT Support');
  const [sopContext, setSopContext] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleToggleCategory = async (cat: CategoryDefinition) => {
    setError(null);
    setBusy(true);
    try {
      await api.updateCategory({ ...cat, active: !cat.active });
      await onRefresh();
      setNotice(`อัปเดตหมวดหมู่ ${cat.id} เรียบร้อยแล้ว`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'อัปเดตหมวดหมู่ไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.createDepartment(newDeptName);
      setNewDeptName('');
      await onRefresh();
      setNotice('เพิ่มหน่วยงานใหม่เรียบร้อยแล้ว');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เพิ่มหน่วยงานไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleDepartment = async (dept: DepartmentDefinition) => {
    setError(null);
    setBusy(true);
    try {
      await api.updateDepartment(dept.id, { active: !dept.active });
      await onRefresh();
      setNotice(`อัปเดตสถานะหน่วยงาน ${dept.name} เรียบร้อยแล้ว`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'อัปเดตหน่วยงานไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.createAdminUser({
        email: newUserEmail,
        displayName: newUserName,
        department: newUserDept,
        role: newUserRole,
        password: newUserPassword,
      });
      setNewUserEmail('');
      setNewUserName('');
      setNewUserPassword('');
      await onRefresh();
      setNotice('สร้างบัญชีผู้ใช้งานใหม่เรียบร้อยแล้ว');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'สร้างบัญชีไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleDraftSop = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await api.createSopDraft({
        topic: sopTopic,
        category: sopCategory,
        context: sopContext || undefined,
      });
      setSopTopic('');
      setSopContext('');
      await onRefresh();
      setNotice(
        res.providerWarning
          ? `${res.providerWarning} (รอผู้ดูแลอนุมัติก่อนเผยแพร่)`
          : 'สร้างร่าง SOP ด้วย AI เรียบร้อยแล้ว (ต้องได้รับการอนุมัติจากผู้ดูแลก่อนเผยแพร่)',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'สร้างร่าง SOP ไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleApproveSop = async (id: string) => {
    setError(null);
    setBusy(true);
    try {
      await api.approveSop(id);
      await onRefresh();
      setNotice(`อนุมัติเอกสาร SOP ${id} เพื่อเผยแพร่เรียบร้อยแล้ว`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'อนุมัติ SOP ไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleUserDisabled = async (target: AuthUser) => {
    setError(null);
    setBusy(true);
    try {
      await api.updateAdminUserStatus(target.id, { disabled: !target.disabled });
      await onRefresh();
      setNotice(
        target.disabled
          ? `เปิดใช้งานบัญชี ${target.email} อีกครั้งแล้ว`
          : `ระงับสิทธิ์การใช้งานบัญชี ${target.email} และยกเลิกเซสชันทั้งหมดแล้ว`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'อัปเดตสถานะบัญชีไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleUnlockUser = async (target: AuthUser) => {
    setError(null);
    setBusy(true);
    try {
      await api.updateAdminUserStatus(target.id, { unlock: true });
      await onRefresh();
      setNotice(`ปลดล็อกบัญชี ${target.email} เรียบร้อยแล้ว`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ปลดล็อกบัญชีไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-[#2A2222]">ตั้งค่าระบบ บุคลากร หมวดหมู่ และคู่มือ SOP</h2>
        <p className="text-xs text-[#503B3B] mt-0.5">
          จัดการโครงสร้างหน่วยงาน หมวดหมู่คำขอ บัญชีเจ้าหน้าที่ และอนุมัติร่าง SOP ที่สร้างโดย AI (สิทธิ์เฉพาะ ADMIN)
        </p>
      </div>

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

      {/* Categories & Departments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#E5E6DE] rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#2A2222]">จัดการหมวดหมู่คำขอ</h3>
          <div className="divide-y divide-[#E5E6DE]">
            {categories.map((cat) => (
              <div key={cat.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-[#2A2222]">{cat.labelTh}</div>
                  <div className="text-[11px] text-[#503B3B]">{cat.defaultDepartment}</div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleToggleCategory(cat)}
                  className={`px-3 py-1.5 rounded-md font-semibold border whitespace-nowrap shrink-0 ${
                    cat.active
                      ? 'bg-[#75B900]/10 border-[#75B900] text-[#4B7A00]'
                      : 'bg-[#F8F9F4] border-[#E5E6DE] text-[#503B3B]'
                  }`}
                >
                  {cat.active ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white border border-[#E5E6DE] rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#2A2222]">จัดการแผนกและหน่วยงาน</h3>
          <form onSubmit={handleCreateDepartment} className="flex gap-2">
            <label htmlFor="new-dept-name" className="sr-only">
              ชื่อหน่วยงานใหม่
            </label>
            <input
              id="new-dept-name"
              type="text"
              required
              minLength={2}
              placeholder="เพิ่มชื่อหน่วยงานใหม่..."
              value={newDeptName}
              onChange={(e) => setNewDeptName(e.target.value)}
              className="flex-1 px-3 py-2 text-xs border border-[#E5E6DE] rounded-lg"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-[#4B7A00] hover:bg-[#3D6400] rounded-lg whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>เพิ่มแผนก</span>
            </button>
          </form>

          <div className="divide-y divide-[#E5E6DE] max-h-72 overflow-y-auto">
            {departments.map((d) => (
              <div key={d.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <span className="font-medium text-[#2A2222]">{d.name}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleToggleDepartment(d)}
                  className={`px-3 py-1 rounded-md font-semibold border whitespace-nowrap shrink-0 ${
                    d.active
                      ? 'bg-[#75B900]/10 border-[#75B900] text-[#4B7A00]'
                      : 'bg-[#F8F9F4] border-[#E5E6DE] text-[#503B3B]'
                  }`}
                >
                  {d.active ? 'ใช้งาน' : 'ระงับ'}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* User & Staff Provisioning */}
      <section className="bg-white border border-[#E5E6DE] rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-[#2A2222]">จัดการบัญชีผู้ใช้งานและเจ้าหน้าที่ ({users.length})</h3>
        <form onSubmit={handleCreateUser} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <div>
            <label htmlFor="adm-u-name" className="block text-[11px] font-medium text-[#503B3B] mb-1">
              ชื่อ-นามสกุล
            </label>
            <input
              id="adm-u-name"
              type="text"
              required
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-[#E5E6DE] rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="adm-u-email" className="block text-[11px] font-medium text-[#503B3B] mb-1">
              อีเมลองค์กร
            </label>
            <input
              id="adm-u-email"
              type="email"
              required
              value={newUserEmail}
              onChange={(e) => setNewUserEmail(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-[#E5E6DE] rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="adm-u-role" className="block text-[11px] font-medium text-[#503B3B] mb-1">
              บทบาท (Role)
            </label>
            <select
              id="adm-u-role"
              value={newUserRole}
              onChange={(e) => setNewUserRole(e.target.value as UserRole)}
              className="w-full px-3 py-2 text-xs border border-[#E5E6DE] rounded-lg"
            >
              <option value="STAFF">STAFF</option>
              <option value="EMPLOYEE">EMPLOYEE</option>
              <option value="ADMIN">ADMIN</option>
            </select>
          </div>
          <div>
            <label htmlFor="adm-u-dept" className="block text-[11px] font-medium text-[#503B3B] mb-1">
              แผนก
            </label>
            <select
              id="adm-u-dept"
              value={newUserDept}
              onChange={(e) => setNewUserDept(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-[#E5E6DE] rounded-lg"
            >
              {departments.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label htmlFor="adm-u-pw" className="block text-[11px] font-medium text-[#503B3B] mb-1">
                รหัสผ่านเริ่มต้น (10+ ตัว)
              </label>
              <input
                id="adm-u-pw"
                type="password"
                required
                minLength={10}
                value={newUserPassword}
                onChange={(e) => setNewUserPassword(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#E5E6DE] rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="px-3 py-2 text-xs font-semibold text-white bg-[#2A2222] hover:bg-black rounded-lg whitespace-nowrap shrink-0 h-[34px]"
            >
              สร้างผู้ใช้
            </button>
          </div>
        </form>

        <div className="overflow-x-auto border-t border-[#E5E6DE] pt-3">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-[#503B3B] border-b border-[#E5E6DE]">
                <th className="py-2 pr-3">ชื่อผู้ใช้</th>
                <th className="py-2 pr-3">อีเมล</th>
                <th className="py-2 pr-3">บทบาท</th>
                <th className="py-2 pr-3">หน่วยงาน</th>
                <th className="py-2 pr-3">สถานะบัญชี</th>
                <th className="py-2 text-right">การจัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E6DE]">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2 pr-3 font-medium text-[#2A2222]">{u.displayName}</td>
                  <td className="py-2 pr-3 font-mono text-[#503B3B]">{u.email}</td>
                  <td className="py-2 pr-3 font-mono font-semibold text-[#4B7A00]">{u.role}</td>
                  <td className="py-2 pr-3 text-[#503B3B]">{u.department}</td>
                  <td className="py-2 pr-3 whitespace-nowrap">
                    {u.disabled ? (
                      <span className="font-semibold text-red-700">ถูกระงับสิทธิ์</span>
                    ) : u.isLocked ? (
                      <span className="font-semibold text-amber-700">ล็อกชั่วคราว</span>
                    ) : (
                      <span className="font-semibold text-emerald-700">ใช้งานปกติ</span>
                    )}
                  </td>
                  <td className="py-2 text-right whitespace-nowrap space-x-2">
                    {u.isLocked && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleUnlockUser(u)}
                        className="px-2.5 py-1 text-[11px] font-semibold border border-amber-300 text-amber-800 bg-amber-50 rounded-md hover:bg-amber-100"
                      >
                        ปลดล็อก
                      </button>
                    )}
                    {u.role !== 'ADMIN' ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleToggleUserDisabled(u)}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border ${
                          u.disabled
                            ? 'border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100'
                            : 'border-red-200 text-red-700 bg-red-50 hover:bg-red-100'
                        }`}
                      >
                        {u.disabled ? 'เปิดใช้งานอีกครั้ง' : 'ระงับสิทธิ์'}
                      </button>
                    ) : (
                      <span className="text-[11px] text-[#503B3B]">บัญชีผู้ดูแล</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* SOP AI Draft & Governance */}
      <section className="bg-white border border-[#E5E6DE] rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-[#2A2222]">
          ร่างมาตรฐานขั้นตอนปฏิบัติงาน (SOP) ด้วย AI พร้อมการอนุมัติโดยผู้ดูแล
        </h3>
        <form onSubmit={handleDraftSop} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div className="md:col-span-2">
            <label htmlFor="sop-topic" className="block text-[11px] font-medium text-[#503B3B] mb-1">
              หัวข้อกระบวนการที่ต้องการร่าง SOP
            </label>
            <input
              id="sop-topic"
              type="text"
              required
              minLength={4}
              placeholder="เช่น การขอเปิดสิทธิ์ VPN สำหรับพนักงานปฏิบัติงานนอกสถานที่"
              value={sopTopic}
              onChange={(e) => setSopTopic(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-[#E5E6DE] rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="sop-cat" className="block text-[11px] font-medium text-[#503B3B] mb-1">
              หมวดหมู่
            </label>
            <select
              id="sop-cat"
              value={sopCategory}
              onChange={(e) => setSopCategory(e.target.value as RequestCategory)}
              className="w-full px-3 py-2 text-xs border border-[#E5E6DE] rounded-lg"
            >
              {Object.entries(CATEGORY_LABELS_TH).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#4B7A00] hover:bg-[#3D6400] rounded-lg whitespace-nowrap h-[34px]"
          >
            สร้างร่าง SOP (รอตรวจสอบ)
          </button>
        </form>

        <div className="divide-y divide-[#E5E6DE] border-t border-[#E5E6DE]">
          {sops.map((sop) => (
            <div key={sop.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="space-y-1">
                <div className="font-semibold text-[#2A2222] flex items-center gap-2">
                  <span className="font-mono text-[#503B3B]">{sop.id}</span>
                  <span>{sop.title}</span>
                </div>
                <p className="text-[#503B3B]">{sop.objective}</p>
              </div>
              <div className="shrink-0">
                {sop.requiresReview ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleApproveSop(sop.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#2A2222] hover:bg-black rounded-md"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>อนุมัติเผยแพร่ SOP</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>เผยแพร่ใช้งานแล้ว</span>
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
