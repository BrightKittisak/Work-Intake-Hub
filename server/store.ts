import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import {
  SEED_CATEGORIES,
  SEED_NOTIFICATIONS,
  SEED_REQUESTS,
  SEED_SOPS,
} from '../src/data/seedData';
import {
  AuditLogEntry,
  AuthUser,
  CategoryDefinition,
  DEPARTMENTS,
  DepartmentDefinition,
  EmployeeRequest,
  NotificationItem,
  PdpaDataRequest,
  SOPItem,
  UserRole,
} from '../src/types/request';
import type { MongoPersistenceAdapter } from './mongoSync';
import { generateSecureId, safeResolvePath } from './security';

export interface UserRecord extends AuthUser {
  passwordHash: string;
  failedAttempts: number;
  lockedUntil: number | null;
  disabled?: boolean;
  pdpaConsentAt?: string;
}

export interface SessionRecord {
  id: string;
  userId: string;
  createdAt: number;
  lastActivityAt: number;
  expiresAt: number;
}

export interface StoredAttachment {
  id: string;
  requestId: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
  contentBase64?: string;
  uploadedBy: string;
  uploadedAt: string;
}

export const BCRYPT_ROUNDS = 12;

export function toAuthUser(user: UserRecord): AuthUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    department: user.department,
    createdAt: user.createdAt,
    disabled: Boolean(user.disabled),
    isLocked: Boolean(user.lockedUntil && user.lockedUntil > Date.now()),
  };
}

const SCRUB_KEY_REGEX = /pass(word|wd)?|secret|token|cookie|auth|key/i;

function scrubSensitiveLogValues(
  val: Record<string, unknown> | string | null,
): Record<string, unknown> | string | null {
  if (val === null || typeof val === 'string') return val;
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(val)) {
    if (SCRUB_KEY_REGEX.test(k)) {
      cleaned[k] = '[REDACTED]';
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      cleaned[k] = scrubSensitiveLogValues(v as Record<string, unknown>);
    } else {
      cleaned[k] = v;
    }
  }
  return cleaned;
}

export class AppStore {
  public workspaceInitialized = false;
  public users = new Map<string, UserRecord>();
  public usersByEmail = new Map<string, string>();
  public sessions = new Map<string, SessionRecord>();
  public requests: EmployeeRequest[] = [];
  public categories: CategoryDefinition[] = [];
  public departments: DepartmentDefinition[] = [];
  public sops: SOPItem[] = [];
  public notifications: NotificationItem[] = [];
  public auditLogs: AuditLogEntry[] = [];
  public pdpaRequests: PdpaDataRequest[] = [];
  public attachments = new Map<string, StoredAttachment>();
  public readonly uploadDir: string;
  private mongoAdapter: MongoPersistenceAdapter | null = null;
  private lastSyncCheckAt = 0;
  private syncInFlight: Promise<void> | null = null;

  constructor(customUploadDir?: string) {
    const defaultDir =
      process.env.VERCEL === '1' || process.env.AWS_LAMBDA_FUNCTION_NAME
        ? path.join(os.tmpdir(), 'rf_secure_uploads')
        : path.resolve(process.cwd(), '.secure_uploads');
    let resolvedDir = customUploadDir ?? defaultDir;
    try {
      fs.mkdirSync(resolvedDir, { recursive: true });
    } catch {
      resolvedDir = path.join(os.tmpdir(), 'rf_secure_uploads');
      try {
        fs.mkdirSync(resolvedDir, { recursive: true });
      } catch {
        // Fallback safely if disk is unavailable; attachments remain persisted via contentBase64
      }
    }
    this.uploadDir = resolvedDir;
    this.reset();
  }

  getDbMode(): 'mongodb' | 'memory' {
    return this.mongoAdapter?.isConnected ? 'mongodb' : 'memory';
  }

  private applyLoadedSnapshot(existing: {
    workspaceInitialized: boolean;
    users: UserRecord[];
    sessions: SessionRecord[];
    requests: EmployeeRequest[];
    categories: CategoryDefinition[];
    departments: DepartmentDefinition[];
    sops: SOPItem[];
    notifications: NotificationItem[];
    auditLogs: AuditLogEntry[];
    pdpaRequests: PdpaDataRequest[];
    attachments: StoredAttachment[];
  }): void {
    this.workspaceInitialized = existing.workspaceInitialized;
    this.users.clear();
    this.usersByEmail.clear();
    for (const u of existing.users) {
      this.users.set(u.id, u);
      this.usersByEmail.set(u.email.toLowerCase(), u.id);
    }
    this.sessions.clear();
    const now = Date.now();
    for (const s of existing.sessions) {
      if (s.expiresAt > now) {
        this.sessions.set(s.id, s);
      }
    }
    this.requests = existing.requests;
    this.categories =
      existing.categories.length > 0 ? existing.categories : structuredClone(SEED_CATEGORIES);
    this.departments =
      existing.departments.length > 0
        ? existing.departments
        : DEPARTMENTS.map((name, idx) => ({ id: `dept-${idx + 1}`, name, active: true }));
    this.sops = existing.sops.length > 0 ? existing.sops : structuredClone(SEED_SOPS);
    this.notifications = existing.notifications;
    this.auditLogs = existing.auditLogs;
    this.pdpaRequests = existing.pdpaRequests;
    this.attachments.clear();
    for (const att of existing.attachments) {
      this.attachments.set(att.id, att);
    }
  }

  async initMongoIfConfigured(): Promise<void> {
    const uri = process.env.MONGODB_URI?.trim();
    if (!uri) {
      return;
    }
    const dbName = process.env.MONGODB_DB_NAME?.trim() || 'employee_request_db';
    try {
      const { MongoPersistenceAdapter } = await import('./mongoSync');
      const adapter = new MongoPersistenceAdapter(uri, dbName);
      await adapter.connectAndEnsureIndexes();
      const existing = await adapter.loadAll();

      if (existing.hasExistingData) {
        this.applyLoadedSnapshot(existing);
      } else {
        await adapter.seedInitialData({
          workspaceInitialized: this.workspaceInitialized,
          users: Array.from(this.users.values()),
          requests: this.requests,
          categories: this.categories,
          departments: this.departments,
          sops: this.sops,
          notifications: this.notifications,
        });
      }

      this.mongoAdapter = adapter;
      this.lastSyncCheckAt = Date.now();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      const hint = /tlsv1 alert internal error|SSL alert number 80/i.test(msg)
        ? ' — Check MongoDB Atlas Network Access (allow 0.0.0.0/0) and ensure the cluster is active'
        : '';
      console.warn(
        `[AI Studio] MongoDB unavailable — falling back to in-memory storage: ${msg}${hint}`,
      );
      this.mongoAdapter = null;
    }
  }

  async syncFromMongoIfStale(force = false): Promise<void> {
    if (!this.mongoAdapter?.isConnected) return;
    if (!force && Date.now() - this.lastSyncCheckAt < 800) {
      return;
    }
    if (!this.syncInFlight) {
      this.syncInFlight = (async () => {
        try {
          if (!this.mongoAdapter?.isConnected) return;
          await this.mongoAdapter.flush();
          const remoteRev = await this.mongoAdapter.getRemoteRevision();
          this.lastSyncCheckAt = Date.now();
          if (remoteRev !== null && remoteRev > this.mongoAdapter.getLocalRevision()) {
            const snapshot = await this.mongoAdapter.loadAll();
            this.applyLoadedSnapshot(snapshot);
          }
        } catch (err) {
          console.warn(
            '[Sync] MongoDB state refresh failed:',
            err instanceof Error ? err.message : 'Unknown error',
          );
        } finally {
          this.syncInFlight = null;
        }
      })();
    }
    await this.syncInFlight;
  }

  async resolveSessionAcrossInstances(sessionId: string): Promise<SessionRecord | undefined> {
    const local = this.sessions.get(sessionId);
    if (local) return local;
    if (!this.mongoAdapter?.isConnected) return undefined;
    try {
      const remote = await this.mongoAdapter.getSessionById(sessionId);
      if (!remote) return undefined;
      this.sessions.set(remote.id, remote);
      if (!this.users.has(remote.userId)) {
        await this.syncFromMongoIfStale(true);
      }
      return remote;
    } catch {
      return undefined;
    }
  }

  async flushPersistence(): Promise<void> {
    if (this.mongoAdapter) {
      await this.mongoAdapter.flush();
    }
  }

  async closePersistence(): Promise<void> {
    if (this.mongoAdapter) {
      await this.mongoAdapter.close();
      this.mongoAdapter = null;
    }
  }

  reset(): void {
    this.workspaceInitialized = false;
    this.users.clear();
    this.usersByEmail.clear();
    this.sessions.clear();
    this.requests = structuredClone(SEED_REQUESTS);
    this.categories = structuredClone(SEED_CATEGORIES);
    this.departments = DEPARTMENTS.map((name, idx) => ({
      id: `dept-${idx + 1}`,
      name,
      active: true,
    }));
    this.sops = structuredClone(SEED_SOPS);
    this.notifications = structuredClone(SEED_NOTIFICATIONS);
    this.auditLogs = [];
    this.pdpaRequests = [];
    this.attachments.clear();

    // Provision valid minimal sample attachment files for seeded requests
    for (const reqItem of this.requests) {
      if (!reqItem.attachment) continue;
      const ext = reqItem.attachment.mimeType === 'application/pdf' ? '.pdf' : '.jpg';
      const storagePath = path.join(this.uploadDir, `${reqItem.attachment.id}${ext}`);
      const sampleBytes =
        ext === '.pdf'
          ? Buffer.from(
              '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n',
              'ascii',
            )
          : Buffer.from([
              0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
              0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xff, 0xd9,
            ]);
      try {
        if (!fs.existsSync(storagePath)) {
          fs.writeFileSync(storagePath, sampleBytes);
        }
      } catch {
        // Ignore sample attachment disk write failure safely
      }
      this.attachments.set(reqItem.attachment.id, {
        id: reqItem.attachment.id,
        requestId: reqItem.id,
        originalName: reqItem.attachment.originalName,
        mimeType: reqItem.attachment.mimeType,
        sizeBytes: reqItem.attachment.sizeBytes,
        storagePath,
        contentBase64: sampleBytes.toString('base64'),
        uploadedBy: reqItem.employeeId,
        uploadedAt: reqItem.attachment.uploadedAt,
      });
    }

    const envPasscode = process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim();
    if (envPasscode && envPasscode.length >= 10) {
      const hash = bcrypt.hashSync(envPasscode, BCRYPT_ROUNDS);
      this.createUserRecord({
        id: 'usr-admin-1',
        email: 'admin@company.local',
        displayName: 'ผู้ดูแลระบบกลาง',
        role: 'ADMIN',
        department: 'ฝ่ายบริหารงานทั่วไป (General Administration)',
        passwordHash: hash,
      });
      this.workspaceInitialized = true;
    }
  }

  setWorkspaceInitialized(value: boolean): Promise<void> {
    this.workspaceInitialized = value;
    return this.mongoAdapter?.setWorkspaceInitialized(value) ?? Promise.resolve();
  }

  createUserRecord(params: {
    id?: string;
    email: string;
    displayName: string;
    role: UserRole;
    department: string;
    passwordHash: string;
    pdpaConsentAt?: string;
  }): UserRecord {
    const normalizedEmail = params.email.trim().toLowerCase();
    const id = params.id ?? generateSecureId('usr');
    const record: UserRecord = {
      id,
      email: normalizedEmail,
      displayName: params.displayName,
      role: params.role,
      department: params.department,
      passwordHash: params.passwordHash,
      failedAttempts: 0,
      lockedUntil: null,
      disabled: false,
      createdAt: new Date().toISOString(),
      pdpaConsentAt: params.pdpaConsentAt,
    };
    this.users.set(id, record);
    this.usersByEmail.set(normalizedEmail, id);
    void this.mongoAdapter?.upsertUser(record);
    return record;
  }

  saveUser(user: UserRecord): Promise<void> {
    this.users.set(user.id, user);
    this.usersByEmail.set(user.email.trim().toLowerCase(), user.id);
    return this.mongoAdapter?.upsertUser(user) ?? Promise.resolve();
  }

  findUserByEmail(email: string): UserRecord | undefined {
    const id = this.usersByEmail.get(email.trim().toLowerCase());
    return id ? this.users.get(id) : undefined;
  }

  saveSession(session: SessionRecord, bumpRevision = true): Promise<void> {
    this.sessions.set(session.id, session);
    return this.mongoAdapter?.upsertSession(session, bumpRevision) ?? Promise.resolve();
  }

  removeSession(sessionId: string): Promise<void> {
    this.sessions.delete(sessionId);
    return this.mongoAdapter?.deleteSession(sessionId) ?? Promise.resolve();
  }

  revokeUserSessions(userId: string, exceptSessionId?: string): Promise<void> {
    for (const [sid, sess] of this.sessions.entries()) {
      if (sess.userId === userId && sid !== exceptSessionId) {
        this.sessions.delete(sid);
      }
    }
    return this.mongoAdapter?.deleteSessionsForUser(userId, exceptSessionId) ?? Promise.resolve();
  }

  saveRequest(req: EmployeeRequest, isNew = false): Promise<void> {
    if (isNew) {
      this.requests.unshift(req);
    }
    return this.mongoAdapter?.upsertRequest(req) ?? Promise.resolve();
  }

  removeRequest(requestId: string): Promise<void> {
    const idx = this.requests.findIndex((r) => r.id === requestId);
    if (idx !== -1) {
      this.requests.splice(idx, 1);
    }
    return this.mongoAdapter?.deleteRequest(requestId) ?? Promise.resolve();
  }

  saveCategory(cat: CategoryDefinition): Promise<void> {
    return this.mongoAdapter?.upsertCategory(cat) ?? Promise.resolve();
  }

  saveDepartment(dept: DepartmentDefinition, isNew = false): Promise<void> {
    if (isNew) {
      this.departments.push(dept);
    }
    return this.mongoAdapter?.upsertDepartment(dept) ?? Promise.resolve();
  }

  saveSop(sop: SOPItem, isNew = false): Promise<void> {
    if (isNew) {
      this.sops.unshift(sop);
    }
    return this.mongoAdapter?.upsertSop(sop) ?? Promise.resolve();
  }

  saveNotification(notif: NotificationItem, isNew = false): Promise<void> {
    if (isNew) {
      this.notifications.unshift(notif);
    }
    return this.mongoAdapter?.upsertNotification(notif) ?? Promise.resolve();
  }

  savePdpaRequest(pdpa: PdpaDataRequest, isNew = false): Promise<void> {
    if (isNew) {
      this.pdpaRequests.unshift(pdpa);
    }
    return this.mongoAdapter?.upsertPdpaRequest(pdpa) ?? Promise.resolve();
  }

  saveAttachment(att: StoredAttachment): Promise<void> {
    this.attachments.set(att.id, att);
    return this.mongoAdapter?.upsertAttachment(att) ?? Promise.resolve();
  }

  removeAttachment(attId: string): Promise<void> {
    this.attachments.delete(attId);
    return this.mongoAdapter?.deleteAttachment(attId) ?? Promise.resolve();
  }

  listStaffDirectory(): Array<{ id: string; displayName: string; department: string }> {
    const list: Array<{ id: string; displayName: string; department: string }> = [];
    for (const u of this.users.values()) {
      if (u.role === 'STAFF' && !u.disabled) {
        list.push({
          id: u.id,
          displayName: u.displayName,
          department: u.department,
        });
      }
    }
    return list;
  }

  appendAuditLog(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): AuditLogEntry {
    const record: AuditLogEntry = {
      id: generateSecureId('aud'),
      timestamp: new Date().toISOString(),
      userId: entry.userId,
      actorName: entry.actorName,
      actorRole: entry.actorRole,
      action: entry.action,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId,
      previousValue: scrubSensitiveLogValues(entry.previousValue),
      newValue: scrubSensitiveLogValues(entry.newValue),
      result: entry.result,
      detail: entry.detail,
    };
    this.auditLogs.unshift(record);
    if (this.auditLogs.length > 2000) {
      this.auditLogs.length = 2000;
    }
    this.mongoAdapter?.insertAuditLog(record);
    return record;
  }

  async enforcePdpaRetention(nowMs = Date.now()): Promise<{
    anonymizedRequests: number;
    prunedAuditLogs: number;
    clearedAttachments: number;
  }> {
    const requestCutoffDate = new Date(nowMs);
    requestCutoffDate.setUTCMonth(requestCutoffDate.getUTCMonth() - 24);
    const requestCutoffMs = requestCutoffDate.getTime();

    const auditCutoffDate = new Date(nowMs);
    auditCutoffDate.setUTCMonth(auditCutoffDate.getUTCMonth() - 60);
    const auditCutoffMs = auditCutoffDate.getTime();

    let anonymizedRequests = 0;
    let clearedAttachments = 0;
    const nowIso = new Date(nowMs).toISOString();

    for (const reqItem of this.requests) {
      if (reqItem.pdpaAnonymizedAt) continue;
      if (reqItem.status !== 'เสร็จสิ้น' && reqItem.status !== 'ยกเลิก') continue;
      const closedMs = new Date(reqItem.resolvedAt ?? reqItem.updatedAt).getTime();
      if (!Number.isFinite(closedMs) || closedMs >= requestCutoffMs) continue;

      if (reqItem.attachment) {
        const stored = this.attachments.get(reqItem.attachment.id);
        if (stored) {
          try {
            const safePath = safeResolvePath(this.uploadDir, path.basename(stored.storagePath));
            if (fs.existsSync(safePath)) {
              fs.unlinkSync(safePath);
            }
          } catch {
            // Ignore ephemeral disk cleanup failure safely
          }
          await this.removeAttachment(reqItem.attachment.id);
          clearedAttachments += 1;
        }
        reqItem.attachment = null;
      }

      reqItem.employeeId = 'anonymized-retention';
      reqItem.employeeName = 'ข้อมูลผู้แจ้งถูกทำลายตามนโยบาย PDPA';
      reqItem.title = `[ข้อมูลคำขอครบกำหนดจัดเก็บ 24 เดือน] หมวดหมู่ ${reqItem.category}`;
      reqItem.description =
        'รายละเอียดคำขอถูกทำลายและทำให้ไม่สามารถระบุตัวตนได้อัตโนมัติตามนโยบายจัดเก็บข้อมูล 24 เดือน (PDPA Retention)';
      reqItem.assignedStaffId = '';
      reqItem.assignedStaff = reqItem.assignedStaff ? 'เจ้าหน้าที่ (Anonymized)' : '';
      reqItem.comments = [];
      reqItem.activities = reqItem.activities.map((act) => ({
        ...act,
        actor: 'System Retention',
        detail: undefined,
      }));
      reqItem.aiAnalysis = {
        ...reqItem.aiAnalysis,
        summary: 'ถูกทำลายข้อมูลรายละเอียดตามรอบการจัดเก็บ 24 เดือน',
        recommendedAction: '-',
        suggestedResponse: '-',
      };
      reqItem.pdpaAnonymizedAt = nowIso;
      reqItem.updatedAt = nowIso;

      await this.saveRequest(reqItem, false);
      anonymizedRequests += 1;
    }

    const beforeAuditCount = this.auditLogs.length;
    this.auditLogs = this.auditLogs.filter((log) => {
      const logMs = new Date(log.timestamp).getTime();
      return !Number.isFinite(logMs) || logMs >= auditCutoffMs;
    });
    let prunedAuditLogs = beforeAuditCount - this.auditLogs.length;

    if (this.mongoAdapter?.isConnected) {
      const dbPruned = await this.mongoAdapter.deleteAuditLogsBefore(auditCutoffDate.toISOString());
      prunedAuditLogs = Math.max(prunedAuditLogs, dbPruned);
    }

    return {
      anonymizedRequests,
      prunedAuditLogs,
      clearedAttachments,
    };
  }

  canUserAccessRequest(user: AuthUser, req: EmployeeRequest): boolean {
    if (user.role === 'ADMIN') return true;
    if (user.role === 'STAFF') return req.assignedStaffId === user.id;
    return req.employeeId === user.id;
  }

  projectRequestForUser(user: AuthUser, req: EmployeeRequest): EmployeeRequest {
    if (user.role === 'ADMIN' || user.role === 'EMPLOYEE') {
      return req;
    }
    return {
      ...req,
      aiAnalysis: {
        ...req.aiAnalysis,
        redactedFields: undefined,
      },
    };
  }
}

export const defaultStore = new AppStore();
