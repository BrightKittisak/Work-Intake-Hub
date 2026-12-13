# AI-Powered Employee Request Management

ระบบบริหารจัดการคำขอพนักงานอัจฉริยะ (Portfolio & Enterprise Security Architecture) สำหรับสาธิตการทำงานด้าน **Process Redesign**, **AI-Assisted Workflow Automation** และ **Production-Minded Application Security** ในตำแหน่ง **Process & AI Officer**

---

## ความสามารถหลัก (Key Features)

1. **ศูนย์รับและติดตามคำขอพนักงาน (Employee Request Workflow)**
   - รองรับการยื่นคำขอภาษาไทยธรรมชาติ แนบไฟล์หลักฐาน (ตรวจสอบ Magic Bytes ขนาดไม่เกิน 2MB)
   - ค้นหา กรองตามสถานะ หมวดหมู่ แผนก ความเร่งด่วน และเรียงลำดับตามวันที่
   - แสดง Progress Workflow 6 ขั้นตอน ประวัติการดำเนินงาน (Activity Timeline) และช่องทางสื่อสารภายในคำขอ
2. **AI Request Analysis Engine (Demo AI & Live Gemini AI)**
   - วิเคราะห์หมวดหมู่ ความเร่งด่วน แผนกรับผิดชอบ สรุปประเด็น แนวทางแก้ไข ร่างข้อความตอบกลับ และคำสำคัญที่ตรวจพบ
   - **AI Security Controls:** ปิดบังข้อมูลส่วนบุคคล/ความลับ (`redactPiiForAi`) และตรวจจับ Prompt Injection ก่อนส่งข้อความให้ AI รวมถึงไม่ให้ AI อนุมัติหรือปิดงานแทนมนุษย์
3. **แดชบอร์ดสถิติและข้อเสนอแนะเชิงกระบวนการ (Analytics & Insights)**
   - 5 KPI Summary Cards, กราฟสัดส่วนหมวดหมู่ (Pie Chart), ภาระงานรายแผนก (Bar Chart), แนวโน้มรายเดือน (Line Chart), กิจกรรมล่าสุด, ปัญหาที่พบบ่อย และส่งออก CSV (ป้องกัน CSV Formula Injection)
4. **ฐานความรู้และขั้นตอนปฏิบัติงานมาตรฐาน (SOP Knowledge Base)**
   - แสดงคู่มือ SOP ฉบับเผยแพร่ให้ทุกบทบาทเข้าดูได้ พร้อมรายละเอียดวัตถุประสงค์ ขั้นตอน ข้อมูลที่ต้องเตรียม และผลลัพธ์
   - ผู้ดูแลระบบ (`ADMIN`) สามารถสั่ง AI ช่วยร่าง SOP ใหม่และตรวจสอบอนุมัติก่อนเผยแพร่
5. **ความปลอดภัยระดับเซิร์ฟเวอร์และ PDPA (Server-Side Security & Compliance)**
   - ยืนยันตัวตนด้วย `bcrypt` + `HttpOnly; Secure; SameSite=None; Partitioned` Cookies + Sliding/Absolute Session Timeout + Account Lockout
   - บังคับสิทธิ์ **RBAC** บน Backend (`EMPLOYEE`, `STAFF`, `ADMIN`) พร้อมป้องกัน IDOR, CSRF, NoSQL/Prototype Pollution และ Rate Limiting
   - บันทึก **Audit Logs** สำหรับเหตุการณ์สำคัญด้านการเข้าถึงและบริหารจัดการ
   - มีหน้า **PDPA Privacy Center** สำหรับดาวน์โหลดข้อมูลส่วนบุคคล (JSON) และยื่นคำขอเข้าถึง/ลบข้อมูล

---

## การติดตั้งและเริ่มต้นใช้งาน (Local Setup)

### 1. ติดตั้ง Dependencies
```bash
npm install
```

### 2. ตั้งค่าตัวแปรแวดล้อม (Optional)
คัดลอกไฟล์ `.env.example` เป็น `.env` หากต้องการเชื่อมต่อ **MongoDB** หรือ **Live Gemini AI**:
```env
MONGODB_URI=""               # ใส่ Connection String ของ MongoDB เพื่อเก็บข้อมูลถาวร (เว้นว่างเพื่อใช้โหมด Demo Memory)
MONGODB_DB_NAME="employee_request_db"
GEMINI_API_KEY=""            # เว้นว่างไว้เพื่อใช้ Demo Rule-Based AI หรือใส่คีย์เพื่อใช้ Gemini API ผ่าน Server Proxy
AI_MODE="auto"               # auto | demo
ADMIN_BOOTSTRAP_PASSCODE=""  # (ตัวเลือก) รหัสยืนยันการตั้งค่าผู้ดูแลครั้งแรก
SESSION_IDLE_MINUTES="120"
```

### 3. ความสามารถเพิ่มเติมที่อัปเกรดแล้ว
- **MongoDB Persistence:** เมื่อระบุ `MONGODB_URI` ระบบจะสร้าง Index (รวมถึง TTL Index สำหรับ Session) และซิงก์คำขอ ผู้ใช้ เซสชัน SOP คำขอ PDPA และ Audit Logs ลง MongoDB อัตโนมัติ
- **SLA Tracking:** ติดตามเวลาเป้าหมายอัตโนมัติตามระดับความเร่งด่วน (`High` 4 ชม. / `Medium` 24 ชม. / `Low` 72 ชม.) พร้อมอัตราปิดงานทัน SLA ในหน้า Analytics
- **Server-Side Pagination & Account Controls:** แบ่งหน้าและกรองคำขอฝั่งเซิร์ฟเวอร์, ผู้ใช้เปลี่ยนรหัสผ่านเองได้ (พร้อมยกเลิกเซสชันอื่นอัตโนมัติ), และผู้ดูแลสามารถระงับ/เปิดใช้งาน หรือปลดล็อกบัญชีได้ทันที

### 4. รันแอปพลิเคชันโหมดพัฒนา (Dev Server บนพอร์ต 3000)
```bash
npm run dev
```

### 5. ทดสอบ Build และ Security Unit/Integration Tests
```bash
npx tsx --test tests/security.unit.test.ts tests/security.integration.test.ts
npm run build
npm start
```

---

## วิธีทดสอบบทบาทผู้ใช้งานทั้ง 3 ระดับ (EMPLOYEE / STAFF / ADMIN)

เพื่อความปลอดภัยของระบบ (ไม่มีการ Bypass การเข้าสู่ระบบหรือฝังรหัสผ่านตายตัวในโค้ด):

1. เมื่อเปิดแอปครั้งแรก ระบบจะแสดงหน้า **ตั้งค่าผู้ดูแลระบบครั้งแรก (First-Run Workspace Setup)**
2. กรอกชื่อ อีเมล และตั้งรหัสผ่านสำหรับผู้ดูแลระบบ (`ADMIN`) ความยาวอย่างน้อย 10 ตัวอักษร (มีตัวพิมพ์ใหญ่ เล็ก ตัวเลข และสัญลักษณ์)
3. ติ๊กเลือก **"สร้างบัญชีพนักงานและเจ้าหน้าที่ตัวอย่างพร้อมกำหนดรหัสผ่านทดสอบ"** แล้วตั้งรหัสผ่านสำหรับบัญชี `STAFF` และ `EMPLOYEE` จากนั้นกดยืนยัน
4. ทดสอบสลับบทบาทโดยกด **ออกจากระบบ** แล้วเข้าสู่ระบบด้วยอีเมลที่สร้างไว้:
   - **ADMIN**: ดูคำขอทั้งหมด มอบหมายงานให้ Staff จัดการหมวดหมู่/แผนก ดูสถิติ/Audit Logs ร่างและอนุมัติ SOP จัดการคำขอ PDPA
   - **STAFF** (`kittipong.staff@company.local`, `porntip.staff@company.local`): เห็นเฉพาะคำขอที่ได้รับมอบหมายและอัปเดตสถานะงาน
   - **EMPLOYEE** (`onnanong.emp@company.local`, `thanaphon.emp@company.local`) หรือสมัครสมาชิกใหม่: ยื่นคำขอใหม่ ดู/แก้ไข/ลบเฉพาะคำขอของตนเอง (สถานะ `รอตรวจสอบ`) และดูคู่มือ SOP

---

## เอกสารด้านความปลอดภัยเพิ่มเติม

- [`docs/SECURE_CONFIGURATION.md`](docs/SECURE_CONFIGURATION.md) — การตั้งค่า Environment, Secrets และ Cookie/CSP
- [`docs/PRODUCTION_CHECKLIST.md`](docs/PRODUCTION_CHECKLIST.md) — รายการตรวจสอบก่อนขึ้นระบบจริง (HTTPS, Persistent DB, Monitoring)
- [`docs/SECURITY_TESTING.md`](docs/SECURITY_TESTING.md) — แผนและผลทดสอบด้านความปลอดภัย (IDOR, RBAC, XSS, CSRF, Upload)
- [`docs/SECURITY_IMPLEMENTATION_REPORT.md`](docs/SECURITY_IMPLEMENTATION_REPORT.md) — สรุปสถาปัตยกรรมความปลอดภัยฉบับสมบูรณ์
