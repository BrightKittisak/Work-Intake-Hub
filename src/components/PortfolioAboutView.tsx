import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Briefcase,
  CheckCircle2,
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
  'พนักงานยื่นคำขอเป็นภาษาไทยธรรมชาติพร้อมแนบหลักฐาน (ตรวจสอบ Magic Bytes)',
  'ระบบ Redact ข้อมูลส่วนบุคคล (PII) และตรวจจับ Prompt Injection ก่อนเรียก AI',
  'AI วิเคราะห์หมวดหมู่ ความเร่งด่วน แผนกผู้รับผิดชอบ สรุปเรื่อง และร่างข้อความตอบกลับ',
  'ผู้ดูแลระบบ (ADMIN) ตรวจสอบและยืนยันผลการคัดกรอง (Human-in-the-Loop)',
  'มอบหมายงานไปยังเจ้าหน้าที่ (STAFF) เฉพาะผู้รับผิดชอบในแผนกที่เกี่ยวข้อง',
  'เจ้าหน้าที่ดำเนินการและอัปเดตสถานะพร้อมบันทึกประวัติการดำเนินงาน (Activity Log)',
  'แจ้งเตือนพนักงานและอัปเดตฐานความรู้ SOP เมื่อพบปัญหาที่เกิดซ้ำบ่อย',
  'บันทึก Audit Log และสรุปสถิติภาระงานรายแผนกเพื่อการปรับปรุงกระบวนการ (Continuous Improvement)',
];

const BEFORE_AFTER_ITEMS = [
  {
    aspect: 'ช่องทางการรับเรื่อง',
    before: 'กระจัดกระจายในแชท อีเมล และเอกสารกระดาษ ทำให้ค้นหาย้อนหลังและติดตามได้ยาก',
    after: 'รวมคำขอไว้ที่ศูนย์กลางเดียว พร้อมรหัสติดตามสถานะและประวัติกิจกรรมแบบเรียลไทม์',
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

const TECH_STACK = [
  {
    title: 'Frontend & Visualization',
    detail: 'React 19 + TypeScript + Tailwind CSS v4 + Recharts + Lucide Icons',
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
  return (
    <div className="space-y-6">
      {/* Hero Summary */}
      <section className="bg-white border border-[#E5E6DE] rounded-xl p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-mono font-semibold text-[#4B7A00]">
              <Briefcase className="w-4 h-4" />
              <span>PORTFOLIO CASE STUDY · PROCESS & AI OFFICER</span>
            </div>
            <h1 className="text-xl font-bold text-[#2A2222]">
              ระบบบริหารจัดการคำขอพนักงานอัจฉริยะ (AI-Powered Employee Request Management)
            </h1>
            <p className="text-xs text-[#503B3B] leading-relaxed">
              โครงการตัวอย่างสำหรับตำแหน่ง Process & AI Officer ที่ออกแบบขึ้นเพื่อแสดงแนวทางการประยุกต์ใช้
              AI ร่วมกับการออกแบบกระบวนการทำงาน (Business Process Redesign)
              และสถาปัตยกรรมความปลอดภัยระดับองค์กร เพื่อช่วยลดงานคัดกรองซ้ำซ้อน
              เพิ่มความโปร่งใสในการติดตามงาน และสนับสนุนการตัดสินใจของผู้บริหารจากข้อมูลจริง
            </p>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTab('requests')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#4B7A00] hover:bg-[#3D6400] rounded-lg"
            >
              <span>ทดลองใช้งานคิวคำขอ</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('sops')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#2A2222] bg-[#F8F9F4] hover:bg-[#E5E6DE]/60 border border-[#E5E6DE] rounded-lg"
            >
              <span>เปิดฐานความรู้ SOP</span>
            </button>
          </div>
        </div>
      </section>

      {/* Problem & Solution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#E5E6DE] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#2A2222]">
            1. ปัญหาทางธุรกิจที่พบในองค์กร (Business Problem)
          </h2>
          <ul className="space-y-2 text-xs text-[#503B3B] list-disc pl-4 leading-relaxed">
            <li>
              คำขอภายในองค์กร (เช่น แจ้งซ่อม IT, สอบถามสวัสดิการ HR, เบิกจ่ายบัญชี, จัดซื้อ)
              ถูกส่งผ่านหลายช่องทาง ทำให้ตกหล่นและไม่สามารถวัดระยะเวลาให้บริการได้ชัดเจน
            </li>
            <li>
              ผู้ดูแลหรือทีมรับเรื่องต้องเสียเวลาอ่านข้อความภาษาธรรมชาติเพื่อจัดหมวดหมู่ ประเมินความเร่งด่วน
              และส่งต่อให้ถูกแผนกด้วยตนเอง
            </li>
            <li>
              ปัญหาเดิมที่เกิดซ้ำไม่มีการรวบรวมเป็นแนวทางมาตรฐาน (SOP)
              ทำให้เจ้าหน้าที่ต้องตอบคำถามเดิมซ้ำๆ และไม่มีข้อมูลเชิงปริมาณเพื่อปรับปรุงกระบวนการ
            </li>
          </ul>
        </section>

        <section className="bg-white border border-[#E5E6DE] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#2A2222]">
            2. แนวทางแก้ไขและการประยุกต์ใช้ AI (Solution & AI Safeguards)
          </h2>
          <ul className="space-y-2 text-xs text-[#503B3B] list-disc pl-4 leading-relaxed">
            <li>
              <strong className="text-[#2A2222]">Structured Intake + AI Triage:</strong>{' '}
              ให้พนักงานพิมพ์อธิบายปัญหาเป็นภาษาไทยธรรมชาติ จากนั้น AI วิเคราะห์หมวดหมู่ ความเร่งด่วน
              แผนกที่ควรรับผิดชอบ สรุปประเด็น และร่างคำตอบเบื้องต้นให้เจ้าหน้าที่
            </li>
            <li>
              <strong className="text-[#2A2222]">Demo AI vs Live AI:</strong>{' '}
              รองรับการทำงานทั้งแบบ Rule-Based Demo AI (ไม่ต้องเสียค่า API ก็สาธิตได้ครบทุกขั้นตอน)
              และเชื่อมต่อ Gemini API ผ่าน Server-side Proxy เมื่อตั้งค่าคีย์
            </li>
            <li>
              <strong className="text-[#2A2222]">Human-in-the-Loop & PII Redaction:</strong>{' '}
              ระบบปิดบังข้อมูลส่วนบุคคล (เบอร์โทร, อีเมล, เลขบัตร) ก่อนส่งให้ AI ภายนอก
              และห้ามไม่ให้ AI อนุมัติหรือปิดคำขอแทนผู้ดูแลโดยอัตโนมัติ
            </li>
          </ul>
        </section>
      </div>

      {/* 8-Step Workflow Automation */}
      <section className="bg-white border border-[#E5E6DE] rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Workflow className="w-4 h-4 text-[#4B7A00]" />
          <h2 className="text-sm font-bold text-[#2A2222]">
            3. ขั้นตอนการทำงานอัตโนมัติ 8 ขั้นตอน (End-to-End Workflow)
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {WORKFLOW_STEPS.map((step, index) => (
            <div
              key={step}
              className="bg-[#F8F9F4] border border-[#E5E6DE] rounded-lg p-3.5 space-y-1.5"
            >
              <div className="font-mono tabular-nums text-[11px] font-bold text-[#4B7A00]">
                STEP {String(index + 1).padStart(2, '0')}
              </div>
              <p className="text-xs text-[#2A2222] leading-relaxed">{step}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Before vs After Comparison */}
      <section className="bg-white border border-[#E5E6DE] rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Bot className="w-4 h-4 text-[#4B7A00]" />
          <h2 className="text-sm font-bold text-[#2A2222]">
            4. เปรียบเทียบกระบวนการทำงาน: ก่อนปรับปรุง vs หลังใช้ระบบ (Before & After)
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {BEFORE_AFTER_ITEMS.map((item) => (
            <div
              key={item.aspect}
              className="border border-[#E5E6DE] rounded-lg overflow-hidden"
            >
              <div className="px-4 py-2.5 bg-[#F8F9F4] border-b border-[#E5E6DE] text-xs font-semibold text-[#2A2222]">
                {item.aspect}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E6DE] text-xs">
                <div className="p-3.5 space-y-1">
                  <div className="text-[11px] font-semibold text-[#503B3B]">ก่อนปรับปรุง (Manual)</div>
                  <p className="text-[#503B3B] leading-relaxed">{item.before}</p>
                </div>
                <div className="p-3.5 space-y-1 bg-[#75B900]/5">
                  <div className="text-[11px] font-semibold text-[#4B7A00]">หลังใช้ระบบ (AI-Assisted)</div>
                  <p className="text-[#2A2222] leading-relaxed">{item.after}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Expected Benefits, Tech Stack, Limitations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="bg-white border border-[#E5E6DE] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#2A2222] flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-[#4B7A00]" />
            <span>ประโยชน์ที่คาดหวังเชิงกระบวนการ</span>
          </h2>
          <ul className="space-y-2 text-xs text-[#503B3B] list-disc pl-4 leading-relaxed">
            <li>ลดภาระงานคัดกรองและส่งต่อคำขอซ้ำซ้อนระหว่างแผนก</li>
            <li>ช่วยให้คำขอเร่งด่วนสูงได้รับการมองเห็นและจัดลำดับก่อน</li>
            <li>สร้างข้อมูลสถิติรายเดือนและจุดคอขวดรายแผนกเพื่อการปรับปรุงต่อเนื่อง</li>
            <li>ยกระดับการคุ้มครองข้อมูลส่วนบุคคล (PDPA) และตรวจสอบย้อนหลังได้ทุกการกระทำ</li>
          </ul>
        </section>

        <section className="bg-white border border-[#E5E6DE] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#2A2222] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#4B7A00]" />
            <span>สถาปัตยกรรมและเทคโนโลยีที่ใช้</span>
          </h2>
          <div className="space-y-2.5">
            {TECH_STACK.map(({ title, detail, Icon }) => (
              <div key={title} className="flex items-start gap-2.5 text-xs">
                <Icon className="w-4 h-4 text-[#4B7A00] shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-[#2A2222]">{title}</div>
                  <div className="text-[#503B3B]">{detail}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white border border-[#E5E6DE] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#2A2222] flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-700" />
            <span>ข้อจำกัดของเวอร์ชันสาธิต (Project Scope)</span>
          </h2>
          <ul className="space-y-2 text-xs text-[#503B3B] list-disc pl-4 leading-relaxed">
            <li>
              จัดเก็บข้อมูลในหน่วยความจำของเซิร์ฟเวอร์ (In-Memory Store) สำหรับการสาธิต —
              เมื่อรีสตาร์ตเซิร์ฟเวอร์ข้อมูลจะรีเซ็ตกลับเป็นชุดตัวอย่าง
            </li>
            <li>
              การทดสอบสลับบทบาท (EMPLOYEE / STAFF / ADMIN) ต้องเข้าสู่ระบบด้วยบัญชีจริงผ่านการยืนยันตัวตน
              เพื่อให้สอดคล้องกับหลักการ RBAC บนเซิร์ฟเวอร์
            </li>
            <li>
              ปัจจุบันคุณกำลังใช้งานในบทบาท <span className="font-mono font-semibold text-[#2A2222]">{currentUserRole}</span>{' '}
              — สามารถดูรายละเอียดสิทธิ์ความเป็นส่วนตัวได้ที่เมนู{' '}
              <button
                type="button"
                onClick={() => onNavigateTab('pdpa')}
                className="underline font-semibold text-[#4B7A00]"
              >
                ความเป็นส่วนตัว (PDPA)
              </button>
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
};
