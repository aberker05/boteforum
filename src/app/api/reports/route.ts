import { NextResponse, after } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { invalidateHomeCache } from '@/lib/homeCache';
import {
  checkActionCooldown,
  validateContentLength,
  verifyRequestOrigin,
} from '@/lib/security';
import {
  getAllReports,
  createContentReport,
  getReportById,
  updateReportStatus,
  deleteReportById,
  ensureReportTable,
} from '@/lib/reports';
import {
  getTechNewsCommentById,
  deleteTechNewsComment,
  ensureTechNewsTable,
} from '@/lib/techNews';
import { ensurePollTables } from '@/lib/polls';
import {
  createNotification,
  deleteNotificationsByThreadSlug,
} from '@/lib/notifications';
import { recordModerationLog } from '@/lib/moderationLog';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || (user.role !== 'ADMIN' && user.role !== 'MODERATOR')) {
      return NextResponse.json({ error: 'Yetkisiz işlem.' }, { status: 403 });
    }

    const reports = await getAllReports();
    return NextResponse.json({ reports });
  } catch (error) {
    console.error('Get reports error:', error);
    return NextResponse.json({ error: 'Raporlar yüklenemedi.' }, { status: 500 });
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
        { error: 'İçerik raporlamak için giriş yapmalısınız.' },
        { status: 401 }
      );
    }

    const cooldown = checkActionCooldown(user.id, 'report', 10000);
    if (!cooldown.allowed) {
      return NextResponse.json(
        {
          error: `Çok sık rapor gönderiyorsunuz. Lütfen ${cooldown.waitSeconds} saniye bekleyin.`,
        },
        { status: 429 }
      );
    }

    const body = await request.json();
    const { targetType, targetId, reason, details } = body;

    if (!targetType || !targetId || !reason) {
      return NextResponse.json(
        { error: 'Rapor türü, hedef ve sebep zorunludur.' },
        { status: 400 }
      );
    }

    const reasonLen = validateContentLength(String(reason), 200, 'Rapor sebebi');
    if (!reasonLen.valid) {
      return NextResponse.json({ error: reasonLen.error }, { status: 400 });
    }

    if (details) {
      const detailsLen = validateContentLength(String(details), 1000, 'Rapor açıklaması');
      if (!detailsLen.valid) {
        return NextResponse.json({ error: detailsLen.error }, { status: 400 });
      }
    }

    let threadSlug = '';
    let targetSummary = '';

    if (targetType === 'THREAD') {
      const thread = await prisma.thread.findUnique({
        where: { id: targetId },
        select: { slug: true, title: true },
      });
      if (!thread) {
        return NextResponse.json({ error: 'Konu bulunamadı.' }, { status: 404 });
      }
      threadSlug = thread.slug;
      targetSummary = `Konu: ${thread.title}`;
    } else if (targetType === 'COMMENT') {
      const comment = await prisma.comment.findUnique({
        where: { id: targetId },
        include: { thread: { select: { slug: true } } },
      });
      if (!comment) {
        return NextResponse.json({ error: 'Yorum bulunamadı.' }, { status: 404 });
      }
      threadSlug = comment.thread.slug;
      targetSummary = `Yorum: ${comment.content}`;
    } else if (targetType === 'NEWS_COMMENT') {
      await ensureTechNewsTable();
      const newsComment = await getTechNewsCommentById(String(targetId));
      if (!newsComment) {
        return NextResponse.json(
          { error: 'Haber yorumu bulunamadı.' },
          { status: 404 }
        );
      }
      const newsRows = await prisma.$queryRaw<
        Array<{ slug: string; title: string }>
      >`SELECT "slug", "title" FROM "TechNews" WHERE "id" = ${newsComment.newsId} LIMIT 1`;
      if (!newsRows[0]) {
        return NextResponse.json(
          { error: 'İlgili haber bulunamadı.' },
          { status: 404 }
        );
      }
      threadSlug = newsRows[0].slug;
      targetSummary = `Haber Yorumu (${newsRows[0].title}): ${newsComment.content}`;
    } else {
      return NextResponse.json({ error: 'Geçersiz rapor türü.' }, { status: 400 });
    }

    await ensureReportTable();
    const existingPending = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "ContentReport"
      WHERE "reporterId" = ${user.id}
        AND "targetType" = ${String(targetType)}
        AND "targetId" = ${String(targetId)}
        AND "status" = 'PENDING'
      LIMIT 1
    `;
    if (existingPending[0]) {
      return NextResponse.json({ report: existingPending[0], duplicate: true });
    }

    const report = await createContentReport({
      reporterId: user.id,
      targetType,
      targetId,
      threadSlug,
      targetSummary,
      reason,
      details,
    });

    // Yönetici ve moderatörlere arka planda anlık şikayet bildirimi gönder
    after(async () => {
      try {
        const staffUsers = await prisma.user.findMany({
          where: { role: { in: ['ADMIN', 'MODERATOR'] } },
          select: { id: true },
        });
        const label =
          targetType === 'THREAD'
            ? 'bir konuyu'
            : targetType === 'NEWS_COMMENT'
            ? 'bir haber yorumunu'
            : 'bir forum yorumunu';
        for (const staff of staffUsers) {
          if (staff.id !== user.id) {
            await createNotification({
              userId: staff.id,
              type: 'MENTION',
              actorUsername: user.username,
              actorDisplayName: user.displayName,
              actorAvatarColor: user.avatarColor,
              message: `${label} rapor etti (${String(reason).slice(0, 42)}).`,
              link: '/admin?sekme=raporlar',
            });
          }
        }
      } catch {
        // Bildirim hatası rapor kaydını engellemez
      }
    });

    return NextResponse.json({ report });
  } catch (error) {
    console.error('Create report error:', error);
    return NextResponse.json(
      { error: 'Rapor gönderilirken bir hata oluştu.' },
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
    if (!user || (user.role !== 'ADMIN' && user.role !== 'MODERATOR')) {
      return NextResponse.json({ error: 'Yetkisiz işlem.' }, { status: 403 });
    }

    const body = await request.json();
    const { reportId, action } = body;

    const report = await getReportById(reportId);
    if (!report) {
      return NextResponse.json({ error: 'Rapor bulunamadı.' }, { status: 404 });
    }

    if (action === 'dismiss') {
      await updateReportStatus(reportId, 'DISMISSED');
      after(async () => {
        await recordModerationLog({
          actorId: user.id,
          actorUsername: user.username,
          action: 'REPORT_STATUS',
          targetType: 'REPORT',
          targetId: reportId,
          targetSummary: `Rapor reddedildi: ${report.targetSummary}`,
        });
      });
      return NextResponse.json({ success: true });
    }

    if (action === 'deleteContent') {
      if (report.targetType === 'THREAD') {
        await prisma.thread
          .delete({ where: { id: report.targetId } })
          .catch(() => null);

        try {
          await ensurePollTables();
          const polls = await prisma.$queryRaw<Array<{ id: string }>>`
            SELECT "id" FROM "ThreadPoll" WHERE "threadId" = ${report.targetId}
          `;
          for (const p of polls) {
            await prisma.$executeRaw`DELETE FROM "ThreadPollVote" WHERE "pollId" = ${p.id}`;
            await prisma.$executeRaw`DELETE FROM "ThreadPollOption" WHERE "pollId" = ${p.id}`;
          }
          await prisma.$executeRaw`DELETE FROM "ThreadPoll" WHERE "threadId" = ${report.targetId}`;

          await ensureReportTable();
          await prisma.$executeRaw`
            DELETE FROM "ContentReport"
            WHERE "targetType" = 'THREAD' AND "targetId" = ${report.targetId} AND "id" != ${reportId}
          `;

          if (report.threadSlug) {
            await deleteNotificationsByThreadSlug(report.threadSlug);
          }
        } catch {
          // Ek tablo temizleme hatası ana işlemi engellemez
        }
      } else if (report.targetType === 'COMMENT') {
        const deletedComment = await prisma.comment
          .delete({ where: { id: report.targetId } })
          .catch(() => null);
        if (deletedComment?.isAccepted) {
          const remainingAccepted = await prisma.comment.count({
            where: { threadId: deletedComment.threadId, isAccepted: true },
          });
          if (remainingAccepted === 0) {
            await prisma.thread
              .update({
                where: { id: deletedComment.threadId },
                data: { isSolved: false },
              })
              .catch(() => null);
          }
        }
      } else if (report.targetType === 'NEWS_COMMENT') {
        await deleteTechNewsComment(report.targetId).catch(() => null);
      }
      await updateReportStatus(reportId, 'RESOLVED');
      invalidateHomeCache();
      after(async () => {
        await recordModerationLog({
          actorId: user.id,
          actorUsername: user.username,
          action: 'REPORT_STATUS',
          targetType: 'REPORT',
          targetId: reportId,
          targetSummary: `İçerik silindi ve rapor çözüldü: ${report.targetSummary}`,
          reason: report.reason,
        });
      });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Geçersiz işlem.' }, { status: 400 });
  } catch (error) {
    console.error('Patch report error:', error);
    return NextResponse.json({ error: 'İşlem başarısız.' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    if (!verifyRequestOrigin(request)) {
      return NextResponse.json({ error: 'Geçersiz istek kaynağı.' }, { status: 403 });
    }

    const user = await getCurrentUser();
    if (!user || user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Yetkisiz işlem.' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Rapor ID gerekli.' }, { status: 400 });
    }

    await deleteReportById(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete report error:', error);
    return NextResponse.json({ error: 'Silme başarısız.' }, { status: 500 });
  }
}

