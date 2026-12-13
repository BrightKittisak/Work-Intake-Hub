import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApp } from '../server/app';
import { AppStore } from '../server/store';
import { analyzeRequestWithDemoAI, computeOperationalInsights } from '../src/lib/aiEngine';
import { buildRequestsCsv } from '../src/lib/csv';
import { getWorkflowProgress } from '../src/lib/workflow';
import type { EmployeeRequest } from '../src/types/request';

class CookieJar {
  private cookies = new Map<string, string>();

  capture(res: Response): void {
    const setCookie = res.headers.get('set-cookie');
    if (!setCookie) return;
    const [pair] = setCookie.split(';');
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) return;
    const name = pair.slice(0, eqIdx).trim();
    const value = pair.slice(eqIdx + 1).trim();
    if (!value) {
      this.cookies.delete(name);
    } else {
      this.cookies.set(name, value);
    }
  }

  header(): string {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }
}

async function reqJson(
  baseUrl: string,
  jar: CookieJar | null,
  method: string,
  pathname: string,
  body?: unknown,
) {
  const headers: Record<string, string> = {};
  if (method !== 'GET') headers['X-Requested-With'] = 'XMLHttpRequest';
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (jar && jar.header()) headers['Cookie'] = jar.header();

  const res = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (jar) jar.capture(res);
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { res, json, text };
}

test('Demo AI word-boundary classification avoids substring false positives', () => {
  const notebookIssue = analyzeRequestWithDemoAI({
    title: 'Notebook ไม่สามารถเชื่อมต่อ Wi-Fi ได้',
    description: 'เปิดเครื่องแล้วเชื่อมต่ออินเทอร์เน็ตไม่ได้เลยครับ ด่วน',
    employeeDepartment: 'ฝ่ายขายและการตลาด (Sales & Marketing)',
  });
  assert.equal(notebookIssue.category, 'IT Support');
  assert.equal(notebookIssue.priority, 'High');
  assert.equal(notebookIssue.matchedKeywords.includes('ot'), false);

  const creditFinance = analyzeRequestWithDemoAI({
    title: 'Credit note and receipt verification',
    description: 'ขอตรวจสอบใบเสร็จรับเงินและเอกสารเบิกจ่ายรอบเดือนนี้ ไม่ด่วน',
  });
  assert.equal(creditFinance.category, 'Accounting & Finance');
  assert.equal(creditFinance.priority, 'Low');
  assert.equal(creditFinance.matchedKeywords.includes('it'), false);

  const printerIssue = analyzeRequestWithDemoAI({
    title: 'Printer ชั้น 3 เปิดใช้งานไม่ได้',
    description: 'เครื่องพิมพ์ส่วนกลางไฟแดงค้างและพิมพ์ไม่ออก',
  });
  assert.equal(printerIssue.category, 'IT Support');
  assert.equal(printerIssue.summary.includes('ไม่สามารถเปิดใช้งานเครื่องคอมพิวเตอร์ได้'), false);
});

test('CSV export neutralizes formula injection and preserves SLA/AI metadata', () => {
  const sample: EmployeeRequest = {
    id: 'REQ-2026-099',
    title: '=CMD("calc")',
    description: '+SUM(A1:A2)',
    employeeId: 'usr-emp-1',
    employeeName: '@attacker',
    employeeDepartment: 'ฝ่ายไอที',
    category: 'IT Support',
    priority: 'High',
    status: 'เสร็จสิ้น',
    assignedDepartment: '+SUM(A1:A2)',
    assignedStaffId: 'usr-staff-it-1',
    assignedStaff: 'กิตติพงษ์ ไอที',
    attachment: null,
    aiAnalysis: {
      category: 'IT Support',
      priority: 'High',
      summary: '-malicious',
      suggestedDepartment: 'ฝ่ายไอที',
      recommendedAction: 'ดำเนินการแก้ไข',
      suggestedResponse: 'รับเรื่องแล้ว',
      confidence: 0.9,
      matchedKeywords: [],
      source: 'demo',
      analyzedAt: '2026-12-01T08:00:00.000Z',
    },
    aiReviewedByAdmin: true,
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-01T09:00:00.000Z',
    resolvedAt: '2026-12-01T09:00:00.000Z',
    activities: [],
    comments: [],
  };

  const csv = buildRequestsCsv([sample]);
  assert.ok(csv.includes('สถานะ SLA'));
  assert.ok(csv.includes('ผู้ดูแลยืนยันผล AI'));
  assert.ok(csv.includes('"\'=CMD(""calc"")"'));
  assert.ok(csv.includes('"\'+SUM(A1:A2)"'));
  assert.ok(csv.includes('"\'@attacker"'));
  assert.ok(csv.includes('"\'-malicious"'));
  assert.ok(csv.includes('ยืนยันแล้ว'));
});

test('Workflow stepper accurately maps in-progress and cancelled states', () => {
  const baseReq: EmployeeRequest = {
    id: 'REQ-WF-1',
    title: 'ทดสอบขั้นตอน',
    description: 'รายละเอียดการทดสอบขั้นตอนการทำงาน',
    employeeId: 'u1',
    employeeName: 'Employee',
    employeeDepartment: 'IT',
    category: 'IT Support',
    priority: 'Medium',
    status: 'กำลังดำเนินการ',
    assignedDepartment: 'IT',
    assignedStaffId: 's1',
    assignedStaff: 'Staff',
    attachment: null,
    aiAnalysis: {
      category: 'IT Support',
      priority: 'Medium',
      summary: 'Summary',
      suggestedDepartment: 'IT',
      recommendedAction: 'Action',
      suggestedResponse: 'Response',
      confidence: 0.8,
      matchedKeywords: [],
      source: 'demo',
      analyzedAt: '2026-12-01T08:00:00.000Z',
    },
    aiReviewedByAdmin: true,
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-01T09:00:00.000Z',
    activities: [],
    comments: [],
  };

  const inProgressSteps = getWorkflowProgress(baseReq);
  assert.equal(inProgressSteps[6].status, 'completed');
  assert.equal(inProgressSteps[7].status, 'current');

  const cancelledSteps = getWorkflowProgress({ ...baseReq, status: 'ยกเลิก' });
  assert.equal(cancelledSteps[4].status, 'completed');
  assert.equal(cancelledSteps[7].status, 'cancelled');
});

test('End-to-end business workflows 1-11 execute cleanly across Employee, Admin, and Staff', async () => {
  const tmpUploads = fs.mkdtempSync(path.join(os.tmpdir(), 'erm-wf-'));
  const store = new AppStore(tmpUploads);
  const { app } = createApp({ store, disableRateLimits: true });
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const adminJar = new CookieJar();
    const staffJar = new CookieJar();
    const empJar = new CookieJar();

    // Setup workspace + login all 3 roles
    const setup = await reqJson(baseUrl, adminJar, 'POST', '/api/auth/setup', {
      adminDisplayName: 'Admin QA',
      adminEmail: 'admin@company.local',
      adminPassword: 'Admin#StrongPass2026',
      provisionDemoAccounts: true,
      demoStaffPassword: 'Staff#StrongPass2026',
      demoEmployeePassword: 'Emp#StrongPass2026',
    });
    assert.equal(setup.res.status, 201);

    await reqJson(baseUrl, empJar, 'POST', '/api/auth/login', {
      email: 'onnanong.emp@company.local',
      password: 'Emp#StrongPass2026',
    });
    await reqJson(baseUrl, staffJar, 'POST', '/api/auth/login', {
      email: 'kittipong.staff@company.local',
      password: 'Staff#StrongPass2026',
    });

    // Seeded attachments download cleanly even if local disk cache file is absent (MongoDB/base64 fallback)
    const req001 = store.requests.find((r) => r.id === 'REQ-2026-001');
    const seededAttInfo = req001?.attachment ? store.attachments.get(req001.attachment.id) : undefined;
    assert.ok(seededAttInfo);
    if (fs.existsSync(seededAttInfo.storagePath)) {
      fs.unlinkSync(seededAttInfo.storagePath);
    }
    const seededAtt = await fetch(`${baseUrl}/api/requests/REQ-2026-001/attachment`, {
      headers: { Cookie: empJar.header() },
    });
    assert.equal(seededAtt.status, 200);

    // Workflow 1 & 2: Employee submits request; AI classifies without auto-approving
    const form = new FormData();
    form.append('title', 'Notebook เชื่อมต่อ Wi-Fi ห้องประชุมไม่ได้');
    form.append('description', 'ตั้งแต่เช้านี้เข้าใช้งานอินเทอร์เน็ตและระบบ ERP ไม่ได้ ด่วนมาก');
    form.append('aiConsentAccepted', 'true');
    const createRes = await fetch(`${baseUrl}/api/requests`, {
      method: 'POST',
      headers: { 'X-Requested-With': 'XMLHttpRequest', Cookie: empJar.header() },
      body: form,
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    const reqId: string = created.request.id;
    assert.ok(reqId.startsWith(`REQ-${new Date().getFullYear()}-`));
    assert.equal(created.request.category, 'IT Support');
    assert.equal(created.request.priority, 'High');
    assert.equal(created.request.status, 'รอตรวจสอบ');

    // Only Admin can trigger AI re-analysis; Employee/Staff must receive 403
    const empReanalyze = await reqJson(baseUrl, empJar, 'POST', `/api/requests/${reqId}/reanalyze`);
    assert.equal(empReanalyze.res.status, 403);
    const adminReanalyze = await reqJson(baseUrl, adminJar, 'POST', `/api/requests/${reqId}/reanalyze`);
    assert.equal(adminReanalyze.res.status, 200);
    assert.equal(adminReanalyze.json.request.aiReviewedByAdmin, false);

    // Workflow 3 & 4: Admin reviews AI recommendation & assigns staff while status defaults to รอตรวจสอบ
    // Verifies the fix so status auto-advances to กำลังดำเนินการ instead of staying stuck!
    const adminAssign = await reqJson(baseUrl, adminJar, 'PATCH', `/api/requests/${reqId}/admin`, {
      category: 'IT Support',
      priority: 'High',
      status: 'รอตรวจสอบ',
      assignedDepartment: 'ฝ่ายไอที (IT Department)',
      assignedStaffId: 'usr-staff-it-1',
      confirmAiSuggestion: true,
      note: 'ยืนยันผล AI และมอบหมายเจ้าหน้าที่ไอที',
    });
    assert.equal(adminAssign.res.status, 200);
    assert.equal(adminAssign.json.request.status, 'กำลังดำเนินการ');
    assert.equal(adminAssign.json.request.aiReviewedByAdmin, true);

    // Workflow 5: Staff updates status to รอข้อมูลเพิ่มเติม, then เสร็จสิ้น
    const staffWaitInfo = await reqJson(baseUrl, staffJar, 'PATCH', `/api/requests/${reqId}/staff`, {
      status: 'รอข้อมูลเพิ่มเติม',
      note: 'ขอเลขทรัพย์สินเครื่องโน้ตบุ๊ก',
    });
    assert.equal(staffWaitInfo.res.status, 200);
    assert.equal(staffWaitInfo.json.request.resolvedAt, undefined);

    // Employee adds comment -> triggers notification to Staff/Admin
    const empComment = await reqJson(baseUrl, empJar, 'POST', `/api/requests/${reqId}/comments`, {
      content: 'รหัสทรัพย์สิน NB-2026-088 ครับ',
    });
    assert.equal(empComment.res.status, 201);

    // Workflow 6 & 7: Admin completes the request -> Employee receives completion notification
    const adminComplete = await reqJson(baseUrl, adminJar, 'PATCH', `/api/requests/${reqId}/admin`, {
      status: 'เสร็จสิ้น',
      note: 'ตรวจสอบเรียบร้อย ปิดงาน',
    });
    assert.equal(adminComplete.res.status, 200);
    assert.equal(adminComplete.json.request.status, 'เสร็จสิ้น');
    assert.ok(adminComplete.json.request.resolvedAt);

    // Employee checks notifications & marks all read
    const empNotifs = await reqJson(baseUrl, empJar, 'GET', '/api/notifications');
    assert.equal(empNotifs.res.status, 200);
    const reqNotifs = empNotifs.json.notifications.filter(
      (n: { requestId: string }) => n.requestId === reqId,
    );
    assert.ok(reqNotifs.some((n: { type: string }) => n.type === 'assigned'));
    assert.ok(reqNotifs.some((n: { type: string }) => n.type === 'info_requested'));
    assert.ok(reqNotifs.some((n: { type: string }) => n.type === 'completed'));

    const markAll = await reqJson(baseUrl, empJar, 'POST', '/api/notifications/read-all');
    assert.equal(markAll.res.status, 200);
    assert.ok(markAll.json.updatedCount >= 3);

    // Workflow 8: Dashboard analytics reflect the new completed request
    const analytics = await reqJson(baseUrl, adminJar, 'GET', '/api/admin/analytics');
    assert.equal(analytics.res.status, 200);
    assert.equal(analytics.json.insights.summary.total, store.requests.length);
    assert.equal(typeof analytics.json.insights.summary.cancelled, 'number');

    const checkCancelled = computeOperationalInsights([
      { ...adminComplete.json.request, status: 'ยกเลิก' },
    ]);
    assert.equal(checkCancelled.summary.cancelled, 1);

    // Workflow 9: Search & filters match description too
    const searchDesc = await reqJson(
      baseUrl,
      adminJar,
      'GET',
      `/api/requests?search=${encodeURIComponent('NB-2026-088')}`,
    );
    assert.equal(searchDesc.res.status, 200);
    // Description search check with phrase from description
    const searchDescPhrase = await reqJson(
      baseUrl,
      adminJar,
      'GET',
      `/api/requests?search=${encodeURIComponent('อินเทอร์เน็ตและระบบ')}`,
    );
    assert.equal(searchDescPhrase.res.status, 200);
    assert.ok(searchDescPhrase.json.requests.some((r: { id: string }) => r.id === reqId));

    // Workflow 11: SOP pages — Admin drafts SOP -> hidden from Employee until approved -> visible after approval
    const draftSop = await reqJson(baseUrl, adminJar, 'POST', '/api/admin/sops/draft', {
      topic: 'การรีเซ็ตสิทธิ์ Wi-Fi องค์กร',
      category: 'IT Support',
      context: 'ต้องตรวจสอบ MAC Address ก่อนอนุมัติ',
    });
    assert.equal(draftSop.res.status, 201);
    const sopId: string = draftSop.json.sop.id;

    const empSopsBefore = await reqJson(baseUrl, empJar, 'GET', '/api/sops');
    assert.equal(
      empSopsBefore.json.sops.some((s: { id: string }) => s.id === sopId),
      false,
    );

    const approveSop = await reqJson(
      baseUrl,
      adminJar,
      'PATCH',
      `/api/admin/sops/${sopId}/approve`,
    );
    assert.equal(approveSop.res.status, 200);
    assert.equal(approveSop.json.sop.requiresReview, false);

    const empSopsAfter = await reqJson(baseUrl, empJar, 'GET', '/api/sops');
    assert.equal(
      empSopsAfter.json.sops.some((s: { id: string }) => s.id === sopId),
      true,
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpUploads, { recursive: true, force: true });
  }
});
