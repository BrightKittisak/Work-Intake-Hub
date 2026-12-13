import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Layers,
  Lock,
  LogIn,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { api } from '../api/client';
import type { AuthUser } from '../types/request';

interface AuthGateProps {
  workspaceInitialized: boolean;
  departments: string[];
  onAuthenticated: (user: AuthUser) => void;
}

interface StoryStep {
  number: string;
  tabLabel: string;
  headline: string;
  detail: string;
  sampleLabel: string;
  sampleContent: string;
  outcomeNote: string;
}

const STORY_STEPS: StoryStep[] = [
  {
    number: '01',
    tabLabel: 'ยื่นคำขอภาษาไทย',
    headline: 'พนักงานพิมพ์ปัญหาด้วยภาษาธรรมชาติ พร้อมแนบหลักฐาน',
    detail:
      'ไม่ต้องจำรหัสหมวดหมู่ให้ยุ่งยาก แนบภาพหน้าจอหรือ PDF ได้โดยเซิร์ฟเวอร์ตรวจสอบชนิดไฟล์ทุกครั้ง',
    sampleLabel: 'ตัวอย่างคำร้องจากพนักงาน',
    sampleContent:
      '“โน้ตบุ๊กเชื่อมต่อ Wi-Fi ห้องประชุมไม่ได้เลยตั้งแต่เช้า ต้องใช้พรีเซนต์งานลูกค้าด่วน โทร 081-234-5678”',
    outcomeNote: 'บันทึกคำขอ · สร้างรหัสติดตาม REQ-2026-017',
  },
  {
    number: '02',
    tabLabel: 'ตัด PII และคัดกรอง',
    headline: 'ปิดบังข้อมูลส่วนบุคคลอัตโนมัติ ก่อนส่งให้ AI ช่วยวิเคราะห์',
    detail:
      'เบอร์โทร อีเมล เลขบัตรประชาชน และรหัสผ่านจะถูกแทนที่ด้วยโทเคนกลาง และ AI ไม่มีสิทธิ์อนุมัติแทนมนุษย์',
    sampleLabel: 'ข้อความหลังผ่านตัวกรองความปลอดภัย',
    sampleContent:
      '“โน้ตบุ๊กเชื่อมต่อ Wi-Fi ห้องประชุมไม่ได้เลยตั้งแต่เช้า ต้องใช้พรีเซนต์งานลูกค้าด่วน โทร [REDACTED_PHONE]”',
    outcomeNote: 'AI เสนอ: IT Support · ความเร่งด่วน High (SLA 4 ชม.)',
  },
  {
    number: '03',
    tabLabel: 'ผู้ดูแลยืนยันและส่งต่อ',
    headline: 'ผู้ดูแลตรวจสอบคำแนะนำ AI และมอบหมายเจ้าหน้าที่เฉพาะแผนก',
    detail:
      'Human-in-the-Loop ช่วยลดงานคัดแยกซ้ำซ้อน แต่ยังคงสิทธิ์ตัดสินใจและเปลี่ยนแผนกไว้ที่ผู้ดูแลเสมอ',
    sampleLabel: 'การยืนยันโดยผู้ดูแลระบบ (ADMIN)',
    sampleContent:
      'ยืนยันผลคัดกรอง IT Support และมอบหมายให้เจ้าหน้าที่ฝ่ายไอทีรับผิดชอบดำเนินการทันที',
    outcomeNote: 'เปลี่ยนสถานะเป็น กำลังดำเนินการ · แจ้งเตือนเจ้าหน้าที่และผู้แจ้ง',
  },
  {
    number: '04',
    tabLabel: 'ติดตามจนปิดงานตาม SLA',
    headline: 'เจ้าหน้าที่อัปเดตผล สื่อสารในคำขอเดียว และบันทึก Audit Trail',
    detail:
      'ทุกการเปิดดู แก้ไข และเปลี่ยนสถานะถูกบันทึกลง Audit Log พร้อมสรุปสถิติภาระงานและคู่มือ SOP',
    sampleLabel: 'ผลลัพธ์ปลายทางของกระบวนการ',
    sampleContent:
      '“รีเซ็ตค่าโปรไฟล์ Wi-Fi และทดสอบใช้งานห้องประชุมเรียบร้อยแล้ว” — ปิดงานใน 1.5 ชม.',
    outcomeNote: 'ปิดงานทัน SLA · แจ้งเตือนพนักงานเรียบร้อย',
  },
];

export const AuthGate: React.FC<AuthGateProps> = ({
  workspaceInitialized,
  departments,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [activeStoryIdx, setActiveStoryIdx] = useState(0);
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

  useEffect(() => {
    if (departments.length > 0 && !departments.includes(regDept)) {
      setRegDept(departments[0]);
    }
  }, [departments, regDept]);

  useEffect(() => {
    if (!showPrivacyModal) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowPrivacyModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showPrivacyModal]);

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

  const currentStory = STORY_STEPS[activeStoryIdx] ?? STORY_STEPS[0];

  return (
    <div className="min-h-screen bg-[#F5F6F0] text-[#262626] flex flex-col">
      {/* Top Workspace Header (Strict 3-Zone Contract) */}
      <header className="border-b border-[#E7E9E1] bg-white sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-xl bg-[#503D3D] flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4 text-[#76B900]" />
            </div>
            <span className="text-base font-semibold tracking-tight text-[#262626] whitespace-nowrap shrink-0">
              FlowDesk
            </span>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => setShowPrivacyModal(true)}
              className="text-[13px] font-medium text-[#5C6258] hover:text-[#262626] hover:underline transition-colors whitespace-nowrap shrink-0 min-h-[40px] px-2"
            >
              นโยบาย PDPA
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Workspace Access Console */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Left Column: Operations Overview & Process Walkthrough */}
          <section className="lg:col-span-7 space-y-6">
            <div className="space-y-2.5">
              <div className="text-[13px] font-semibold text-[#426B00]">
                FlowDesk – AI-Powered Employee Operations
              </div>
              <h1 className="text-[clamp(1.65rem,2.8vw,2.25rem)] font-semibold tracking-tight leading-[1.22] text-[#262626] max-w-2xl">
                ศูนย์บริหารจัดการคำขอพนักงานและเวิร์กโฟลว์องค์กร
              </h1>
              <p className="text-[14px] leading-relaxed text-[#5C6258] max-w-2xl">
                รวมคำขอจากทุกแผนกไว้ในระบบเดียว พร้อม AI ช่วยคัดกรองและสรุปประเด็นเบื้องต้น
                ภายใต้การตรวจสอบยืนยันโดยผู้ดูแลระบบ (Human-in-the-Loop) และการคุ้มครองข้อมูลตาม PDPA
              </p>
            </div>

            {/* Interactive 4-Stage Operations Walkthrough */}
            <div className="bg-white border border-[#E7E9E1] rounded-2xl p-5 sm:p-6 shadow-[0_1px_3px_rgba(38,38,38,0.04)] space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h2 className="text-[15px] font-semibold text-[#262626]">
                  กระบวนการทำงานหลักใน FlowDesk (4 ขั้นตอน)
                </h2>
                <span className="text-xs font-mono tabular-nums font-medium text-[#737373]">
                  ขั้นตอน {currentStory.number} / 04
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {STORY_STEPS.map((step, index) => {
                  const active = index === activeStoryIdx;
                  return (
                    <button
                      key={step.number}
                      type="button"
                      onClick={() => setActiveStoryIdx(index)}
                      className={`text-left px-3.5 py-2.5 rounded-xl border transition-all min-h-[48px] ${
                        active
                          ? 'bg-[#426B00] border-[#426B00] text-white shadow-xs'
                          : 'bg-[#F5F6F0] border-[#E7E9E1] text-[#5C6258] hover:text-[#262626] hover:bg-[#EDF5DE]'
                      }`}
                    >
                      <div
                        className={`text-[11px] font-mono tabular-nums font-semibold ${
                          active ? 'text-[#EDF5DE]' : 'text-[#426B00]'
                        }`}
                      >
                        {step.number}
                      </div>
                      <div className="text-[13px] font-semibold mt-0.5 truncate">{step.tabLabel}</div>
                    </button>
                  );
                })}
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={currentStory.number}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className="bg-[#F5F6F0] border border-[#E7E9E1] rounded-xl p-5 space-y-3.5"
                >
                  <div className="space-y-1">
                    <h3 className="text-[15px] font-semibold text-[#262626]">{currentStory.headline}</h3>
                    <p className="text-[13px] text-[#5C6258] leading-relaxed">{currentStory.detail}</p>
                  </div>

                  <div className="border-t border-[#E7E9E1] pt-3.5 space-y-1">
                    <div className="text-xs font-semibold text-[#737373]">
                      {currentStory.sampleLabel}
                    </div>
                    <p className="text-[13px] text-[#262626] leading-relaxed">
                      {currentStory.sampleContent}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
                    <span className="font-mono font-semibold text-[#426B00]">
                      {currentStory.outcomeNote}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveStoryIdx((prev) => (prev + 1) % STORY_STEPS.length)
                      }
                      className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#503D3D] hover:text-[#426B00] whitespace-nowrap shrink-0 transition-colors"
                    >
                      <span>ขั้นตอนถัดไป</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Clean Hairline RBAC Role Scope Matrix */}
            <div className="bg-white border border-[#E7E9E1] rounded-2xl shadow-[0_1px_3px_rgba(38,38,38,0.04)] grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E7E9E1] text-[13px] leading-relaxed">
              <div className="p-5 space-y-1">
                <div className="font-mono text-xs font-semibold text-[#503D3D]">EMPLOYEE · พนักงาน</div>
                <p className="text-[#5C6258]">
                  ยื่นคำขอ แนบหลักฐานที่ตรวจชนิดไฟล์ และติดตามคำขอของตนเองเท่านั้น
                </p>
              </div>
              <div className="p-5 space-y-1">
                <div className="font-mono text-xs font-semibold text-[#426B00]">STAFF · เจ้าหน้าที่</div>
                <p className="text-[#5C6258]">
                  รับคิวงานที่ได้รับมอบหมาย สื่อสารกับผู้แจ้ง และอัปเดตความคืบหน้า
                </p>
              </div>
              <div className="p-5 space-y-1">
                <div className="font-mono text-xs font-semibold text-[#262626]">ADMIN · ผู้ดูแลระบบ</div>
                <p className="text-[#5C6258]">
                  ยืนยันคำแนะนำ AI จัดสรรงาน ดูสถิติ SLA และตรวจสอบ Audit Log
                </p>
              </div>
            </div>

            {/* Operational Safeguards Bar */}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] text-[#5C6258] px-1">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#2E9B62] shrink-0" />
                <span>RBAC Enforcement บนเซิร์ฟเวอร์</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#2E9B62] shrink-0" />
                <span>ตัดข้อมูล PII ก่อนส่ง AI ทุกครั้ง</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#2E9B62] shrink-0" />
                <span>บันทึก Audit Trail ครบทุกขั้นตอน</span>
              </span>
            </div>
          </section>

          {/* Right Column: Setup / Sign-in / Register Card */}
          <section className="lg:col-span-5 bg-white border border-[#E7E9E1] rounded-2xl p-6 sm:p-8 shadow-[0_8px_28px_rgba(80,61,61,0.06)] lg:sticky lg:top-24">
            {!workspaceInitialized ? (
              <form onSubmit={handleSetup} className="space-y-5">
                <div className="border-b border-[#E7E9E1] pb-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-[#426B00] text-xs font-semibold">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>การตั้งค่าความปลอดภัยเริ่มต้น (First-Run Setup)</span>
                  </div>
                  <h2 className="text-xl font-semibold text-[#262626]">
                    กำหนดรหัสผ่านผู้ดูแลระบบเริ่มต้น
                  </h2>
                  <p className="text-[13px] text-[#5C6258] leading-relaxed">
                    ตั้งค่าครั้งเดียวและถูกล็อกถาวรเมื่อบันทึกสำเร็จ รหัสผ่านต้องมีอย่างน้อย 10 ตัวอักษร ครบพิมพ์ใหญ่ พิมพ์เล็ก ตัวเลข และสัญลักษณ์
                  </p>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="bg-[#FDF1F1] border border-[#F3C5C5] text-[#B33A3A] text-[13px] px-4 py-3 rounded-xl"
                  >
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="setup-name" className="block text-[13px] font-medium text-[#262626] mb-1.5">
                      ชื่อผู้ดูแลระบบ
                    </label>
                    <input
                      id="setup-name"
                      type="text"
                      required
                      value={setupName}
                      onChange={(e) => setSetupName(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[#262626] focus:outline-none focus:border-[#426B00] transition-colors"
                    />
                  </div>
                  <div>
                    <label htmlFor="setup-email" className="block text-[13px] font-medium text-[#262626] mb-1.5">
                      อีเมลผู้ดูแลระบบ (ADMIN)
                    </label>
                    <input
                      id="setup-email"
                      type="email"
                      required
                      value={setupEmail}
                      onChange={(e) => setSetupEmail(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[#262626] focus:outline-none focus:border-[#426B00] transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="setup-password" className="block text-[13px] font-medium text-[#262626] mb-1.5">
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
                      className="w-full min-h-[44px] px-3.5 py-2 pr-11 text-sm bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[#262626] focus:outline-none focus:border-[#426B00] transition-colors"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#737373] hover:text-[#262626] min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="border-t border-[#E7E9E1] pt-4 space-y-3">
                  <label className="flex items-start gap-2.5 text-[13px] text-[#5C6258] cursor-pointer leading-relaxed">
                    <input
                      type="checkbox"
                      checked={provisionDemos}
                      onChange={(e) => setProvisionDemos(e.target.checked)}
                      className="mt-1 rounded border-[#E7E9E1] accent-[#426B00] w-4 h-4"
                    />
                    <span>
                      สร้างบัญชีทดสอบบทบาท <strong>STAFF</strong> (kittipong.staff@company.local, porntip.staff@company.local) และ <strong>EMPLOYEE</strong> (onnanong.emp@company.local, thanaphon.emp@company.local)
                    </span>
                  </label>

                  {provisionDemos && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label htmlFor="demo-staff-pw" className="block text-[13px] font-medium text-[#262626] mb-1.5">
                          รหัสผ่าน STAFF
                        </label>
                        <input
                          id="demo-staff-pw"
                          type={showPassword ? 'text' : 'password'}
                          required={provisionDemos}
                          minLength={10}
                          placeholder="10+ ตัวอักษร"
                          value={demoStaffPassword}
                          onChange={(e) => setDemoStaffPassword(e.target.value)}
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[#262626] focus:outline-none focus:border-[#426B00]"
                        />
                      </div>
                      <div>
                        <label htmlFor="demo-emp-pw" className="block text-[13px] font-medium text-[#262626] mb-1.5">
                          รหัสผ่าน EMPLOYEE
                        </label>
                        <input
                          id="demo-emp-pw"
                          type={showPassword ? 'text' : 'password'}
                          required={provisionDemos}
                          minLength={10}
                          placeholder="10+ ตัวอักษร"
                          value={demoEmpPassword}
                          onChange={(e) => setDemoEmpPassword(e.target.value)}
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[#262626] focus:outline-none focus:border-[#426B00]"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[46px] py-2.5 px-4 text-sm font-semibold text-white bg-[#426B00] hover:bg-[#355600] disabled:opacity-60 rounded-xl shadow-xs transition-colors"
                >
                  {loading ? 'กำลังเข้ารหัสและตั้งค่าระบบ...' : 'ยืนยันการตั้งค่าและเข้าสู่ระบบผู้ดูแล'}
                </button>
              </form>
            ) : (
              <div className="space-y-6">
                <div className="space-y-1">
                  <h2 className="text-xl font-semibold text-[#262626]">เข้าสู่พื้นที่ทำงาน FlowDesk</h2>
                  <p className="text-[13px] text-[#5C6258]">
                    เลือกเข้าสู่ระบบด้วยบัญชีองค์กร หรือลงทะเบียนบัญชีพนักงานใหม่
                  </p>
                </div>

                {/* Segmented Tab Switcher */}
                <div className="grid grid-cols-2 gap-1 p-1 bg-[#F5F6F0] border border-[#E7E9E1] rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError(null);
                    }}
                    className={`flex items-center justify-center gap-2 min-h-[40px] py-2 px-3 text-[13px] font-semibold rounded-lg transition-all whitespace-nowrap ${
                      mode === 'login'
                        ? 'bg-white text-[#262626] shadow-xs'
                        : 'text-[#737373] hover:text-[#262626]'
                    }`}
                  >
                    <LogIn className="w-4 h-4 shrink-0" />
                    <span>เข้าสู่ระบบ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError(null);
                    }}
                    className={`flex items-center justify-center gap-2 min-h-[40px] py-2 px-3 text-[13px] font-semibold rounded-lg transition-all whitespace-nowrap ${
                      mode === 'register'
                        ? 'bg-white text-[#262626] shadow-xs'
                        : 'text-[#737373] hover:text-[#262626]'
                    }`}
                  >
                    <UserPlus className="w-4 h-4 shrink-0" />
                    <span>ลงทะเบียนใหม่</span>
                  </button>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="bg-[#FDF1F1] border border-[#F3C5C5] text-[#B33A3A] text-[13px] px-4 py-3 rounded-xl"
                  >
                    {error}
                  </div>
                )}

                <AnimatePresence mode="wait">
                  {mode === 'login' ? (
                    <motion.form
                      key="login-form"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      onSubmit={handleLogin}
                      className="space-y-4"
                    >
                      <div>
                        <label htmlFor="login-email" className="block text-[13px] font-medium text-[#262626] mb-1.5">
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
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[#262626] focus:outline-none focus:border-[#426B00] transition-colors"
                        />
                      </div>
                      <div>
                        <label htmlFor="login-password" className="block text-[13px] font-medium text-[#262626] mb-1.5">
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
                            className="w-full min-h-[44px] px-3.5 py-2 pr-11 text-sm bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[#262626] focus:outline-none focus:border-[#426B00] transition-colors"
                          />
                          <button
                            type="button"
                            aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                            onClick={() => setShowPassword((v) => !v)}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#737373] hover:text-[#262626] min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full min-h-[46px] py-2.5 px-4 text-sm font-semibold text-white bg-[#426B00] hover:bg-[#355600] disabled:opacity-60 rounded-xl shadow-xs transition-colors"
                      >
                        {loading ? 'กำลังตรวจสอบสิทธิ์...' : 'เข้าสู่ระบบ'}
                      </button>
                    </motion.form>
                  ) : (
                    <motion.form
                      key="register-form"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      onSubmit={handleRegister}
                      className="space-y-4"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label htmlFor="reg-name" className="block text-[13px] font-medium text-[#262626] mb-1.5">
                            ชื่อ-นามสกุล
                          </label>
                          <input
                            id="reg-name"
                            type="text"
                            required
                            value={regName}
                            onChange={(e) => setRegName(e.target.value)}
                            className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[#262626] focus:outline-none focus:border-[#426B00]"
                          />
                        </div>
                        <div>
                          <label htmlFor="reg-email" className="block text-[13px] font-medium text-[#262626] mb-1.5">
                            อีเมลองค์กร
                          </label>
                          <input
                            id="reg-email"
                            type="email"
                            required
                            value={regEmail}
                            onChange={(e) => setRegEmail(e.target.value)}
                            className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[#262626] focus:outline-none focus:border-[#426B00]"
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="reg-dept" className="block text-[13px] font-medium text-[#262626] mb-1.5">
                          แผนกต้นสังกัด
                        </label>
                        <select
                          id="reg-dept"
                          value={regDept}
                          onChange={(e) => setRegDept(e.target.value)}
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[#262626] focus:outline-none focus:border-[#426B00]"
                        >
                          {departments.map((dept) => (
                            <option key={dept} value={dept}>
                              {dept}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="reg-password" className="block text-[13px] font-medium text-[#262626] mb-1.5">
                          รหัสผ่าน (10+ ตัว ครบพิมพ์ใหญ่ พิมพ์เล็ก ตัวเลข และสัญลักษณ์)
                        </label>
                        <input
                          id="reg-password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={10}
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[#262626] focus:outline-none focus:border-[#426B00]"
                        />
                      </div>

                      <label className="flex items-start gap-2.5 text-[13px] text-[#5C6258] cursor-pointer leading-relaxed">
                        <input
                          type="checkbox"
                          checked={pdpaConsent}
                          onChange={(e) => setPdpaConsent(e.target.checked)}
                          className="mt-1 rounded border-[#E7E9E1] accent-[#426B00] w-4 h-4"
                        />
                        <span>
                          ข้าพเจ้ารับทราบประกาศคุ้มครองข้อมูลส่วนบุคคล (PDPA) และยินยอมให้จัดเก็บข้อมูลที่จำเป็นเพื่อการประสานงานคำขอ (บัญชีใหม่จะได้รับสิทธิ์ EMPLOYEE)
                        </span>
                      </label>

                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full min-h-[46px] py-2.5 px-4 text-sm font-semibold text-white bg-[#426B00] hover:bg-[#355600] disabled:opacity-60 rounded-xl shadow-xs transition-colors"
                      >
                        {loading ? 'กำลังสร้างบัญชี...' : 'สร้างบัญชีพนักงาน (EMPLOYEE)'}
                      </button>
                    </motion.form>
                  )}
                </AnimatePresence>

                <div className="pt-4 border-t border-[#E7E9E1] flex items-center justify-between gap-2 text-[13px] text-[#5C6258]">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#426B00] shrink-0" />
                    <span>ตัดข้อมูลลับอัตโนมัติก่อนส่ง AI</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPrivacyModal(true)}
                    className="font-semibold text-[#426B00] hover:underline whitespace-nowrap"
                  >
                    อ่าน PDPA
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </main>

      {showPrivacyModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pdpa-modal-title"
          onClick={() => setShowPrivacyModal(false)}
          className="fixed inset-0 z-50 bg-[#262626]/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[#E7E9E1] rounded-t-2xl sm:rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl"
          >
            <h3 id="pdpa-modal-title" className="text-lg font-semibold text-[#262626]">
              นโยบายความเป็นส่วนตัวและการประมวลผล AI (PDPA Notice)
            </h3>
            <div className="space-y-3 text-[13px] text-[#5C6258] leading-relaxed">
              <p>
                <strong className="text-[#262626]">1. การเก็บข้อมูลเท่าที่จำเป็น:</strong> ระบบเก็บเฉพาะชื่อ แผนก อีเมล และรายละเอียดคำขอที่จำเป็นต่อการให้บริการภายในองค์กร
              </p>
              <p>
                <strong className="text-[#262626]">2. การส่งข้อมูลไปยัง AI:</strong> ก่อนวิเคราะห์คำขอด้วย AI เซิร์ฟเวอร์จะคัดกรองและปิดบังเลขบัตรประชาชน อีเมล เบอร์โทรศัพท์ รหัสผ่าน และโทเคนความลับโดยอัตโนมัติ
              </p>
              <p>
                <strong className="text-[#262626]">3. ระยะเวลาการจัดเก็บ:</strong> คำขอที่ปิดงานแล้วจัดเก็บ 24 เดือน และบันทึกการตรวจสอบความปลอดภัย (Audit Log) จัดเก็บ 60 เดือน
              </p>
              <p>
                <strong className="text-[#262626]">4. สิทธิของเจ้าของข้อมูล:</strong> ผู้ใช้งานสามารถดาวน์โหลดสำเนาข้อมูลของตนหรือยื่นคำขอลบข้อมูลได้ตลอดเวลาผ่านเมนู Settings · PDPA
              </p>
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setShowPrivacyModal(false)}
                className="min-h-[42px] px-5 py-2 text-[13px] font-semibold bg-[#503D3D] text-white rounded-xl hover:bg-[#3B2C2C] transition-colors"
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
