import React from 'react';
import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import { getSiteSettings, getSiteBaseUrl } from '@/lib/siteSettings';
import { CommunityMembersClient } from '@/components/CommunityMembersClient';

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const fullName = `${settings.siteNamePrimary}${settings.siteNameAccent}`;
  const siteUrl = getSiteBaseUrl();
  const title = `Topluluk Üyeleri & Liderlik Tablosu — ${fullName}`;
  const description = `${fullName} topluluğundaki geliştiriciler, BÖTE uzmanları, kabul edilen çözüm liderleri ve rütbe sıralaması.`;
  return {
    title,
    description,
    alternates: {
      canonical: '/uyeler',
    },
    openGraph: {
      type: 'website',
      url: `${siteUrl}/uyeler`,
      siteName: fullName,
      title,
      description,
      images: [{ url: '/api/og', width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: ['/api/og'],
    },
  };
}

export default async function CommunityMembersPage() {
  const [users, acceptedGroups] = await Promise.all([
    prisma.user.findMany({
      where: { role: { not: 'BANNED' } },
      orderBy: [{ reputation: 'desc' }, { createdAt: 'asc' }],
      take: 250,
      select: {
        id: true,
        username: true,
        displayName: true,
        bio: true,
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
    prisma.comment.groupBy({
      by: ['authorId'],
      where: { isAccepted: true },
      _count: { _all: true },
    }),
  ]);

  const solutionCountByUser = new Map<string, number>();
  for (const row of acceptedGroups) {
    solutionCountByUser.set(row.authorId, row._count._all);
  }

  const members = users.map((u) => ({
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    bio: u.bio,
    avatarColor: u.avatarColor,
    role: u.role,
    reputation: u.reputation,
    createdAt: u.createdAt,
    threadCount: u._count.threads,
    commentCount: u._count.comments,
    acceptedSolutionsCount: solutionCountByUser.get(u.id) || 0,
  }));

  return <CommunityMembersClient members={members} />;
}
