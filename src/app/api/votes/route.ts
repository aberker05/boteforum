import { NextResponse, after } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, invalidateUserCache } from '@/lib/auth';
import { invalidateHomeCache } from '@/lib/homeCache';
import {
  createNotification,
  hasExistingNotification,
} from '@/lib/notifications';
import { checkActionCooldown, verifyRequestOrigin } from '@/lib/security';

async function adjustAuthorReputation(authorId: string, delta: 5 | -5) {
  if (delta > 0) {
    await prisma.user.update({
      where: { id: authorId },
      data: { reputation: { increment: 5 } },
    });
  } else {
    const dec = await prisma.user.updateMany({
      where: { id: authorId, reputation: { gte: 5 } },
      data: { reputation: { decrement: 5 } },
    });
    if (dec.count === 0) {
      await prisma.user.updateMany({
        where: { id: authorId, reputation: { gt: 0 } },
        data: { reputation: 0 },
      });
    }
  }
  invalidateUserCache(authorId);
}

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
        { error: 'Beğenmek için giriş yapmalısınız.' },
        { status: 401 }
      );
    }

    const cooldown = checkActionCooldown(user.id, 'vote', 500);
    if (!cooldown.allowed) {
      return NextResponse.json(
        { error: 'Çok hızlı işlem yapıyorsunuz, lütfen biraz bekleyin.' },
        { status: 429 }
      );
    }

    const body = await request.json();
    const { threadId, commentId } = body;

    if (threadId) {
      const thread = await prisma.thread.findUnique({
        where: { id: String(threadId) },
        select: { id: true, title: true, slug: true, authorId: true },
      });
      if (!thread) {
        return NextResponse.json({ error: 'Konu bulunamadı.' }, { status: 404 });
      }

      if (thread.authorId === user.id) {
        return NextResponse.json(
          { error: 'Kendi açtığınız konuyu beğenemezsiniz.' },
          { status: 400 }
        );
      }

      // 1. Önce atomik silme dene: mevcut beğeni varsa yalnızca 1 istek siler
      const deleted = await prisma.vote.deleteMany({
        where: {
          userId: user.id,
          threadId: thread.id,
        },
      });

      let userVote = 0;
      if (deleted.count > 0) {
        userVote = 0;
        after(async () => {
          await adjustAuthorReputation(thread.authorId, -5).catch(() => {});
        });
      } else {
        // 2. Yoksa atomik oluşturma dene (eşzamanlı çift istekte benzersizlik kısıtı korur)
        let created = false;
        try {
          await prisma.vote.create({
            data: {
              userId: user.id,
              threadId: thread.id,
              value: 1,
            },
          });
          created = true;
          userVote = 1;
        } catch {
          userVote = 1;
        }

        if (created) {
          const shortTitle =
            thread.title.length > 48
              ? `${thread.title.slice(0, 48)}...`
              : thread.title;
          const targetLink = `/konu/${thread.slug}`;

          after(async () => {
            try {
              await adjustAuthorReputation(thread.authorId, 5);
              const alreadyNotified = await hasExistingNotification(
                thread.authorId,
                'UPVOTE',
                user.username,
                targetLink
              );
              if (!alreadyNotified) {
                await createNotification({
                  userId: thread.authorId,
                  type: 'UPVOTE',
                  actorUsername: user.username,
                  actorDisplayName: user.displayName,
                  actorAvatarColor: user.avatarColor,
                  message: `"${shortTitle}" başlıklı konunuzu faydalı buldu (+5 puan).`,
                  link: targetLink,
                });
              }
            } catch {
              // ignore background notification error
            }
          });
        }
      }

      const score = await prisma.vote.count({
        where: { threadId: thread.id, value: 1 },
      });

      invalidateHomeCache();
      return NextResponse.json({ score, userVote });
    }

    if (commentId) {
      const comment = await prisma.comment.findUnique({
        where: { id: String(commentId) },
        select: {
          id: true,
          authorId: true,
          thread: { select: { title: true, slug: true } },
        },
      });
      if (!comment) {
        return NextResponse.json(
          { error: 'Yorum bulunamadı.' },
          { status: 404 }
        );
      }

      if (comment.authorId === user.id) {
        return NextResponse.json(
          { error: 'Kendi yorumunuzu beğenemezsiniz.' },
          { status: 400 }
        );
      }

      const deleted = await prisma.vote.deleteMany({
        where: {
          userId: user.id,
          commentId: comment.id,
        },
      });

      let userVote = 0;
      if (deleted.count > 0) {
        userVote = 0;
        after(async () => {
          await adjustAuthorReputation(comment.authorId, -5).catch(() => {});
        });
      } else {
        let created = false;
        try {
          await prisma.vote.create({
            data: {
              userId: user.id,
              commentId: comment.id,
              value: 1,
            },
          });
          created = true;
          userVote = 1;
        } catch {
          userVote = 1;
        }

        if (created) {
          const shortTitle =
            comment.thread.title.length > 48
              ? `${comment.thread.title.slice(0, 48)}...`
              : comment.thread.title;
          const targetLink = `/konu/${comment.thread.slug}#yorum-${comment.id}`;

          after(async () => {
            try {
              await adjustAuthorReputation(comment.authorId, 5);
              const alreadyNotified = await hasExistingNotification(
                comment.authorId,
                'UPVOTE',
                user.username,
                targetLink
              );
              if (!alreadyNotified) {
                await createNotification({
                  userId: comment.authorId,
                  type: 'UPVOTE',
                  actorUsername: user.username,
                  actorDisplayName: user.displayName,
                  actorAvatarColor: user.avatarColor,
                  message: `"${shortTitle}" konusundaki yanıtınızı faydalı buldu (+5 puan).`,
                  link: targetLink,
                });
              }
            } catch {
              // ignore background notification error
            }
          });
        }
      }

      const score = await prisma.vote.count({
        where: { commentId: comment.id, value: 1 },
      });

      invalidateHomeCache();
      return NextResponse.json({ score, userVote });
    }

    return NextResponse.json({ error: 'Hedef belirtilmedi.' }, { status: 400 });
  } catch (error) {
    console.error('Vote error:', error);
    return NextResponse.json(
      { error: 'İşlem sırasında bir hata oluştu.' },
      { status: 500 }
    );
  }
}
