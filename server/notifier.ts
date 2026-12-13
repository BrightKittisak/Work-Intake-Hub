import dns from 'node:dns/promises';
import net from 'node:net';
import type { PriorityLevel, RequestCategory, RequestStatus } from '../src/types/request';

export interface OperationalWebhookEvent {
  event:
    | 'request.created'
    | 'request.assigned'
    | 'request.info_requested'
    | 'request.completed';
  requestId: string;
  category: RequestCategory;
  priority: PriorityLevel;
  status: RequestStatus;
  assignedDepartment?: string;
  occurredAt: string;
}

export interface WebhookValidationResult {
  valid: boolean;
  reason?: string;
  parsedUrl?: URL;
}

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  // 0.0.0.0/8 ("this" network)
  if (a === 0) return true;
  // 10.0.0.0/8 (RFC1918 private)
  if (a === 10) return true;
  // 100.64.0.0/10 (Carrier-grade NAT)
  if (a === 100 && b >= 64 && b <= 127) return true;
  // 127.0.0.0/8 (Loopback)
  if (a === 127) return true;
  // 169.254.0.0/16 (Link-local & Cloud Metadata 169.254.169.254)
  if (a === 169 && b === 254) return true;
  // 172.16.0.0/12 (RFC1918 private)
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.0.0.0/24, 192.0.2.0/24 (IETF / TEST-NET-1)
  if (a === 192 && b === 0) return true;
  // 192.168.0.0/16 (RFC1918 private)
  if (a === 192 && b === 168) return true;
  // 198.18.0.0/15 (Benchmarking)
  if (a === 198 && (b === 18 || b === 19)) return true;
  // 224.0.0.0/4 (Multicast) & 240.0.0.0/4 (Reserved / Broadcast)
  if (a >= 224) return true;
  return false;
}

export function isBlockedIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().split('%')[0];
  const version = net.isIP(ip);
  if (version === 4) {
    return isBlockedIpv4(ip);
  }
  if (version === 6) {
    if (ip === '::' || ip === '::1') return true;
    // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1)
    if (ip.startsWith('::ffff:')) {
      const mapped = ip.slice('::ffff:'.length);
      if (net.isIP(mapped) === 4) {
        return isBlockedIpv4(mapped);
      }
      // Hex form e.g. 7f00:0001
      const hexParts = mapped.split(':');
      if (hexParts.length === 2) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
          const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
          return isBlockedIpv4(ipv4);
        }
      }
      return true;
    }
    // Link-local fe80::/10, Unique local fc00::/7, Multicast ff00::/8
    if (/^fe[89ab][0-9a-f]:/i.test(ip) || /^fe[89ab][0-9a-f]$/i.test(ip.split(':')[0])) {
      return true;
    }
    if (/^f[cd][0-9a-f]{2}:/i.test(ip) || /^ff[0-9a-f]{2}:/i.test(ip)) {
      return true;
    }
    return false;
  }
  return true;
}

export async function validateWebhookTarget(
  rawUrl: string,
  lookupFn: (hostname: string) => Promise<Array<{ address: string }>> = (hostname) =>
    dns.lookup(hostname, { all: true }),
): Promise<WebhookValidationResult> {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, reason: 'Webhook URL is empty' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'Invalid webhook URL syntax' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, reason: 'Only HTTPS webhook URLs are allowed' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'Webhook URL must not embed credentials' };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return { valid: false, reason: 'Local or internal hostnames are blocked' };
  }

  // Strip IPv6 brackets if any
  const bareHost = host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
  if (net.isIP(bareHost)) {
    if (isBlockedIpAddress(bareHost)) {
      return { valid: false, reason: 'Blocked private, loopback, or link-local IP address' };
    }
    return { valid: true, parsedUrl: parsed };
  }

  try {
    const resolved = await lookupFn(bareHost);
    if (!resolved || resolved.length === 0) {
      return { valid: false, reason: 'Unable to resolve webhook hostname' };
    }
    for (const entry of resolved) {
      if (isBlockedIpAddress(entry.address)) {
        return {
          valid: false,
          reason: 'Webhook hostname resolves to a private, loopback, or metadata IP address',
        };
      }
    }
  } catch {
    return { valid: false, reason: 'DNS resolution failed for webhook hostname' };
  }

  return { valid: true, parsedUrl: parsed };
}

/**
 * Dispatches non-PII operational alerts to NOTIFICATION_WEBHOOK_URL if configured.
 * Strictly enforces HTTPS + anti-SSRF validation and never blocks core request flows.
 */
export async function sendOperationalWebhook(
  payload: OperationalWebhookEvent,
): Promise<{ sent: boolean; skipped?: boolean; error?: string }> {
  const rawUrl = process.env.NOTIFICATION_WEBHOOK_URL?.trim();
  if (!rawUrl) {
    return { sent: false, skipped: true };
  }

  const validation = await validateWebhookTarget(rawUrl);
  if (!validation.valid || !validation.parsedUrl) {
    console.warn(`[Webhook] Blocked outbound webhook: ${validation.reason}`);
    return { sent: false, error: validation.reason };
  }

  const bodyPayload = {
    source: 'work-intake-hub',
    event: payload.event,
    requestId: payload.requestId,
    category: payload.category,
    priority: payload.priority,
    status: payload.status,
    assignedDepartment: payload.assignedDepartment || null,
    occurredAt: payload.occurredAt,
  };

  try {
    const res = await fetch(validation.parsedUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'WorkIntakeHub-Notifier/1.0',
      },
      body: JSON.stringify(bodyPayload),
      redirect: 'error',
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      return { sent: false, error: `HTTP ${res.status}` };
    }
    return { sent: true };
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error ? err.message : 'Webhook delivery failed',
    };
  }
}
