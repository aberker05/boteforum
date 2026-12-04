'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  FileText,
  MessageSquare,
  Bookmark,
  CheckCircle2,
  BookmarkX,
  Compass,
} from 'lucide-react';
import { ThreadCard, type ThreadCardData } from './ThreadCard';
import { formatRelativeTime } from '@/lib/utils';

export interface ProfileCommentItem {
  id: string;
  contentPreview: string;
  isAccepted: boolean;
  createdAt: string | Date;
  threadTitle: string;
  threadSlug: string;
}

interface ProfileContentTabsProps {
  threads: ThreadCardData[];
  comments: ProfileCommentItem[];
  bookmarkedThreads: ThreadCardData[];
  isOwnProfile: boolean;
  isLoggedIn: boolean;
  canModerateThreads: boolean;
}

export function ProfileContentTabs({
  threads,
  comments,
  bookmarkedThreads,
  isOwnProfile,
  isLoggedIn,
  canModerateThreads,
}: ProfileContentTabsProps) {
  const [activeTab, setActiveTab] = useState<'threads' | 'comments' | 'bookmarks'>(
    'threads'
  );
  const [savedList, setSavedList] = useState<ThreadCardData[]>(bookmarkedThreads);

  useEffect(() => {
    setSavedList(bookmarkedThreads);
  }, [bookmarkedThreads]);

  useEffect(() => {
    if (!isOwnProfile || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('sekme');
    if (tabParam === 'kaydedilenler') {
      setActiveTab('bookmarks');
    } else if (tabParam === 'yorumlar') {
      setActiveTab('comments');
    }
  }, [isOwnProfile]);

  const handleRemoveBookmark = async (threadId: string) => {
    const prev = savedList;
    setSavedList((curr) => curr.filter((t) => t.id !== threadId));
    try {
      const res = await fetch('/api/bookmarks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ threadId }),
      });
      if (!res.ok) {
        setSavedList(prev);
      }
    } catch {
      setSavedList(prev);
    }
  };

  return (
    <div className="space-y-4">
      {/* Sekme Başlık Çubuğu */}
      <div
        className={`rounded-md border border-[#232730] bg-[#15181E] p-1.5 grid gap-1.5 ${
          isOwnProfile ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2'
        }`}
      >
        <button
          type="button"
          onClick={() => setActiveTab('threads')}
          className={`flex items-center justify-between gap-2 px-3.5 py-2 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
            activeTab === 'threads'
              ? 'bg-[#10B981] text-[#0D0F12] border-[#10B981]'
              : 'bg-[#0D0F12] border-[#232730] text-[#8B949E] hover:text-[#E6EDF3]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span>Açtığı Konular</span>
          </span>
          <span
            className={`font-mono text-[10px] px-1.5 py-0.5 rounded-sm font-bold tabular-nums ${
              activeTab === 'threads'
                ? 'bg-[#0D0F12]/20 text-[#0D0F12]'
                : 'bg-[#15181E] text-[#8B949E]'
            }`}
          >
            {threads.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('comments')}
          className={`flex items-center justify-between gap-2 px-3.5 py-2 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
            activeTab === 'comments'
              ? 'bg-[#10B981] text-[#0D0F12] border-[#10B981]'
              : 'bg-[#0D0F12] border-[#232730] text-[#8B949E] hover:text-[#E6EDF3]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <MessageSquare className="w-3.5 h-3.5 shrink-0" />
            <span>Son Yorumları</span>
          </span>
          <span
            className={`font-mono text-[10px] px-1.5 py-0.5 rounded-sm font-bold tabular-nums ${
              activeTab === 'comments'
                ? 'bg-[#0D0F12]/20 text-[#0D0F12]'
                : 'bg-[#15181E] text-[#8B949E]'
            }`}
          >
            {comments.length}
          </span>
        </button>

        {isOwnProfile && (
          <button
            type="button"
            onClick={() => setActiveTab('bookmarks')}
            className={`flex items-center justify-between gap-2 px-3.5 py-2 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
              activeTab === 'bookmarks'
                ? 'bg-[#F59E0B] text-[#0D0F12] border-[#F59E0B]'
                : 'bg-[#0D0F12] border-[#232730] text-[#8B949E] hover:text-[#E6EDF3] hover:border-[#F59E0B]/40'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 truncate">
              <Bookmark className="w-3.5 h-3.5 shrink-0" />
              <span>Kaydedilen Konularım</span>
            </span>
            <span
              className={`font-mono text-[10px] px-1.5 py-0.5 rounded-sm font-bold tabular-nums ${
                activeTab === 'bookmarks'
                  ? 'bg-[#0D0F12]/20 text-[#0D0F12]'
                  : 'bg-[#15181E] text-[#F59E0B]'
              }`}
            >
              {savedList.length}
            </span>
          </button>
        )}
      </div>

      {/* 1. Açtığı Konular */}
      {activeTab === 'threads' && (
        <div className="space-y-3">
          {threads.length === 0 ? (
            <div className="rounded-md border border-dashed border-[#232730] bg-[#15181E] p-8 text-center text-xs text-[#8B949E]">
              Henüz açılmış bir konu bulunmuyor.
            </div>
          ) : (
            threads.map((t) => (
              <ThreadCard
                key={t.id}
                thread={t}
                isLoggedIn={isLoggedIn}
                canModerate={canModerateThreads}
              />
            ))
          )}
        </div>
      )}

      {/* 2. Son Yorumları */}
      {activeTab === 'comments' && (
        <div className="space-y-2.5">
          {comments.length === 0 ? (
            <div className="rounded-md border border-dashed border-[#232730] bg-[#15181E] p-8 text-center text-xs text-[#8B949E]">
              Henüz yorum yapılmamış.
            </div>
          ) : (
            comments.map((c) => (
              <Link
                key={c.id}
                href={`/konu/${c.threadSlug}#yorum-${c.id}`}
                className="group block rounded-md border border-[#232730] bg-[#15181E] p-4 hover:border-[#10B981]/55 transition-colors"
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-xs sm:text-sm font-bold text-[#E6EDF3] group-hover:text-[#10B981] transition-colors line-clamp-1">
                    {c.threadTitle}
                  </span>
                  {c.isAccepted && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm font-mono text-[10px] font-semibold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/35 shrink-0">
                      <CheckCircle2 className="w-3 h-3" />
                      ÇÖZÜM
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#8B949E] line-clamp-2 leading-relaxed">
                  {c.contentPreview}
                </p>
                <p className="text-[11px] font-mono text-[#8B949E] mt-2">
                  {formatRelativeTime(c.createdAt)}
                </p>
              </Link>
            ))
          )}
        </div>
      )}

      {/* 3. Kaydedilen Konularım (Yalnızca Kendi Profilinde) */}
      {activeTab === 'bookmarks' && isOwnProfile && (
        <div className="space-y-3">
          {savedList.length === 0 ? (
            <div className="rounded-md border border-dashed border-[#232730] bg-[#15181E] p-8 text-center space-y-2.5">
              <Bookmark className="w-7 h-7 text-[#F59E0B] mx-auto" />
              <p className="text-sm font-bold text-[#E6EDF3]">
                Henüz kaydettiğiniz bir konu yok
              </p>
              <p className="text-xs text-[#8B949E] max-w-md mx-auto">
                İleride tekrar incelemek istediğiniz teknik tartışmaların altındaki{' '}
                <strong className="text-[#E6EDF3]">Kaydet</strong> butonuna tıklayarak kişisel okuma listenizi oluşturabilirsiniz.
              </p>
              <div className="pt-1">
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-mono font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] transition-colors"
                >
                  <Compass className="w-3.5 h-3.5" />
                  Konuları Keşfet
                </Link>
              </div>
            </div>
          ) : (
            savedList.map((t) => (
              <div key={t.id} className="space-y-1">
                <ThreadCard
                  thread={t}
                  isLoggedIn={isLoggedIn}
                  canModerate={false}
                />
                <div className="flex justify-end px-1">
                  <button
                    type="button"
                    onClick={() => handleRemoveBookmark(t.id)}
                    className="inline-flex items-center gap-1 text-[11px] font-mono font-medium text-[#8B949E] hover:text-rose-400 transition-colors cursor-pointer"
                    title="Kaydedilenler listesinden kaldır"
                  >
                    <BookmarkX className="w-3 h-3" />
                    Kaydedilenlerden Çıkar
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
