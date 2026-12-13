import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { checkActionCooldown, verifyRequestOrigin } from '@/lib/security';
import { toggleThreadSubscription } from '@/lib/subscriptions';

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
        { error: 'Konuyu takip etmek için giriş yapmalısınız.' },
        { status: 401 }
      );
    }

    const cooldown = checkActionCooldown(user.id, 'thread_sub', 800);
    if (!cooldown.allowed) {
      return NextResponse.json(
        { error: 'Çok hızlı işlem yapıyorsunuz, lütfen kısa bir süre bekleyin.' },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const threadId = typeof body?.threadId === 'string' ? body.threadId.trim() : '';
    if (!threadId) {
      return NextResponse.json({ error: 'Konu ID gerekli.' }, { status: 400 });
    }

    const thread = await prisma.thread.findUnique({
      where: { id: threadId },
      select: { id: true },
    });
    if (!thread) {
      return NextResponse.json({ error: 'Konu bulunamadı.' }, { status: 404 });
    }

    const state = await toggleThreadSubscription(user.id, thread.id);
    return NextResponse.json(state);
  } catch (error) {
    console.error('Thread subscription toggle error:', error);
    return NextResponse.json(
      { error: 'Takip durumu güncellenemedi.' },
      { status: 500 }
    );
  }
}
