import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  Layers,
  Lock,
  ShieldCheck,
  Workflow,
} from 'lucide-react';
import type { UserRole } from '../types/request';

interface PortfolioAboutViewProps {
  currentUserRole: UserRole;
  onNavigateTab: (tab: 'requests' | 'sops' | 'pdpa') => void;
}

const WORKFLOW_STEPS = [
  {
    title: 'รับคำร้องภาษาไทยและตรวจไฟล์',
    detail: 'พนักงานยื่นคำร้องเป็นภาษาไทยธรรมชาติพร้อมแนบหลักฐาน (เซิร์ฟเวอร์ตรวจ Magic Bytes ทุกไฟล์)',
    role: 'EMPLOYEE',
  },
  {
    title: 'ตัด PII และกัน Prompt Injection',
    detail: 'ระบบ Redact ข้อมูลส่วนบุคคล (เบอร์โทร อีเมล เลขบัตร) และตรวจจับ Prompt Injection ก่อนเรียก AI',
    role: 'SECURITY',
  },
  {
    title: 'AI คัดกรองและสรุปประเด็น',
    detail: 'AI วิเคราะห์หมวดหมู่ ความเร่งด่วน แผนกผู้รับผิดชอบ สรุปเรื่อง และร่างข้อความตอบกลับ',
    role: 'AI ENGINE',
  },
  {
    title: 'Human-in-the-Loop Review',
    detail: 'ผู้ดูแลระบบ (ADMIN) ตรวจสอบและยืนยันผลการคัดกรอง AI ก่อนเปลี่ยนสถานะเข้าคิวมอบหมาย',
    role: 'ADMIN',
  },
  {
    title: 'มอบหมายเจ้าหน้าที่เฉพาะแผนก',
    detail: 'ส่งต่อคำร้องไปยังเจ้าหน้าที่ (STAFF) เฉพาะผู้รับผิดชอบในแผนกที่เกี่ยวข้องตามสิทธิ์ RBAC',
    role: 'ADMIN',
  },
  {
    title: 'ดำเนินการและอัปเดตสถานะ',
    detail: 'เจ้าหน้าที่แก้ไขงานและอัปเดตสถานะพร้อมบันทึกประวัติการดำเนินงาน (Activity Log)',
    role: 'STAFF',
  },
  {
    title: 'แจ้งเตือนและเชื่อมโยงฐานความรู้',
    detail: 'แจ้งเตือนพนักงานแบบเรียลไทม์ และอัปเดตฐานความรู้ SOP เมื่อพบปัญหาที่เกิดซ้ำบ่อย',
    role: 'SYSTEM',
  },
  {
    title: 'ปิดงานตาม SLA และบันทึก Audit',
    detail: 'บันทึก Audit Log ทุกขั้นตอนและสรุปสถิติภาระงานรายแผนกเพื่อการปรับปรุงกระบวนการ',
    role: 'ANALYTICS',
  },
];

const BEFORE_AFTER_ITEMS = [
  {
    aspect: 'ช่องทางการรับเรื่อง',
    before: 'กระจัดกระจายในแชท อีเมล และเอกสารกระดาษ ทำให้ค้นหาย้อนหลังและติดตามได้ยาก',
    after: 'รวมคำร้องไว้ที่ศูนย์กลางเดียว พร้อมรหัสติดตามสถานะและประวัติกิจกรรมแบบเรียลไทม์',
  },
  {
    aspect: 'การคัดกรองและจัดหมวดหมู่',
    before: 'เจ้าหน้าที่ธุรการหรือ IT ต้องอ่านข้อความทั้งหมดเองเพื่อคัดแยกแผนกและระดับความเร่งด่วน',
    after: 'AI ช่วยเสนอหมวดหมู่ ความเร่งด่วน แผนกรับผิดชอบ และสรุปประเด็นให้อัตโนมัติก่อนผู้ดูแลยืนยัน',
  },
  {
    aspect: 'การจัดทำคู่มือปฏิบัติงาน (SOP)',
    before: 'ขั้นตอนการทำงานอยู่กับตัวบุคคล ขาดเอกสารอ้างอิงกลางเมื่อมีพนักงานใหม่',
    after: 'มีฐานความรู้ SOP กลาง และผู้ดูแลใช้ AI ช่วยร่าง SOP ใหม่จากปัญหาที่พบบ่อยได้ทันที',
  },
  {
    aspect: 'การกำกับดูแลความปลอดภัยและ PDPA',
    before: 'ส่งต่อข้อมูลพนักงานทั้งก้อนโดยไม่มีการควบคุมสิทธิ์การเข้าถึงหรือบันทึกการตรวจสอบ',
    after: 'บังคับสิทธิ์ RBAC บนเซิร์ฟเวอร์ Redact ข้อมูลก่อนส่ง AI เก็บ Audit Log และมีศูนย์คำขอตาม PDPA',
  },
];

const SLA_TARGETS = [
  { level: 'High (เร่งด่วนสูง)', hours: '4 ชั่วโมง', scope: 'ระบบหลักล่ม อุปกรณ์งานด่วน ไฟดับ น้ำรั่ว' },
  { level: 'Medium (ปานกลาง)', hours: '24 ชั่วโมง', scope: 'คำขอมาตรฐาน เบิกจ่าย เอกสาร HR สั่งซื้อทั่วไป' },
  { level: 'Low (ต่ำ)', hours: '72 ชั่วโมง', scope: 'สอบถามข้อมูล นัดหมายล่วงหน้า คำขอปรับปรุงทั่วไป' },
];

const TECH_STACK = [
  {
    title: 'Frontend & Visualization',
    detail: 'React 19 + TypeScript + Tailwind CSS v4 + Motion + Recharts + Lucide Icons',
    Icon: Layers,
  },
  {
    title: 'Backend API & Security',
    detail: 'Express + Node.js (TypeScript) + Zod Validation + bcrypt + HttpOnly Cookies + Rate Limiter',
    Icon: Lock,
  },
  {
    title: 'AI Workflow Engine',
    detail: 'Google Gemini (@google/genai) server-side proxy พร้อม Demo Rule-Based AI Fallback',
    Icon: Cpu,
  },
  {
    title: 'Governance & Compliance',
    detail: 'Server-side RBAC (EMPLOYEE / STAFF / ADMIN), Audit Trail, Magic-Byte Upload & PDPA Center',
    Icon: Database,
  },
];

export const PortfolioAboutView: React.FC<PortfolioAboutViewProps> = ({
  currentUserRole,
  onNavigateTab,
}) => {
  const [heroImageError, setHeroImageError] = useState(false);

  return (
    <div className="space-y-6">
      {/* Editorial Hero Banner */}
      <section className="bg-white border border-[#E7E9E1] rounded-2xl shadow-[0_1px_3px_rgba(38,38,38,0.04)] overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-2.5">
              <div className="text-[13px] font-medium text-[#426B00]">
                FlowDesk Operations Architecture · Workflow & Process Design
              </div>
              <h1 className="text-[26px] sm:text-[28px] font-semibold text-[#262626] leading-[1.25] tracking-tight">
                เวิร์กโฟลว์การบริหารจัดการคำร้องอัจฉริยะ
              </h1>
              <p className="text-[14px] text-[#5C6258] leading-relaxed max-w-2xl">
                ออกแบบกระบวนการรับเรื่อง คัดกรอง และส่งต่อคำร้องภายในองค์กรแบบครบวงจร 8 ขั้นตอน
                ผสาน AI ช่วยวิเคราะห์ควบคู่กับการกำกับดูแลโดยมนุษย์ (Human-in-the-Loop)
                และมาตรการคุ้มครองข้อมูลส่วนบุคคลตาม PDPA
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onNavigateTab('requests')}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-[13px] font-semibold text-white bg-[#426B00] hover:bg-[#355600] rounded-xl transition-colors whitespace-nowrap shrink-0 shadow-xs"
              >
                <span>เปิดคิวคำร้องทั้งหมด</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('sops')}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-[13px] font-semibold text-[#262626] bg-[#F5F6F0] hover:bg-[#EDF5DE] border border-[#E7E9E1] hover:border-[#CFE4A8] hover:text-[#426B00] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <span>เปิดฐานความรู้ SOP</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 relative aspect-[16/9] lg:aspect-auto min-h-[220px] bg-[#503D3D] overflow-hidden">
            {!heroImageError && (
              <img
                src="/src/assets/images/about_collaboration_scene_1797130951864.jpg"
                alt="ทีมงานร่วมกันวิเคราะห์กระบวนการและจัดการคำขอภายในองค์กร"
                referrerPolicy="no-referrer"
                onError={() => setHeroImageError(true)}
                className="w-full h-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#262626]/90 via-[#262626]/35 to-transparent flex flex-col justify-end p-5 text-white">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#CFE4A8]">
                Human-in-the-Loop Process Design
              </div>
              <div className="text-[14px] font-semibold mt-0.5 leading-snug">
                ผสานความเร็วของ AI เข้ากับการกำกับดูแลโดยผู้เชี่ยวชาญในองค์กร
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 8-Step Workflow Automation */}
      <section className="bg-white border border-[#E7E9E1] rounded-2xl shadow-[0_1px_3px_rgba(38,38,38,0.04)] overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[#E7E9E1] flex items-center gap-2.5">
          <Workflow className="w-4 h-4 text-[#76B900] shrink-0" />
          <h2 className="text-base sm:text-[18px] font-semibold text-[#262626]">
            ขั้นตอนการทำงานอัตโนมัติ 8 ขั้นตอน (End-to-End Workflow)
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 divide-y md:divide-x divide-[#E7E9E1]">
          {WORKFLOW_STEPS.map((step, index) => (
            <div key={step.title} className="p-5 space-y-1.5 hover:bg-[#F5F6F0] transition-colors">
              <div className="flex items-center justify-between gap-2 text-xs font-mono font-semibold">
                <span className="text-[#426B00] tabular-nums">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="text-[#503D3D]">{step.role}</span>
              </div>
              <div className="text-[14px] font-semibold text-[#262626]">{step.title}</div>
              <p className="text-[13px] text-[#5C6258] leading-relaxed">{step.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* SLA Targets */}
      <section className="bg-white border border-[#E7E9E1] rounded-2xl shadow-[0_1px_3px_rgba(38,38,38,0.04)] overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[#E7E9E1] flex items-center gap-2.5">
          <Clock className="w-4 h-4 text-[#76B900] shrink-0" />
          <h2 className="text-base sm:text-[18px] font-semibold text-[#262626]">
            มาตรฐานเวลาให้บริการ (SLA Targets)
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#E7E9E1] text-[13px]">
          {SLA_TARGETS.map((item) => (
            <div key={item.level} className="p-5 space-y-1.5">
              <div className="font-semibold text-[#262626] text-[14px]">{item.level}</div>
              <div className="text-lg font-semibold font-mono text-[#426B00]">{item.hours}</div>
              <p className="text-[#5C6258] leading-relaxed">{item.scope}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Before vs After Comparison */}
      <section className="bg-white border border-[#E7E9E1] rounded-2xl shadow-[0_1px_3px_rgba(38,38,38,0.04)] p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Bot className="w-4 h-4 text-[#76B900] shrink-0" />
          <h2 className="text-base sm:text-[18px] font-semibold text-[#262626]">
            เปรียบเทียบกระบวนการทำงาน: ก่อนปรับปรุง vs หลังใช้ระบบ (Before & After)
          </h2>
        </div>
        <div className="border border-[#E7E9E1] rounded-xl overflow-hidden divide-y divide-[#E7E9E1]">
          {BEFORE_AFTER_ITEMS.map((item) => (
            <div key={item.aspect} className="grid grid-cols-1 lg:grid-cols-12 text-[13px]">
              <div className="lg:col-span-3 p-4 bg-[#F5F6F0] font-semibold text-[#262626] border-b lg:border-b-0 lg:border-r border-[#E7E9E1]">
                {item.aspect}
              </div>
              <div className="lg:col-span-4 p-4 space-y-1 border-b lg:border-b-0 lg:border-r border-[#E7E9E1]">
                <div className="text-xs font-semibold text-[#737373]">ก่อนปรับปรุง (Manual)</div>
                <p className="text-[#5C6258] leading-relaxed">{item.before}</p>
              </div>
              <div className="lg:col-span-5 p-4 space-y-1 bg-[#EDF5DE]/55">
                <div className="text-xs font-semibold text-[#426B00]">หลังใช้ระบบ (AI-Assisted)</div>
                <p className="text-[#262626] leading-relaxed">{item.after}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Expected Benefits, Tech Stack, Limitations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="bg-white border border-[#E7E9E1] rounded-2xl shadow-[0_1px_3px_rgba(38,38,38,0.04)] p-6 space-y-3">
          <h2 className="text-[15px] font-semibold text-[#262626] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#2E9B62] shrink-0" />
            <span>ประโยชน์ที่คาดหวังเชิงกระบวนการ</span>
          </h2>
          <ul className="space-y-2 text-[13px] text-[#5C6258] list-disc pl-4 leading-relaxed">
            <li>ลดภาระงานคัดกรองและส่งต่อคำร้องซ้ำซ้อนระหว่างแผนก</li>
            <li>ช่วยให้คำร้องเร่งด่วนสูงได้รับการมองเห็นและจัดลำดับก่อน</li>
            <li>สร้างข้อมูลสถิติรายเดือนและจุดคอขวดรายแผนกเพื่อการปรับปรุงต่อเนื่อง</li>
            <li>ยกระดับการคุ้มครองข้อมูลส่วนบุคคล (PDPA) และตรวจสอบย้อนหลังได้ทุกการกระทำ</li>
          </ul>
        </section>

        <section className="bg-white border border-[#E7E9E1] rounded-2xl shadow-[0_1px_3px_rgba(38,38,38,0.04)] p-6 space-y-3">
          <h2 className="text-[15px] font-semibold text-[#262626] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#426B00] shrink-0" />
            <span>สถาปัตยกรรมและเทคโนโลยีที่ใช้</span>
          </h2>
          <div className="space-y-3">
            {TECH_STACK.map(({ title, detail, Icon }) => (
              <div key={title} className="flex items-start gap-2.5 text-[13px]">
                <Icon className="w-4 h-4 text-[#426B00] shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-[#262626]">{title}</div>
                  <div className="text-[#5C6258] leading-relaxed">{detail}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white border border-[#E7E9E1] rounded-2xl shadow-[0_1px_3px_rgba(38,38,38,0.04)] p-6 space-y-3">
          <h2 className="text-[15px] font-semibold text-[#262626] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#9A630E] shrink-0" />
            <span>ขอบเขตระบบและความปลอดภัย (Scope)</span>
          </h2>
          <ul className="space-y-2 text-[13px] text-[#5C6258] list-disc pl-4 leading-relaxed">
            <li>
              จัดเก็บข้อมูลในหน่วยความจำของเซิร์ฟเวอร์ (In-Memory Store) หากไม่ได้เชื่อมต่อ MongoDB —
              เมื่อรีสตาร์ตเซิร์ฟเวอร์ข้อมูลจะรีเซ็ตกลับเป็นชุดตัวอย่าง
            </li>
            <li>
              การทดสอบสลับบทบาท (EMPLOYEE / STAFF / ADMIN) ต้องเข้าสู่ระบบด้วยบัญชีจริงผ่านการยืนยันตัวตน
              เพื่อให้สอดคล้องกับหลักการ RBAC บนเซิร์ฟเวอร์
            </li>
            <li>
              ปัจจุบันคุณกำลังใช้งานในบทบาท <span className="font-mono font-semibold text-[#503D3D]">{currentUserRole}</span>{' '}
              — สามารถดูรายละเอียดสิทธิ์ความเป็นส่วนตัวได้ที่{' '}
              <button
                type="button"
                onClick={() => onNavigateTab('pdpa')}
                className="underline font-semibold text-[#426B00] hover:text-[#76B900]"
              >
                ศูนย์ข้อมูลส่วนบุคคล (PDPA)
              </button>
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
};
