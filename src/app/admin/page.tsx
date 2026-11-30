import React from 'react';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { getAllReports } from '@/lib/reports';
import { getAllSupportTickets } from '@/lib/support';
import { getSiteSettings } from '@/lib/siteSettings';
import {
  getAllTechNews,
  getAllTechNewsCommentsForAdmin,
} from '@/lib/techNews';
import { AdminDashboard } from '@/components/AdminDashboard';

export default async function AdminPage() {
  const user = await getCurrentUser();

  if (!user || user.role !== 'ADMIN') {
    redirect('/');
  }

  const [
    users,
    categories,
    threads,
    comments,
    techNews,
    techNewsComments,
    reports,
    supportTickets,
    siteSettings,
    totalUsersCount,
    totalThreadsCount,
    solvedThreadsCount,
    totalCommentsCount,
  ] = await Promise.all([
    prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      take: 300,
      select: {
        id: true,
        username: true,
        email: true,
        displayName: true,
        avatarColor: true,
        role: true,
        reputation: true,
        createdAt: true,
        _count: {
          select: {
            threads: true,
            comments: true,
          },
        },
      },
    }),
    prisma.category.findMany({
      orderBy: { order: 'asc' },
      include: {
        _count: {
          select: { threads: true },
        },
      },
    }),
    prisma.thread.findMany({
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: {
        author: {
          select: {
            username: true,
            displayName: true,
            avatarColor: true,
          },
        },
        category: {
          select: {
            id: true,
            name: true,
            color: true,
          },
        },
        _count: {
          select: { comments: true },
        },
      },
    }),
    prisma.comment.findMany({
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: {
        author: {
          select: {
            username: true,
            displayName: true,
            avatarColor: true,
          },
        },
        thread: {
          select: {
            id: true,
            title: true,
            slug: true,
          },
        },
      },
    }),
    getAllTechNews(),
    getAllTechNewsCommentsForAdmin(),
    getAllReports(),
    getAllSupportTickets(),
    getSiteSettings(),
    prisma.user.count(),
    prisma.thread.count(),
    prisma.thread.count({ where: { isSolved: true } }),
    prisma.comment.count(),
  ]);

  return (
    <AdminDashboard
      currentAdminId={user.id}
      stats={{
        totalUsers: totalUsersCount,
        totalThreads: totalThreadsCount,
        solvedThreads: solvedThreadsCount,
        totalComments: totalCommentsCount,
        totalCategories: categories.length,
      }}
      users={users}
      categories={categories}
      threads={threads}
      comments={comments}
      techNews={techNews}
      techNewsComments={techNewsComments}
      reports={reports}
      supportTickets={supportTickets}
      initialSiteSettings={siteSettings}
    />
  );
}

