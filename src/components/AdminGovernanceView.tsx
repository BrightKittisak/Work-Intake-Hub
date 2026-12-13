import React, { useEffect, useState } from 'react';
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
  const activeDepts = departments.filter((d) => d.active);
  const [newDeptName, setNewDeptName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('STAFF');
  const [newUserDept, setNewUserDept] = useState(
    activeDepts[0]?.name ?? departments[0]?.name ?? 'ฝ่ายไอที (IT Department)',
  );
  const [newUserPassword, setNewUserPassword] = useState('');

  const [sopTopic, setSopTopic] = useState('');
  const [sopCategory, setSopCategory] = useState<RequestCategory>('IT Support');
  const [sopContext, setSopContext] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const validOptions = activeDepts.length > 0 ? activeDepts : departments;
    if (validOptions.length > 0 && !validOptions.some((d) => d.name === newUserDept)) {
      setNewUserDept(validOptions[0].name);
    }
  }, [departments]);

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
        <h2 className="text-lg font-semibold text-[#262626]">ตั้งค่าระบบ บุคลากร หมวดหมู่ และคู่มือ SOP</h2>
        <p className="text-[13px] text-[#737373] mt-0.5">
          จัดการโครงสร้างหน่วยงาน หมวดหมู่คำร้อง บัญชีเจ้าหน้าที่ และอนุมัติร่าง SOP ที่สร้างโดย AI (สิทธิ์เฉพาะ ADMIN)
        </p>
      </div>

      {error && (
        <div role="alert" className="bg-[#FDF1F1] border border-[#F3C5C5] text-[#B33A3A] text-[13px] px-4 py-3 rounded-xl">
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-[#EDF5DE] border border-[#CFE4A8] text-[#426B00] text-[13px] px-4 py-3 rounded-xl">
          {notice}
        </div>
      )}

      {/* Categories & Departments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#E7E9E1] rounded-2xl shadow-[0_1px_3px_rgba(38,38,38,0.04)] p-5 sm:p-6 space-y-4">
          <h3 className="text-[15px] font-semibold text-[#262626]">จัดการหมวดหมู่คำร้อง</h3>
          <div className="divide-y divide-[#E7E9E1]">
            {categories.map((cat) => (
              <div key={cat.id} className="py-3 flex items-center justify-between gap-3 text-[13px]">
                <div>
                  <div className="font-semibold text-[#262626]">{cat.labelTh}</div>
                  <div className="text-xs text-[#737373] mt-0.5">{cat.defaultDepartment}</div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleToggleCategory(cat)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl font-semibold border whitespace-nowrap shrink-0 transition-colors ${
                    cat.active
                      ? 'bg-[#EDF5DE] border-[#CFE4A8] text-[#426B00]'
                      : 'bg-[#F5F6F0] border-[#E7E9E1] text-[#737373]'
                  }`}
                >
                  {cat.active ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white border border-[#E7E9E1] rounded-2xl shadow-[0_1px_3px_rgba(38,38,38,0.04)] p-5 sm:p-6 space-y-4">
          <h3 className="text-[15px] font-semibold text-[#262626]">จัดการแผนกและหน่วยงาน</h3>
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
              className="flex-1 min-h-[42px] px-3.5 py-2 text-[13px] bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[#262626] placeholder:text-[#737373] focus:outline-none focus:border-[#426B00] focus:ring-2 focus:ring-[#76B900]/20 transition-colors"
            />
            <button
              type="submit"
              disabled={busy}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold text-white bg-[#426B00] hover:bg-[#355600] rounded-xl whitespace-nowrap shrink-0 transition-colors shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>เพิ่มแผนก</span>
            </button>
          </form>

          <div className="divide-y divide-[#E7E9E1] max-h-72 overflow-y-auto">
            {departments.map((d) => (
              <div key={d.id} className="py-3 flex items-center justify-between gap-3 text-[13px]">
                <span className="font-medium text-[#262626]">{d.name}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleToggleDepartment(d)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl font-semibold border whitespace-nowrap shrink-0 transition-colors ${
                    d.active
                      ? 'bg-[#EDF5DE] border-[#CFE4A8] text-[#426B00]'
                      : 'bg-[#F5F6F0] border-[#E7E9E1] text-[#737373]'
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
      <section className="bg-white border border-[#E7E9E1] rounded-2xl shadow-[0_1px_3px_rgba(38,38,38,0.04)] p-5 sm:p-6 space-y-5">
        <h3 className="text-[15px] font-semibold text-[#262626]">จัดการบัญชีผู้ใช้งานและเจ้าหน้าที่ ({users.length})</h3>
        <form onSubmit={handleCreateUser} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <div>
            <label htmlFor="adm-u-name" className="block text-xs font-semibold text-[#5C6258] mb-1.5">
              ชื่อ-นามสกุล
            </label>
            <input
              id="adm-u-name"
              type="text"
              required
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
              className="w-full min-h-[42px] px-3.5 py-2 text-[13px] bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[#262626] focus:outline-none focus:border-[#426B00]"
            />
          </div>
          <div>
            <label htmlFor="adm-u-email" className="block text-xs font-semibold text-[#5C6258] mb-1.5">
              อีเมลองค์กร
            </label>
            <input
              id="adm-u-email"
              type="email"
              required
              value={newUserEmail}
              onChange={(e) => setNewUserEmail(e.target.value)}
              className="w-full min-h-[42px] px-3.5 py-2 text-[13px] bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[#262626] focus:outline-none focus:border-[#426B00]"
            />
          </div>
          <div>
            <label htmlFor="adm-u-role" className="block text-xs font-semibold text-[#5C6258] mb-1.5">
              บทบาท (Role)
            </label>
            <select
              id="adm-u-role"
              value={newUserRole}
              onChange={(e) => setNewUserRole(e.target.value as UserRole)}
              className="w-full min-h-[42px] px-3.5 py-2 text-[13px] bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[#262626] focus:outline-none focus:border-[#426B00]"
            >
              <option value="STAFF">STAFF</option>
              <option value="EMPLOYEE">EMPLOYEE</option>
              <option value="ADMIN">ADMIN</option>
            </select>
          </div>
          <div>
            <label htmlFor="adm-u-dept" className="block text-xs font-semibold text-[#5C6258] mb-1.5">
              แผนก
            </label>
            <select
              id="adm-u-dept"
              value={newUserDept}
              onChange={(e) => setNewUserDept(e.target.value)}
              className="w-full min-h-[42px] px-3.5 py-2 text-[13px] bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[#262626] focus:outline-none focus:border-[#426B00]"
            >
              {(activeDepts.length > 0 ? activeDepts : departments).map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2 lg:col-span-2 flex gap-2 items-end">
            <div className="flex-1 min-w-0">
              <label htmlFor="adm-u-pw" className="block text-xs font-semibold text-[#5C6258] mb-1.5">
                รหัสผ่านเริ่มต้น (10+ ตัว)
              </label>
              <input
                id="adm-u-pw"
                type="password"
                required
                minLength={10}
                value={newUserPassword}
                onChange={(e) => setNewUserPassword(e.target.value)}
                className="w-full min-h-[42px] px-3.5 py-2 text-[13px] bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[#262626] focus:outline-none focus:border-[#426B00]"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[42px] px-4 py-2 text-[13px] font-semibold text-white bg-[#503D3D] hover:bg-[#3B2C2C] rounded-xl whitespace-nowrap shrink-0 transition-colors"
            >
              สร้างผู้ใช้
            </button>
          </div>
        </form>

        {/* Mobile User Cards */}
        <div className="md:hidden divide-y divide-[#E7E9E1] border-t border-[#E7E9E1]">
          {users.map((u) => (
            <div key={u.id} className="py-3.5 space-y-2 text-[13px]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-[#262626]">{u.displayName}</div>
                  <div className="font-mono text-xs text-[#737373]">{u.email}</div>
                </div>
                <span className="font-mono font-semibold text-[#426B00] shrink-0">{u.role}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#5C6258]">{u.department}</span>
                {u.disabled ? (
                  <span className="font-semibold text-[#DC5555]">ถูกระงับสิทธิ์</span>
                ) : u.isLocked ? (
                  <span className="font-semibold text-[#9A630E]">ล็อกชั่วคราว</span>
                ) : (
                  <span className="font-semibold text-[#2E9B62]">ใช้งานปกติ</span>
                )}
              </div>
              <div className="flex items-center gap-2 pt-1">
                {u.isLocked && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleUnlockUser(u)}
                    className="min-h-[38px] px-3 py-1.5 text-xs font-semibold border border-[#F2D9B1] text-[#9A630E] bg-[#FDF6EB] rounded-xl hover:bg-[#FCECD2]"
                  >
                    ปลดล็อก
                  </button>
                )}
                {u.role !== 'ADMIN' ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggleUserDisabled(u)}
                    className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-xl border ${
                      u.disabled
                        ? 'border-[#CFE4A8] text-[#426B00] bg-[#EDF5DE] hover:bg-[#E1EEC8]'
                        : 'border-[#F3C5C5] text-[#B33A3A] bg-[#FDF1F1] hover:bg-[#FBE2E2]'
                    }`}
                  >
                    {u.disabled ? 'เปิดใช้งานอีกครั้ง' : 'ระงับสิทธิ์'}
                  </button>
                ) : (
                  <span className="text-xs text-[#737373]">บัญชีผู้ดูแล</span>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Desktop User Table */}
        <div className="hidden md:block overflow-x-auto border-t border-[#E7E9E1] pt-3">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="text-[#737373] border-b border-[#E7E9E1] text-xs">
                <th className="py-2.5 pr-3 font-semibold">ชื่อผู้ใช้</th>
                <th className="py-2.5 pr-3 font-semibold">อีเมล</th>
                <th className="py-2.5 pr-3 font-semibold">บทบาท</th>
                <th className="py-2.5 pr-3 font-semibold">หน่วยงาน</th>
                <th className="py-2.5 pr-3 font-semibold">สถานะบัญชี</th>
                <th className="py-2.5 text-right font-semibold">การจัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E9E1]">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 pr-3 font-medium text-[#262626]">{u.displayName}</td>
                  <td className="py-3 pr-3 font-mono text-xs text-[#737373]">{u.email}</td>
                  <td className="py-3 pr-3 font-mono font-semibold text-xs text-[#426B00]">{u.role}</td>
                  <td className="py-3 pr-3 text-[#5C6258]">{u.department}</td>
                  <td className="py-3 pr-3 whitespace-nowrap text-xs">
                    {u.disabled ? (
                      <span className="font-semibold text-[#DC5555]">ถูกระงับสิทธิ์</span>
                    ) : u.isLocked ? (
                      <span className="font-semibold text-[#9A630E]">ล็อกชั่วคราว</span>
                    ) : (
                      <span className="font-semibold text-[#2E9B62]">ใช้งานปกติ</span>
                    )}
                  </td>
                  <td className="py-3 text-right whitespace-nowrap space-x-2">
                    {u.isLocked && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleUnlockUser(u)}
                        className="px-3 py-1.5 text-xs font-semibold border border-[#F2D9B1] text-[#9A630E] bg-[#FDF6EB] rounded-lg hover:bg-[#FCECD2]"
                      >
                        ปลดล็อก
                      </button>
                    )}
                    {u.role !== 'ADMIN' ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleToggleUserDisabled(u)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                          u.disabled
                            ? 'border-[#CFE4A8] text-[#426B00] bg-[#EDF5DE] hover:bg-[#E1EEC8]'
                            : 'border-[#F3C5C5] text-[#B33A3A] bg-[#FDF1F1] hover:bg-[#FBE2E2]'
                        }`}
                      >
                        {u.disabled ? 'เปิดใช้งานอีกครั้ง' : 'ระงับสิทธิ์'}
                      </button>
                    ) : (
                      <span className="text-xs text-[#737373]">บัญชีผู้ดูแล</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* SOP AI Draft & Governance */}
      <section className="bg-white border border-[#E7E9E1] rounded-2xl shadow-[0_1px_3px_rgba(38,38,38,0.04)] p-5 sm:p-6 space-y-5">
        <h3 className="text-[15px] font-semibold text-[#262626]">
          ร่างมาตรฐานขั้นตอนปฏิบัติงาน (SOP) ด้วย AI พร้อมการอนุมัติโดยผู้ดูแล
        </h3>
        <form onSubmit={handleDraftSop} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div className="md:col-span-2">
            <label htmlFor="sop-topic" className="block text-xs font-semibold text-[#5C6258] mb-1.5">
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
              className="w-full min-h-[42px] px-3.5 py-2 text-[13px] bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[#262626] placeholder:text-[#737373] focus:outline-none focus:border-[#426B00]"
            />
          </div>
          <div>
            <label htmlFor="sop-cat" className="block text-xs font-semibold text-[#5C6258] mb-1.5">
              หมวดหมู่
            </label>
            <select
              id="sop-cat"
              value={sopCategory}
              onChange={(e) => setSopCategory(e.target.value as RequestCategory)}
              className="w-full min-h-[42px] px-3.5 py-2 text-[13px] bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[#262626] focus:outline-none focus:border-[#426B00]"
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
            className="min-h-[42px] px-4 py-2 text-[13px] font-semibold text-white bg-[#426B00] hover:bg-[#355600] rounded-xl whitespace-nowrap transition-colors shadow-xs"
          >
            สร้างร่าง SOP (รอตรวจสอบ)
          </button>
          <div className="md:col-span-4">
            <label htmlFor="sop-context" className="block text-xs font-semibold text-[#5C6258] mb-1.5">
              บริบทเพิ่มเติมหรือเงื่อนไขเฉพาะของแผนก (ไม่บังคับ)
            </label>
            <input
              id="sop-context"
              type="text"
              maxLength={600}
              placeholder="เช่น ต้องมีหัวหน้าแผนกอนุมัติล่วงหน้า หรือกำหนด SLA ภายใน 24 ชั่วโมง"
              value={sopContext}
              onChange={(e) => setSopContext(e.target.value)}
              className="w-full min-h-[42px] px-3.5 py-2 text-[13px] bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[#262626] placeholder:text-[#737373] focus:outline-none focus:border-[#426B00]"
            />
          </div>
        </form>

        <div className="divide-y divide-[#E7E9E1] border-t border-[#E7E9E1]">
          {sops.map((sop) => (
            <div key={sop.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px]">
              <div className="space-y-1">
                <div className="font-semibold text-[#262626] flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-[#503D3D]">{sop.id}</span>
                  <span>{sop.title}</span>
                </div>
                <p className="text-[#5C6258] leading-relaxed">{sop.objective}</p>
              </div>
              <div className="shrink-0">
                {sop.requiresReview ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleApproveSop(sop.id)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-semibold text-white bg-[#503D3D] hover:bg-[#3B2C2C] rounded-xl transition-colors"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>อนุมัติเผยแพร่ SOP</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[#2E9B62] font-semibold">
                    <CheckCircle2 className="w-4 h-4" />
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
