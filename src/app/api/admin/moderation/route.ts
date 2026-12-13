import { NextResponse, after } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { createNotification } from '@/lib/notifications';
import { verifyRequestOrigin } from '@/lib/security';
import {
  getActiveMutedUsers,
  getRecentModerationLogs,
  muteUser,
  unmuteUser,
} from '@/lib/moderationLog';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || (user.role !== 'ADMIN' && user.role !== 'MODERATOR')) {
      return NextResponse.json({ error: 'Yetkisiz işlem.' }, { status: 403 });
    }

    const [logs, activeMutes] = await Promise.all([
      getRecentModerationLogs(80),
      getActiveMutedUsers(),
    ]);

    return NextResponse.json({ logs, activeMutes });
  } catch (error) {
    console.error('Get moderation logs error:', error);
    return NextResponse.json(
      { error: 'Moderasyon kayıtları yüklenemedi.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    if (!verifyRequestOrigin(request)) {
      return NextResponse.json({ error: 'Geçersiz istek kaynağı.' }, { status: 403 });
    }

    const actor = await getCurrentUser();
    if (!actor || (actor.role !== 'ADMIN' && actor.role !== 'MODERATOR')) {
      return NextResponse.json({ error: 'Yetkisiz işlem.' }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const action = String(body?.action || '').trim();
    const targetUserId = typeof body?.userId === 'string' ? body.userId.trim() : '';
    const targetUsernameRaw =
      typeof body?.username === 'string'
        ? body.username.trim().toLowerCase().replace(/^@/, '')
        : '';

    const target = targetUserId
      ? await prisma.user.findUnique({
          where: { id: targetUserId },
          select: { id: true, username: true, role: true },
        })
      : targetUsernameRaw
      ? await prisma.user.findUnique({
          where: { username: targetUsernameRaw },
          select: { id: true, username: true, role: true },
        })
      : null;

    if (!target) {
      return NextResponse.json(
        { error: 'Hedef kullanıcı bulunamadı.' },
        { status: 404 }
      );
    }

    if (target.id === actor.id) {
      return NextResponse.json(
        { error: 'Kendi hesabınıza susturma işlemi uygulayamazsınız.' },
        { status: 400 }
      );
    }

    if (
      target.role === 'ADMIN' ||
      (actor.role === 'MODERATOR' && target.role === 'MODERATOR')
    ) {
      return NextResponse.json(
        { error: 'Yetkili bir kullanıcıya susturma uygulanamaz.' },
        { status: 403 }
      );
    }

    if (action === 'mute') {
      const durationHours = Number(body?.durationHours || 24);
      const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
      const result = await muteUser({
        targetUserId: target.id,
        targetUsername: target.username,
        durationHours: Number.isFinite(durationHours) ? durationHours : 24,
        reason,
        actorId: actor.id,
        actorUsername: actor.username,
      });

      after(async () => {
        await createNotification({
          userId: target.id,
          type: 'MENTION',
          actorUsername: actor.username,
          actorDisplayName: actor.displayName,
          actorAvatarColor: actor.avatarColor,
          message: `hesabınıza ${result.remainingLabel} süreli yazma kısıtlaması uyguladı.${reason ? ` (${reason.slice(0, 80)})` : ''}`,
          link: '/kurallar',
        }).catch(() => {});
      });

      const [logs, activeMutes] = await Promise.all([
        getRecentModerationLogs(80),
        getActiveMutedUsers(),
      ]);
      return NextResponse.json({ success: true, mute: result, logs, activeMutes });
    }

    if (action === 'unmute') {
      await unmuteUser({
        targetUserId: target.id,
        targetUsername: target.username,
        actorId: actor.id,
        actorUsername: actor.username,
      });

      const [logs, activeMutes] = await Promise.all([
        getRecentModerationLogs(80),
        getActiveMutedUsers(),
      ]);
      return NextResponse.json({ success: true, logs, activeMutes });
    }

    return NextResponse.json({ error: 'Geçersiz işlem.' }, { status: 400 });
  } catch (error) {
    console.error('Moderation action error:', error);
    return NextResponse.json(
      { error: 'Moderasyon işlemi gerçekleştirilemedi.' },
      { status: 500 }
    );
  }
}
