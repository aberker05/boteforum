import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { ensurePollTables, voteInPoll } from '@/lib/polls';
import { checkActionCooldown, verifyRequestOrigin } from '@/lib/security';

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

    const cooldown = checkActionCooldown(user.id, 'poll-vote', 1500);
    if (!cooldown.allowed) {
      return NextResponse.json(
        { error: 'Çok hızlı işlem yapıyorsunuz, lütfen birkaç saniye bekleyin.' },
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

    const updatedPoll = await voteInPoll(String(pollId), String(optionId), user.id);
    if (!updatedPoll) {
      return NextResponse.json(
        { error: 'Anket veya seçenek bulunamadı.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ poll: updatedPoll });
  } catch (error) {
    console.error('Poll vote error:', error);
    return NextResponse.json(
      { error: 'Oy kaydedilirken bir hata oluştu.' },
      { status: 500 }
    );
  }
}

