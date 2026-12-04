'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Users,
  Award,
  Search,
  CheckCircle2,
  MessageSquare,
  FileText,
  Shield,
  Sparkles,
  Flame,
  Calendar,
  ArrowLeft,
  Trophy,
  X,
} from 'lucide-react';
import { UserAvatar } from './UserAvatar';
import { getUserBadges, getUserLevelInfo } from '@/lib/badges';
import { matchesSearch } from '@/lib/utils';

export interface CommunityMemberRecord {
  id: string;
  username: string;
  displayName: string;
  bio: string | null;
  avatarColor: string;
  role: string;
  reputation: number;
  createdAt: string | Date;
  threadCount: number;
  commentCount: number;
  acceptedSolutionsCount: number;
}

interface CommunityMembersClientProps {
  members: CommunityMemberRecord[];
}

export function CommunityMembersClient({
  members,
}: CommunityMembersClientProps) {
  const [query, setQuery] = useState('');
  const [filterBy, setFilterBy] = useState<'ALL' | 'SOLVERS' | 'STAFF'>('ALL');
  const [sortBy, setSortBy] = useState<
    'reputation' | 'solutions' | 'threads' | 'newest'
  >('reputation');

  const totalSolvers = useMemo(
    () => members.filter((m) => m.acceptedSolutionsCount > 0).length,
    [members]
  );
  const totalStaff = useMemo(
    () =>
      members.filter((m) => m.role === 'ADMIN' || m.role === 'MODERATOR')
        .length,
    [members]
  );

  const filteredMembers = useMemo(() => {
    const q = query.trim();
    return members
      .filter((m) => {
        if (filterBy === 'SOLVERS' && m.acceptedSolutionsCount <= 0) {
          return false;
        }
        if (
          filterBy === 'STAFF' &&
          m.role !== 'ADMIN' &&
          m.role !== 'MODERATOR'
        ) {
          return false;
        }
        if (q) {
          const combined = `${m.displayName} ${m.username} ${m.bio || ''}`;
          if (!matchesSearch(combined, q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'solutions') {
          return (
            b.acceptedSolutionsCount - a.acceptedSolutionsCount ||
            b.reputation - a.reputation
          );
        }
        if (sortBy === 'threads') {
          return b.threadCount - a.threadCount || b.reputation - a.reputation;
        }
        if (sortBy === 'newest') {
          return (
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        }
        return b.reputation - a.reputation;
      });
  }, [members, query, filterBy, sortBy]);

  const showPodium =
    !query.trim() &&
    filterBy === 'ALL' &&
    sortBy === 'reputation' &&
    filteredMembers.length >= 3;

  const podiumMembers = showPodium ? filteredMembers.slice(0, 3) : [];

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-[#8B949E] hover:text-[#10B981] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Ana Sayfaya Dön
        </Link>
        <Link
          href="/kurallar"
          className="text-xs font-mono font-semibold text-[#10B981] hover:underline"
        >
          İtibar &amp; Rütbe Sistemi →
        </Link>
      </div>

      {/* Üst Başlık & Telemetri */}
      <section className="rounded-md border border-[#232730] bg-[#15181E] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm font-mono text-[11px] font-semibold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/35">
            <Users className="w-3 h-3" />
            COMMUNITY // ÜYE DİZİNİ &amp; LİDERLİK SIRALAMASI
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#E6EDF3] tracking-tight">
            Topluluk Üyeleri ve Katkı Liderleri
          </h1>
          <p className="text-xs sm:text-sm text-[#8B949E] leading-relaxed">
            Tartışmalara teknik yanıtlar üreten, sorulara doğrulanmış çözümler
            sunan ve bilgi birikimini paylaşan tüm topluluk üyeleri.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5 font-mono shrink-0">
          <div className="px-3.5 py-2.5 rounded-md bg-[#0D0F12] border border-[#232730] text-center">
            <p className="text-lg font-bold text-[#E6EDF3] tabular-nums">
              {members.length}
            </p>
            <p className="text-[10px] text-[#8B949E] uppercase">AKTİF ÜYE</p>
          </div>
          <div className="px-3.5 py-2.5 rounded-md bg-[#0D0F12] border border-[#232730] text-center">
            <p className="text-lg font-bold text-[#10B981] tabular-nums">
              {totalSolvers}
            </p>
            <p className="text-[10px] text-[#8B949E] uppercase">ÇÖZÜM ÜRETEN</p>
          </div>
          <div className="px-3.5 py-2.5 rounded-md bg-[#0D0F12] border border-[#232730] text-center">
            <p className="text-lg font-bold text-[#F59E0B] tabular-nums">
              {totalStaff}
            </p>
            <p className="text-[10px] text-[#8B949E] uppercase">YÖNETİM</p>
          </div>
        </div>
      </section>

      {/* İlk 3 İtibar Kürsüsü */}
      {showPodium && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {podiumMembers.map((m, idx) => {
            const level = getUserLevelInfo(m.reputation);
            const rankColors = [
              {
                border: 'border-[#F59E0B]/55',
                badgeBg: 'bg-[#F59E0B] text-[#0D0F12]',
                label: '#1 LİDER',
              },
              {
                border: 'border-[#10B981]/45',
                badgeBg: 'bg-[#10B981] text-[#0D0F12]',
                label: '#2 İKİNCİ',
              },
              {
                border: 'border-[#3B82F6]/45',
                badgeBg: 'bg-[#3B82F6] text-[#0D0F12]',
                label: '#3 ÜÇÜNCÜ',
              },
            ][idx];

            return (
              <Link
                key={m.id}
                href={`/kullanici/${m.username}`}
                className={`group rounded-md border ${rankColors.border} bg-[#15181E] hover:bg-[#181C23] p-4 transition-colors flex flex-col justify-between gap-3`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between font-mono">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-sm text-[10px] font-bold ${rankColors.badgeBg}`}
                    >
                      <Trophy className="w-3 h-3" />
                      {rankColors.label}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#F59E0B] tabular-nums">
                      <Award className="w-3.5 h-3.5" />
                      {m.reputation}p
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <UserAvatar
                      name={m.displayName}
                      avatar={m.avatarColor}
                      className="w-11 h-11 rounded-md text-sm font-bold border border-[#232730]"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#E6EDF3] group-hover:text-[#10B981] truncate transition-colors">
                        {m.displayName}
                      </p>
                      <p className="text-xs font-mono text-[#8B949E] truncate">
                        @{m.username}
                      </p>
                      <span
                        className="inline-block mt-0.5 font-mono text-[10px] font-semibold"
                        style={{ color: level.color }}
                      >
                        Lv.{level.level} • {level.title}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-[#232730] grid grid-cols-3 gap-2 text-center font-mono text-[11px]">
                  <div>
                    <span className="font-bold text-[#E6EDF3] tabular-nums">
                      {m.threadCount}
                    </span>
                    <span className="text-[#8B949E] ml-1">konu</span>
                  </div>
                  <div>
                    <span className="font-bold text-[#E6EDF3] tabular-nums">
                      {m.commentCount}
                    </span>
                    <span className="text-[#8B949E] ml-1">yanıt</span>
                  </div>
                  <div>
                    <span className="font-bold text-[#10B981] tabular-nums">
                      {m.acceptedSolutionsCount}
                    </span>
                    <span className="text-[#8B949E] ml-1">çözüm</span>
                  </div>
                </div>
              </Link>
            );
          })}
        </section>
      )}

      {/* Arama, Filtre ve Sıralama Çubuğu */}
      <section className="rounded-md border border-[#232730] bg-[#15181E] p-3 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-[#8B949E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="İsim, @kullanici_adi veya uzmanlık ara..."
            className="w-full pl-9 pr-8 py-1.5 rounded-md text-xs sm:text-sm font-mono bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8B949E] hover:text-[#E6EDF3] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'ALL', label: 'Tüm Üyeler' },
                { id: 'SOLVERS', label: 'Çözüm Üretenler' },
                { id: 'STAFF', label: 'Yönetim Ekibi' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterBy(tab.id)}
                className={`px-2.5 py-1.5 rounded-md font-semibold border transition-colors cursor-pointer ${
                  filterBy === tab.id
                    ? 'bg-[#10B981] text-[#0D0F12] border-[#10B981]'
                    : 'bg-[#0D0F12] border-[#232730] text-[#8B949E] hover:text-[#E6EDF3]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(
                e.target.value as
                  | 'reputation'
                  | 'solutions'
                  | 'threads'
                  | 'newest'
              )
            }
            className="px-2.5 py-1.5 rounded-md bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] text-xs font-mono focus:outline-none focus:border-[#10B981] cursor-pointer"
          >
            <option value="reputation">Sırala: İtibar Puanı</option>
            <option value="solutions">Sırala: Çözüm Sayısı</option>
            <option value="threads">Sırala: Açılan Konu</option>
            <option value="newest">Sırala: Yeni Katılanlar</option>
          </select>
        </div>
      </section>

      {/* Üye Kartları Izgarası */}
      {filteredMembers.length === 0 ? (
        <div className="rounded-md border border-[#232730] bg-[#15181E] p-10 text-center space-y-2">
          <p className="text-sm font-bold text-[#E6EDF3]">
            Arama kriterlerine uygun üye bulunamadı
          </p>
          <p className="text-xs text-[#8B949E]">
            Filtreleri sıfırlayarak tüm topluluk dizinini görüntüleyebilirsiniz.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredMembers.map((m, idx) => {
            const level = getUserLevelInfo(m.reputation);
            const badges = getUserBadges({
              reputation: m.reputation,
              threadCount: m.threadCount,
              commentCount: m.commentCount,
              acceptedSolutionsCount: m.acceptedSolutionsCount,
              role: m.role,
            });

            return (
              <Link
                key={m.id}
                href={`/kullanici/${m.username}`}
                className="group rounded-md border border-[#232730] bg-[#15181E] hover:border-[#10B981]/50 hover:bg-[#181C23] p-4 transition-colors flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <UserAvatar
                      name={m.displayName}
                      avatar={m.avatarColor}
                      className="w-11 h-11 rounded-md text-sm font-bold border border-[#232730] shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-mono text-[#8B949E]">
                          #{idx + 1}
                        </span>
                        <h2 className="text-sm font-bold text-[#E6EDF3] group-hover:text-[#10B981] truncate transition-colors">
                          {m.displayName}
                        </h2>
                        {m.role === 'ADMIN' && (
                          <span className="px-1.5 py-0.2 font-mono text-[10px] font-semibold rounded-sm bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/35">
                            ADMIN
                          </span>
                        )}
                        {m.role === 'MODERATOR' && (
                          <span className="px-1.5 py-0.2 font-mono text-[10px] font-semibold rounded-sm bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/35">
                            MOD
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 font-mono text-[11px] text-[#8B949E] mt-0.5">
                        <span>@{m.username}</span>
                        <span>•</span>
                        <span
                          className="font-semibold"
                          style={{ color: level.color }}
                        >
                          Lv.{level.level} {level.title}
                        </span>
                      </div>

                      {m.bio && (
                        <p className="mt-1.5 text-xs text-[#8B949E] line-clamp-1">
                          {m.bio}
                        </p>
                      )}
                    </div>
                  </div>

                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#0D0F12] border border-[#232730] font-mono text-xs font-bold text-[#F59E0B] shrink-0 tabular-nums">
                    <Award className="w-3.5 h-3.5" />
                    {m.reputation}p
                  </span>
                </div>

                <div className="pt-2.5 border-t border-[#232730] flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#8B949E]">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <FileText className="w-3 h-3 text-[#8B949E]" />
                      <strong className="text-[#E6EDF3] tabular-nums">
                        {m.threadCount}
                      </strong>{' '}
                      konu
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="w-3 h-3 text-[#8B949E]" />
                      <strong className="text-[#E6EDF3] tabular-nums">
                        {m.commentCount}
                      </strong>{' '}
                      yanıt
                    </span>
                    {m.acceptedSolutionsCount > 0 && (
                      <span className="inline-flex items-center gap-1 text-[#10B981]">
                        <CheckCircle2 className="w-3 h-3" />
                        <strong className="tabular-nums">
                          {m.acceptedSolutionsCount}
                        </strong>{' '}
                        çözüm
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {badges.slice(0, 2).map((b) => (
                      <span
                        key={b.id}
                        title={`${b.name}: ${b.description}`}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm bg-[#0D0F12] border border-[#232730] text-[10px] text-[#E6EDF3]"
                      >
                        {b.icon === 'Shield' || b.icon === 'ShieldCheck' ? (
                          <Shield
                            className="w-2.5 h-2.5"
                            style={{ color: b.color }}
                          />
                        ) : b.icon === 'Sparkles' ? (
                          <Sparkles
                            className="w-2.5 h-2.5"
                            style={{ color: b.color }}
                          />
                        ) : b.icon === 'Flame' ? (
                          <Flame
                            className="w-2.5 h-2.5"
                            style={{ color: b.color }}
                          />
                        ) : b.icon === 'CheckCircle2' ? (
                          <CheckCircle2
                            className="w-2.5 h-2.5"
                            style={{ color: b.color }}
                          />
                        ) : (
                          <Award
                            className="w-2.5 h-2.5"
                            style={{ color: b.color }}
                          />
                        )}
                        <span className="hidden sm:inline">{b.name}</span>
                      </span>
                    ))}
                    <span className="inline-flex items-center gap-1 text-[10px] text-[#8B949E]">
                      <Calendar className="w-3 h-3" />
                      {new Date(m.createdAt).toLocaleDateString('tr-TR', {
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
