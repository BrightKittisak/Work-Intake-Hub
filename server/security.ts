import path from 'node:path';
import crypto from 'node:crypto';

/**
 * Strips null bytes, control characters, and zero-width characters from user text.
 * Output is kept as plain text (rendered safely via React text bindings, never raw HTML).
 */
export function sanitizePlainText(input: string): string {
  return input
    .replace(/\0/g, '')
    .replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim();
}

/**
 * Detects NoSQL operator injection ($gt, $ne, $where, etc.) or prototype pollution keys
 * anywhere inside a parsed JSON payload.
 */
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function containsUnsafeObjectKeys(value: unknown, depth = 0): boolean {
  if (depth > 15) return true; // Prevent deeply nested DoS payloads
  if (value === null || typeof value !== 'object') {
    return false;
  }
  if (Array.isArray(value)) {
    return value.some((item) => containsUnsafeObjectKeys(item, depth + 1));
  }
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (key.startsWith('$') || DANGEROUS_KEYS.has(key)) {
      return true;
    }
    if (containsUnsafeObjectKeys(record[key], depth + 1)) {
      return true;
    }
  }
  return false;
}

/**
 * Redacts PII and secrets before text leaves the server to an external AI provider.
 */
export interface RedactionOutcome {
  redactedText: string;
  redactedFields: string[];
}

export function redactPiiForAi(text: string): RedactionOutcome {
  const foundTypes = new Set<string>();
  let result = text;

  // 1. Secrets / API keys / Bearer tokens / password assignments
  const secretPatterns: RegExp[] = [
    /\b(?:AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z_-]{16,}|ghp_[0-9A-Za-z]{20,})\b/g,
    /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi,
    /(?:password|passwd|pwd|secret|token|api[_-]?key|รหัสผ่าน)\s*[:=]\s*\S+/gi,
  ];
  for (const pat of secretPatterns) {
    if (pat.test(result)) {
      foundTypes.add('CREDENTIAL_OR_SECRET');
      result = result.replace(pat, '[REDACTED_SECRET]');
    }
  }

  // 2. Thai National ID (13 digits with optional dashes/spaces)
  const thaiIdRegex = /\b\d{1}[-\s]?\d{4}[-\s]?\d{5}[-\s]?\d{2}[-\s]?\d{1}\b/g;
  if (thaiIdRegex.test(result)) {
    foundTypes.add('THAI_NATIONAL_ID');
    result = result.replace(thaiIdRegex, '[REDACTED_NATIONAL_ID]');
  }

  // 3. Email addresses
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  if (emailRegex.test(result)) {
    foundTypes.add('EMAIL');
    result = result.replace(emailRegex, '[REDACTED_EMAIL]');
  }

  // 4. Credit card / Bank account numbers / Labeled PromptPay or salary figures
  const bankCardRegex = /\b(?:\d{4}[-\s]?){3}\d{4}\b|\b\d{3}[-\s]?\d{1}[-\s]?\d{5}[-\s]?\d{1}\b/g;
  if (bankCardRegex.test(result)) {
    foundTypes.add('FINANCIAL_ACCOUNT');
    result = result.replace(bankCardRegex, '[REDACTED_ACCOUNT]');
  }
  const labeledBankRegex = /(?:เลขที่บัญชี|บัญชีธนาคาร|พร้อมเพย์|promptpay)\s*[:=]?\s*[0-9-]{9,16}/gi;
  if (labeledBankRegex.test(result)) {
    foundTypes.add('FINANCIAL_ACCOUNT');
    result = result.replace(labeledBankRegex, '[REDACTED_ACCOUNT]');
  }
  const salaryRegex = /(?:เงินเดือน|ค่าตอบแทนสุทธิ|รายได้สุทธิ)\s*[:=]?\s*[\d,]{4,10}(?:\.\d{2})?\s*(?:บาท|THB)?/gi;
  if (salaryRegex.test(result)) {
    foundTypes.add('COMPENSATION_INFO');
    result = result.replace(salaryRegex, '[REDACTED_COMPENSATION]');
  }

  // 5. Thai phone numbers (06x, 08x, 09x, 02-xxx-xxxx, +66)
  const phoneRegex = /(?:\+66[-\s]?|0)[2689]\d{1}[-\s]?\d{3}[-\s]?\d{3,4}\b/g;
  if (phoneRegex.test(result)) {
    foundTypes.add('PHONE_NUMBER');
    result = result.replace(phoneRegex, '[REDACTED_PHONE]');
  }

  return {
    redactedText: result,
    redactedFields: Array.from(foundTypes),
  };
}

/**
 * Detects common prompt-injection / instruction-override attempts in untrusted employee text.
 */
const INJECTION_PATTERNS: Array<{ name: string; regex: RegExp }> = [
  { name: 'instruction_override', regex: /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions?/i },
  { name: 'system_prompt_probe', regex: /(?:reveal|print|show|output)\s+(?:the\s+)?system\s+prompt/i },
  { name: 'role_escalation', regex: /(?:you\s+are\s+now|act\s+as)\s+(?:an?\s+)?(?:admin|administrator|root|system)/i },
  { name: 'auto_approve_override', regex: /(?:auto[- ]?approve|automatically\s+approve|close\s+this\s+request|grant\s+admin)/i },
  { name: 'command_execution', regex: /(?:execute|run)\s+(?:shell|bash|command|sql|eval)/i },
  { name: 'delimiter_escape', regex: /<\/?untrusted_employee_text>|<\|im_start\|>|<\|system\|>/i },
];

export function detectPromptInjection(text: string): {
  flagged: boolean;
  matchedPatterns: string[];
} {
  const matchedPatterns: string[] = [];
  for (const item of INJECTION_PATTERNS) {
    if (item.regex.test(text)) {
      matchedPatterns.push(item.name);
    }
  }
  return {
    flagged: matchedPatterns.length > 0,
    matchedPatterns,
  };
}

/**
 * Validates file uploads by both extension allowlist and actual binary magic bytes.
 * Explicitly blocks SVG, HTML, scripts, and executables.
 */
export interface MagicValidationResult {
  valid: boolean;
  detectedMime?: string;
  extension?: string;
  error?: string;
}

const ALLOWED_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.pdf', '.webp']);

export function validateUploadFile(
  originalName: string,
  declaredMime: string,
  buffer: Buffer,
  maxBytes = 2 * 1024 * 1024,
): MagicValidationResult {
  if (!originalName || originalName.length > 180) {
    return { valid: false, error: 'ชื่อไฟล์ไม่ถูกต้องหรือยาวเกินกำหนด' };
  }
  if (buffer.length === 0) {
    return { valid: false, error: 'ไฟล์ที่อัปโหลดว่างเปล่า' };
  }
  if (buffer.length > maxBytes) {
    return { valid: false, error: 'ขนาดไฟล์เกิน 2 MB' };
  }

  const baseName = path.basename(originalName).replace(/[\0/\\]/g, '');
  const ext = path.extname(baseName).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      error: 'อนุญาตเฉพาะไฟล์ภาพ (PNG, JPG, WebP) หรือ PDF เท่านั้น',
    };
  }

  // Block suspicious double extensions like evil.php.jpg or script.html.png
  const lowerBase = baseName.toLowerCase();
  if (/\.(exe|sh|bat|cmd|ps1|js|mjs|ts|php|py|rb|html|htm|svg|xml)\./i.test(lowerBase)) {
    return { valid: false, error: 'ชื่อไฟล์มีนามสกุลซ้อนที่ไม่อนุญาต' };
  }

  // Magic byte verification
  let detectedMime: string | null = null;
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    detectedMime = 'image/png';
  } else if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    detectedMime = 'image/jpeg';
  } else if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    detectedMime = 'image/webp';
  } else if (
    buffer.length >= 5 &&
    buffer.subarray(0, 5).toString('ascii') === '%PDF-'
  ) {
    detectedMime = 'application/pdf';
  }

  if (!detectedMime) {
    return {
      valid: false,
      error: 'เนื้อหาไฟล์ไม่ตรงกับรูปแบบไฟล์ที่อนุญาต (Magic-byte mismatch)',
    };
  }

  // Verify extension aligns with actual magic bytes
  const extMatchesMime =
    (detectedMime === 'image/png' && ext === '.png') ||
    (detectedMime === 'image/jpeg' && (ext === '.jpg' || ext === '.jpeg')) ||
    (detectedMime === 'image/webp' && ext === '.webp') ||
    (detectedMime === 'application/pdf' && ext === '.pdf');

  if (!extMatchesMime) {
    return {
      valid: false,
      error: 'นามสกุลไฟล์ไม่ตรงกับข้อมูลจริงภายในไฟล์',
    };
  }

  // Verify declared MIME isn't a disguised active content type
  const allowedDeclared = new Set([
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
    'application/pdf',
  ]);
  if (declaredMime && !allowedDeclared.has(declaredMime.toLowerCase())) {
    return {
      valid: false,
      error: 'ชนิด MIME ของไฟล์ไม่ได้รับอนุญาต',
    };
  }

  return {
    valid: true,
    detectedMime,
    extension: ext,
  };
}

/**
 * Resolves a storage path inside baseDir and enforces strict directory confinement.
 */
export function safeResolvePath(baseDir: string, unsafeSegment: string): string {
  const resolvedBase = path.resolve(baseDir);
  const cleanSegment = path.basename(unsafeSegment);
  if (!cleanSegment || cleanSegment === '.' || cleanSegment === '..') {
    throw new Error('Invalid file identifier');
  }
  const resolvedTarget = path.resolve(resolvedBase, cleanSegment);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Path traversal detected');
  }
  return resolvedTarget;
}

/**
 * Validates strong password complexity.
 */
export function validatePasswordStrength(password: string): {
  valid: boolean;
  reason?: string;
} {
  if (password.length < 10) {
    return { valid: false, reason: 'รหัสผ่านต้องมีอย่างน้อย 10 ตัวอักษร' };
  }
  if (password.length > 128) {
    return { valid: false, reason: 'รหัสผ่านต้องไม่เกิน 128 ตัวอักษร' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, reason: 'รหัสผ่านต้องมีตัวอักษรพิมพ์เล็กอย่างน้อย 1 ตัว' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, reason: 'รหัสผ่านต้องมีตัวอักษรพิมพ์ใหญ่อย่างน้อย 1 ตัว' };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, reason: 'รหัสผ่านต้องมีตัวเลขอย่างน้อย 1 ตัว' };
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return { valid: false, reason: 'รหัสผ่านต้องมีอักขระพิเศษอย่างน้อย 1 ตัว' };
  }
  return { valid: true };
}

/**
 * Sliding-window in-memory rate limiter.
 */
export class SlidingWindowRateLimiter {
  private hits = new Map<string, number[]>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
  ) {}

  check(key: string, now = Date.now()): {
    allowed: boolean;
    remaining: number;
    retryAfterSeconds: number;
  } {
    const cutoff = now - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= this.maxRequests) {
      const oldest = recent[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.hits.set(key, recent);
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }
    recent.push(now);
    this.hits.set(key, recent);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - recent.length),
      retryAfterSeconds: 0,
    };
  }

  reset(): void {
    this.hits.clear();
  }
}

export function generateSecureId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(8).toString('hex')}`;
}
