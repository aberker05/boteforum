import { NextResponse, after } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, invalidateUserCache } from '@/lib/auth';
import { invalidateHomeCache } from '@/lib/homeCache';
import { invalidateSearchCorpus } from '@/lib/searchIndexCache';
import { checkContentModeration } from '@/lib/moderation';
import {
  checkActionCooldown,
  checkRateLimit,
  getClientIp,
  validateMarkdownContent,
  verifyRequestOrigin,
} from '@/lib/security';
import { createNotification, extractMentions } from '@/lib/notifications';
import { getThreadSubscriberIds } from '@/lib/subscriptions';
import { getActiveUserMute, recordModerationLog } from '@/lib/moderationLog';
import { isEmailConfigured, sendActivityNotificationEmail } from '@/lib/email';
import { getSiteBaseUrl, getSiteSettings } from '@/lib/siteSettings';

const COMMENT_AUTHOR_SELECT = {
  id: true,
  username: true,
  displayName: true,
  avatarColor: true,
  role: true,
  reputation: true,
} as const;

export async function GET(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`comments-get:${ip}`, 60, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Çok fazla istek yapıldı, lütfen kısa bir süre bekleyin.' },
        { status: 429 }
      );
    }

    const { searchParams } = new URL(request.url);
    const threadId = (searchParams.get('threadId') || '').trim();
    if (!threadId) {
      return NextResponse.json({ error: 'Konu ID zorunludur.' }, { status: 400 });
    }

    const targetCommentId = (searchParams.get('targetCommentId') || '').trim();
    const skip = Math.max(0, Number.parseInt(searchParams.get('skip') || '0', 10) || 0);
    const take = Math.min(
      50,
      Math.max(1, Number.parseInt(searchParams.get('take') || '30', 10) || 30)
    );
    const sortParam = (searchParams.get('sort') || 'best').trim();
    const sort: 'best' | 'oldest' | 'newest' =
      sortParam === 'newest' || sortParam === 'oldest' ? sortParam : 'best';

    const currentUser = await getCurrentUser();

    const formatRow = (c: {
      id: string;
      content: string;
      isAccepted: boolean;
      createdAt: Date;
      updatedAt: Date;
      parentId: string | null;
      author: {
        id: string;
        username: string;
        displayName: string;
        avatarColor: string;
        role: string;
        reputation: number;
      };
      votes: Array<{ userId: string; value: number }>;
    }) => ({
      id: c.id,
      content: c.content,
      isAccepted: c.isAccepted,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
      parentId: c.parentId,
      score: c.votes.filter((v) => v.value === 1).length,
      userVote:
        currentUser &&
        c.votes.some((v) => v.userId === currentUser.id && v.value === 1)
          ? 1
          : 0,
      author: c.author,
    });

    // Doğrudan #yorum-<id> bağlantısıyla gelindiyse ilgili kök yorumu ve alt yanıtlarını getir
    if (targetCommentId) {
      const target = await prisma.comment.findFirst({
        where: { id: targetCommentId, threadId },
        select: { id: true, parentId: true },
      });
      if (!target) {
        return NextResponse.json({ comments: [], found: false });
      }
      const rootId = target.parentId || target.id;
      const cluster = await prisma.comment.findMany({
        where: {
          threadId,
          OR: [{ id: rootId }, { parentId: rootId }],
        },
        orderBy: { createdAt: 'asc' },
        include: {
          author: { select: COMMENT_AUTHOR_SELECT },
          votes: { select: { userId: true, value: true } },
        },
      });
      return NextResponse.json({
        comments: cluster.map(formatRow),
        found: true,
      });
    }

    const orderBy =
      sort === 'newest'
        ? [{ isAccepted: 'desc' as const }, { createdAt: 'desc' as const }]
        : sort === 'oldest'
        ? [{ isAccepted: 'desc' as const }, { createdAt: 'asc' as const }]
        : [
            { isAccepted: 'desc' as const },
            { votes: { _count: 'desc' as const } },
            { createdAt: 'asc' as const },
          ];

    const [totalRootComments, totalComments, rootComments] = await Promise.all([
      prisma.comment.count({ where: { threadId, parentId: null } }),
      prisma.comment.count({ where: { threadId } }),
      prisma.comment.findMany({
        where: { threadId, parentId: null },
        orderBy,
        skip,
        take,
        include: {
          author: { select: COMMENT_AUTHOR_SELECT },
          votes: { select: { userId: true, value: true } },
        },
      }),
    ]);

    const rootIds = rootComments.map((c) => c.id);
    const replies =
      rootIds.length > 0
        ? await prisma.comment.findMany({
            where: { threadId, parentId: { in: rootIds } },
            orderBy: { createdAt: 'asc' },
            include: {
              author: { select: COMMENT_AUTHOR_SELECT },
              votes: { select: { userId: true, value: true } },
            },
          })
        : [];

    return NextResponse.json({
      comments: [...rootComments, ...replies].map(formatRow),
      totalRootComments,
      totalComments,
      hasMore: skip + rootComments.length < totalRootComments,
    });
  } catch (error) {
    console.error('Get comments error:', error);
    return NextResponse.json(
      { error: 'Yorumlar yüklenirken bir hata oluştu.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    if (!verifyRequestOrigin(request)) {
      return NextResponse.json({ error: 'Geçersiz istek kaynağı.' }, { status: 403 });
    }

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Yorum yapmak için giriş yapmalısınız.' },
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

    const body = await request.json();
    const { threadId, content, parentId } = body;

    if (!threadId || !content || !content.trim()) {
      return NextResponse.json(
        { error: 'Yorum içeriği boş olamaz.' },
        { status: 400 }
      );
    }

    const lenCheck = validateMarkdownContent(content, 5000, 2, 'Yorum');
    if (!lenCheck.valid) {
      return NextResponse.json({ error: lenCheck.error }, { status: 400 });
    }

    const modCheck = checkContentModeration(content);
    if (!modCheck.isClean) {
      return NextResponse.json({ error: modCheck.reason }, { status: 400 });
    }

    const cooldown = checkActionCooldown(user.id, 'comment', 5000);
    if (!cooldown.allowed) {
      return NextResponse.json(
        {
          error: `Spam koruması: Yeni bir yorum göndermeden önce lütfen ${cooldown.waitSeconds} saniye bekleyin.`,
        },
        { status: 429 }
      );
    }

    const thread = await prisma.thread.findUnique({ where: { id: threadId } });
    if (!thread) {
      return NextResponse.json({ error: 'Konu bulunamadı.' }, { status: 404 });
    }

    if (thread.isLocked && user.role === 'MEMBER') {
      return NextResponse.json(
        { error: 'Bu konu yeni yorumlara kapatılmıştır.' },
        { status: 403 }
      );
    }

    if (parentId) {
      const parentCheck = await prisma.comment.findUnique({
        where: { id: String(parentId) },
        select: { id: true, threadId: true },
      });
      if (!parentCheck || parentCheck.threadId !== threadId) {
        return NextResponse.json(
          { error: 'Yanıtlanmak istenen üst yorum bu konuya ait değil.' },
          { status: 400 }
        );
      }
    }

    const comment = await prisma.comment.create({
      data: {
        content: content.trim(),
        threadId,
        authorId: user.id,
        parentId: parentId || null,
      },
      include: {
        author: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarColor: true,
            role: true,
            reputation: true,
          },
        },
        votes: true,
      },
    });

    // Yanıtı kullanıcıya anında döndür; puan, konu son aktivite zamanı ve bildirim işlemlerini serverless-güvenli after() ile yürüt
    invalidateHomeCache();
    after(async () => {
      try {
        await Promise.all([
          prisma.user.update({
            where: { id: user.id },
            data: { reputation: { increment: 5 } },
          }),
          prisma.thread.update({
            where: { id: threadId },
            data: { updatedAt: new Date() },
          }),
        ]);
        invalidateUserCache(user.id);
        invalidateHomeCache();

        const notifiedUserIds = new Set<string>([user.id]);
        const shortTitle =
          thread.title.length > 48 ? `${thread.title.slice(0, 48)}...` : thread.title;

        // 1. Alt yanıt ise üst yorum sahibine bildirim gönder
        if (parentId) {
          const parentComment = await prisma.comment.findUnique({
            where: { id: parentId },
          });
          if (parentComment && !notifiedUserIds.has(parentComment.authorId)) {
            notifiedUserIds.add(parentComment.authorId);
            await createNotification({
              userId: parentComment.authorId,
              type: 'REPLY',
              actorUsername: user.username,
              actorDisplayName: user.displayName,
              actorAvatarColor: user.avatarColor,
              message: `"${shortTitle}" konusundaki yorumunuza yanıt verdi.`,
              link: `/konu/${thread.slug}#yorumlar`,
            });
          }
        }

        // 2. Konu sahibine bildirim gönder
        if (!notifiedUserIds.has(thread.authorId)) {
          notifiedUserIds.add(thread.authorId);
          await createNotification({
            userId: thread.authorId,
            type: 'COMMENT',
            actorUsername: user.username,
            actorDisplayName: user.displayName,
            actorAvatarColor: user.avatarColor,
            message: `"${shortTitle}" başlıklı konunuza yorum yaptı.`,
            link: `/konu/${thread.slug}#yorumlar`,
          });
        }

        // 3. @kullanici_adi etiketlemeleri için bildirim gönder
        const mentionedUsernames = extractMentions(content);
        if (mentionedUsernames.length > 0) {
          const mentionedUsers = await prisma.user.findMany({
            where: { username: { in: mentionedUsernames } },
            select: { id: true },
          });
          for (const mu of mentionedUsers) {
            if (!notifiedUserIds.has(mu.id)) {
              notifiedUserIds.add(mu.id);
              await createNotification({
                userId: mu.id,
                type: 'MENTION',
                actorUsername: user.username,
                actorDisplayName: user.displayName,
                actorAvatarColor: user.avatarColor,
                message: `"${shortTitle}" konusundaki bir yorumda sizden bahsetti (@${user.username}).`,
                link: `/konu/${thread.slug}#yorum-${comment.id}`,
              });
            }
          }
        }

        // 4. Konuyu takip eden abonelere yeni yanıt bildirimi gönder
        const subscriberIds = await getThreadSubscriberIds(threadId);
        for (const subUserId of subscriberIds) {
          if (!notifiedUserIds.has(subUserId)) {
            notifiedUserIds.add(subUserId);
            await createNotification({
              userId: subUserId,
              type: 'COMMENT',
              actorUsername: user.username,
              actorDisplayName: user.displayName,
              actorAvatarColor: user.avatarColor,
              message: `takip ettiğiniz "${shortTitle}" konusuna yeni yanıt yazdı.`,
              link: `/konu/${thread.slug}#yorum-${comment.id}`,
            });
          }
        }
      } catch (bgErr) {
        console.error('Comment background task error:', bgErr);
      }
    });

    invalidateHomeCache();
    return NextResponse.json({
      comment: {
        ...comment,
        score: 0,
        userVote: 0,
      },
    });
  } catch (error) {
    console.error('Create comment error:', error);
    return NextResponse.json(
      { error: 'Yorum gönderilirken bir hata oluştu.' },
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

    const patchCooldown = checkActionCooldown(user.id, 'comment_patch', 800);
    if (!patchCooldown.allowed) {
      return NextResponse.json(
        { error: 'Çok hızlı işlem yapıyorsunuz, lütfen kısa bir süre bekleyin.' },
        { status: 429 }
      );
    }

    const body = await request.json();
    const { commentId, action, content } = body;

    const comment = await prisma.comment.findUnique({
      where: { id: commentId },
      include: { thread: true },
    });

    if (!comment) {
      return NextResponse.json({ error: 'Yorum bulunamadı.' }, { status: 404 });
    }

    const isModerator = user.role === 'ADMIN' || user.role === 'MODERATOR';
    const isThreadAuthor = comment.thread.authorId === user.id;
    const isCommentAuthor = comment.authorId === user.id;

    if (action === 'edit' && (isCommentAuthor || isModerator)) {
      if (!content || !content.trim()) {
        return NextResponse.json(
          { error: 'Yorum içeriği boş olamaz.' },
          { status: 400 }
        );
      }
      const lenCheck = validateMarkdownContent(content, 5000, 2, 'Yorum');
      if (!lenCheck.valid) {
        return NextResponse.json({ error: lenCheck.error }, { status: 400 });
      }
      const modCheck = checkContentModeration(content);
      if (!modCheck.isClean) {
        return NextResponse.json({ error: modCheck.reason }, { status: 400 });
      }
      const updated = await prisma.comment.update({
        where: { id: comment.id },
        data: { content: content.trim() },
      });
      invalidateSearchCorpus();
      return NextResponse.json({ comment: updated });
    }

    if (action === 'toggleAccept' && (isThreadAuthor || isModerator)) {
      const newStatus = !comment.isAccepted;

      // Atomik durum geçişi: Eşzamanlı çift istek geldiğinde yalnızca ilk istek (count === 1) işlenir
      const toggled = await prisma.comment.updateMany({
        where: { id: comment.id, isAccepted: comment.isAccepted },
        data: { isAccepted: newStatus, updatedAt: comment.updatedAt },
      });

      if (toggled.count === 0) {
        return NextResponse.json({ isAccepted: newStatus });
      }

      if (!newStatus) {
        // Mevcut çözüm işareti kaldırıldı: puanı yalnızca 1 kez geri düş
        if (comment.authorId !== comment.thread.authorId) {
          await prisma.user
            .update({
              where: { id: comment.authorId },
              data: { reputation: { increment: -25 } },
            })
            .catch(() => {});
          invalidateUserCache(comment.authorId);
        }
      } else {
        // Aynı konudaki daha önce kabul edilmiş diğer çözümleri atomik olarak kaldır ve puanlarını geri düş
        const otherAccepted = await prisma.comment.findMany({
          where: {
            threadId: comment.threadId,
            isAccepted: true,
            id: { not: comment.id },
          },
          select: { id: true, authorId: true, updatedAt: true },
        });

        for (const prev of otherAccepted) {
          const cleared = await prisma.comment.updateMany({
            where: { id: prev.id, isAccepted: true },
            data: { isAccepted: false, updatedAt: prev.updatedAt },
          });
          if (cleared.count > 0 && prev.authorId !== comment.thread.authorId) {
            await prisma.user
              .update({
                where: { id: prev.authorId },
                data: { reputation: { increment: -25 } },
              })
              .catch(() => {});
            invalidateUserCache(prev.authorId);
          }
        }
      }

      await prisma.thread.update({
        where: { id: comment.threadId },
        data: { isSolved: newStatus, updatedAt: comment.thread.updatedAt },
      });

      if (newStatus) {
        const shortTitle =
          comment.thread.title.length > 48
            ? `${comment.thread.title.slice(0, 48)}...`
            : comment.thread.title;

        if (comment.authorId !== comment.thread.authorId) {
          await prisma.user.update({
            where: { id: comment.authorId },
            data: { reputation: { increment: 25 } },
          });
          invalidateUserCache(comment.authorId);

          await createNotification({
            userId: comment.authorId,
            type: 'SOLUTION',
            actorUsername: user.username,
            actorDisplayName: user.displayName,
            actorAvatarColor: user.avatarColor,
            message: `"${shortTitle}" konusundaki yanıtınızı çözüm olarak kabul etti! (+25 puan)`,
            link: `/konu/${comment.thread.slug}#yorum-${comment.id}`,
          });
        }

        // Konu takipçilerine çözüm bildirimi + çözüm yazarına isteğe bağlı e-posta bildirimi
        after(async () => {
          try {
            const subscriberIds = await getThreadSubscriberIds(comment.threadId);
            const skipIds = new Set<string>([user.id, comment.authorId]);
            for (const subId of subscriberIds) {
              if (!skipIds.has(subId)) {
                skipIds.add(subId);
                await createNotification({
                  userId: subId,
                  type: 'SOLUTION',
                  actorUsername: user.username,
                  actorDisplayName: user.displayName,
                  actorAvatarColor: user.avatarColor,
                  message: `takip ettiğiniz "${shortTitle}" konusunda bir yanıtı çözüm olarak işaretledi.`,
                  link: `/konu/${comment.thread.slug}#yorum-${comment.id}`,
                }).catch(() => {});
              }
            }

            if (isEmailConfigured() && comment.authorId !== comment.thread.authorId) {
              const [solutionAuthor, settings] = await Promise.all([
                prisma.user.findUnique({
                  where: { id: comment.authorId },
                  select: { email: true, displayName: true },
                }),
                getSiteSettings(),
              ]);
              if (solutionAuthor?.email) {
                const fullName = `${settings.siteNamePrimary}${settings.siteNameAccent}`;
                const baseUrl = getSiteBaseUrl();
                await sendActivityNotificationEmail({
                  to: solutionAuthor.email,
                  displayName: solutionAuthor.displayName,
                  siteName: fullName,
                  badgeText: 'ÇÖZÜM KABUL EDİLDİ (+25p)',
                  title: 'Yanıtınız Çözüm Olarak Seçildi!',
                  bodyText: `"${comment.thread.title}" başlıklı konudaki yanıtınız @${user.username} tarafından çözüm olarak kabul edildi ve hesabınıza +25 itibar puanı eklendi.`,
                  actionLabel: 'Çözümü Görüntüle',
                  actionUrl: `${baseUrl}/konu/${comment.thread.slug}#yorum-${comment.id}`,
                });
              }
            }
          } catch {
            // Arka plan bildirim hatası ana yanıtı etkilemez
          }
        });
      }

      invalidateHomeCache();
      return NextResponse.json({ isAccepted: newStatus });
    }

    return NextResponse.json({ error: 'Yetkisiz işlem.' }, { status: 403 });
  } catch (error) {
    console.error('Patch comment error:', error);
    return NextResponse.json({ error: 'İşlem başarısız.' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    if (!verifyRequestOrigin(request)) {
      return NextResponse.json({ error: 'Geçersiz istek kaynağı.' }, { status: 403 });
    }

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Yetkisiz işlem.' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const commentId = searchParams.get('id');
    if (!commentId) {
      return NextResponse.json({ error: 'Yorum ID gerekli.' }, { status: 400 });
    }

    const comment = await prisma.comment.findUnique({ where: { id: commentId } });
    if (!comment) {
      return NextResponse.json({ error: 'Yorum bulunamadı.' }, { status: 404 });
    }

    const isModerator = user.role === 'ADMIN' || user.role === 'MODERATOR';
    if (comment.authorId !== user.id && !isModerator) {
      return NextResponse.json({ error: 'Bu yorumu silme yetkiniz yok.' }, { status: 403 });
    }

    await prisma.comment.delete({ where: { id: commentId } });
    invalidateHomeCache();

    if (isModerator && comment.authorId !== user.id) {
      after(async () => {
        await recordModerationLog({
          actorId: user.id,
          actorUsername: user.username,
          action: 'COMMENT_DELETE',
          targetType: 'COMMENT',
          targetId: comment.id,
          targetSummary: comment.content.slice(0, 120),
        });
      });
    }

    // Silinen yorum kabul edilmiş çözüm ise konunun "Çözüldü" durumunu senkronize et
    if (comment.isAccepted) {
      const remainingAccepted = await prisma.comment.count({
        where: { threadId: comment.threadId, isAccepted: true },
      });
      if (remainingAccepted === 0) {
        await prisma.thread
          .update({
            where: { id: comment.threadId },
            data: { isSolved: false },
          })
          .catch(() => null);
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete comment error:', error);
    return NextResponse.json({ error: 'Silme başarısız.' }, { status: 500 });
  }
}
