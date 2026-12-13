import { NextResponse, after } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, invalidateUserCache } from '@/lib/auth';
import { checkContentModeration } from '@/lib/moderation';
import { createNotification, extractMentions } from '@/lib/notifications';
import { getActiveUserMute } from '@/lib/moderationLog';
import {
  checkActionCooldown,
  validateMarkdownContent,
  verifyRequestOrigin,
} from '@/lib/security';
import {
  ensureTechNewsTable,
  createTechNewsComment,
  getTechNewsCommentById,
  updateTechNewsComment,
  deleteTechNewsComment,
} from '@/lib/techNews';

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
    const { newsId, content, parentId } = body;

    if (!newsId || !content || !content.trim()) {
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

    await ensureTechNewsTable();
    const targetNews = await prisma.$queryRaw<
      Array<{ id: string; title: string; slug: string }>
    >`
      SELECT "id", "title", "slug" FROM "TechNews" WHERE "id" = ${String(newsId)} LIMIT 1
    `;
    if (!targetNews[0]) {
      return NextResponse.json(
        { error: 'Yorum yapılmak istenen haber bulunamadı.' },
        { status: 404 }
      );
    }

    let parentCommentAuthorId: string | null = null;
    if (parentId) {
      const parentComment = await getTechNewsCommentById(String(parentId));
      if (!parentComment || parentComment.newsId !== String(newsId)) {
        return NextResponse.json(
          { error: 'Yanıtlanmak istenen üst yorum bu habere ait değil.' },
          { status: 400 }
        );
      }
      parentCommentAuthorId = parentComment.authorId;
    }

    const created = await createTechNewsComment({
      newsId: String(newsId),
      authorId: user.id,
      content,
      parentId: parentId ? String(parentId) : null,
    });
    invalidateUserCache(user.id);

    // Alt yanıt ve @kullanici etiketlemeleri için serverless-güvenli after() ile arka planda bildirim gönder
    after(async () => {
      try {
        const notifiedIds = new Set<string>([user.id]);
        const newsTitle = targetNews[0].title;
        const shortNewsTitle =
          newsTitle.length > 45 ? `${newsTitle.slice(0, 45)}...` : newsTitle;
        const commentLink = `/haberler/${targetNews[0].slug}#yorum-${created.id}`;

        if (parentCommentAuthorId && !notifiedIds.has(parentCommentAuthorId)) {
          notifiedIds.add(parentCommentAuthorId);
          await createNotification({
            userId: parentCommentAuthorId,
            type: 'REPLY',
            actorUsername: user.username,
            actorDisplayName: user.displayName,
            actorAvatarColor: user.avatarColor,
            message: `"${shortNewsTitle}" haberindeki yorumunuza yanıt verdi.`,
            link: commentLink,
          });
        }

        const mentionedUsernames = extractMentions(content);
        if (mentionedUsernames.length > 0) {
          const mentionedUsers = await prisma.user.findMany({
            where: { username: { in: mentionedUsernames } },
            select: { id: true },
          });
          for (const mu of mentionedUsers) {
            if (!notifiedIds.has(mu.id)) {
              notifiedIds.add(mu.id);
              await createNotification({
                userId: mu.id,
                type: 'MENTION',
                actorUsername: user.username,
                actorDisplayName: user.displayName,
                actorAvatarColor: user.avatarColor,
                message: `"${shortNewsTitle}" haber yorumunda sizden bahsetti.`,
                link: commentLink,
              });
            }
          }
        }
      } catch {
        // Bildirim hatası yorum akışını etkilemez
      }
    });

    return NextResponse.json({
      comment: {
        id: created.id,
        newsId,
        content: content.trim(),
        parentId: parentId || null,
        createdAt: created.createdAt,
        authorId: user.id,
        author: {
          id: user.id,
          username: user.username,
          displayName: user.displayName,
          avatarColor: user.avatarColor,
          role: user.role,
          reputation: user.reputation + 5,
        },
      },
    });
  } catch (error) {
    console.error('Create tech news comment error:', error);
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

    const body = await request.json();
    const { commentId, content } = body;

    if (!commentId || !content || !content.trim()) {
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

    const existing = await getTechNewsCommentById(commentId);
    if (!existing) {
      return NextResponse.json({ error: 'Yorum bulunamadı.' }, { status: 404 });
    }

    const isModerator = user.role === 'ADMIN' || user.role === 'MODERATOR';
    if (existing.authorId !== user.id && !isModerator) {
      return NextResponse.json({ error: 'Yetkisiz işlem.' }, { status: 403 });
    }

    await updateTechNewsComment(commentId, content);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Update tech news comment error:', error);
    return NextResponse.json({ error: 'Güncelleme başarısız.' }, { status: 500 });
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

    const existing = await getTechNewsCommentById(commentId);
    if (!existing) {
      return NextResponse.json({ error: 'Yorum bulunamadı.' }, { status: 404 });
    }

    const isModerator = user.role === 'ADMIN' || user.role === 'MODERATOR';
    if (existing.authorId !== user.id && !isModerator) {
      return NextResponse.json({ error: 'Bu yorumu silme yetkiniz yok.' }, { status: 403 });
    }

    await deleteTechNewsComment(commentId);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete tech news comment error:', error);
    return NextResponse.json({ error: 'Silme başarısız.' }, { status: 500 });
  }
}

