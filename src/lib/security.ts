// Giriş deneme sınırı (Brute-Force / Rate Limiting), Genel IP Hız Sınırı ve CSRF Origin doğrulaması

interface RateLimitEntry {
  attempts: number;
  lockedUntil: number | null;
  lastAttempt: number;
}

const MAX_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 dakika
const WINDOW_MS = 15 * 60 * 1000;

const loginAttempts = new Map<string, RateLimitEntry>();
const generalRateLimits = new Map<string, { count: number; resetAt: number }>();
const viewDedupeTimestamps = new Map<string, number>();
const PRUNE_INTERVAL_MS = 5 * 60 * 1000;
const MAX_SECURITY_MAP_ENTRIES = 2000;
let lastPruneTimestamp = Date.now();

function pruneSecurityMapsIfNeeded(now: number) {
  const shouldPruneByTime = now - lastPruneTimestamp > PRUNE_INTERVAL_MS;
  const shouldPruneBySize =
    loginAttempts.size > MAX_SECURITY_MAP_ENTRIES ||
    generalRateLimits.size > MAX_SECURITY_MAP_ENTRIES ||
    userActionTimestamps.size > MAX_SECURITY_MAP_ENTRIES ||
    viewDedupeTimestamps.size > MAX_SECURITY_MAP_ENTRIES * 2;

  if (!shouldPruneByTime && !shouldPruneBySize) return;
  lastPruneTimestamp = now;

  for (const [k, v] of generalRateLimits.entries()) {
    if (now > v.resetAt) generalRateLimits.delete(k);
  }

  for (const [k, v] of loginAttempts.entries()) {
    const lockExpired = !v.lockedUntil || now > v.lockedUntil;
    if (lockExpired && now - v.lastAttempt > WINDOW_MS) {
      loginAttempts.delete(k);
    }
  }

  for (const [k, ts] of userActionTimestamps.entries()) {
    if (now - ts > 60_000) {
      userActionTimestamps.delete(k);
    }
  }

  for (const [k, exp] of viewDedupeTimestamps.entries()) {
    if (now > exp) {
      viewDedupeTimestamps.delete(k);
    }
  }
}

export function getClientIpFromHeaders(headersList: {
  get(name: string): string | null;
}): string {
  // 1. Önce uç ağ geçidinin (Vercel / Cloudflare / Nginx) üzerine yazdığı güvenilir başlıkları kontrol et
  const vercelIp = headersList.get('x-vercel-forwarded-for');
  if (vercelIp) {
    const first = vercelIp.split(',')[0]?.trim();
    if (first) return first;
  }

  const cfIp = headersList.get('cf-connecting-ip')?.trim();
  if (cfIp) {
    return cfIp;
  }

  const realIp = headersList.get('x-real-ip')?.trim();
  if (realIp) {
    return realIp;
  }

  // 2. Genel vekil zincirinde istemcinin başa sahte IP eklemesini (spoofing) önlemek için son elemanı al
  const forwarded = headersList.get('x-forwarded-for');
  if (forwarded) {
    const parts = forwarded
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      return parts[parts.length - 1];
    }
  }

  return 'local-ip';
}

export function getClientIp(request: Request): string {
  return getClientIpFromHeaders(request.headers);
}

export function isPrefetchRequest(headersList: {
  get(name: string): string | null;
}): boolean {
  if (headersList.get('next-router-prefetch') === '1') return true;
  if (headersList.get('x-middleware-prefetch') === '1') return true;
  const purpose = (
    headersList.get('purpose') ||
    headersList.get('sec-purpose') ||
    ''
  ).toLowerCase();
  return purpose.includes('prefetch') || purpose.includes('preview');
}

export function shouldCountView(
  key: string,
  windowMs = 30 * 60 * 1000
): boolean {
  const now = Date.now();
  pruneSecurityMapsIfNeeded(now);
  const expiresAt = viewDedupeTimestamps.get(key);
  if (expiresAt && expiresAt > now) {
    return false;
  }
  viewDedupeTimestamps.set(key, now + windowMs);
  return true;
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  pruneSecurityMapsIfNeeded(now);
  const existing = generalRateLimits.get(key);

  if (!existing || now > existing.resetAt) {
    generalRateLimits.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.count >= maxRequests) {
    const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return { allowed: false, retryAfterSeconds };
  }

  existing.count += 1;
  generalRateLimits.set(key, existing);
  return { allowed: true, retryAfterSeconds: 0 };
}

export function checkLoginRateLimit(key: string): {
  allowed: boolean;
  remainingAttempts: number;
  retryAfterSeconds?: number;
} {
  const normalizedKey = key.trim().toLowerCase();
  const now = Date.now();
  const entry = loginAttempts.get(normalizedKey);

  if (!entry) {
    return { allowed: true, remainingAttempts: MAX_ATTEMPTS };
  }

  // Kilit süresi devam ediyorsa reddet
  if (entry.lockedUntil && entry.lockedUntil > now) {
    const retryAfterSeconds = Math.ceil((entry.lockedUntil - now) / 1000);
    return {
      allowed: false,
      remainingAttempts: 0,
      retryAfterSeconds,
    };
  }

  // Pencere süresi geçtiyse sıfırla
  if (now - entry.lastAttempt > WINDOW_MS) {
    loginAttempts.delete(normalizedKey);
    return { allowed: true, remainingAttempts: MAX_ATTEMPTS };
  }

  return {
    allowed: true,
    remainingAttempts: Math.max(0, MAX_ATTEMPTS - entry.attempts),
  };
}

export function recordFailedLogin(key: string): {
  locked: boolean;
  remainingAttempts: number;
} {
  const normalizedKey = key.trim().toLowerCase();
  const now = Date.now();
  const existing = loginAttempts.get(normalizedKey);

  const attempts =
    existing && now - existing.lastAttempt <= WINDOW_MS
      ? existing.attempts + 1
      : 1;

  const locked = attempts >= MAX_ATTEMPTS;
  const lockedUntil = locked ? now + LOCK_DURATION_MS : null;

  loginAttempts.set(normalizedKey, {
    attempts,
    lockedUntil,
    lastAttempt: now,
  });

  return {
    locked,
    remainingAttempts: Math.max(0, MAX_ATTEMPTS - attempts),
  };
}

export function clearLoginAttempts(key: string): void {
  loginAttempts.delete(key.trim().toLowerCase());
}

// CSRF Koruması: Origin, Referer, Sec-Fetch-Site ve ters vekil (proxy) Host doğrulaması
export function verifyRequestOrigin(request: Request): boolean {
  const secFetchSite = request.headers.get('sec-fetch-site')?.trim().toLowerCase();
  if (secFetchSite === 'cross-site') {
    return false;
  }

  const allowedHosts = new Set<string>();
  const rawHost = request.headers.get('host')?.trim().toLowerCase();
  if (rawHost) allowedHosts.add(rawHost);

  const fwdHost = request.headers
    .get('x-forwarded-host')
    ?.split(',')[0]
    ?.trim()
    .toLowerCase();
  if (fwdHost) allowedHosts.add(fwdHost);

  const configuredAppUrl = (
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    ''
  ).trim();
  if (configuredAppUrl) {
    try {
      allowedHosts.add(new URL(configuredAppUrl).host.toLowerCase());
    } catch {
      // ignore invalid env URL
    }
  }

  if (allowedHosts.size === 0) {
    return process.env.NODE_ENV !== 'production';
  }

  const origin = request.headers.get('origin')?.trim();
  if (origin) {
    if (origin.toLowerCase() === 'null') return false;
    try {
      const originHost = new URL(origin).host.toLowerCase();
      return allowedHosts.has(originHost);
    } catch {
      return false;
    }
  }

  const referer = request.headers.get('referer')?.trim();
  if (referer) {
    try {
      const refererHost = new URL(referer).host.toLowerCase();
      return allowedHosts.has(refererHost);
    } catch {
      return false;
    }
  }

  if (secFetchSite === 'same-origin' || secFetchSite === 'none') {
    return true;
  }

  if (secFetchSite) {
    return false;
  }

  const hasSessionCookie = Boolean(
    request.headers.get('cookie')?.includes('novaforum_session=')
  );
  if (hasSessionCookie && process.env.NODE_ENV === 'production') {
    return false;
  }

  return true;
}

// Spam & Flood Koruması: Ardışık konu, yorum, oy ve rapor gönderim hızını sınırlar
const userActionTimestamps = new Map<string, number>();

export function checkActionCooldown(
  userId: string,
  actionType: string,
  cooldownMs: number
): { allowed: boolean; waitSeconds?: number } {
  const key = `${userId}:${actionType}`;
  const now = Date.now();
  pruneSecurityMapsIfNeeded(now);
  const lastTime = userActionTimestamps.get(key);

  if (lastTime && now - lastTime < cooldownMs) {
    const waitSeconds = Math.ceil((cooldownMs - (now - lastTime)) / 1000);
    return { allowed: false, waitSeconds };
  }

  userActionTimestamps.set(key, now);
  return { allowed: true };
}

// Aşırı büyük veri (Payload) kontrolü
export function validateContentLength(
  text: string,
  maxLength: number,
  fieldName: string
): { valid: boolean; error?: string } {
  if (text.length > maxLength) {
    return {
      valid: false,
      error: `${fieldName} en fazla ${maxLength} karakter olabilir.`,
    };
  }
  return { valid: true };
}

// Güçlü Parola Politikası: En az 8 karakter, en az 1 harf ve en az 1 rakam
export function validatePasswordStrength(password: string): {
  valid: boolean;
  error?: string;
} {
  if (!password || password.length < 8) {
    return {
      valid: false,
      error: 'Güvenliğiniz için şifreniz en az 8 karakter uzunluğunda olmalıdır.',
    };
  }
  if (password.length > 128) {
    return {
      valid: false,
      error: 'Şifre en fazla 128 karakter olabilir.',
    };
  }
  if (!/[a-zA-ZğüşöçıİĞÜŞÖÇ]/.test(password) || !/[0-9]/.test(password)) {
    return {
      valid: false,
      error: 'Şifreniz en az bir harf ve en az bir rakam içermelidir.',
    };
  }
  return { valid: true };
}

const SAFE_DATA_IMAGE_GLOBAL_REGEX =
  /data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+/gi;
const SAFE_DATA_VIDEO_GLOBAL_REGEX =
  /data:video\/(?:mp4|webm);base64,[a-zA-Z0-9+/=]+/gi;

// Markdown içeriklerinde hem metin uzunluğunu hem de gömülü görsel/kısa video kliplerinin güvenliğini denetler
export function validateMarkdownContent(
  content: string,
  maxTextLength: number,
  maxImages: number,
  fieldName: string
): { valid: boolean; error?: string } {
  // 1. İzin verilmeyen data: URI protokollerini engelle (örn. data:image/svg+xml, data:text/html)
  const allDataUris = content.match(/data:[^\s)"']+/gi) || [];
  for (const uri of allDataUris) {
    const isSafeImg =
      /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/i.test(uri);
    const isSafeVid =
      /^data:video\/(?:mp4|webm);base64,[a-zA-Z0-9+/=]+$/i.test(uri) &&
      uri.length <= 3_600_000;
    if (!isSafeImg && !isSafeVid) {
      return {
        valid: false,
        error: `${fieldName} içinde güvenlik nedeniyle yalnızca PNG, JPG, WEBP, GIF görseller ve kısa MP4/WebM video klipleri (maks. 2.5 MB) desteklenir.`,
      };
    }
  }

  // 2. Gömülü görsel ve kısa klip sayısı sınırı
  const safeImages = content.match(SAFE_DATA_IMAGE_REGEX_FOR_COUNT()) || [];
  if (safeImages.length > maxImages) {
    return {
      valid: false,
      error: `${fieldName} içerisine en fazla ${maxImages} adet görsel yükleyebilirsiniz.`,
    };
  }

  const safeVideos = content.match(SAFE_DATA_VIDEO_GLOBAL_REGEX) || [];
  if (safeVideos.length > 2) {
    return {
      valid: false,
      error: `${fieldName} içerisine doğrudan yüklenen en fazla 2 kısa video klibi eklenebilir (daha fazlası için YouTube/Vimeo bağlantısı kullanın).`,
    };
  }

  const maxTotalPayload =
    maxTextLength + maxImages * 180000 + safeVideos.length * 3_600_000;
  if (content.length > maxTotalPayload) {
    return {
      valid: false,
      error: `${fieldName} içindeki medya boyutu çok yüksek. Lütfen daha küçük boyutlu dosya veya video bağlantısı kullanın.`,
    };
  }

  // 3. Görsel ve video verileri çıkarıldıktan sonraki saf metin uzunluğu kontrolü
  const plainText = content
    .replace(SAFE_DATA_IMAGE_GLOBAL_REGEX, '')
    .replace(SAFE_DATA_VIDEO_GLOBAL_REGEX, '');
  if (plainText.length > maxTextLength) {
    return {
      valid: false,
      error: `${fieldName} metni en fazla ${maxTextLength} karakter olabilir.`,
    };
  }

  return { valid: true };
}

function SAFE_DATA_IMAGE_REGEX_FOR_COUNT(): RegExp {
  return /data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+/gi;
}
