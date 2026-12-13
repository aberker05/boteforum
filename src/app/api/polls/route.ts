import { NextResponse, after } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { ensurePollTables, setPollClosedState, voteInPoll } from '@/lib/polls';
import { checkActionCooldown, verifyRequestOrigin } from '@/lib/security';
import { getActiveUserMute, recordModerationLog } from '@/lib/moderationLog';

export async function POST(request: Request) {
  try {
    if (!verifyRequestOrigin(request)) {
      return NextResponse.json({ error: 'Geçersiz istek kaynağı.' }, { status: 403 });
    }

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Ankette oy kullanmak için giriş yapmalısınız.' },
        { status: 401 }
      );
    }

    if (user.role !== 'ADMIN') {
      const activeMute = await getActiveUserMute(user.id);
      if (activeMute.muted) {
        return NextResponse.json(
          {
            error: `Hesabınız ${activeMute.remainingLabel} boyunca yazma kısıtlamasındadır.${activeMute.reason ? ` Sebep: ${activeMute.reason}` : ''}`,
          },
          { status: 403 }
        );
      }
    }

    const cooldown = checkActionCooldown(user.id, 'poll-vote', 1000);
    if (!cooldown.allowed) {
      return NextResponse.json(
        { error: 'Çok hızlı işlem yapıyorsunuz, lütfen kısa bir süre bekleyin.' },
        { status: 429 }
      );
    }

    const body = await request.json();
    const { pollId, optionId } = body;

    if (!pollId || !optionId) {
      return NextResponse.json(
        { error: 'Anket ve seçenek bilgisi zorunludur.' },
        { status: 400 }
      );
    }

    await ensurePollTables();
    const pollRows = await prisma.$queryRaw<Array<{ threadId: string }>>`
      SELECT "threadId" FROM "ThreadPoll" WHERE "id" = ${String(pollId)} LIMIT 1
    `;
    if (pollRows[0] && user.role === 'MEMBER') {
      const parentThread = await prisma.thread.findUnique({
        where: { id: pollRows[0].threadId },
        select: { isLocked: true },
      });
      if (parentThread?.isLocked) {
        return NextResponse.json(
          { error: 'Bu konu kilitlendiği için ankete yeni oy verilemez.' },
          { status: 403 }
        );
      }
    }

    const result = await voteInPoll(String(pollId), String(optionId), user.id);
    if (result.error === 'POLL_CLOSED') {
      return NextResponse.json(
        { error: 'Bu anket kapatıldığı veya süresi dolduğu için artık oy kullanılamaz.' },
        { status: 403 }
      );
    }
    if (!result.poll) {
      return NextResponse.json(
        { error: 'Anket veya seçenek bulunamadı.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ poll: result.poll });
  } catch (error) {
    console.error('Poll vote error:', error);
    return NextResponse.json(
      { error: 'Oy kaydedilirken bir hata oluştu.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    if (!verifyRequestOrigin(request)) {
      return NextResponse.json({ error: 'Geçersiz istek kaynağı.' }, { status: 403 });
    }

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Yetkisiz işlem.' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const pollId = typeof body?.pollId === 'string' ? body.pollId.trim() : '';
    const isClosed = Boolean(body?.isClosed);

    if (!pollId) {
      return NextResponse.json({ error: 'Anket ID zorunludur.' }, { status: 400 });
    }

    await ensurePollTables();
    const pollRows = await prisma.$queryRaw<Array<{ threadId: string }>>`
      SELECT "threadId" FROM "ThreadPoll" WHERE "id" = ${pollId} LIMIT 1
    `;
    if (!pollRows[0]) {
      return NextResponse.json({ error: 'Anket bulunamadı.' }, { status: 404 });
    }

    const thread = await prisma.thread.findUnique({
      where: { id: pollRows[0].threadId },
      select: { authorId: true },
    });
    const isStaff = user.role === 'ADMIN' || user.role === 'MODERATOR';
    if (!thread || (thread.authorId !== user.id && !isStaff)) {
      return NextResponse.json(
        { error: 'Bu anketi kapatma/açma yetkiniz yok.' },
        { status: 403 }
      );
    }

    const updatedPoll = await setPollClosedState(pollId, isClosed, user.id);
    if (isStaff && thread.authorId !== user.id) {
      after(async () => {
        await recordModerationLog({
          actorId: user.id,
          actorUsername: user.username,
          action: 'POLL_CLOSE',
          targetType: 'POLL',
          targetId: pollId,
          targetSummary: updatedPoll?.question
            ? `${updatedPoll.question} (${isClosed ? 'kapatıldı' : 'açıldı'})`
            : `Anket (${isClosed ? 'kapatıldı' : 'açıldı'})`,
        });
      });
    }
    return NextResponse.json({ poll: updatedPoll });
  } catch (error) {
    console.error('Poll toggle closed error:', error);
    return NextResponse.json(
      { error: 'Anket durumu güncellenemedi.' },
      { status: 500 }
    );
  }
}
