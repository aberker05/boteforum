import { randomBytes } from 'node:crypto';

export type MediaUploadScope = 'content' | 'avatar' | 'logo';

export interface DetectedImageType {
  mime: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif';
  ext: 'png' | 'jpg' | 'webp' | 'gif';
}

export function getSupabaseStorageConfig(): {
  url: string;
  serviceRoleKey: string;
  bucket: string;
} | null {
  const rawUrl = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');
  const serviceRoleKey = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ''
  ).trim();
  const bucket = (process.env.SUPABASE_STORAGE_BUCKET || 'forum-media')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '');

  if (!rawUrl || !serviceRoleKey || !bucket) {
    return null;
  }

  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return {
      url: parsed.origin,
      serviceRoleKey,
      bucket,
    };
  } catch {
    return null;
  }
}

export function isSupabaseStorageConfigured(): boolean {
  return getSupabaseStorageConfig() !== null;
}

export function isTrustedSupabaseStorageUrl(rawUrl: string): boolean {
  const cfg = getSupabaseStorageConfig();
  if (!cfg) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    const cfgUrl = new URL(cfg.url);
    return (
      parsed.protocol === cfgUrl.protocol &&
      parsed.host.toLowerCase() === cfgUrl.host.toLowerCase() &&
      parsed.pathname.startsWith(`/storage/v1/object/public/${cfg.bucket}/`)
    );
  } catch {
    return false;
  }
}

// Dosya başlığındaki gerçek sihirli baytları (magic bytes) kontrol ederek MIME sahteciliğini engelle
export function detectImageTypeFromBytes(
  bytes: Uint8Array
): DetectedImageType | null {
  if (bytes.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: 'png' };
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }

  // GIF: GIF87a / GIF89a
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return { mime: 'image/gif', ext: 'gif' };
  }

  // WEBP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }

  return null;
}

export async function uploadImageToSupabaseStorage(input: {
  buffer: Buffer;
  detected: DetectedImageType;
  scope: MediaUploadScope;
  userId: string;
}): Promise<{ ok: true; publicUrl: string; path: string } | { ok: false; error: string }> {
  const cfg = getSupabaseStorageConfig();
  if (!cfg) {
    return { ok: false, error: 'Supabase Storage yapılandırılmamış.' };
  }

  const safeUserFolder = input.userId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'u';
  const rand = randomBytes(8).toString('hex');
  const objectPath = `${input.scope}/${safeUserFolder}/${Date.now()}_${rand}.${input.detected.ext}`;
  const uploadUrl = `${cfg.url}/storage/v1/object/${encodeURIComponent(cfg.bucket)}/${objectPath}`;

  const isModernSecretKey = cfg.serviceRoleKey.startsWith('sb_secret_');
  const uploadHeaders: Record<string, string> = {
    apikey: cfg.serviceRoleKey,
    'Content-Type': input.detected.mime,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'x-upsert': 'false',
  };
  if (!isModernSecretKey) {
    uploadHeaders.Authorization = `Bearer ${cfg.serviceRoleKey}`;
  }

  try {
    const res = await fetch(uploadUrl, {
      method: 'POST',
      headers: uploadHeaders,
      body: new Uint8Array(input.buffer),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.error('Supabase Storage upload failed:', res.status, errText.slice(0, 200));
      return {
        ok: false,
        error: 'Bulut depolamaya görsel yüklenemedi.',
      };
    }

    const publicUrl = `${cfg.url}/storage/v1/object/public/${encodeURIComponent(cfg.bucket)}/${objectPath}`;
    return { ok: true, publicUrl, path: objectPath };
  } catch (error) {
    console.error('Supabase Storage network error:', error);
    return {
      ok: false,
      error: 'Bulut depolama sunucusuna ulaşılamadı.',
    };
  }
}
