import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { computeOperationalInsights } from '../src/lib/aiEngine';
import { EmployeeRequest, PdpaDataRequest } from '../src/types/request';
import {
  analyzeEmployeeRequestSafely,
  generateSopDraftSafely,
  getAiRuntimeMode,
} from './aiService';
import {
  type AuthenticatedRequest,
  clearSessionCookie,
  createSession,
  csrfProtection,
  requireAuth,
  requireRole,
  resolveActiveSessionAsync,
  setSessionCookie,
} from './auth';
import { sendOperationalWebhook } from './notifier';
import {
  containsUnsafeObjectKeys,
  generateSecureId,
  safeResolvePath,
  sanitizePlainText,
  SlidingWindowRateLimiter,
  validatePasswordStrength,
  validateUploadFile,
} from './security';
import { AppStore, BCRYPT_ROUNDS, defaultStore, toAuthUser } from './store';
import {
  adminManageRequestSchema,
  adminResetPasswordSchema,
  adminUpdateUserStatusSchema,
  categoryUpdateSchema,
  changePasswordSchema,
  commentSchema,
  createRequestSchema,
  createUserByAdminSchema,
  departmentCreateSchema,
  departmentUpdateSchema,
  employeeUpdateRequestSchema,
  loginSchema,
  pdpaRequestCreateSchema,
  pdpaRequestProcessSchema,
  registerSchema,
  setupWorkspaceSchema,
  sopDraftSchema,
  staffUpdateRequestSchema,
} from './validation';

const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

export interface CreateAppOptions {
  store?: AppStore;
  disableRateLimits?: boolean;
}

export function createApp(options: CreateAppOptions = {}) {
  const store = options.store ?? defaultStore;
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Global security headers (compatible with AI Studio iframe embedding)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    const connectSrc =
      process.env.NODE_ENV === 'production'
        ? "connect-src 'self'"
        : "connect-src 'self' ws://localhost:*";
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: blob:",
        connectSrc,
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; '),
    );
    next();
  });

  app.use(cookieParser());
  app.use(express.json({ limit: '256kb' }));

  // NoSQL / prototype pollution key guard on all incoming JSON bodies & query params
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    if (containsUnsafeObjectKeys(req.body) || containsUnsafeObjectKeys(req.query)) {
      res.status(400).json({ error: 'ตรวจพบรูปแบบข้อมูลที่ไม่ปลอดภัยในคำขอ' });
      return;
    }
    next();
  });

  // CSRF Origin & custom header check for state-changing API routes
  app.use('/api', csrfProtection);

  const authLimiter = new SlidingWindowRateLimiter(
    options.disableRateLimits ? 10000 : 20,
    5 * 60 * 1000,
  );
  const aiLimiter = new SlidingWindowRateLimiter(
    options.disableRateLimits ? 10000 : 25,
    5 * 60 * 1000,
  );
  const apiLimiter = new SlidingWindowRateLimiter(
    options.disableRateLimits ? 10000 : 180,
    60 * 1000,
  );

  app.use('/api', (req, res, next) => {
    const ipKey = req.ip || 'unknown';
    const check = apiLimiter.check(`api:${ipKey}`);
    if (!check.allowed) {
      res.setHeader('Retry-After', String(check.retryAfterSeconds));
      res.status(429).json({ error: 'ส่งคำขอถี่เกินกำหนด กรุณารอสักครู่แล้วลองใหม่' });
      return;
    }
    next();
  });

  // Synchronize in-memory store with MongoDB revision when scaling across multiple instances
  app.use('/api', async (req, _res, next) => {
    try {
      if (req.path !== '/health') {
        await store.syncFromMongoIfStale();
      }
      next();
    } catch (err) {
      next(err);
    }
  });

  // Memory-buffered upload parser (validated strictly by magic bytes before disk write)
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: 2 * 1024 * 1024,
      files: 1,
      fields: 10,
    },
  });

  const authGuard = requireAuth(store);

  // ---------------------------------------------------------------------------
  // 1. Authentication & Workspace Setup Routes
  // ---------------------------------------------------------------------------

  app.get('/api', (_req, res) => {
    res.json({
      ok: true,
      service: 'Work Intake Hub API',
      healthEndpoint: '/api/health',
    });
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      dbMode: store.getDbMode(),
      aiMode: getAiRuntimeMode(),
    });
  });

  app.get('/api/auth/status', async (req, res, next) => {
    try {
      const active = await resolveActiveSessionAsync(store, req);
      res.json({
        workspaceInitialized: store.workspaceInitialized,
        authenticated: Boolean(active),
        user: active ? active.user : null,
        departments: store.departments.filter((d) => d.active).map((d) => d.name),
        runtimeStatus: {
          dbMode: store.getDbMode(),
          aiMode: getAiRuntimeMode(),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/setup', async (req, res, next) => {
    try {
      const rate = authLimiter.check(`auth:${req.ip || 'unknown'}`);
      if (!rate.allowed) {
        res.status(429).json({ error: 'ลองตั้งค่าบ่อยเกินกำหนด กรุณารอสักครู่' });
        return;
      }

      if (store.workspaceInitialized) {
        res.status(403).json({ error: 'ระบบถูกตั้งค่าผู้ดูแลเริ่มต้นเรียบร้อยแล้ว' });
        return;
      }

      const parsed = setupWorkspaceSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง',
        });
        return;
      }

      const data = parsed.data;
      if (data.provisionDemoAccounts) {
        if (!data.demoStaffPassword || !validatePasswordStrength(data.demoStaffPassword).valid) {
          res.status(400).json({
            error: 'รหัสผ่านบัญชีทดสอบ STAFF ต้องเป็นไปตามเงื่อนไขความปลอดภัย (10+ ตัวอักษร ครบตัวพิมพ์ใหญ่/เล็ก/ตัวเลข/อักขระพิเศษ)',
          });
          return;
        }
        if (!data.demoEmployeePassword || !validatePasswordStrength(data.demoEmployeePassword).valid) {
          res.status(400).json({
            error: 'รหัสผ่านบัญชีทดสอบ EMPLOYEE ต้องเป็นไปตามเงื่อนไขความปลอดภัย',
          });
          return;
        }
      }

      const adminHash = await bcrypt.hash(data.adminPassword, BCRYPT_ROUNDS);
      const adminUser = store.createUserRecord({
        id: 'usr-admin-1',
        email: data.adminEmail,
        displayName: sanitizePlainText(data.adminDisplayName),
        role: 'ADMIN',
        department: 'ฝ่ายบริหารงานทั่วไป (General Administration)',
        passwordHash: adminHash,
        pdpaConsentAt: new Date().toISOString(),
      });

      const provisionedEmails: Array<{ email: string; role: string }> = [
        { email: adminUser.email, role: 'ADMIN' },
      ];

      if (data.provisionDemoAccounts && data.demoStaffPassword && data.demoEmployeePassword) {
        const staffHash = await bcrypt.hash(data.demoStaffPassword, BCRYPT_ROUNDS);
        const empHash = await bcrypt.hash(data.demoEmployeePassword, BCRYPT_ROUNDS);

        const s1 = store.createUserRecord({
          id: 'usr-staff-it-1',
          email: 'kittipong.staff@company.local',
          displayName: 'กิตติพงศ์ วัฒนา',
          role: 'STAFF',
          department: 'ฝ่ายไอที (IT Department)',
          passwordHash: staffHash,
          pdpaConsentAt: new Date().toISOString(),
        });
        const s2 = store.createUserRecord({
          id: 'usr-staff-acc-1',
          email: 'porntip.staff@company.local',
          displayName: 'พรทิพย์ อินทรโชติ',
          role: 'STAFF',
          department: 'ฝ่ายบัญชีและการเงิน (Accounting & Finance)',
          passwordHash: staffHash,
          pdpaConsentAt: new Date().toISOString(),
        });
        const e1 = store.createUserRecord({
          id: 'usr-emp-1',
          email: 'onnanong.emp@company.local',
          displayName: 'อรอนงค์ สุขเจริญ',
          role: 'EMPLOYEE',
          department: 'ฝ่ายบัญชีและการเงิน (Accounting & Finance)',
          passwordHash: empHash,
          pdpaConsentAt: new Date().toISOString(),
        });
        const e2 = store.createUserRecord({
          id: 'usr-emp-2',
          email: 'thanaphon.emp@company.local',
          displayName: 'ธนพล วงศ์คำ',
          role: 'EMPLOYEE',
          department: 'ฝ่ายขายและการตลาด (Sales & Marketing)',
          passwordHash: empHash,
          pdpaConsentAt: new Date().toISOString(),
        });
        provisionedEmails.push(
          { email: s1.email, role: s1.role },
          { email: s2.email, role: s2.role },
          { email: e1.email, role: e1.role },
          { email: e2.email, role: e2.role },
        );
      }

      await store.setWorkspaceInitialized(true);
      const session = createSession(store, adminUser.id);
      setSessionCookie(req, res, session.id);
      await store.flushPersistence();

      store.appendAuditLog({
        userId: adminUser.id,
        actorName: adminUser.displayName,
        actorRole: 'ADMIN',
        action: 'WORKSPACE_INITIALIZED',
        resourceType: 'AUTH',
        resourceId: adminUser.id,
        previousValue: null,
        newValue: { provisionedCount: provisionedEmails.length },
        result: 'SUCCESS',
      });

      res.status(201).json({
        user: toAuthUser(adminUser),
        provisionedAccounts: provisionedEmails,
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/register', async (req, res, next) => {
    try {
      const rate = authLimiter.check(`auth:${req.ip || 'unknown'}`);
      if (!rate.allowed) {
        res.status(429).json({ error: 'ส่งคำขอบ่อยเกินกำหนด กรุณารอสักครู่' });
        return;
      }

      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'ข้อมูลลงทะเบียนไม่ถูกต้อง',
        });
        return;
      }

      const data = parsed.data;
      if (store.findUserByEmail(data.email)) {
        res.status(409).json({ error: 'ไม่สามารถลงทะเบียนด้วยอีเมลนี้ได้' });
        return;
      }

      // Strictly enforce least-privilege EMPLOYEE role on public registration
      const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
      const user = store.createUserRecord({
        email: data.email,
        displayName: sanitizePlainText(data.displayName),
        role: 'EMPLOYEE',
        department: sanitizePlainText(data.department),
        passwordHash,
        pdpaConsentAt: new Date().toISOString(),
      });

      const session = createSession(store, user.id);
      setSessionCookie(req, res, session.id);
      await store.flushPersistence();

      store.appendAuditLog({
        userId: user.id,
        actorName: user.displayName,
        actorRole: 'EMPLOYEE',
        action: 'EMPLOYEE_REGISTERED',
        resourceType: 'USER',
        resourceId: user.id,
        previousValue: null,
        newValue: { role: 'EMPLOYEE', department: user.department },
        result: 'SUCCESS',
      });

      res.status(201).json({ user: toAuthUser(user) });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/login', async (req, res, next) => {
    try {
      const rate = authLimiter.check(`auth:${req.ip || 'unknown'}`);
      if (!rate.allowed) {
        res.status(429).json({ error: 'พยายามเข้าสู่ระบบบ่อยเกินกำหนด กรุณารอสักครู่' });
        return;
      }

      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'ข้อมูลเข้าสู่ระบบไม่ถูกต้อง',
        });
        return;
      }

      const { email, password } = parsed.data;
      const user = store.findUserByEmail(email);

      if (!user) {
        // Constant-time mitigation against timing-based email enumeration
        await bcrypt.compare(password, '$2b$12$C6UzMDM.H6dfI/f/IKcEeO6N1s3P8C5L5v5V5K5V5K5V5K5V5K5V5');
        store.appendAuditLog({
          userId: 'anonymous',
          actorName: email,
          actorRole: 'ANONYMOUS',
          action: 'LOGIN_FAILED',
          resourceType: 'AUTH',
          resourceId: 'session',
          previousValue: null,
          newValue: { reason: 'invalid_credentials' },
          result: 'DENIED',
        });
        res.status(401).json({ error: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' });
        return;
      }

      if (user.disabled) {
        store.appendAuditLog({
          userId: user.id,
          actorName: user.displayName,
          actorRole: user.role,
          action: 'LOGIN_DISABLED_ACCOUNT',
          resourceType: 'AUTH',
          resourceId: user.id,
          previousValue: null,
          newValue: null,
          result: 'DENIED',
        });
        res.status(403).json({ error: 'บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ' });
        return;
      }

      if (user.lockedUntil && Date.now() < user.lockedUntil) {
        store.appendAuditLog({
          userId: user.id,
          actorName: user.displayName,
          actorRole: user.role,
          action: 'LOGIN_LOCKED',
          resourceType: 'AUTH',
          resourceId: user.id,
          previousValue: null,
          newValue: null,
          result: 'DENIED',
        });
        res.status(429).json({ error: 'บัญชีถูกระงับชั่วคราวเนื่องจากใส่รหัสผ่านผิดหลายครั้ง กรุณารอ 15 นาที' });
        return;
      }

      const matches = await bcrypt.compare(password, user.passwordHash);
      if (!matches) {
        user.failedAttempts += 1;
        if (user.failedAttempts >= MAX_FAILED_LOGINS) {
          user.lockedUntil = Date.now() + LOCKOUT_MS;
        }
        store.saveUser(user);
        store.appendAuditLog({
          userId: user.id,
          actorName: user.displayName,
          actorRole: user.role,
          action: 'LOGIN_FAILED',
          resourceType: 'AUTH',
          resourceId: user.id,
          previousValue: null,
          newValue: { failedAttempts: user.failedAttempts },
          result: 'DENIED',
        });
        res.status(401).json({ error: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' });
        return;
      }

      user.failedAttempts = 0;
      user.lockedUntil = null;
      store.saveUser(user);
      const session = createSession(store, user.id);
      setSessionCookie(req, res, session.id);
      await store.flushPersistence();

      store.appendAuditLog({
        userId: user.id,
        actorName: user.displayName,
        actorRole: user.role,
        action: 'LOGIN_SUCCESS',
        resourceType: 'AUTH',
        resourceId: user.id,
        previousValue: null,
        newValue: { role: user.role },
        result: 'SUCCESS',
      });

      res.json({ user: toAuthUser(user) });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/logout', async (req, res, next) => {
    try {
      const active = await resolveActiveSessionAsync(store, req);
      if (active) {
        store.removeSession(active.session.id);
        store.appendAuditLog({
          userId: active.user.id,
          actorName: active.user.displayName,
          actorRole: active.user.role,
          action: 'LOGOUT',
          resourceType: 'AUTH',
          resourceId: active.user.id,
          previousValue: null,
          newValue: null,
          result: 'SUCCESS',
        });
      }
      clearSessionCookie(req, res);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/change-password', authGuard, async (req: AuthenticatedRequest, res, next) => {
    try {
      const authUser = req.authUser!;
      const session = req.sessionRecord!;
      const rate = authLimiter.check(`pw:${authUser.id}`);
      if (!rate.allowed) {
        res.status(429).json({ error: 'ส่งคำขอบ่อยเกินกำหนด กรุณารอสักครู่' });
        return;
      }

      const parsed = changePasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'ข้อมูลรหัสผ่านไม่ถูกต้อง',
        });
        return;
      }

      const userRecord = store.users.get(authUser.id);
      if (!userRecord) {
        res.status(404).json({ error: 'ไม่พบบัญชีผู้ใช้' });
        return;
      }

      const currentMatches = await bcrypt.compare(parsed.data.currentPassword, userRecord.passwordHash);
      if (!currentMatches) {
        store.appendAuditLog({
          userId: authUser.id,
          actorName: authUser.displayName,
          actorRole: authUser.role,
          action: 'PASSWORD_CHANGE_FAILED',
          resourceType: 'AUTH',
          resourceId: authUser.id,
          previousValue: null,
          newValue: { reason: 'current_password_mismatch' },
          result: 'DENIED',
        });
        res.status(400).json({ error: 'รหัสผ่านปัจจุบันไม่ถูกต้อง' });
        return;
      }

      if (parsed.data.currentPassword === parsed.data.newPassword) {
        res.status(400).json({ error: 'รหัสผ่านใหม่ต้องแตกต่างจากรหัสผ่านปัจจุบัน' });
        return;
      }

      userRecord.passwordHash = await bcrypt.hash(parsed.data.newPassword, BCRYPT_ROUNDS);
      store.saveUser(userRecord);
      // Revoke any other active sessions on password change
      store.revokeUserSessions(authUser.id, session.id);

      store.appendAuditLog({
        userId: authUser.id,
        actorName: authUser.displayName,
        actorRole: authUser.role,
        action: 'PASSWORD_CHANGED',
        resourceType: 'AUTH',
        resourceId: authUser.id,
        previousValue: null,
        newValue: { revokedOtherSessions: true },
        result: 'SUCCESS',
      });

      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  // ---------------------------------------------------------------------------
  // 2. Metadata, Notifications, SOPs & PDPA Privacy Routes
  // ---------------------------------------------------------------------------

  app.get('/api/metadata', authGuard, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    res.json({
      categories: store.categories,
      departments: store.departments.filter((d) => d.active),
      allDepartments: user.role === 'ADMIN' ? store.departments : undefined,
      staffDirectory: user.role === 'ADMIN' ? store.listStaffDirectory() : undefined,
    });
  });

  app.get('/api/notifications', authGuard, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const visible = store.notifications.filter((n) => {
      if (user.role === 'ADMIN') {
        return n.targetRole === 'ADMIN' || n.targetRole === 'ALL';
      }
      if (user.role === 'STAFF') {
        return (
          (n.targetRole === 'STAFF' && (!n.targetUserId || n.targetUserId === user.id)) ||
          n.targetRole === 'ALL'
        );
      }
      return (
        (n.targetRole === 'EMPLOYEE' && n.targetUserId === user.id) ||
        n.targetRole === 'ALL'
      );
    });
    res.json({ notifications: visible });
  });

  app.patch('/api/notifications/:id/read', authGuard, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const notif = store.notifications.find((n) => n.id === req.params.id);
    if (!notif) {
      res.status(404).json({ error: 'ไม่พบการแจ้งเตือน' });
      return;
    }
    if (
      user.role !== 'ADMIN' &&
      notif.targetUserId &&
      notif.targetUserId !== user.id
    ) {
      res.status(403).json({ error: 'ไม่มีสิทธิ์เข้าถึงการแจ้งเตือนนี้' });
      return;
    }
    notif.read = true;
    store.saveNotification(notif, false);
    res.json({ notification: notif });
  });

  app.post('/api/notifications/read-all', authGuard, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    let updatedCount = 0;
    for (const n of store.notifications) {
      const isVisible =
        user.role === 'ADMIN'
          ? n.targetRole === 'ADMIN' || n.targetRole === 'ALL'
          : user.role === 'STAFF'
            ? (n.targetRole === 'STAFF' && (!n.targetUserId || n.targetUserId === user.id)) ||
              n.targetRole === 'ALL'
            : (n.targetRole === 'EMPLOYEE' && n.targetUserId === user.id) ||
              n.targetRole === 'ALL';

      if (isVisible && !n.read) {
        n.read = true;
        store.saveNotification(n, false);
        updatedCount += 1;
      }
    }
    res.json({ ok: true, updatedCount });
  });

  app.get('/api/sops', authGuard, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const list =
      user.role === 'ADMIN'
        ? store.sops
        : store.sops.filter((s) => !s.requiresReview);
    res.json({ sops: list });
  });

  app.get('/api/pdpa/policy', (_req, res) => {
    res.json({
      controllerName: 'ฝ่ายกำกับดูแลข้อมูลองค์กร (Enterprise Data Protection Office)',
      dataCollected: [
        'ชื่อ-นามสกุล อีเมลองค์กร และแผนกต้นสังกัด (เพื่อระบุผู้ยื่นคำขอและเส้นทางการอนุมัติ)',
        'รายละเอียดคำขอและเอกสารแนบที่พนักงานส่งเข้าระบบ (เก็บเท่าที่จำเป็นต่องานบริการ)',
      ],
      aiProcessingPurpose:
        'ระบบส่งเฉพาะหัวข้อและรายละเอียดที่ผ่านการตัดข้อมูลส่วนบุคคลอัตโนมัติ (PII Redaction) ไปยัง AI เพื่อเสนอแนะหมวดหมู่และความเร่งด่วนเท่านั้น AI ไม่มีสิทธิ์อนุมัติ ปิดงาน หรือเปลี่ยนแปลงสิทธิ์ผู้ใช้งาน',
      retentionPolicy:
        'คำขอที่เสร็จสิ้นแล้วจะถูกเก็บเป็นเวลา 24 เดือนเพื่อการตรวจสอบคุณภาพบริการ และบันทึก Audit Log ที่ไม่เก็บข้อมูลอ่อนไหวจะถูกเก็บ 60 เดือนตามมาตรฐานความปลอดภัย',
      rights: [
        'สิทธิขอเข้าถึงและขอรับสำเนาข้อมูลส่วนบุคคล (Data Access & Portability)',
        'สิทธิขอแก้ไขข้อมูลให้ถูกต้อง',
        'สิทธิขอลบหรือทำลายข้อมูลส่วนบุคคลให้ไม่สามารถระบุตัวตนได้ (Right to Erasure)',
      ],
    });
  });

  app.get('/api/pdpa/my-data', authGuard, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const myRequests = store.requests.filter((r) => r.employeeId === user.id);

    store.appendAuditLog({
      userId: user.id,
      actorName: user.displayName,
      actorRole: user.role,
      action: 'PDPA_DATA_EXPORTED',
      resourceType: 'PDPA',
      resourceId: user.id,
      previousValue: null,
      newValue: { exportedRequestCount: myRequests.length },
      result: 'SUCCESS',
    });

    res.json({
      exportedAt: new Date().toISOString(),
      profile: user,
      requests: myRequests,
      pdpaRequests: store.pdpaRequests.filter((p) => p.userId === user.id),
    });
  });

  app.get('/api/pdpa/requests', authGuard, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    res.json({
      requests: store.pdpaRequests.filter((p) => p.userId === user.id),
    });
  });

  app.post('/api/pdpa/requests', authGuard, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const parsed = pdpaRequestCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลคำขอ PDPA ไม่ถูกต้อง' });
      return;
    }

    const pdpaItem: PdpaDataRequest = {
      id: generateSecureId('pdpa'),
      userId: user.id,
      userDisplayName: user.displayName,
      type: parsed.data.type,
      status: 'PENDING',
      reason: sanitizePlainText(parsed.data.reason),
      requestedAt: new Date().toISOString(),
    };
    store.savePdpaRequest(pdpaItem, true);

    store.appendAuditLog({
      userId: user.id,
      actorName: user.displayName,
      actorRole: user.role,
      action: 'PDPA_REQUEST_SUBMITTED',
      resourceType: 'PDPA',
      resourceId: pdpaItem.id,
      previousValue: null,
      newValue: { type: pdpaItem.type },
      result: 'SUCCESS',
    });

    res.status(201).json({ pdpaRequest: pdpaItem });
  });

  // ---------------------------------------------------------------------------
  // 3. Employee Request Management & RBAC Routes
  // ---------------------------------------------------------------------------

  app.get('/api/requests', authGuard, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const allVisible = store.requests
      .filter((r) => store.canUserAccessRequest(user, r))
      .map((r) => store.projectRequestForUser(user, r));

    const searchQ = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const statusParam = typeof req.query.status === 'string' ? req.query.status.trim() : 'ALL';
    const categoryParam = typeof req.query.category === 'string' ? req.query.category.trim() : 'ALL';
    const priorityParam = typeof req.query.priority === 'string' ? req.query.priority.trim() : 'ALL';
    const deptParam = typeof req.query.department === 'string' ? req.query.department.trim() : 'ALL';
    const dateFromParam = typeof req.query.dateFrom === 'string' ? req.query.dateFrom.trim() : '';
    const dateToParam = typeof req.query.dateTo === 'string' ? req.query.dateTo.trim() : '';
    const sortParam = req.query.sort === 'oldest' ? 'oldest' : 'newest';

    const dateFromMs = dateFromParam ? new Date(`${dateFromParam}T00:00:00`).getTime() : NaN;
    const dateToMs = dateToParam ? new Date(`${dateToParam}T23:59:59.999`).getTime() : NaN;

    // Status counts over the role-visible scope (or filtered by non-status facets)
    const statusCounts: Record<string, number> = { ALL: allVisible.length };
    for (const r of allVisible) {
      statusCounts[r.status] = (statusCounts[r.status] ?? 0) + 1;
    }

    const filtered = allVisible.filter((r) => {
      if (statusParam && statusParam !== 'ALL' && r.status !== statusParam) return false;
      if (categoryParam && categoryParam !== 'ALL' && r.category !== categoryParam) return false;
      if (priorityParam && priorityParam !== 'ALL' && r.priority !== priorityParam) return false;
      if (deptParam && deptParam !== 'ALL' && r.employeeDepartment !== deptParam) return false;
      if (Number.isFinite(dateFromMs)) {
        const createdMs = new Date(r.createdAt).getTime();
        if (Number.isFinite(createdMs) && createdMs < dateFromMs) return false;
      }
      if (Number.isFinite(dateToMs)) {
        const createdMs = new Date(r.createdAt).getTime();
        if (Number.isFinite(createdMs) && createdMs > dateToMs) return false;
      }
      if (!searchQ) return true;
      return (
        r.id.toLowerCase().includes(searchQ) ||
        r.title.toLowerCase().includes(searchQ) ||
        r.description.toLowerCase().includes(searchQ) ||
        r.employeeName.toLowerCase().includes(searchQ) ||
        r.employeeDepartment.toLowerCase().includes(searchQ) ||
        r.assignedDepartment.toLowerCase().includes(searchQ) ||
        r.assignedStaff.toLowerCase().includes(searchQ)
      );
    });

    filtered.sort((a, b) => {
      const ta = new Date(a.createdAt).getTime();
      const tb = new Date(b.createdAt).getTime();
      return sortParam === 'oldest' ? ta - tb : tb - ta;
    });

    const hasPagination = req.query.page !== undefined || req.query.pageSize !== undefined;
    const rawPageSize = Number(req.query.pageSize ?? 10);
    const pageSize =
      Number.isFinite(rawPageSize) && rawPageSize >= 1 && rawPageSize <= 100
        ? Math.floor(rawPageSize)
        : 10;
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const rawPage = Number(req.query.page ?? 1);
    const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.min(Math.floor(rawPage), totalPages) : 1;

    const paged = hasPagination
      ? filtered.slice((page - 1) * pageSize, page * pageSize)
      : filtered;

    res.json({
      requests: paged,
      total,
      page,
      pageSize: hasPagination ? pageSize : Math.max(1, total),
      totalPages: hasPagination ? totalPages : 1,
      statusCounts,
    });
  });

  app.get('/api/requests/:id', authGuard, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const found = store.requests.find((r) => r.id === req.params.id);
    if (!found) {
      res.status(404).json({ error: 'ไม่พบคำขอที่ระบุ' });
      return;
    }
    if (!store.canUserAccessRequest(user, found)) {
      store.appendAuditLog({
        userId: user.id,
        actorName: user.displayName,
        actorRole: user.role,
        action: 'IDOR_REQUEST_ACCESS_BLOCKED',
        resourceType: 'REQUEST',
        resourceId: found.id,
        previousValue: null,
        newValue: null,
        result: 'DENIED',
      });
      res.status(403).json({ error: 'คุณไม่มีสิทธิ์เข้าถึงคำขอนี้' });
      return;
    }
    res.json({ request: store.projectRequestForUser(user, found) });
  });

  app.post(
    '/api/requests',
    authGuard,
    requireRole(store, ['EMPLOYEE', 'ADMIN']),
    upload.single('attachment'),
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const user = req.authUser!;
        const rate = aiLimiter.check(`ai:${user.id}`);
        if (!rate.allowed) {
          res.status(429).json({ error: 'ส่งคำขอบ่อยเกินกำหนด กรุณารอสักครู่' });
          return;
        }

        // Reject NoSQL keys in multipart body fields too
        if (containsUnsafeObjectKeys(req.body)) {
          res.status(400).json({ error: 'ตรวจพบรูปแบบข้อมูลที่ไม่ปลอดภัย' });
          return;
        }

        const parsed = createRequestSchema.safeParse({
          title: req.body?.title,
          description: req.body?.description,
          category: req.body?.category || undefined,
          priority: req.body?.priority || undefined,
          aiConsentAccepted:
            req.body?.aiConsentAccepted === true || req.body?.aiConsentAccepted === 'true',
        });

        if (!parsed.success) {
          res.status(400).json({
            error: parsed.error.issues[0]?.message ?? 'ข้อมูลคำขอไม่ครบถ้วนหรือไม่ถูกต้อง',
          });
          return;
        }

        // Validate optional attachment using magic bytes + allowlist
        let attachmentMeta: EmployeeRequest['attachment'] = null;
        let storedAttachment: {
          id: string;
          originalName: string;
          mimeType: string;
          sizeBytes: number;
          storagePath: string;
          contentBase64: string;
          uploadedAt: string;
        } | null = null;

        if (req.file) {
          const fileCheck = validateUploadFile(
            req.file.originalname,
            req.file.mimetype,
            req.file.buffer,
          );
          if (!fileCheck.valid || !fileCheck.detectedMime || !fileCheck.extension) {
            store.appendAuditLog({
              userId: user.id,
              actorName: user.displayName,
              actorRole: user.role,
              action: 'FILE_UPLOAD_REJECTED',
              resourceType: 'ATTACHMENT',
              resourceId: 'upload',
              previousValue: null,
              newValue: { reason: fileCheck.error ?? 'invalid_file' },
              result: 'DENIED',
            });
            res.status(400).json({ error: fileCheck.error ?? 'ไฟล์แนบไม่ผ่านการตรวจสอบความปลอดภัย' });
            return;
          }

          const attId = generateSecureId('att');
          const storagePath = safeResolvePath(store.uploadDir, `${attId}${fileCheck.extension}`);
          try {
            fs.writeFileSync(storagePath, req.file.buffer);
          } catch {
            // Ephemeral or read-only disk fallback: contentBase64 is persisted in store/MongoDB
          }
          const nowIso = new Date().toISOString();
          const sizeLabel =
            req.file.size >= 1024 * 1024
              ? `${(req.file.size / (1024 * 1024)).toFixed(1)} MB`
              : `${Math.max(1, Math.round(req.file.size / 1024))} KB`;

          storedAttachment = {
            id: attId,
            originalName: sanitizePlainText(path.basename(req.file.originalname)),
            mimeType: fileCheck.detectedMime,
            sizeBytes: req.file.size,
            storagePath,
            contentBase64: req.file.buffer.toString('base64'),
            uploadedAt: nowIso,
          };
          attachmentMeta = {
            id: attId,
            originalName: storedAttachment.originalName,
            sizeBytes: req.file.size,
            sizeLabel,
            mimeType: fileCheck.detectedMime,
            uploadedAt: nowIso,
          };
        }

        const cleanTitle = sanitizePlainText(parsed.data.title);
        const cleanDesc = sanitizePlainText(parsed.data.description);

        // Safe AI triage (PII redacted, untrusted text isolated, suggestions require admin confirmation)
        const aiOutcome = await analyzeEmployeeRequestSafely({
          title: cleanTitle,
          description: cleanDesc,
          employeeDepartment: user.department,
        });

        if (aiOutcome.injectionDetected) {
          store.appendAuditLog({
            userId: user.id,
            actorName: user.displayName,
            actorRole: user.role,
            action: 'AI_PROMPT_INJECTION_DETECTED',
            resourceType: 'AI',
            resourceId: 'triage',
            previousValue: null,
            newValue: { patterns: aiOutcome.matchedInjectionPatterns },
            result: 'DENIED',
          });
        }

        let maxSeq = 0;
        for (const r of store.requests) {
          const m = /^REQ-\d{4}-(\d+)$/.exec(r.id);
          if (m) maxSeq = Math.max(maxSeq, Number(m[1]));
        }
        const nextSeq = Math.max(store.requests.length, maxSeq) + 1;
        const currentYear = new Date().getFullYear();
        const reqId = `REQ-${currentYear}-${String(nextSeq).padStart(3, '0')}`;
        const now = new Date().toISOString();

        const newRequest: EmployeeRequest = {
          id: reqId,
          title: cleanTitle,
          description: cleanDesc,
          employeeId: user.id,
          employeeName: user.displayName,
          employeeDepartment: user.department,
          category: parsed.data.category ?? aiOutcome.analysis.category,
          priority: parsed.data.priority ?? aiOutcome.analysis.priority,
          // AI NEVER auto-approves or auto-closes requests:
          status: 'รอตรวจสอบ',
          assignedDepartment: '',
          assignedStaffId: '',
          assignedStaff: '',
          attachment: attachmentMeta,
          aiAnalysis: aiOutcome.analysis,
          aiReviewedByAdmin: false,
          createdAt: now,
          updatedAt: now,
          activities: [
            {
              id: generateSecureId('act'),
              timestamp: now,
              actor: user.displayName,
              role: user.role,
              action: 'ส่งคำขอใหม่เข้าสู่ระบบ',
            },
            {
              id: generateSecureId('act'),
              timestamp: now,
              actor: aiOutcome.analysis.source === 'live' ? 'Gemini AI (Redacted)' : 'Demo AI (Redacted)',
              role: 'SYSTEM',
              action: `เสนอแนะหมวดหมู่ ${aiOutcome.analysis.category} (รอผู้ดูแลระบบตรวจสอบยืนยัน)`,
            },
          ],
          comments: [],
        };

        if (storedAttachment) {
          await store.saveAttachment({
            ...storedAttachment,
            requestId: reqId,
            uploadedBy: user.id,
          });
        }

        await store.saveRequest(newRequest, true);

        store.saveNotification(
          {
            id: generateSecureId('notif'),
            requestId: reqId,
            type: 'new_request',
            title: 'มีคำขอใหม่รอผู้ดูแลตรวจสอบ',
            message: `${reqId}: ${cleanTitle} (AI เสนอ ${aiOutcome.analysis.suggestedDepartment})`,
            targetRole: 'ADMIN',
            read: false,
            createdAt: now,
          },
          true,
        );

        store.appendAuditLog({
          userId: user.id,
          actorName: user.displayName,
          actorRole: user.role,
          action: 'REQUEST_CREATED',
          resourceType: 'REQUEST',
          resourceId: reqId,
          previousValue: null,
          newValue: {
            category: newRequest.category,
            priority: newRequest.priority,
            status: newRequest.status,
            redactedFields: aiOutcome.redactedFields,
            hasAttachment: Boolean(attachmentMeta),
          },
          result: 'SUCCESS',
        });

        void sendOperationalWebhook({
          event: 'request.created',
          requestId: reqId,
          category: newRequest.category,
          priority: newRequest.priority,
          status: newRequest.status,
          occurredAt: now,
        });

        res.status(201).json({
          request: newRequest,
          providerWarning: aiOutcome.providerWarning,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  // EMPLOYEE: Edit only permitted fields (title/description) on own pending/info-requested tickets
  app.patch(
    '/api/requests/:id/employee',
    authGuard,
    requireRole(store, ['EMPLOYEE']),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const target = store.requests.find((r) => r.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'ไม่พบคำขอที่ระบุ' });
        return;
      }
      if (target.employeeId !== user.id) {
        store.appendAuditLog({
          userId: user.id,
          actorName: user.displayName,
          actorRole: user.role,
          action: 'IDOR_EMPLOYEE_EDIT_BLOCKED',
          resourceType: 'REQUEST',
          resourceId: target.id,
          previousValue: null,
          newValue: null,
          result: 'DENIED',
        });
        res.status(403).json({ error: 'คุณไม่มีสิทธิ์แก้ไขคำขอของผู้อื่น' });
        return;
      }

      if (target.status !== 'รอตรวจสอบ' && target.status !== 'รอข้อมูลเพิ่มเติม') {
        res.status(400).json({
          error: 'พนักงานสามารถแก้ไขรายละเอียดคำขอได้เฉพาะสถานะ "รอตรวจสอบ" หรือ "รอข้อมูลเพิ่มเติม" เท่านั้น',
        });
        return;
      }

      const parsed = employeeUpdateRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลแก้ไขไม่ถูกต้อง' });
        return;
      }

      const prev = { title: target.title, description: target.description };
      target.title = sanitizePlainText(parsed.data.title);
      target.description = sanitizePlainText(parsed.data.description);
      target.updatedAt = new Date().toISOString();
      target.activities.push({
        id: generateSecureId('act'),
        timestamp: target.updatedAt,
        actor: user.displayName,
        role: 'EMPLOYEE',
        action: 'พนักงานแก้ไขรายละเอียดคำขอ',
      });

      store.saveRequest(target, false);

      store.appendAuditLog({
        userId: user.id,
        actorName: user.displayName,
        actorRole: 'EMPLOYEE',
        action: 'REQUEST_UPDATED_BY_EMPLOYEE',
        resourceType: 'REQUEST',
        resourceId: target.id,
        previousValue: prev,
        newValue: { title: target.title, description: target.description },
        result: 'SUCCESS',
      });

      res.json({ request: target });
    },
  );

  // STAFF: Update status ONLY on requests explicitly assigned to them
  app.patch(
    '/api/requests/:id/staff',
    authGuard,
    requireRole(store, ['STAFF']),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const target = store.requests.find((r) => r.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'ไม่พบคำขอที่ระบุ' });
        return;
      }
      if (target.assignedStaffId !== user.id) {
        store.appendAuditLog({
          userId: user.id,
          actorName: user.displayName,
          actorRole: 'STAFF',
          action: 'IDOR_STAFF_UPDATE_BLOCKED',
          resourceType: 'REQUEST',
          resourceId: target.id,
          previousValue: null,
          newValue: null,
          result: 'DENIED',
        });
        res.status(403).json({ error: 'คุณสามารถอัปเดตได้เฉพาะคำขอที่ได้รับมอบหมายเท่านั้น' });
        return;
      }

      const parsed = staffUpdateRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'สถานะไม่ถูกต้อง' });
        return;
      }

      const prevStatus = target.status;
      target.status = parsed.data.status;
      target.updatedAt = new Date().toISOString();
      if (parsed.data.status === 'เสร็จสิ้น') {
        target.resolvedAt = target.updatedAt;
      } else {
        delete target.resolvedAt;
      }
      target.activities.push({
        id: generateSecureId('act'),
        timestamp: target.updatedAt,
        actor: user.displayName,
        role: 'STAFF',
        action: `เจ้าหน้าที่อัปเดตสถานะเป็น ${target.status}`,
        detail: parsed.data.note ? sanitizePlainText(parsed.data.note) : undefined,
      });

      store.saveRequest(target, false);

      const notifType =
        target.status === 'เสร็จสิ้น'
          ? 'completed'
          : target.status === 'รอข้อมูลเพิ่มเติม'
            ? 'info_requested'
            : 'status_changed';

      store.saveNotification(
        {
          id: generateSecureId('notif'),
          requestId: target.id,
          type: notifType,
          title:
            target.status === 'รอข้อมูลเพิ่มเติม'
              ? 'เจ้าหน้าที่ขอข้อมูลเพิ่มเติม'
              : `อัปเดตสถานะ: ${target.status}`,
          message: `${target.id}: ${user.displayName} เปลี่ยนสถานะเป็น ${target.status}`,
          targetUserId: target.employeeId,
          targetRole: 'EMPLOYEE',
          read: false,
          createdAt: target.updatedAt,
        },
        true,
      );

      store.appendAuditLog({
        userId: user.id,
        actorName: user.displayName,
        actorRole: 'STAFF',
        action: 'REQUEST_STATUS_UPDATED_BY_STAFF',
        resourceType: 'REQUEST',
        resourceId: target.id,
        previousValue: { status: prevStatus },
        newValue: { status: target.status },
        result: 'SUCCESS',
      });

      if (target.status === 'เสร็จสิ้น' || target.status === 'รอข้อมูลเพิ่มเติม') {
        void sendOperationalWebhook({
          event: target.status === 'เสร็จสิ้น' ? 'request.completed' : 'request.info_requested',
          requestId: target.id,
          category: target.category,
          priority: target.priority,
          status: target.status,
          assignedDepartment: target.assignedDepartment || undefined,
          occurredAt: target.updatedAt,
        });
      }

      res.json({ request: store.projectRequestForUser(user, target) });
    },
  );

  // ADMIN: Confirm AI classification, assign department/staff, manage status
  app.patch(
    '/api/requests/:id/admin',
    authGuard,
    requireRole(store, ['ADMIN']),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const target = store.requests.find((r) => r.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'ไม่พบคำขอที่ระบุ' });
        return;
      }

      const parsed = adminManageRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลการจัดการไม่ถูกต้อง' });
        return;
      }

      const data = parsed.data;
      const prev = {
        category: target.category,
        priority: target.priority,
        status: target.status,
        assignedDepartment: target.assignedDepartment,
        assignedStaffId: target.assignedStaffId,
        aiReviewedByAdmin: target.aiReviewedByAdmin,
      };

      if (data.category) target.category = data.category;
      if (data.priority) target.priority = data.priority;
      if (data.assignedDepartment !== undefined) {
        target.assignedDepartment = sanitizePlainText(data.assignedDepartment);
      }

      if (data.assignedStaffId !== undefined) {
        if (data.assignedStaffId === '') {
          target.assignedStaffId = '';
          target.assignedStaff = '';
        } else {
          const staffUser = store.users.get(data.assignedStaffId);
          if (!staffUser || staffUser.role !== 'STAFF') {
            res.status(400).json({ error: 'ไม่พบบัญชีเจ้าหน้าที่ (STAFF) ที่ระบุ' });
            return;
          }
          target.assignedStaffId = staffUser.id;
          target.assignedStaff = staffUser.displayName;
          if (!target.assignedDepartment) {
            target.assignedDepartment = staffUser.department;
          }
        }
      }

      if (data.status) {
        if (
          data.status === 'รอตรวจสอบ' &&
          prev.status === 'รอตรวจสอบ' &&
          (data.confirmAiSuggestion || target.assignedStaffId)
        ) {
          target.status = target.assignedStaffId ? 'กำลังดำเนินการ' : 'รอมอบหมาย';
        } else {
          target.status = data.status;
        }
      } else if (data.assignedStaffId && target.status === 'รอตรวจสอบ') {
        target.status = 'กำลังดำเนินการ';
      } else if (data.confirmAiSuggestion && target.status === 'รอตรวจสอบ') {
        target.status = target.assignedStaffId ? 'กำลังดำเนินการ' : 'รอมอบหมาย';
      }

      if (target.status === 'เสร็จสิ้น') {
        if (!target.resolvedAt) {
          target.resolvedAt = new Date().toISOString();
        }
      } else {
        delete target.resolvedAt;
      }

      if (data.confirmAiSuggestion) {
        target.aiReviewedByAdmin = true;
        target.aiAnalysis = { ...target.aiAnalysis, isUnverifiedSuggestion: false };
      }

      target.updatedAt = new Date().toISOString();
      target.activities.push({
        id: generateSecureId('act'),
        timestamp: target.updatedAt,
        actor: user.displayName,
        role: 'ADMIN',
        action: data.confirmAiSuggestion
          ? `ผู้ดูแลระบบยืนยันผลวิเคราะห์และอัปเดตสถานะเป็น ${target.status}`
          : `ผู้ดูแลระบบจัดการคำขอ (สถานะ: ${target.status})`,
        detail: data.note ? sanitizePlainText(data.note) : undefined,
      });

      store.saveRequest(target, false);

      if (
        target.assignedStaffId &&
        (target.assignedStaffId !== prev.assignedStaffId || target.status !== prev.status)
      ) {
        store.saveNotification(
          {
            id: generateSecureId('notif'),
            requestId: target.id,
            type: 'assigned',
            title:
              target.assignedStaffId !== prev.assignedStaffId
                ? 'ได้รับมอบหมายคำขอใหม่'
                : `ผู้ดูแลอัปเดตคำขอ: ${target.status}`,
            message: `${target.id}: ${target.title}`,
            targetUserId: target.assignedStaffId,
            targetRole: 'STAFF',
            read: false,
            createdAt: target.updatedAt,
          },
          true,
        );
      }

      if (
        target.status !== prev.status ||
        data.confirmAiSuggestion ||
        target.assignedStaffId !== prev.assignedStaffId
      ) {
        const empNotifType =
          target.status === 'เสร็จสิ้น'
            ? 'completed'
            : target.status === 'รอข้อมูลเพิ่มเติม'
              ? 'info_requested'
              : target.assignedStaffId && target.assignedStaffId !== prev.assignedStaffId
                ? 'assigned'
                : 'status_changed';
        const empTitle =
          target.status === 'เสร็จสิ้น'
            ? 'คำขอของคุณเสร็จสิ้นแล้ว'
            : target.status === 'รอข้อมูลเพิ่มเติม'
              ? 'ผู้ดูแลขอข้อมูลเพิ่มเติม'
              : target.assignedStaffId && target.assignedStaffId !== prev.assignedStaffId
                ? `มอบหมายเจ้าหน้าที่แล้ว (${target.assignedStaff})`
                : `อัปเดตสถานะคำขอ: ${target.status}`;
        store.saveNotification(
          {
            id: generateSecureId('notif'),
            requestId: target.id,
            type: empNotifType,
            title: empTitle,
            message: `${target.id}: ${target.title} (สถานะปัจจุบัน: ${target.status})`,
            targetUserId: target.employeeId,
            targetRole: 'EMPLOYEE',
            read: false,
            createdAt: target.updatedAt,
          },
          true,
        );
      }

      store.appendAuditLog({
        userId: user.id,
        actorName: user.displayName,
        actorRole: 'ADMIN',
        action: 'REQUEST_MANAGED_BY_ADMIN',
        resourceType: 'REQUEST',
        resourceId: target.id,
        previousValue: prev,
        newValue: {
          category: target.category,
          priority: target.priority,
          status: target.status,
          assignedDepartment: target.assignedDepartment,
          assignedStaffId: target.assignedStaffId,
          aiReviewedByAdmin: target.aiReviewedByAdmin,
        },
        result: 'SUCCESS',
      });

      if (target.status === 'เสร็จสิ้น') {
        void sendOperationalWebhook({
          event: 'request.completed',
          requestId: target.id,
          category: target.category,
          priority: target.priority,
          status: target.status,
          assignedDepartment: target.assignedDepartment || undefined,
          occurredAt: target.updatedAt,
        });
      } else if (target.status === 'รอข้อมูลเพิ่มเติม') {
        void sendOperationalWebhook({
          event: 'request.info_requested',
          requestId: target.id,
          category: target.category,
          priority: target.priority,
          status: target.status,
          assignedDepartment: target.assignedDepartment || undefined,
          occurredAt: target.updatedAt,
        });
      } else if (target.assignedStaffId && target.assignedStaffId !== prev.assignedStaffId) {
        void sendOperationalWebhook({
          event: 'request.assigned',
          requestId: target.id,
          category: target.category,
          priority: target.priority,
          status: target.status,
          assignedDepartment: target.assignedDepartment || undefined,
          occurredAt: target.updatedAt,
        });
      }

      res.json({ request: target });
    },
  );

  // ADMIN: Re-run safe AI analysis on an existing request (requires human review again)
  app.post(
    '/api/requests/:id/reanalyze',
    authGuard,
    requireRole(store, ['ADMIN']),
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const user = req.authUser!;
        const rate = aiLimiter.check(`ai:${user.id}`);
        if (!rate.allowed) {
          res.status(429).json({ error: 'เรียกใช้งาน AI บ่อยเกินกำหนด กรุณารอสักครู่' });
          return;
        }

        const target = store.requests.find((r) => r.id === req.params.id);
        if (!target) {
          res.status(404).json({ error: 'ไม่พบคำขอที่ระบุ' });
          return;
        }

        const aiOutcome = await analyzeEmployeeRequestSafely({
          title: target.title,
          description: target.description,
          employeeDepartment: target.employeeDepartment,
        });

        if (aiOutcome.injectionDetected) {
          store.appendAuditLog({
            userId: user.id,
            actorName: user.displayName,
            actorRole: 'ADMIN',
            action: 'AI_PROMPT_INJECTION_DETECTED',
            resourceType: 'AI',
            resourceId: target.id,
            previousValue: null,
            newValue: { patterns: aiOutcome.matchedInjectionPatterns },
            result: 'DENIED',
          });
        }

        const prevAi = {
          source: target.aiAnalysis.source,
          category: target.aiAnalysis.category,
          priority: target.aiAnalysis.priority,
          aiReviewedByAdmin: target.aiReviewedByAdmin,
        };

        target.aiAnalysis = aiOutcome.analysis;
        target.aiReviewedByAdmin = false;
        target.updatedAt = new Date().toISOString();
        target.activities.push({
          id: generateSecureId('act'),
          timestamp: target.updatedAt,
          actor: user.displayName,
          role: 'ADMIN',
          action: `สั่งวิเคราะห์คำขอซ้ำด้วย ${aiOutcome.analysis.source === 'live' ? 'Gemini AI' : 'Demo AI'}`,
          detail: `AI เสนอหมวดหมู่ ${aiOutcome.analysis.category} (${aiOutcome.analysis.priority}) · รอผู้ดูแลยืนยัน`,
        });

        await store.saveRequest(target, false);

        store.appendAuditLog({
          userId: user.id,
          actorName: user.displayName,
          actorRole: 'ADMIN',
          action: 'REQUEST_AI_REANALYZED',
          resourceType: 'REQUEST',
          resourceId: target.id,
          previousValue: prevAi,
          newValue: {
            source: target.aiAnalysis.source,
            category: target.aiAnalysis.category,
            priority: target.aiAnalysis.priority,
            redactedFields: aiOutcome.redactedFields,
          },
          result: 'SUCCESS',
        });

        res.json({
          request: target,
          providerWarning: aiOutcome.providerWarning,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  app.delete('/api/requests/:id', authGuard, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const idx = store.requests.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'ไม่พบคำขอที่ระบุ' });
      return;
    }

    const target = store.requests[idx];
    if (user.role === 'STAFF') {
      store.appendAuditLog({
        userId: user.id,
        actorName: user.displayName,
        actorRole: 'STAFF',
        action: 'UNAUTHORIZED_DELETE_BLOCKED',
        resourceType: 'REQUEST',
        resourceId: target.id,
        previousValue: null,
        newValue: null,
        result: 'DENIED',
      });
      res.status(403).json({ error: 'เจ้าหน้าที่ไม่มีสิทธิ์ลบคำขอ' });
      return;
    }

    if (user.role === 'EMPLOYEE') {
      if (target.employeeId !== user.id) {
        store.appendAuditLog({
          userId: user.id,
          actorName: user.displayName,
          actorRole: 'EMPLOYEE',
          action: 'IDOR_DELETE_BLOCKED',
          resourceType: 'REQUEST',
          resourceId: target.id,
          previousValue: null,
          newValue: null,
          result: 'DENIED',
        });
        res.status(403).json({ error: 'คุณไม่มีสิทธิ์ลบคำขอของผู้อื่น' });
        return;
      }
      if (target.status !== 'รอตรวจสอบ') {
        res.status(400).json({ error: 'พนักงานลบคำขอได้เฉพาะรายการที่ยังอยู่ในสถานะ "รอตรวจสอบ" เท่านั้น' });
        return;
      }
    }

    if (target.attachment) {
      const stored = store.attachments.get(target.attachment.id);
      if (stored) {
        try {
          const safePath = safeResolvePath(store.uploadDir, path.basename(stored.storagePath));
          if (fs.existsSync(safePath)) {
            fs.unlinkSync(safePath);
          }
        } catch {
          // Ignore file cleanup errors safely
        }
        store.removeAttachment(target.attachment.id);
      }
    }

    store.removeRequest(target.id);

    store.appendAuditLog({
      userId: user.id,
      actorName: user.displayName,
      actorRole: user.role,
      action: 'REQUEST_DELETED',
      resourceType: 'REQUEST',
      resourceId: target.id,
      previousValue: {
        title: target.title,
        status: target.status,
        category: target.category,
      },
      newValue: null,
      result: 'SUCCESS',
    });

    res.json({ ok: true, deletedId: target.id });
  });

  app.post('/api/requests/:id/comments', authGuard, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const target = store.requests.find((r) => r.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'ไม่พบคำขอที่ระบุ' });
      return;
    }
    if (!store.canUserAccessRequest(user, target)) {
      res.status(403).json({ error: 'คุณไม่มีสิทธิ์แสดงความคิดเห็นในคำขอนี้' });
      return;
    }

    const parsed = commentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อความไม่ถูกต้อง' });
      return;
    }

    const now = new Date().toISOString();
    const comment = {
      id: generateSecureId('cmt'),
      author: user.displayName,
      authorId: user.id,
      role: user.role,
      content: sanitizePlainText(parsed.data.content),
      createdAt: now,
    };
    target.comments.push(comment);
    target.updatedAt = now;
    store.saveRequest(target, false);

    if (user.role === 'EMPLOYEE') {
      if (target.assignedStaffId) {
        store.saveNotification(
          {
            id: generateSecureId('notif'),
            requestId: target.id,
            type: 'status_changed',
            title: 'พนักงานตอบกลับในคำขอ',
            message: `${target.id}: ${user.displayName} แสดงความคิดเห็นใหม่`,
            targetUserId: target.assignedStaffId,
            targetRole: 'STAFF',
            read: false,
            createdAt: now,
          },
          true,
        );
      } else {
        store.saveNotification(
          {
            id: generateSecureId('notif'),
            requestId: target.id,
            type: 'status_changed',
            title: 'พนักงานแสดงความคิดเห็นเพิ่มเติม',
            message: `${target.id}: ${user.displayName} แสดงความคิดเห็นใหม่`,
            targetRole: 'ADMIN',
            read: false,
            createdAt: now,
          },
          true,
        );
      }
    } else if (target.employeeId !== user.id) {
      store.saveNotification(
        {
          id: generateSecureId('notif'),
          requestId: target.id,
          type: 'status_changed',
          title: 'มีข้อความตอบกลับใหม่ในคำขอของคุณ',
          message: `${target.id}: ${user.displayName} ส่งข้อความถึงคุณ`,
          targetUserId: target.employeeId,
          targetRole: 'EMPLOYEE',
          read: false,
          createdAt: now,
        },
        true,
      );
    }

    store.appendAuditLog({
      userId: user.id,
      actorName: user.displayName,
      actorRole: user.role,
      action: 'COMMENT_ADDED',
      resourceType: 'REQUEST',
      resourceId: target.id,
      previousValue: null,
      newValue: { commentId: comment.id },
      result: 'SUCCESS',
    });

    res.status(201).json({ comment, request: store.projectRequestForUser(user, target) });
  });

  // Authorized, confined attachment download (never served via public static path)
  app.get('/api/requests/:id/attachment', authGuard, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const target = store.requests.find((r) => r.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'ไม่พบคำขอที่ระบุ' });
      return;
    }
    if (!store.canUserAccessRequest(user, target)) {
      store.appendAuditLog({
        userId: user.id,
        actorName: user.displayName,
        actorRole: user.role,
        action: 'UNAUTHORIZED_ATTACHMENT_DOWNLOAD',
        resourceType: 'ATTACHMENT',
        resourceId: target.id,
        previousValue: null,
        newValue: null,
        result: 'DENIED',
      });
      res.status(403).json({ error: 'คุณไม่มีสิทธิ์ดาวน์โหลดไฟล์แนบของคำขอนี้' });
      return;
    }
    if (!target.attachment) {
      res.status(404).json({ error: 'คำขอนี้ไม่มีไฟล์แนบ' });
      return;
    }
    const stored = store.attachments.get(target.attachment.id);
    if (!stored) {
      res.status(404).json({ error: 'ไม่พบไฟล์แนบในพื้นที่จัดเก็บที่ปลอดภัย' });
      return;
    }

    // Re-verify path confinement before reading local cache, or serve durable MongoDB copy
    const safePath = safeResolvePath(store.uploadDir, path.basename(stored.storagePath));
    const hasDiskFile = fs.existsSync(safePath);
    if (!hasDiskFile && !stored.contentBase64) {
      res.status(404).json({ error: 'ไม่พบไฟล์แนบในพื้นที่จัดเก็บที่ปลอดภัย' });
      return;
    }

    res.setHeader('Content-Type', stored.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', 'sandbox');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(stored.originalName)}"`,
    );
    if (hasDiskFile) {
      fs.createReadStream(safePath).pipe(res);
      return;
    }

    const buffer = Buffer.from(stored.contentBase64!, 'base64');
    try {
      fs.writeFileSync(safePath, buffer);
    } catch {
      // Serve directly from memory/DB copy if ephemeral disk is read-only
    }
    res.send(buffer);
  });

  // ---------------------------------------------------------------------------
  // 4. Admin-Only Analytics, Categories, Departments, Users, SOP, Audit & PDPA
  // ---------------------------------------------------------------------------

  const adminOnly = [authGuard, requireRole(store, ['ADMIN'])];

  app.get('/api/admin/analytics', ...adminOnly, (_req, res) => {
    const insights = computeOperationalInsights(store.requests);
    res.json({ insights });
  });

  app.get('/api/admin/audit-logs', ...adminOnly, (req, res) => {
    const resultFilter = typeof req.query.result === 'string' ? req.query.result : '';
    const resourceFilter = typeof req.query.resourceType === 'string' ? req.query.resourceType : '';
    let logs = store.auditLogs;
    if (resultFilter) {
      logs = logs.filter((l) => l.result === resultFilter);
    }
    if (resourceFilter) {
      logs = logs.filter((l) => l.resourceType === resourceFilter);
    }
    res.json({ auditLogs: logs });
  });

  app.get('/api/admin/users', ...adminOnly, (_req, res) => {
    const users = Array.from(store.users.values()).map(toAuthUser);
    res.json({ users });
  });

  app.post('/api/admin/users', ...adminOnly, async (req: AuthenticatedRequest, res, next) => {
    try {
      const actor = req.authUser!;
      const parsed = createUserByAdminSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลผู้ใช้ไม่ถูกต้อง' });
        return;
      }
      if (store.findUserByEmail(parsed.data.email)) {
        res.status(409).json({ error: 'อีเมลนี้มีบัญชีอยู่ในระบบแล้ว' });
        return;
      }

      const passwordHash = await bcrypt.hash(parsed.data.password, BCRYPT_ROUNDS);
      const created = store.createUserRecord({
        email: parsed.data.email,
        displayName: sanitizePlainText(parsed.data.displayName),
        role: parsed.data.role,
        department: sanitizePlainText(parsed.data.department),
        passwordHash,
        pdpaConsentAt: new Date().toISOString(),
      });

      store.appendAuditLog({
        userId: actor.id,
        actorName: actor.displayName,
        actorRole: 'ADMIN',
        action: 'USER_CREATED_BY_ADMIN',
        resourceType: 'USER',
        resourceId: created.id,
        previousValue: null,
        newValue: { role: created.role, department: created.department },
        result: 'SUCCESS',
      });

      res.status(201).json({ user: toAuthUser(created) });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/admin/users/:id/status', ...adminOnly, (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    const targetUser = store.users.get(req.params.id);
    if (!targetUser) {
      res.status(404).json({ error: 'ไม่พบบัญชีผู้ใช้ที่ระบุ' });
      return;
    }

    const parsed = adminUpdateUserStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' });
      return;
    }

    if (parsed.data.disabled !== undefined && targetUser.id === actor.id) {
      res.status(400).json({ error: 'ไม่สามารถระงับบัญชีของตนเองที่กำลังใช้งานอยู่ได้' });
      return;
    }

    if (parsed.data.disabled !== undefined && targetUser.role === 'ADMIN') {
      res.status(400).json({ error: 'ไม่สามารถระงับบัญชีผู้ดูแลระบบผ่านหน้านี้ได้' });
      return;
    }

    const prev = {
      disabled: Boolean(targetUser.disabled),
      isLocked: Boolean(targetUser.lockedUntil && targetUser.lockedUntil > Date.now()),
    };

    if (parsed.data.disabled !== undefined) {
      targetUser.disabled = parsed.data.disabled;
      if (targetUser.disabled) {
        store.revokeUserSessions(targetUser.id);
      }
    }

    if (parsed.data.unlock) {
      targetUser.failedAttempts = 0;
      targetUser.lockedUntil = null;
    }

    store.saveUser(targetUser);

    store.appendAuditLog({
      userId: actor.id,
      actorName: actor.displayName,
      actorRole: 'ADMIN',
      action: 'USER_STATUS_UPDATED',
      resourceType: 'USER',
      resourceId: targetUser.id,
      previousValue: prev,
      newValue: {
        disabled: Boolean(targetUser.disabled),
        isLocked: Boolean(targetUser.lockedUntil && targetUser.lockedUntil > Date.now()),
      },
      result: 'SUCCESS',
    });

    res.json({ user: toAuthUser(targetUser) });
  });

  app.post(
    '/api/admin/users/:id/reset-password',
    ...adminOnly,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const actor = req.authUser!;
        const targetUser = store.users.get(req.params.id);
        if (!targetUser) {
          res.status(404).json({ error: 'ไม่พบบัญชีผู้ใช้ที่ระบุ' });
          return;
        }
        if (targetUser.id === actor.id) {
          res.status(400).json({ error: 'กรุณาเปลี่ยนรหัสผ่านของตนเองผ่านเมนูตั้งค่าความปลอดภัย' });
          return;
        }
        if (targetUser.role === 'ADMIN') {
          res.status(400).json({ error: 'ไม่สามารถรีเซ็ตรหัสผ่านบัญชีผู้ดูแลระบบผ่านหน้านี้ได้' });
          return;
        }

        const parsed = adminResetPasswordSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: parsed.error.issues[0]?.message ?? 'รหัสผ่านใหม่ไม่ตรงตามมาตรฐานความปลอดภัย',
          });
          return;
        }

        targetUser.passwordHash = await bcrypt.hash(parsed.data.newPassword, BCRYPT_ROUNDS);
        targetUser.failedAttempts = 0;
        targetUser.lockedUntil = null;
        await store.saveUser(targetUser);
        await store.revokeUserSessions(targetUser.id);

        store.appendAuditLog({
          userId: actor.id,
          actorName: actor.displayName,
          actorRole: 'ADMIN',
          action: 'USER_PASSWORD_RESET_BY_ADMIN',
          resourceType: 'USER',
          resourceId: targetUser.id,
          previousValue: null,
          newValue: { sessionsRevoked: true, unlocked: true },
          result: 'SUCCESS',
        });

        res.json({ ok: true, user: toAuthUser(targetUser) });
      } catch (err) {
        next(err);
      }
    },
  );

  app.put('/api/admin/categories/:id', ...adminOnly, (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    const idx = store.categories.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'ไม่พบหมวดหมู่ที่ระบุ' });
      return;
    }

    const parsed = categoryUpdateSchema.safeParse({
      ...req.body,
      id: req.params.id,
    });
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลหมวดหมู่ไม่ถูกต้อง' });
      return;
    }

    const prev = { ...store.categories[idx] };
    store.categories[idx] = {
      id: parsed.data.id,
      labelTh: sanitizePlainText(parsed.data.labelTh),
      defaultDepartment: sanitizePlainText(parsed.data.defaultDepartment),
      description: sanitizePlainText(parsed.data.description),
      active: parsed.data.active,
    };
    store.saveCategory(store.categories[idx]);

    store.appendAuditLog({
      userId: actor.id,
      actorName: actor.displayName,
      actorRole: 'ADMIN',
      action: 'CATEGORY_UPDATED',
      resourceType: 'CATEGORY',
      resourceId: parsed.data.id,
      previousValue: prev,
      newValue: store.categories[idx] as unknown as Record<string, unknown>,
      result: 'SUCCESS',
    });

    res.json({ category: store.categories[idx] });
  });

  app.post('/api/admin/departments', ...adminOnly, (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    const parsed = departmentCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ชื่อแผนกไม่ถูกต้อง' });
      return;
    }
    const cleanName = sanitizePlainText(parsed.data.name);
    if (store.departments.some((d) => d.name.toLowerCase() === cleanName.toLowerCase())) {
      res.status(409).json({ error: 'มีหน่วยงานนี้อยู่ในระบบแล้ว' });
      return;
    }
    const dept = {
      id: generateSecureId('dept'),
      name: cleanName,
      active: true,
    };
    store.saveDepartment(dept, true);

    store.appendAuditLog({
      userId: actor.id,
      actorName: actor.displayName,
      actorRole: 'ADMIN',
      action: 'DEPARTMENT_CREATED',
      resourceType: 'DEPARTMENT',
      resourceId: dept.id,
      previousValue: null,
      newValue: dept,
      result: 'SUCCESS',
    });

    res.status(201).json({ department: dept });
  });

  app.patch('/api/admin/departments/:id', ...adminOnly, (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    const dept = store.departments.find((d) => d.id === req.params.id);
    if (!dept) {
      res.status(404).json({ error: 'ไม่พบหน่วยงานที่ระบุ' });
      return;
    }
    const parsed = departmentUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลหน่วยงานไม่ถูกต้อง' });
      return;
    }
    const prev = { ...dept };
    dept.active = parsed.data.active;
    if (parsed.data.name) dept.name = sanitizePlainText(parsed.data.name);
    store.saveDepartment(dept, false);

    store.appendAuditLog({
      userId: actor.id,
      actorName: actor.displayName,
      actorRole: 'ADMIN',
      action: 'DEPARTMENT_UPDATED',
      resourceType: 'DEPARTMENT',
      resourceId: dept.id,
      previousValue: prev,
      newValue: dept as unknown as Record<string, unknown>,
      result: 'SUCCESS',
    });

    res.json({ department: dept });
  });

  app.post('/api/admin/sops/draft', ...adminOnly, async (req: AuthenticatedRequest, res, next) => {
    try {
      const actor = req.authUser!;
      const rate = aiLimiter.check(`ai:${actor.id}`);
      if (!rate.allowed) {
        res.status(429).json({ error: 'เรียกใช้งาน AI บ่อยเกินกำหนด กรุณารอสักครู่' });
        return;
      }

      const parsed = sopDraftSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลร่าง SOP ไม่ถูกต้อง' });
        return;
      }

      const outcome = await generateSopDraftSafely(parsed.data);
      let maxSopSeq = 0;
      for (const s of store.sops) {
        const m = /^SOP-(\d+)$/.exec(s.id);
        if (m) maxSopSeq = Math.max(maxSopSeq, Number(m[1]));
      }
      const sop = {
        id: `SOP-${String(Math.max(store.sops.length, maxSopSeq) + 1).padStart(3, '0')}`,
        ...outcome.draft,
        requiresReview: true, // Admin must explicitly confirm before publishing
        updatedAt: new Date().toISOString(),
      };
      await store.saveSop(sop, true);

      store.appendAuditLog({
        userId: actor.id,
        actorName: actor.displayName,
        actorRole: 'ADMIN',
        action: 'SOP_DRAFT_CREATED',
        resourceType: 'SOP',
        resourceId: sop.id,
        previousValue: null,
        newValue: { source: sop.source, redactedFields: outcome.redactedFields },
        result: 'SUCCESS',
      });

      res.status(201).json({ sop, providerWarning: outcome.providerWarning });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/admin/sops/:id/approve', ...adminOnly, (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    const sop = store.sops.find((s) => s.id === req.params.id);
    if (!sop) {
      res.status(404).json({ error: 'ไม่พบเอกสาร SOP ที่ระบุ' });
      return;
    }
    const prev = { requiresReview: sop.requiresReview };
    sop.requiresReview = false;
    sop.updatedAt = new Date().toISOString();
    store.saveSop(sop, false);

    store.appendAuditLog({
      userId: actor.id,
      actorName: actor.displayName,
      actorRole: 'ADMIN',
      action: 'SOP_APPROVED',
      resourceType: 'SOP',
      resourceId: sop.id,
      previousValue: prev,
      newValue: { requiresReview: false },
      result: 'SUCCESS',
    });

    res.json({ sop });
  });

  app.get('/api/admin/pdpa/requests', ...adminOnly, (_req, res) => {
    res.json({ requests: store.pdpaRequests });
  });

  app.patch('/api/admin/pdpa/requests/:id', ...adminOnly, (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    const target = store.pdpaRequests.find((p) => p.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'ไม่พบคำขอ PDPA ที่ระบุ' });
      return;
    }
    if (target.status !== 'PENDING') {
      res.status(400).json({ error: 'คำขอ PDPA นี้ถูกดำเนินการแล้ว' });
      return;
    }

    const parsed = pdpaRequestProcessSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' });
      return;
    }

    const prevStatus = target.status;
    target.status = parsed.data.action === 'COMPLETE' ? 'COMPLETED' : 'REJECTED';
    target.processedAt = new Date().toISOString();
    target.processedBy = actor.displayName;
    target.adminNote = parsed.data.adminNote ? sanitizePlainText(parsed.data.adminNote) : undefined;
    store.savePdpaRequest(target, false);

    // If ERASURE approved/completed, anonymize user PII & revoke active sessions
    if (target.status === 'COMPLETED' && target.type === 'ERASURE') {
      const subjectUser = store.users.get(target.userId);
      if (subjectUser && subjectUser.role !== 'ADMIN') {
        const oldEmail = subjectUser.email;
        store.usersByEmail.delete(oldEmail);
        subjectUser.displayName = 'ผู้ใช้งานที่ขอลบข้อมูล (PDPA Erasure)';
        subjectUser.email = `erased-${subjectUser.id}@anonymized.local`;
        subjectUser.disabled = true;
        store.saveUser(subjectUser);
        store.revokeUserSessions(subjectUser.id);

        for (const r of store.requests) {
          if (r.employeeId === subjectUser.id) {
            r.employeeName = 'พนักงานที่ขอลบข้อมูลตาม PDPA';
            store.saveRequest(r, false);
          }
        }
      }
    }

    store.appendAuditLog({
      userId: actor.id,
      actorName: actor.displayName,
      actorRole: 'ADMIN',
      action: `PDPA_REQUEST_${target.status}`,
      resourceType: 'PDPA',
      resourceId: target.id,
      previousValue: { status: prevStatus },
      newValue: { status: target.status, type: target.type },
      result: 'SUCCESS',
    });

    res.json({ pdpaRequest: target });
  });

  app.post('/api/admin/pdpa/retention-run', ...adminOnly, async (req: AuthenticatedRequest, res, next) => {
    try {
      const actor = req.authUser!;
      const summary = await store.enforcePdpaRetention();

      store.appendAuditLog({
        userId: actor.id,
        actorName: actor.displayName,
        actorRole: 'ADMIN',
        action: 'PDPA_RETENTION_ENFORCED',
        resourceType: 'PDPA',
        resourceId: 'retention-policy',
        previousValue: null,
        newValue: summary,
        result: 'SUCCESS',
      });

      res.json({ ok: true, ...summary });
    } catch (err) {
      next(err);
    }
  });

  // Catch-all for unknown /api routes (avoid falling through to HTML)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'ไม่พบ API Endpoint ที่ร้องขอ' });
  });

  // Global secure error handler — never leak stack traces or internal paths
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({ error: 'ขนาดไฟล์แนบต้องไม่เกิน 2 MB' });
        return;
      }
      res.status(400).json({ error: 'ไม่สามารถประมวลผลไฟล์แนบได้' });
      return;
    }
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'รูปแบบข้อมูล JSON ไม่ถูกต้อง' });
      return;
    }
    res.status(500).json({
      error: 'เกิดข้อผิดพลาดภายในระบบ กรุณาลองใหม่อีกครั้ง',
      code: 'INTERNAL_ERROR',
    });
  });

  return { app, store };
}
