import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { AuthUser, UserRole } from '../src/types/request';
import { AppStore, SessionRecord, toAuthUser } from './store';

export const SESSION_COOKIE_NAME = 'erm_sid';
const DEFAULT_IDLE_MINUTES = 120;
const MAX_SESSION_MS = 8 * 60 * 60 * 1000;

export interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
  sessionRecord?: SessionRecord;
}

export function getSessionIdleMs(): number {
  const parsed = Number(process.env.SESSION_IDLE_MINUTES ?? DEFAULT_IDLE_MINUTES);
  const minutes = Number.isFinite(parsed) && parsed >= 5 && parsed <= 480 ? parsed : DEFAULT_IDLE_MINUTES;
  return minutes * 60 * 1000;
}

export function createSession(store: AppStore, userId: string): SessionRecord {
  const now = Date.now();
  const session: SessionRecord = {
    id: crypto.randomBytes(32).toString('hex'),
    userId,
    createdAt: now,
    lastActivityAt: now,
    expiresAt: now + getSessionIdleMs(),
  };
  store.saveSession(session);
  return session;
}

export function setSessionCookie(req: Request, res: Response, sessionId: string): void {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    req.hostname === 'localhost' ||
    req.hostname === '127.0.0.1';

  // Emit HttpOnly, Secure, SameSite=None, Partitioned for iframe compatibility when HTTPS/localhost;
  // fallback to SameSite=Lax if plain HTTP non-localhost (though Secure=true works on Chromium localhost).
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(sessionId)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(getSessionIdleMs() / 1000)}`,
  ];

  if (isHttps) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }

  res.setHeader('Set-Cookie', attrs.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    req.hostname === 'localhost' ||
    req.hostname === '127.0.0.1';

  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
  ];
  if (isHttps) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

export function resolveActiveSession(
  store: AppStore,
  req: Request,
): { user: AuthUser; session: SessionRecord } | null {
  const rawSid = req.cookies?.[SESSION_COOKIE_NAME];
  if (!rawSid || typeof rawSid !== 'string' || !/^[a-f0-9]{64}$/.test(rawSid)) {
    return null;
  }
  const session = store.sessions.get(rawSid);
  if (!session) return null;

  const now = Date.now();
  if (now > session.expiresAt || now - session.createdAt > MAX_SESSION_MS) {
    store.removeSession(rawSid);
    return null;
  }

  const user = store.users.get(session.userId);
  if (!user || user.disabled) {
    store.removeSession(rawSid);
    return null;
  }

  // Sliding session expiration on verified activity (avoid bumping cross-instance sync revision)
  session.lastActivityAt = now;
  session.expiresAt = Math.min(session.createdAt + MAX_SESSION_MS, now + getSessionIdleMs());
  store.saveSession(session, false);
  return { user: toAuthUser(user), session };
}

export async function resolveActiveSessionAsync(
  store: AppStore,
  req: Request,
): Promise<{ user: AuthUser; session: SessionRecord } | null> {
  const rawSid = req.cookies?.[SESSION_COOKIE_NAME];
  if (!rawSid || typeof rawSid !== 'string' || !/^[a-f0-9]{64}$/.test(rawSid)) {
    return null;
  }
  let session = store.sessions.get(rawSid);
  if (!session) {
    session = await store.resolveSessionAcrossInstances(rawSid);
  }
  if (!session) return null;

  const now = Date.now();
  if (now > session.expiresAt || now - session.createdAt > MAX_SESSION_MS) {
    store.removeSession(rawSid);
    return null;
  }

  let user = store.users.get(session.userId);
  if (!user) {
    await store.syncFromMongoIfStale(true);
    user = store.users.get(session.userId);
  }
  if (!user || user.disabled) {
    store.removeSession(rawSid);
    return null;
  }

  session.lastActivityAt = now;
  session.expiresAt = Math.min(session.createdAt + MAX_SESSION_MS, now + getSessionIdleMs());
  store.saveSession(session, false);
  return { user: toAuthUser(user), session };
}

export function requireAuth(store: AppStore) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const resolved = await resolveActiveSessionAsync(store, req);
      if (!resolved) {
        res.status(401).json({ error: 'กรุณาเข้าสู่ระบบก่อนดำเนินการ' });
        return;
      }
      req.authUser = resolved.user;
      req.sessionRecord = resolved.session;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireRole(store: AppStore, allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const user = req.authUser;
    if (!user) {
      res.status(401).json({ error: 'กรุณาเข้าสู่ระบบก่อนดำเนินการ' });
      return;
    }
    if (!allowedRoles.includes(user.role)) {
      store.appendAuditLog({
        userId: user.id,
        actorName: user.displayName,
        actorRole: user.role,
        action: 'UNAUTHORIZED_ROLE_ACCESS',
        resourceType: 'AUTH',
        resourceId: req.path,
        previousValue: null,
        newValue: { requiredRoles: allowedRoles, actualRole: user.role },
        result: 'DENIED',
      });
      res.status(403).json({ error: 'คุณไม่มีสิทธิ์เข้าถึงฟังก์ชันนี้' });
      return;
    }
    next();
  };
}

/**
 * CSRF protection for cookie-authenticated state-changing requests.
 * Requires Origin/Referer host match AND custom X-Requested-With header.
 */
export function csrfProtection(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }

  const customHeader = req.headers['x-requested-with'];
  if (customHeader !== 'XMLHttpRequest') {
    res.status(403).json({ error: 'CSRF check failed: missing required request header' });
    return;
  }

  const origin = req.headers.origin;
  if (origin) {
    const rawExpectedHost =
      (req.headers['x-forwarded-host'] as string | undefined) ?? req.headers.host;
    const expectedHost = rawExpectedHost
      ?.split(',')[0]
      ?.trim()
      .replace(/:(80|443)$/, '')
      .toLowerCase();
    try {
      const originHost = new URL(origin).host.replace(/:(80|443)$/, '').toLowerCase();
      if (expectedHost && originHost !== expectedHost) {
        res.status(403).json({ error: 'CSRF check failed: origin mismatch' });
        return;
      }
    } catch {
      res.status(403).json({ error: 'CSRF check failed: invalid origin' });
      return;
    }
  }

  next();
}
