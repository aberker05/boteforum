import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import {
  checkActionCooldown,
  getClientIp,
  verifyRequestOrigin,
} from '@/lib/security';
import { checkDistributedRateLimit } from '@/lib/distributedRateLimit';
import {
  detectImageTypeFromBytes,
  isSupabaseStorageConfigured,
  uploadImageToSupabaseStorage,
  type MediaUploadScope,
} from '@/lib/storage';

const MAX_BYTES_BY_SCOPE: Record<MediaUploadScope, number> = {
  content: 3 * 1024 * 1024, // 3 MB (sıkıştırılmış görseller normalde 50-300 KB arasındadır)
  avatar: 600 * 1024, // 600 KB
  logo: 1536 * 1024, // 1.5 MB
};

export async function POST(request: Request) {
  try {
    if (!verifyRequestOrigin(request)) {
      return NextResponse.json(
        { error: 'Geçersiz istek kaynağı.' },
        { status: 403 }
      );
    }

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Görsel yüklemek için giriş yapmalısınız.' },
        { status: 401 }
      );
    }

    // Supabase Storage henüz yapılandırılmadıysa istemciye temiz inline fallback sinyali dön
    if (!isSupabaseStorageConfigured()) {
      return NextResponse.json({
        storage: 'inline',
        url: null,
      });
    }

    const ip = getClientIp(request);
    const rate = await checkDistributedRateLimit(
      `upload:${user.id}:${ip}`,
      25,
      10 * 60 * 1000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Çok fazla görsel yükleme isteği yaptınız. Lütfen ${rate.retryAfterSeconds} saniye bekleyin.`,
        },
        { status: 429 }
      );
    }

    const cooldown = checkActionCooldown(user.id, 'media_upload', 1200);
    if (!cooldown.allowed) {
      return NextResponse.json(
        { error: 'Lütfen bir sonraki görseli yüklemeden önce kısa bir süre bekleyin.' },
        { status: 429 }
      );
    }

    const formData = await request.formData();
    const rawFile = formData.get('file');
    const rawScope = String(formData.get('scope') || 'content').trim().toLowerCase();

    const scope: MediaUploadScope =
      rawScope === 'avatar' || rawScope === 'logo' ? rawScope : 'content';

    if (scope === 'logo' && user.role !== 'ADMIN') {
      return NextResponse.json(
        { error: 'Site logosu yükleme yetkisi yalnızca yöneticilere aittir.' },
        { status: 403 }
      );
    }

    if (!(rawFile instanceof Blob)) {
      return NextResponse.json(
        { error: 'Yüklenecek görsel dosyası bulunamadı.' },
        { status: 400 }
      );
    }

    const maxBytes = MAX_BYTES_BY_SCOPE[scope];
    if (rawFile.size <= 0 || rawFile.size > maxBytes) {
      return NextResponse.json(
        {
          error: `Görsel boyutu en fazla ${Math.round(maxBytes / 1024)} KB olabilir.`,
        },
        { status: 400 }
      );
    }

    const arrayBuffer = await rawFile.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const detected = detectImageTypeFromBytes(new Uint8Array(buffer));

    if (!detected) {
      return NextResponse.json(
        {
          error:
            'Güvenlik nedeniyle yalnızca gerçek PNG, JPG, WEBP veya GIF görselleri yüklenebilir (SVG desteklenmez).',
        },
        { status: 400 }
      );
    }

    const uploaded = await uploadImageToSupabaseStorage({
      buffer,
      detected,
      scope,
      userId: user.id,
    });

    if (!uploaded.ok) {
      return NextResponse.json({
        storage: 'inline',
        url: null,
        warning: uploaded.error,
      });
    }

    return NextResponse.json({
      storage: 'supabase',
      url: uploaded.publicUrl,
      mime: detected.mime,
      size: buffer.byteLength,
    });
  } catch (error) {
    console.error('Upload route error:', error);
    return NextResponse.json(
      { error: 'Görsel yüklenirken bir hata oluştu.' },
      { status: 500 }
    );
  }
}
