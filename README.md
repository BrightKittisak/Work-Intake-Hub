# Work Intake Hub — AI-Powered Employee Request Management

ระบบบริหารจัดการคำขอพนักงานอัจฉริยะ (Enterprise Workflow & Security Architecture) สำหรับสาธิตการทำงานด้าน **Process Redesign**, **AI-Assisted Workflow Automation** และ **Production-Minded Application Security** ในตำแหน่ง **Process & AI Officer**

---

## ความสามารถหลัก (Key Features)

1. **ศูนย์รับและติดตามคำขอพนักงาน (Employee Request Workflow)**
   - รองรับการยื่นคำขอภาษาไทยธรรมชาติ แนบไฟล์หลักฐาน (ตรวจสอบ Magic Bytes ขนาดไม่เกิน 2MB พร้อมจัดเก็บไฟล์สำรองลง MongoDB)
   - ค้นหา กรองตามสถานะ หมวดหมู่ แผนก ความเร่งด่วน ช่วงวันที่ และเรียงลำดับ พร้อม Server-Side Pagination
   - แสดง Progress Workflow 6 ขั้นตอน, Activity Timeline, ช่องทางสื่อสารภายในคำขอ และอัปเดตสถานะอัตโนมัติ (Background Sync)
2. **AI Request Analysis Engine (Live Gemini AI & Demo AI)**
   - วิเคราะห์หมวดหมู่ ความเร่งด่วน แผนกรับผิดชอบ สรุปประเด็น แนวทางแก้ไข ร่างข้อความตอบกลับ และคำสำคัญที่ตรวจพบ
   - ผู้ดูแลระบบ (`ADMIN`) สามารถกด **วิเคราะห์ซ้ำด้วย AI** บนคำขอเดิมได้ โดยต้องตรวจสอบยืนยันผลใหม่อีกครั้ง
   - **AI Security Controls (Human-in-the-Loop):** ปิดบังข้อมูลส่วนบุคคล/ความลับ (`redactPiiForAi`) และตรวจจับ Prompt Injection ก่อนส่งข้อความให้ AI รวมถึงไม่ให้ AI อนุมัติหรือปิดงานแทนมนุษย์
3. **แดชบอร์ดสถิติและข้อเสนอแนะเชิงกระบวนการ (Analytics & SLA Insights)**
   - 5 KPI Summary Cards, กราฟสัดส่วนหมวดหมู่ (Pie Chart), ภาระงานรายแผนก (Bar Chart), แนวโน้มรายเดือน (Line Chart), ปัญหาที่พบบ่อย และการติดตาม **SLA Target** (`High` 4 ชม. / `Medium` 24 ชม. / `Low` 72 ชม.)
   - ส่งออกรายงาน CSV พร้อมป้องกัน CSV Formula Injection
4. **ฐานความรู้และขั้นตอนปฏิบัติงานมาตรฐาน (SOP Knowledge Base)**
   - แสดงคู่มือ SOP ฉบับเผยแพร่ให้ทุกบทบาทเข้าดูได้ พร้อมรายละเอียดวัตถุประสงค์ ขั้นตอน ข้อมูลที่ต้องเตรียม และผลลัพธ์
   - ผู้ดูแลระบบ (`ADMIN`) สามารถสั่ง AI ช่วยร่าง SOP ใหม่และตรวจสอบอนุมัติก่อนเผยแพร่
5. **การกำกับดูแลผู้ใช้ ความปลอดภัยระดับเซิร์ฟเวอร์ และ PDPA (Security & Compliance)**
   - ยืนยันตัวตนด้วย `bcrypt` + `HttpOnly; Secure; SameSite=None; Partitioned` Cookies + Sliding/Absolute Session Timeout + Account Lockout
   - บังคับสิทธิ์ **RBAC** บน Backend (`EMPLOYEE`, `STAFF`, `ADMIN`) พร้อมป้องกัน IDOR, CSRF, NoSQL/Prototype Pollution และ Rate Limiting
   - ผู้ดูแลระบบสามารถสร้างบัญชี ระงับ/เปิดใช้งาน ปลดล็อก และ **รีเซ็ตรหัสผ่านชั่วคราวให้พนักงาน/เจ้าหน้าที่** (พร้อมตัดเซสชันเดิมทันที)
   - **PDPA Privacy Center & Automated Retention:** ดาวน์โหลดข้อมูลส่วนบุคคล (JSON), ยื่นคำขอใช้สิทธิ Access/Erasure และมีระบบล้างข้อมูลระบุตัวตนอัตโนมัติเมื่อครบ **24 เดือน** (คำขอที่ปิดแล้ว) / **60 เดือน** (Audit Logs) ทุก 6 ชั่วโมง
   - **Multi-Instance Sync & Operational Webhook:** ซิงก์ข้อมูลและเซสชันข้ามหลายอินสแตนซ์ผ่าน MongoDB Revision Counter และรองรับ Webhook แจ้งเตือนสถานะงานแบบไม่ส่ง PII (บังคับ HTTPS + Anti-SSRF)

---

## บัญชีสำหรับผู้ตรวจงาน / ทดสอบระบบ (Demo Credentials)

เพื่อความปลอดภัยของระบบ ไม่มีการฝังรหัสผ่านจริงลงในซอร์สโค้ดหรือ Repository สาธารณะ ผู้ตรวจงานสามารถเลือกทดสอบได้ 2 วิธีดังนี้:

### วิธีที่ 1: ทดสอบบน Live URL ของผู้พัฒนา (กรณีกำหนดรหัสผ่านไว้แล้ว)
- **URL หน้าเข้าสู่ระบบ:** ใช้ URL ของแอปที่เผยแพร่
- **Admin Username (Email):** `admin@company.local`
- **Admin Password:** `<ขอรับรหัสผ่านสำหรับผู้ตรวจงานจากเจ้าของโปรเจกต์>`
- **บัญชีทดสอบบทบาทอื่น (หากเปิดใช้งาน Demo Accounts):**
  - **STAFF (ฝ่ายไอที):** `kittipong.staff@company.local`
  - **STAFF (ฝ่ายบัญชี):** `porntip.staff@company.local`
  - **EMPLOYEE:** `onnanong.emp@company.local`, `thanaphon.emp@company.local` *(หรือกดแท็บ "ลงทะเบียนใหม่" เพื่อสร้างบัญชีพนักงานทดสอบเองได้ทันที)*

### วิธีที่ 2: รันทดสอบด้วยตนเองในเครื่อง (Local Setup / Fresh Database)
- **แบบตั้งค่าผ่านหน้าเว็บ (แนะนำ):** รันแอปโดยไม่ใส่ `ADMIN_BOOTSTRAP_PASSCODE` ระบบจะแสดงหน้า **First-Run Workspace Setup** ให้ตั้งชื่อ อีเมล รหัสผ่านของ `ADMIN` รวมถึงติ๊กสร้างบัญชี `STAFF` และ `EMPLOYEE` ตัวอย่างได้ในขั้นตอนเดียว
- **แบบตั้งค่าล่วงหน้าผ่าน `.env`:** กำหนด `ADMIN_BOOTSTRAP_PASSCODE="DemoAdmin#2026"` (ความยาว 10+ ตัวอักษร ครบพิมพ์ใหญ่/เล็ก/ตัวเลข/สัญลักษณ์) แล้วเข้าสู่ระบบทันทีด้วย:
  - **Username (Email):** `admin@company.local`
  - **Password:** ค่าที่กำหนดใน `ADMIN_BOOTSTRAP_PASSCODE`

---

## การติดตั้งและเริ่มต้นใช้งาน (Local Setup)

### 1. ติดตั้ง Dependencies
```bash
npm install
```

### 2. ตั้งค่าตัวแปรแวดล้อม (Optional)
คัดลอกไฟล์ `.env.example` เป็น `.env` (หรือใส่ใน **Secrets** หากใช้งานบน Cloud/AI Studio):
```env
ADMIN_BOOTSTRAP_PASSCODE=""  # (ตัวเลือก) รหัสผ่านเริ่มต้นของ admin@company.local (10+ ตัวอักษร)
AI_MODE="auto"               # auto | demo
GEMINI_API_KEY=""            # เว้นว่างเพื่อใช้ Demo AI หรือใส่คีย์เพื่อใช้ Gemini AI ผ่าน Server Proxy
MONGODB_DB_NAME="employee_request_db"
MONGODB_URI=""               # ใส่ Connection String ของ MongoDB เพื่อเก็บข้อมูลถาวร (เว้นว่างเพื่อใช้ Memory)
NOTIFICATION_WEBHOOK_URL=""  # (ตัวเลือก) HTTPS Webhook URL สำหรับแจ้งเตือนสถานะงาน (ไม่ส่ง PII)
SESSION_IDLE_MINUTES="120"
```

### 3. รันแอปพลิเคชันโหมดพัฒนา (Dev Server บนพอร์ต 3000)
```bash
npm run dev
```

### 4. ทดสอบ Build, Lint, Unit/Integration Tests และโหมด Production
```bash
npm run lint
npx tsx --test tests/*.test.ts
npm run build
npm start
```

---

## สรุปสิทธิ์การทดสอบทั้ง 3 บทบาท (RBAC Walkthrough)

1. **EMPLOYEE (`onnanong.emp@company.local` หรือสมัครใหม่):** ยื่นคำขอใหม่ แนบไฟล์ภาพ/PDF ดูผลวิเคราะห์เบื้องต้น แก้ไข/ลบเฉพาะคำขอของตนเอง (สถานะ `รอตรวจสอบ`) ตอบคอมเมนต์ ดูคู่มือ SOP และดาวน์โหลดข้อมูล PDPA ของตนเอง
2. **STAFF (`kittipong.staff@company.local`):** ดูเฉพาะคำขอที่ได้รับมอบหมาย อัปเดตสถานะเป็น `กำลังดำเนินการ` / `รอข้อมูลเพิ่มเติม` / `เสร็จสิ้น` และสื่อสารกับผู้แจ้ง
3. **ADMIN (`admin@company.local`):** ดูคำขอทั้งหมด ยืนยันผลวิเคราะห์ AI / สั่ง AI วิเคราะห์ซ้ำ มอบหมายแผนกและเจ้าหน้าที่ จัดการหมวดหมู่/หน่วยงาน จัดการบัญชีผู้ใช้และรีเซ็ตรหัสผ่าน ตรวจสอบ Analytics & Audit Logs ร่างและอนุมัติ SOP รวมถึงจัดการคำขอและรอบจัดเก็บข้อมูล PDPA

---

## เอกสารด้านความปลอดภัยเพิ่มเติม

- [`docs/SECURE_CONFIGURATION.md`](docs/SECURE_CONFIGURATION.md) — การตั้งค่า Environment, Secrets และ Cookie/CSP
- [`docs/PRODUCTION_CHECKLIST.md`](docs/PRODUCTION_CHECKLIST.md) — รายการตรวจสอบก่อนขึ้นระบบจริง (HTTPS, Persistent DB, Monitoring)
- [`docs/SECURITY_TESTING.md`](docs/SECURITY_TESTING.md) — แผนและผลทดสอบด้านความปลอดภัย (IDOR, RBAC, XSS, CSRF, Upload)
- [`docs/SECURITY_IMPLEMENTATION_REPORT.md`](docs/SECURITY_IMPLEMENTATION_REPORT.md) — สรุปสถาปัตยกรรมความปลอดภัยฉบับสมบูรณ์
