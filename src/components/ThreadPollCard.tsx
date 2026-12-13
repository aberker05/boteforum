'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { BarChart3, CheckCircle2, Users, Clock, Lock, Unlock, ListChecks } from 'lucide-react';
import type { ThreadPollView } from '@/lib/polls';

interface ThreadPollCardProps {
  initialPoll: ThreadPollView;
  isLoggedIn: boolean;
  canManagePoll?: boolean;
}

function formatRemainingDuration(expiresAt: string | null): string | null {
  if (!expiresAt) return null;
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 'Süresi doldu';
  const hours = Math.floor(diffMs / 3600_000);
  if (hours < 1) {
    const mins = Math.max(1, Math.ceil(diffMs / 60_000));
    return `${mins} dk kaldı`;
  }
  if (hours < 48) {
    return `${hours} saat kaldı`;
  }
  const days = Math.ceil(hours / 24);
  return `${days} gün kaldı`;
}

export function ThreadPollCard({
  initialPoll,
  isLoggedIn,
  canManagePoll = false,
}: ThreadPollCardProps) {
  const router = useRouter();
  const [poll, setPoll] = useState<ThreadPollView>(initialPoll);
  const [loadingOptionId, setLoadingOptionId] = useState<string | null>(null);
  const [togglingClose, setTogglingClose] = useState(false);
  const [showResults, setShowResults] = useState<boolean>(
    Boolean(
      initialPoll.userVotedOptionId ||
        initialPoll.isClosed ||
        initialPoll.isExpired
    )
  );
  const [error, setError] = useState('');

  const votedIds = poll.userVotedOptionIds?.length
    ? poll.userVotedOptionIds
    : poll.userVotedOptionId
    ? [poll.userVotedOptionId]
    : [];
  const hasVoted = votedIds.length > 0;
  const pollEnded = Boolean(poll.isClosed || poll.isExpired);
  const displayBars = hasVoted || showResults || pollEnded;
  const remainingLabel = formatRemainingDuration(poll.expiresAt);

  const handleVote = async (optionId: string) => {
    if (pollEnded) return;
    if (!isLoggedIn) {
      router.push('/giris');
      return;
    }

    setError('');
    setLoadingOptionId(optionId);
    try {
      const res = await fetch('/api/polls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pollId: poll.id,
          optionId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Oyunuz kaydedilemedi.');
      } else if (data.poll) {
        setPoll(data.poll);
        setShowResults(true);
      }
    } catch {
      setError('Bağlantı hatası oluştu.');
    } finally {
      setLoadingOptionId(null);
    }
  };

  const handleToggleClosed = async () => {
    if (!canManagePoll || togglingClose) return;
    setError('');
    setTogglingClose(true);
    try {
      const res = await fetch('/api/polls', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pollId: poll.id,
          isClosed: !poll.isClosed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Anket durumu güncellenemedi.');
      } else if (data.poll) {
        setPoll(data.poll);
        if (data.poll.isClosed) setShowResults(true);
      }
    } catch {
      setError('Bağlantı hatası oluştu.');
    } finally {
      setTogglingClose(false);
    }
  };

  return (
    <div className="my-4 rounded-md border border-[#232730] bg-[#0D0F12] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-md bg-[#15181E] border border-[#232730] text-[#10B981] flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#10B981]">
                POLL // TOPLULUK ANKETİ
              </span>
              {poll.allowMultiple && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-xs font-mono text-[10px] font-semibold bg-[#15181E] border border-[#232730] text-[#8B949E]">
                  <ListChecks className="w-3 h-3 text-[#10B981]" />
                  Çoklu Seçim
                </span>
              )}
              {pollEnded && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-xs font-mono text-[10px] font-semibold bg-rose-500/15 border border-rose-500/35 text-rose-400">
                  <Lock className="w-3 h-3" />
                  {poll.isClosed ? 'Kapatıldı' : 'Süresi Doldu'}
                </span>
              )}
              {!pollEnded && remainingLabel && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-xs font-mono text-[10px] font-semibold bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-[#F59E0B]">
                  <Clock className="w-3 h-3" />
                  {remainingLabel}
                </span>
              )}
            </div>
            <h3 className="text-sm sm:text-base font-bold text-[#E6EDF3] mt-0.5">
              {poll.question}
            </h3>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm font-mono text-xs font-semibold bg-[#15181E] border border-[#232730] text-[#E6EDF3]">
            <Users className="w-3.5 h-3.5 text-[#F59E0B]" />
            {poll.totalVoters ?? poll.totalVotes} katılımcı
          </span>

          {canManagePoll && !poll.isExpired && (
            <button
              type="button"
              onClick={handleToggleClosed}
              disabled={togglingClose}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm font-mono text-[11px] font-semibold border border-[#232730] bg-[#15181E] text-[#8B949E] hover:text-[#E6EDF3] hover:border-[#10B981]/50 disabled:opacity-50 transition-colors cursor-pointer"
              title={poll.isClosed ? 'Anketi yeniden oylamaya aç' : 'Anketi oylamaya kapat'}
            >
              {poll.isClosed ? (
                <>
                  <Unlock className="w-3 h-3 text-[#10B981]" />
                  Anketi Aç
                </>
              ) : (
                <>
                  <Lock className="w-3 h-3 text-rose-400" />
                  Kapat
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-3 p-2.5 rounded-md bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400">
          {error}
        </div>
      )}

      <div className="space-y-2">
        {poll.options.map((opt) => {
          const isUserChoice = votedIds.includes(opt.id);
          const isLoading = loadingOptionId === opt.id;

          return (
            <button
              key={opt.id}
              type="button"
              disabled={!!loadingOptionId || pollEnded}
              onClick={() => handleVote(opt.id)}
              className={`relative w-full text-left rounded-md border overflow-hidden transition-colors p-3 ${
                pollEnded ? 'cursor-default opacity-90' : 'cursor-pointer'
              } ${
                isUserChoice
                  ? 'border-[#10B981] bg-[#15181E]'
                  : 'border-[#232730] bg-[#15181E] hover:border-[#10B981]/50'
              }`}
            >
              {displayBars && (
                <div
                  className={`absolute inset-y-0 left-0 transition-all duration-500 ${
                    isUserChoice ? 'bg-[#10B981]/20' : 'bg-[#232730]/70'
                  }`}
                  style={{ width: `${opt.percentage}%` }}
                />
              )}

              <div className="relative z-10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-4 h-4 ${
                      poll.allowMultiple ? 'rounded-xs' : 'rounded-full'
                    } border flex items-center justify-center shrink-0 ${
                      isUserChoice
                        ? 'border-[#10B981] bg-[#10B981] text-[#0D0F12]'
                        : 'border-[#232730] bg-[#0D0F12]'
                    }`}
                  >
                    {isUserChoice && <CheckCircle2 className="w-3 h-3" />}
                  </span>
                  <span
                    className={`text-xs sm:text-sm truncate ${
                      isUserChoice
                        ? 'font-bold text-[#10B981]'
                        : 'font-medium text-[#E6EDF3]'
                    }`}
                  >
                    {opt.text}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0 font-mono">
                  {isLoading ? (
                    <span className="text-xs text-[#10B981] font-semibold">
                      ...
                    </span>
                  ) : (
                    displayBars && (
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="font-bold text-[#E6EDF3] tabular-nums">
                          %{opt.percentage}
                        </span>
                        <span className="text-[#8B949E] text-[11px] tabular-nums">
                          ({opt.voteCount})
                        </span>
                      </div>
                    )
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#8B949E]">
        <span>
          {pollEnded
            ? 'Bu anket oylamaya kapatılmıştır. Nihai sonuçlar gösteriliyor.'
            : poll.allowMultiple
            ? hasVoted
              ? 'Çoklu seçim kaydedildi. Seçenekleri tıklayarak ekleyip çıkarabilirsiniz.'
              : 'Birden fazla seçeneğe tıklayarak oy verebilirsiniz.'
            : hasVoted
            ? 'Oyunuz kaydedildi. Farklı bir şıkka tıklayarak değiştirebilirsiniz.'
            : 'Oy kullanmak için bir seçeneğe tıklayın.'}
        </span>

        {!hasVoted && !pollEnded && (
          <button
            type="button"
            onClick={() => setShowResults(!showResults)}
            className="font-semibold text-[#10B981] hover:underline cursor-pointer"
          >
            {showResults ? 'Sonuçları Gizle' : 'Sonuçları Gör'}
          </button>
        )}
      </div>
    </div>
  );
}
