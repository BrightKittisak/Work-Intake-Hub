import React, { useState } from 'react';
import { Lock, ShieldCheck, UserPlus, LogIn, Eye, EyeOff, Info } from 'lucide-react';
import { api } from '../api/client';
import type { AuthUser } from '../types/request';

interface AuthGateProps {
  workspaceInitialized: boolean;
  departments: string[];
  onAuthenticated: (user: AuthUser) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  workspaceInitialized,
  departments,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);

  // First-run Workspace Setup state
  const [setupName, setSetupName] = useState('ผู้ดูแลระบบกลาง');
  const [setupEmail, setSetupEmail] = useState('admin@company.local');
  const [setupPassword, setSetupPassword] = useState('');
  const [provisionDemos, setProvisionDemos] = useState(true);
  const [demoStaffPassword, setDemoStaffPassword] = useState('');
  const [demoEmpPassword, setDemoEmpPassword] = useState('');

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register state (Employee only)
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regDept, setRegDept] = useState(departments[0] ?? 'ฝ่ายปฏิบัติการ (Operations)');
  const [regPassword, setRegPassword] = useState('');
  const [pdpaConsent, setPdpaConsent] = useState(false);

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.setupWorkspace({
        adminDisplayName: setupName,
        adminEmail: setupEmail,
        adminPassword: setupPassword,
        provisionDemoAccounts: provisionDemos,
        demoStaffPassword: provisionDemos ? demoStaffPassword : undefined,
        demoEmployeePassword: provisionDemos ? demoEmpPassword : undefined,
      });
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถตั้งค่าระบบได้');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.login({ email: loginEmail, password: loginPassword });
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!pdpaConsent) {
      setError('กรุณายอมรับนโยบายคุ้มครองข้อมูลส่วนบุคคล (PDPA) ก่อนลงทะเบียน');
      return;
    }
    setLoading(true);
    try {
      const res = await api.register({
        email: regEmail,
        displayName: regName,
        department: regDept,
        password: regPassword,
        pdpaConsent: true,
      });
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ลงทะเบียนไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9F4] text-[#2A2222] flex flex-col justify-between px-4 py-8 md:px-8">
      <div className="max-w-5xl w-full mx-auto my-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left column: Domain context & Security/PDPA disclosures */}
        <section className="lg:col-span-5 space-y-6 pt-2">
          <div>
            <p className="text-xs font-medium text-[#4B7A00] tracking-wide mb-2">
              Enterprise Request Workflow
            </p>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#2A2222]">
              ระบบจัดการคำขอพนักงานอัจฉริยะ
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#503B3B]">
              แพลตฟอร์มรับเรื่อง คัดกรอง และติดตามคำขอภายในองค์กรด้วยการควบคุมสิทธิ์ระดับเซิร์ฟเวอร์
              (RBAC) การเข้ารหัสรหัสผ่านด้วย bcrypt และระบบตัดข้อมูลส่วนบุคคลก่อนประมวลผล AI
            </p>
          </div>

          <div className="border-t border-[#E5E6DE] pt-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#2A2222] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#4B7A00] shrink-0" />
              <span>ขอบเขตสิทธิ์การใช้งานตามบทบาท</span>
            </h2>
            <dl className="space-y-3 text-xs leading-relaxed text-[#503B3B]">
              <div>
                <dt className="font-semibold text-[#2A2222]">EMPLOYEE (พนักงาน)</dt>
                <dd>สร้างคำขอ แนบไฟล์ที่ผ่านการตรวจชนิดไฟล์ และดู/แก้ไขเฉพาะคำขอของตนเองเท่านั้น</dd>
              </div>
              <div>
                <dt className="font-semibold text-[#2A2222]">STAFF (เจ้าหน้าที่ปฏิบัติการ)</dt>
                <dd>เข้าถึงและอัปเดตสถานะเฉพาะคำขอที่ผู้ดูแลมอบหมายให้รับผิดชอบ</dd>
              </div>
              <div>
                <dt className="font-semibold text-[#2A2222]">ADMIN (ผู้ดูแลระบบ)</dt>
                <dd>ตรวจสอบคำแนะนำ AI มอบหมายงาน จัดการแผนก/หมวดหมู่ ดูสถิติและ Audit Log</dd>
              </div>
            </dl>
          </div>

          <div className="bg-white border border-[#E5E6DE] rounded-lg p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#2A2222] flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-[#4B7A00]" />
                <span>ประกาศคุ้มครองข้อมูลส่วนบุคคล (PDPA)</span>
              </span>
              <button
                type="button"
                onClick={() => setShowPrivacyModal(true)}
                className="text-xs font-medium text-[#4B7A00] hover:underline whitespace-nowrap shrink-0"
              >
                อ่านรายละเอียดฉบับเต็ม
              </button>
            </div>
            <p className="text-xs text-[#503B3B] leading-relaxed">
              ระบบจัดเก็บเฉพาะข้อมูลที่จำเป็นต่อการให้บริการภายในองค์กร
              ข้อมูลเลขบัตรประชาชน เบอร์โทร อีเมล และรหัสผ่านจะถูกปิดบังอัตโนมัติก่อนส่งให้ AI
              และ AI จะไม่ทำการอนุมัติหรือปิดคำขอโดยลำพัง
            </p>
          </div>
        </section>

        {/* Right column: First-Run Setup OR Sign-in / Register */}
        <section className="lg:col-span-7 bg-white border border-[#E5E6DE] rounded-xl p-6 md:p-8">
          {!workspaceInitialized ? (
            <form onSubmit={handleSetup} className="space-y-5">
              <div className="border-b border-[#E5E6DE] pb-4">
                <div className="flex items-center gap-2 text-[#4B7A00] text-xs font-semibold mb-1">
                  <Lock className="w-4 h-4" />
                  <span>การตั้งค่าความปลอดภัยเริ่มต้น (First-Run Setup)</span>
                </div>
                <h2 className="text-xl font-bold text-[#2A2222]">
                  กำหนดรหัสผ่านผู้ดูแลระบบเริ่มต้น
                </h2>
                <p className="text-xs text-[#503B3B] mt-1">
                  หน้านี้เปิดให้ตั้งค่าเพียงครั้งเดียวและจะถูกล็อกถาวรเมื่อบันทึกสำเร็จ
                  รหัสผ่านต้องมีอย่างน้อย 10 ตัวอักษร ประกอบด้วยพิมพ์ใหญ่ พิมพ์เล็ก ตัวเลข และอักขระพิเศษ
                </p>
              </div>

              {error && (
                <div role="alert" className="bg-red-50 border border-red-200 text-red-800 text-xs px-3.5 py-2.5 rounded-lg">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="setup-name" className="block text-xs font-medium text-[#2A2222] mb-1.5">
                    ชื่อผู้ดูแลระบบ
                  </label>
                  <input
                    id="setup-name"
                    type="text"
                    required
                    value={setupName}
                    onChange={(e) => setSetupName(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E5E6DE] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#75B900]/40"
                  />
                </div>
                <div>
                  <label htmlFor="setup-email" className="block text-xs font-medium text-[#2A2222] mb-1.5">
                    อีเมลผู้ดูแลระบบ (ADMIN)
                  </label>
                  <input
                    id="setup-email"
                    type="email"
                    required
                    value={setupEmail}
                    onChange={(e) => setSetupEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E5E6DE] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#75B900]/40"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="setup-password" className="block text-xs font-medium text-[#2A2222] mb-1.5">
                  รหัสผ่านผู้ดูแลระบบ (Admin Password)
                </label>
                <div className="relative">
                  <input
                    id="setup-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={10}
                    placeholder="อย่างน้อย 10 ตัวอักษร เช่น Secure#Admin2026"
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    className="w-full px-3 py-2 pr-10 text-sm bg-white border border-[#E5E6DE] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#75B900]/40"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#503B3B] hover:text-[#2A2222] p-1"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="border-t border-[#E5E6DE] pt-4 space-y-3">
                <label className="flex items-start gap-2.5 text-xs text-[#2A2222] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={provisionDemos}
                    onChange={(e) => setProvisionDemos(e.target.checked)}
                    className="mt-0.5 rounded border-[#E5E6DE] text-[#4B7A00]"
                  />
                  <span>
                    สร้างบัญชีทดสอบบทบาท <strong>STAFF</strong> (kittipong.staff@company.local, porntip.staff@company.local) และ <strong>EMPLOYEE</strong> (onnanong.emp@company.local, thanaphon.emp@company.local) พร้อมกำหนดรหัสผ่านเอง
                  </span>
                </label>

                {provisionDemos && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                    <div>
                      <label htmlFor="demo-staff-pw" className="block text-xs font-medium text-[#2A2222] mb-1.5">
                        รหัสผ่านสำหรับบัญชี STAFF
                      </label>
                      <input
                        id="demo-staff-pw"
                        type={showPassword ? 'text' : 'password'}
                        required={provisionDemos}
                        minLength={10}
                        placeholder="กำหนดรหัสผ่าน STAFF (10+ ตัวอักษร)"
                        value={demoStaffPassword}
                        onChange={(e) => setDemoStaffPassword(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-[#E5E6DE] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#75B900]/40"
                      />
                    </div>
                    <div>
                      <label htmlFor="demo-emp-pw" className="block text-xs font-medium text-[#2A2222] mb-1.5">
                        รหัสผ่านสำหรับบัญชี EMPLOYEE
                      </label>
                      <input
                        id="demo-emp-pw"
                        type={showPassword ? 'text' : 'password'}
                        required={provisionDemos}
                        minLength={10}
                        placeholder="กำหนดรหัสผ่าน EMPLOYEE (10+ ตัวอักษร)"
                        value={demoEmpPassword}
                        onChange={(e) => setDemoEmpPassword(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-[#E5E6DE] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#75B900]/40"
                      />
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#4B7A00] hover:bg-[#3D6400] disabled:opacity-60 rounded-lg transition-colors"
              >
                {loading ? 'กำลังเข้ารหัสและตั้งค่าระบบ...' : 'ยืนยันการตั้งค่าและเข้าสู่ระบบผู้ดูแล'}
              </button>
            </form>
          ) : (
            <div className="space-y-6">
              {/* Segmented tab switcher */}
              <div className="flex items-center gap-1 p-1 bg-[#F8F9F4] border border-[#E5E6DE] rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    mode === 'login'
                      ? 'bg-white text-[#2A2222] border border-[#E5E6DE]'
                      : 'text-[#503B3B] hover:text-[#2A2222]'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>เข้าสู่ระบบ</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                  className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    mode === 'register'
                      ? 'bg-white text-[#2A2222] border border-[#E5E6DE]'
                      : 'text-[#503B3B] hover:text-[#2A2222]'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>ลงทะเบียนพนักงานใหม่</span>
                </button>
              </div>

              {error && (
                <div role="alert" className="bg-red-50 border border-red-200 text-red-800 text-xs px-3.5 py-2.5 rounded-lg">
                  {error}
                </div>
              )}

              {mode === 'login' ? (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <label htmlFor="login-email" className="block text-xs font-medium text-[#2A2222] mb-1.5">
                      อีเมลองค์กร
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      required
                      autoComplete="username"
                      placeholder="name@company.local"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#E5E6DE] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#75B900]/40"
                    />
                  </div>
                  <div>
                    <label htmlFor="login-password" className="block text-xs font-medium text-[#2A2222] mb-1.5">
                      รหัสผ่าน
                    </label>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        className="w-full px-3 py-2 pr-10 text-sm bg-white border border-[#E5E6DE] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#75B900]/40"
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#503B3B] hover:text-[#2A2222] p-1"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#4B7A00] hover:bg-[#3D6400] disabled:opacity-60 rounded-lg transition-colors"
                  >
                    {loading ? 'กำลังตรวจสอบสิทธิ์...' : 'เข้าสู่ระบบ'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRegister} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="reg-name" className="block text-xs font-medium text-[#2A2222] mb-1.5">
                        ชื่อ-นามสกุล
                      </label>
                      <input
                        id="reg-name"
                        type="text"
                        required
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-[#E5E6DE] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#75B900]/40"
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-email" className="block text-xs font-medium text-[#2A2222] mb-1.5">
                        อีเมลองค์กร
                      </label>
                      <input
                        id="reg-email"
                        type="email"
                        required
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-[#E5E6DE] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#75B900]/40"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="reg-dept" className="block text-xs font-medium text-[#2A2222] mb-1.5">
                      แผนกต้นสังกัด
                    </label>
                    <select
                      id="reg-dept"
                      value={regDept}
                      onChange={(e) => setRegDept(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#E5E6DE] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#75B900]/40"
                    >
                      {departments.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="reg-password" className="block text-xs font-medium text-[#2A2222] mb-1.5">
                      รหัสผ่าน (อย่างน้อย 10 ตัวอักษร ครบพิมพ์ใหญ่ พิมพ์เล็ก ตัวเลข และอักขระพิเศษ)
                    </label>
                    <input
                      id="reg-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={10}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#E5E6DE] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#75B900]/40"
                    />
                  </div>

                  <label className="flex items-start gap-2.5 text-xs text-[#503B3B] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pdpaConsent}
                      onChange={(e) => setPdpaConsent(e.target.checked)}
                      className="mt-0.5 rounded border-[#E5E6DE]"
                    />
                    <span>
                      ข้าพเจ้ารับทราบประกาศคุ้มครองข้อมูลส่วนบุคคล (PDPA) และยินยอมให้จัดเก็บข้อมูลที่จำเป็นเพื่อการประสานงานคำขอ (บัญชีที่ลงทะเบียนใหม่จะได้รับสิทธิ์ระดับ EMPLOYEE)
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#4B7A00] hover:bg-[#3D6400] disabled:opacity-60 rounded-lg transition-colors"
                  >
                    {loading ? 'กำลังสร้างบัญชี...' : 'สร้างบัญชีพนักงาน (EMPLOYEE)'}
                  </button>
                </form>
              )}
            </div>
          )}
        </section>
      </div>

      {showPrivacyModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pdpa-modal-title"
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#E5E6DE] rounded-xl max-w-lg w-full p-6 space-y-4">
            <h3 id="pdpa-modal-title" className="text-base font-bold text-[#2A2222]">
              นโยบายความเป็นส่วนตัวและการประมวลผล AI (PDPA Notice)
            </h3>
            <div className="space-y-3 text-xs text-[#503B3B] leading-relaxed">
              <p>
                <strong>1. การเก็บข้อมูลเท่าที่จำเป็น:</strong> ระบบเก็บเฉพาะชื่อ แผนก อีเมล และรายละเอียดคำขอที่จำเป็นต่อการให้บริการภายในองค์กร
              </p>
              <p>
                <strong>2. การส่งข้อมูลไปยัง AI:</strong> ก่อนวิเคราะห์คำขอด้วย AI เซิร์ฟเวอร์จะคัดกรองและปิดบังเลขบัตรประชาชน อีเมล เบอร์โทรศัพท์ รหัสผ่าน และโทเคนความลับโดยอัตโนมัติ
              </p>
              <p>
                <strong>3. ระยะเวลาการจัดเก็บ:</strong> คำขอที่ปิดงานแล้วจัดเก็บ 24 เดือน และบันทึกการตรวจสอบความปลอดภัย (Audit Log) จัดเก็บ 60 เดือน
              </p>
              <p>
                <strong>4. สิทธิของเจ้าของข้อมูล:</strong> ผู้ใช้งานสามารถดาวน์โหลดสำเนาข้อมูลของตนหรือยื่นคำขอลบข้อมูลได้ตลอดเวลาผ่านเมนู ศูนย์ข้อมูลส่วนบุคคล (PDPA)
              </p>
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setShowPrivacyModal(false)}
                className="px-4 py-2 text-xs font-semibold bg-[#2A2222] text-white rounded-lg hover:bg-black"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
