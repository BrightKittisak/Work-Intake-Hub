import { Collection, Db, MongoClient } from 'mongodb';
import type {
  AuditLogEntry,
  CategoryDefinition,
  DepartmentDefinition,
  EmployeeRequest,
  NotificationItem,
  PdpaDataRequest,
  SOPItem,
} from '../src/types/request';
import type { SessionRecord, StoredAttachment, UserRecord } from './store';

interface WorkspaceMetaDoc {
  _id: string;
  workspaceInitialized: boolean;
  revision?: number;
  updatedAt: string;
}

type SessionDoc = SessionRecord & { expiresAtDate: Date };

function stripMongoId<T extends Record<string, unknown>>(doc: T): Omit<T, '_id'> {
  const copy = { ...doc };
  delete copy._id;
  return copy;
}

export class MongoPersistenceAdapter {
  private client: MongoClient | null = null;
  private db: Db | null = null;
  private writeQueue: Promise<void> = Promise.resolve();
  private connected = false;
  private lastError: string | null = null;
  private currentRevision = 0;

  constructor(
    private readonly uri: string,
    private readonly dbName: string,
  ) {}

  get isConnected(): boolean {
    return this.connected && this.db !== null;
  }

  get connectionError(): string | null {
    return this.lastError;
  }

  getLocalRevision(): number {
    return this.currentRevision;
  }

  async connectAndEnsureIndexes(): Promise<void> {
    this.client = new MongoClient(this.uri, {
      serverSelectionTimeoutMS: 8000,
      maxPoolSize: 20,
    });
    try {
      await this.client.connect();
      this.db = this.client.db(this.dbName);
      this.connected = true;
      this.lastError = null;
    } catch (err) {
      await this.client.close().catch(() => {});
      this.client = null;
      this.db = null;
      this.connected = false;
      this.lastError = err instanceof Error ? err.message : 'MongoDB connection failed';
      throw err;
    }

    await Promise.all([
      this.col<UserRecord>('users').createIndexes([
        { key: { id: 1 }, unique: true },
        { key: { email: 1 }, unique: true },
      ]),
      this.col<SessionDoc>('sessions').createIndexes([
        { key: { id: 1 }, unique: true },
        { key: { expiresAtDate: 1 }, expireAfterSeconds: 0 },
      ]),
      this.col<EmployeeRequest>('requests').createIndexes([
        { key: { id: 1 }, unique: true },
        { key: { employeeId: 1 } },
        { key: { assignedStaffId: 1 } },
        { key: { status: 1 } },
        { key: { createdAt: -1 } },
      ]),
      this.col<CategoryDefinition>('categories').createIndex({ id: 1 }, { unique: true }),
      this.col<DepartmentDefinition>('departments').createIndex({ id: 1 }, { unique: true }),
      this.col<SOPItem>('sops').createIndex({ id: 1 }, { unique: true }),
      this.col<NotificationItem>('notifications').createIndexes([
        { key: { id: 1 }, unique: true },
        { key: { createdAt: -1 } },
      ]),
      this.col<AuditLogEntry>('audit_logs').createIndexes([
        { key: { id: 1 }, unique: true },
        { key: { timestamp: -1 } },
      ]),
      this.col<PdpaDataRequest>('pdpa_requests').createIndex({ id: 1 }, { unique: true }),
      this.col<StoredAttachment>('attachments').createIndex({ id: 1 }, { unique: true }),
    ]);
  }

  private col<T extends object>(name: string): Collection<T> {
    if (!this.db) {
      throw new Error('MongoDB connection is not initialized');
    }
    return this.db.collection<T>(name);
  }

  enqueue(task: () => Promise<void>, bumpRevision = true): Promise<void> {
    if (!this.isConnected) return Promise.resolve();
    const run = this.writeQueue
      .then(async () => {
        await task();
        if (bumpRevision) {
          const meta = await this.col<WorkspaceMetaDoc>('workspace_meta').findOneAndUpdate(
            { _id: 'workspace' },
            {
              $inc: { revision: 1 },
              $set: { updatedAt: new Date().toISOString() },
            },
            { upsert: true, returnDocument: 'after' },
          );
          if (meta && typeof meta.revision === 'number') {
            this.currentRevision = Math.max(this.currentRevision, meta.revision);
          }
        }
      })
      .catch((err) => {
        this.lastError = err instanceof Error ? err.message : 'MongoDB write error';
      });
    this.writeQueue = run;
    return run;
  }

  async flush(): Promise<void> {
    await this.writeQueue;
  }

  async close(): Promise<void> {
    await this.flush();
    if (this.client) {
      await this.client.close();
      this.client = null;
      this.db = null;
      this.connected = false;
    }
  }

  async getRemoteRevision(): Promise<number | null> {
    if (!this.isConnected) return null;
    const meta = await this.col<WorkspaceMetaDoc>('workspace_meta').findOne(
      { _id: 'workspace' },
      { projection: { revision: 1 } },
    );
    return typeof meta?.revision === 'number' ? meta.revision : 0;
  }

  async getSessionById(sessionId: string): Promise<SessionRecord | null> {
    if (!this.isConnected) return null;
    const doc = await this.col<SessionDoc>('sessions').findOne({ id: sessionId });
    if (!doc) return null;
    const clean = stripMongoId(doc as unknown as Record<string, unknown>);
    delete clean.expiresAtDate;
    return clean as unknown as SessionRecord;
  }

  async deleteAuditLogsBefore(cutoffIso: string): Promise<number> {
    if (!this.isConnected) return 0;
    let deletedCount = 0;
    await this.enqueue(async () => {
      const res = await this.col<AuditLogEntry>('audit_logs').deleteMany({
        timestamp: { $lt: cutoffIso },
      });
      deletedCount = res.deletedCount ?? 0;
    }, true);
    return deletedCount;
  }

  async loadAll(): Promise<{
    hasExistingData: boolean;
    workspaceInitialized: boolean;
    revision: number;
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
  }> {
    const meta = await this.col<WorkspaceMetaDoc>('workspace_meta').findOne({ _id: 'workspace' });
    const [
      usersRaw,
      sessionsRaw,
      requestsRaw,
      categoriesRaw,
      departmentsRaw,
      sopsRaw,
      notificationsRaw,
      auditLogsRaw,
      pdpaRaw,
      attachmentsRaw,
    ] = await Promise.all([
      this.col<UserRecord>('users').find({}).toArray(),
      this.col<SessionDoc>('sessions').find({}).toArray(),
      this.col<EmployeeRequest>('requests').find({}).sort({ createdAt: -1 }).toArray(),
      this.col<CategoryDefinition>('categories').find({}).toArray(),
      this.col<DepartmentDefinition>('departments').find({}).toArray(),
      this.col<SOPItem>('sops').find({}).toArray(),
      this.col<NotificationItem>('notifications').find({}).sort({ createdAt: -1 }).toArray(),
      this.col<AuditLogEntry>('audit_logs').find({}).sort({ timestamp: -1 }).limit(2000).toArray(),
      this.col<PdpaDataRequest>('pdpa_requests').find({}).sort({ requestedAt: -1 }).toArray(),
      this.col<StoredAttachment>('attachments').find({}).toArray(),
    ]);

    const hasExistingData =
      meta !== null || usersRaw.length > 0 || requestsRaw.length > 0 || categoriesRaw.length > 0;
    const revision = typeof meta?.revision === 'number' ? meta.revision : 0;
    this.currentRevision = revision;

    return {
      hasExistingData,
      workspaceInitialized: Boolean(meta?.workspaceInitialized),
      revision,
      users: usersRaw.map((d) => stripMongoId(d as unknown as Record<string, unknown>) as unknown as UserRecord),
      sessions: sessionsRaw.map((d) => {
        const clean = stripMongoId(d as unknown as Record<string, unknown>);
        delete clean.expiresAtDate;
        return clean as unknown as SessionRecord;
      }),
      requests: requestsRaw.map((d) => stripMongoId(d as unknown as Record<string, unknown>) as unknown as EmployeeRequest),
      categories: categoriesRaw.map((d) => stripMongoId(d as unknown as Record<string, unknown>) as unknown as CategoryDefinition),
      departments: departmentsRaw.map((d) => stripMongoId(d as unknown as Record<string, unknown>) as unknown as DepartmentDefinition),
      sops: sopsRaw.map((d) => stripMongoId(d as unknown as Record<string, unknown>) as unknown as SOPItem),
      notifications: notificationsRaw.map((d) => stripMongoId(d as unknown as Record<string, unknown>) as unknown as NotificationItem),
      auditLogs: auditLogsRaw.map((d) => stripMongoId(d as unknown as Record<string, unknown>) as unknown as AuditLogEntry),
      pdpaRequests: pdpaRaw.map((d) => stripMongoId(d as unknown as Record<string, unknown>) as unknown as PdpaDataRequest),
      attachments: attachmentsRaw.map((d) => stripMongoId(d as unknown as Record<string, unknown>) as unknown as StoredAttachment),
    };
  }

  async seedInitialData(data: {
    workspaceInitialized: boolean;
    users: UserRecord[];
    requests: EmployeeRequest[];
    categories: CategoryDefinition[];
    departments: DepartmentDefinition[];
    sops: SOPItem[];
    notifications: NotificationItem[];
  }): Promise<void> {
    await this.col<WorkspaceMetaDoc>('workspace_meta').updateOne(
      { _id: 'workspace' },
      {
        $set: {
          workspaceInitialized: data.workspaceInitialized,
          revision: 1,
          updatedAt: new Date().toISOString(),
        },
      },
      { upsert: true },
    );
    this.currentRevision = 1;
    if (data.users.length > 0) {
      await this.col<UserRecord>('users').insertMany(data.users.map((u) => ({ ...u })));
    }
    if (data.categories.length > 0) {
      await this.col<CategoryDefinition>('categories').insertMany(data.categories.map((c) => ({ ...c })));
    }
    if (data.departments.length > 0) {
      await this.col<DepartmentDefinition>('departments').insertMany(data.departments.map((d) => ({ ...d })));
    }
    if (data.sops.length > 0) {
      await this.col<SOPItem>('sops').insertMany(data.sops.map((s) => ({ ...s })));
    }
    if (data.requests.length > 0) {
      await this.col<EmployeeRequest>('requests').insertMany(data.requests.map((r) => ({ ...r })));
    }
    if (data.notifications.length > 0) {
      await this.col<NotificationItem>('notifications').insertMany(data.notifications.map((n) => ({ ...n })));
    }
  }

  setWorkspaceInitialized(initialized: boolean): Promise<void> {
    return this.enqueue(async () => {
      await this.col<WorkspaceMetaDoc>('workspace_meta').updateOne(
        { _id: 'workspace' },
        { $set: { workspaceInitialized: initialized, updatedAt: new Date().toISOString() } },
        { upsert: true },
      );
    });
  }

  upsertUser(user: UserRecord): Promise<void> {
    const snapshot = { ...user };
    return this.enqueue(async () => {
      await this.col<UserRecord>('users').updateOne(
        { id: snapshot.id },
        { $set: snapshot },
        { upsert: true },
      );
    });
  }

  upsertSession(session: SessionRecord, bumpRevision = true): Promise<void> {
    const doc: SessionDoc = {
      ...session,
      expiresAtDate: new Date(session.expiresAt),
    };
    return this.enqueue(async () => {
      await this.col<SessionDoc>('sessions').updateOne(
        { id: doc.id },
        { $set: doc },
        { upsert: true },
      );
    }, bumpRevision);
  }

  deleteSession(sessionId: string): Promise<void> {
    return this.enqueue(async () => {
      await this.col<SessionDoc>('sessions').deleteOne({ id: sessionId });
    });
  }

  deleteSessionsForUser(userId: string, exceptSessionId?: string): Promise<void> {
    return this.enqueue(async () => {
      if (exceptSessionId) {
        await this.col<SessionDoc>('sessions').deleteMany({
          userId,
          id: { $ne: exceptSessionId },
        });
      } else {
        await this.col<SessionDoc>('sessions').deleteMany({ userId });
      }
    });
  }

  upsertRequest(req: EmployeeRequest): Promise<void> {
    const snapshot = structuredClone(req);
    return this.enqueue(async () => {
      await this.col<EmployeeRequest>('requests').updateOne(
        { id: snapshot.id },
        { $set: snapshot },
        { upsert: true },
      );
    });
  }

  deleteRequest(requestId: string): Promise<void> {
    return this.enqueue(async () => {
      await this.col<EmployeeRequest>('requests').deleteOne({ id: requestId });
    });
  }

  upsertCategory(category: CategoryDefinition): Promise<void> {
    const snapshot = { ...category };
    return this.enqueue(async () => {
      await this.col<CategoryDefinition>('categories').updateOne(
        { id: snapshot.id },
        { $set: snapshot },
        { upsert: true },
      );
    });
  }

  upsertDepartment(department: DepartmentDefinition): Promise<void> {
    const snapshot = { ...department };
    return this.enqueue(async () => {
      await this.col<DepartmentDefinition>('departments').updateOne(
        { id: snapshot.id },
        { $set: snapshot },
        { upsert: true },
      );
    });
  }

  upsertSop(sop: SOPItem): Promise<void> {
    const snapshot = structuredClone(sop);
    return this.enqueue(async () => {
      await this.col<SOPItem>('sops').updateOne(
        { id: snapshot.id },
        { $set: snapshot },
        { upsert: true },
      );
    });
  }

  upsertNotification(notification: NotificationItem): Promise<void> {
    const snapshot = { ...notification };
    return this.enqueue(async () => {
      await this.col<NotificationItem>('notifications').updateOne(
        { id: snapshot.id },
        { $set: snapshot },
        { upsert: true },
      );
    });
  }

  insertAuditLog(log: AuditLogEntry): Promise<void> {
    const snapshot = structuredClone(log);
    return this.enqueue(async () => {
      await this.col<AuditLogEntry>('audit_logs').insertOne(snapshot);
    });
  }

  upsertPdpaRequest(pdpa: PdpaDataRequest): Promise<void> {
    const snapshot = { ...pdpa };
    return this.enqueue(async () => {
      await this.col<PdpaDataRequest>('pdpa_requests').updateOne(
        { id: snapshot.id },
        { $set: snapshot },
        { upsert: true },
      );
    });
  }

  upsertAttachment(attachment: StoredAttachment): Promise<void> {
    const snapshot = { ...attachment };
    return this.enqueue(async () => {
      await this.col<StoredAttachment>('attachments').updateOne(
        { id: snapshot.id },
        { $set: snapshot },
        { upsert: true },
      );
    });
  }

  deleteAttachment(attachmentId: string): Promise<void> {
    return this.enqueue(async () => {
      await this.col<StoredAttachment>('attachments').deleteOne({ id: attachmentId });
    });
  }
}
