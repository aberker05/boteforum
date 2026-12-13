'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bookmark,
  Bell,
  BellRing,
  Pin,
  Lock,
  CheckCircle2,
  Trash2,
  Share2,
  Check,
  Edit2,
  X,
} from 'lucide-react';
import { MarkdownEditor } from './MarkdownEditor';
import { ReportModalButton } from './ReportModalButton';

interface ThreadCategoryOption {
  id: string;
  name: string;
  color: string;
}

interface ThreadActionsProps {
  threadId: string;
  slug: string;
  initialTitle: string;
  initialContent: string;
  initialTags: string;
  initialCategoryId?: string;
  categories?: ThreadCategoryOption[];
  initialBookmarked: boolean;
  initialSubscribed?: boolean;
  initialSubscriberCount?: number;
  isPinned: boolean;
  isLocked: boolean;
  isSolved: boolean;
  canModerate: boolean;
  canSolveOrDelete: boolean;
  isLoggedIn: boolean;
}

export function ThreadActions({
  threadId,
  slug,
  initialTitle,
  initialContent,
  initialTags,
  initialCategoryId = '',
  categories = [],
  initialBookmarked,
  initialSubscribed = false,
  initialSubscriberCount = 0,
  isPinned,
  isLocked,
  isSolved,
  canModerate,
  canSolveOrDelete,
  isLoggedIn,
}: ThreadActionsProps) {
  const router = useRouter();
  const [bookmarked, setBookmarked] = useState(initialBookmarked);
  const [subscribed, setSubscribed] = useState(initialSubscribed);
  const [subscriberCount, setSubscriberCount] = useState(initialSubscriberCount);
  const [pinned, setPinned] = useState(isPinned);
  const [locked, setLocked] = useState(isLocked);
  const [solved, setSolved] = useState(isSolved);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setPinned(isPinned);
    setLocked(isLocked);
    setSolved(isSolved);
  }, [isPinned, isLocked, isSolved]);

  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState(initialTitle);
  const [editContent, setEditContent] = useState(initialContent);
  const [editTags, setEditTags] = useState(initialTags);
  const [editCategoryId, setEditCategoryId] = useState(initialCategoryId);
  const [editError, setEditError] = useState('');

  useEffect(() => {
    if (canSolveOrDelete && typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('duzenle') === '1') {
        setEditOpen(true);
      }
    }
  }, [canSolveOrDelete]);

  const toggleSubscription = async () => {
    if (!isLoggedIn) {
      router.push('/giris');
      return;
    }
    const prevSub = subscribed;
    const prevCount = subscriberCount;
    setSubscribed(!prevSub);
    setSubscriberCount(Math.max(0, prevCount + (prevSub ? -1 : 1)));
    try {
      const res = await fetch('/api/subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ threadId }),
      });
      if (!res.ok) {
        setSubscribed(prevSub);
        setSubscriberCount(prevCount);
      } else {
        const data = await res.json().catch(() => null);
        if (data && typeof data.subscribed === 'boolean') {
          setSubscribed(data.subscribed);
        }
        if (data && typeof data.count === 'number') {
          setSubscriberCount(data.count);
        }
      }
    } catch {
      setSubscribed(prevSub);
      setSubscriberCount(prevCount);
    }
  };

  const toggleBookmark = async () => {
    if (!isLoggedIn) {
      router.push('/giris');
      return;
    }
    const prev = bookmarked;
    setBookmarked(!prev);
    try {
      const res = await fetch('/api/bookmarks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ threadId }),
      });
      if (!res.ok) {
        setBookmarked(prev);
      }
    } catch {
      setBookmarked(prev);
    }
  };

  const handleAction = async (action: 'togglePin' | 'toggleLock' | 'toggleSolved') => {
    // 0ms Anlık (Optimistic) buton güncellemesi
    if (action === 'toggleSolved') setSolved((prev) => !prev);
    if (action === 'togglePin') setPinned((prev) => !prev);
    if (action === 'toggleLock') setLocked((prev) => !prev);

    try {
      const res = await fetch(`/api/threads/${slug}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) {
        if (action === 'toggleSolved') setSolved((prev) => !prev);
        if (action === 'togglePin') setPinned((prev) => !prev);
        if (action === 'toggleLock') setLocked((prev) => !prev);
      } else if (action === 'toggleLock') {
        router.refresh();
      }
    } catch {
      if (action === 'toggleSolved') setSolved((prev) => !prev);
      if (action === 'togglePin') setPinned((prev) => !prev);
      if (action === 'toggleLock') setLocked((prev) => !prev);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editTitle.trim().length < 5) {
      setEditError('Konu başlığı en az 5 karakter olmalıdır.');
      return;
    }
    if (!editContent.trim()) {
      setEditError('Konu içeriği boş olamaz.');
      return;
    }

    setLoading(true);
    setEditError('');
    try {
      const res = await fetch(`/api/threads/${slug}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'edit',
          title: editTitle,
          content: editContent,
          tags: editTags,
          categoryId: editCategoryId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEditError(data.error || 'Güncelleme başarısız.');
      } else {
        setEditOpen(false);
        router.refresh();
      }
    } catch {
      setEditError('Bağlantı hatası oluştu.');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm('Bu konuyu kalıcı olarak silmek istediğinize emin misiniz?')) return;
    setLoading(true);
    const res = await fetch(`/api/threads/${slug}`, { method: 'DELETE' });
    if (res.ok) {
      window.location.href = '/';
    } else {
      setLoading(false);
    }
  };

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 font-mono">
        <button
          type="button"
          onClick={toggleBookmark}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
            bookmarked
              ? 'bg-[#F59E0B]/15 border-[#F59E0B]/45 text-[#F59E0B]'
              : 'bg-[#0D0F12] border-[#232730] text-[#8B949E] hover:text-[#E6EDF3] hover:border-[#343B48]'
          }`}
        >
          <Bookmark className={`w-3.5 h-3.5 ${bookmarked ? 'fill-current' : ''}`} />
          {bookmarked ? 'Kaydedildi' : 'Kaydet'}
        </button>

        <button
          type="button"
          onClick={toggleSubscription}
          title={
            subscribed
              ? 'Yeni yanıt ve çözüm bildirimlerini kapat'
              : 'Bu konuya yeni yanıt veya çözüm geldiğinde bildirim al'
          }
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
            subscribed
              ? 'bg-[#10B981]/15 border-[#10B981]/45 text-[#10B981]'
              : 'bg-[#0D0F12] border-[#232730] text-[#8B949E] hover:text-[#10B981] hover:border-[#10B981]/40'
          }`}
        >
          {subscribed ? (
            <BellRing className="w-3.5 h-3.5" />
          ) : (
            <Bell className="w-3.5 h-3.5" />
          )}
          {subscribed ? 'Takiptesin' : 'Takip Et'}
          {subscriberCount > 0 && (
            <span className="text-[10px] opacity-80 tabular-nums">
              ({subscriberCount})
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={handleShare}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#0D0F12] border border-[#232730] text-[#8B949E] hover:text-[#E6EDF3] hover:border-[#343B48] transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#10B981]" />
              <span className="text-[#10B981]">Kopyalandı</span>
            </>
          ) : (
            <>
              <Share2 className="w-3.5 h-3.5" />
              Paylaş
            </>
          )}
        </button>

        {!canSolveOrDelete && (
          <ReportModalButton
            targetType="THREAD"
            targetId={threadId}
            isLoggedIn={isLoggedIn}
          />
        )}

        {canSolveOrDelete && (
          <>
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setEditTitle(initialTitle);
                setEditContent(initialContent);
                setEditTags(initialTags);
                setEditCategoryId(initialCategoryId);
                setEditError('');
                setEditOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#0D0F12] border border-[#232730] text-[#8B949E] hover:text-[#10B981] hover:border-[#10B981]/50 transition-colors cursor-pointer"
            >
              <Edit2 className="w-3.5 h-3.5" />
              Düzenle / Taşı
            </button>

            <button
              type="button"
              onClick={() => handleAction('toggleSolved')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                solved
                  ? 'bg-[#10B981]/15 border-[#10B981]/45 text-[#10B981]'
                  : 'bg-[#0D0F12] border-[#232730] text-[#8B949E] hover:text-[#10B981] hover:border-[#10B981]/40'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {solved ? 'Çözüldü Kaldır' : 'Çözüldü İşaretle'}
            </button>
          </>
        )}

        {canModerate && (
          <>
            <button
              type="button"
              onClick={() => handleAction('togglePin')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                pinned
                  ? 'bg-[#F59E0B]/15 border-[#F59E0B]/45 text-[#F59E0B]'
                  : 'bg-[#0D0F12] border-[#232730] text-[#8B949E] hover:text-[#F59E0B] hover:border-[#F59E0B]/40'
              }`}
            >
              <Pin className="w-3.5 h-3.5" />
              {pinned ? 'Sabitlemeyi Kaldır' : 'Sabitle'}
            </button>

            <button
              type="button"
              onClick={() => handleAction('toggleLock')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                locked
                  ? 'bg-rose-500/15 border-rose-500/45 text-rose-400'
                  : 'bg-[#0D0F12] border-[#232730] text-[#8B949E] hover:text-rose-400 hover:border-rose-500/40'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              {locked ? 'Kilidi Aç' : 'Kilitle'}
            </button>
          </>
        )}

        {canSolveOrDelete && (
          <button
            type="button"
            disabled={loading}
            onClick={handleDelete}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#0D0F12] border border-rose-500/30 text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Sil
          </button>
        )}
      </div>

      {/* Konu Düzenleme Modalı */}
      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-md border border-[#232730] bg-[#15181E] p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base sm:text-lg font-bold text-[#E6EDF3]">
                Konuyu Düzenle
              </h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="p-1.5 rounded-md text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#0D0F12]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <div className="mb-4 p-3 rounded-md bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400">
                {editError}
              </div>
            )}

            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1.5">
                  Konu Başlığı
                </label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-md text-sm bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] focus:outline-none focus:border-[#10B981]"
                />
              </div>

              {categories.length > 0 && (
                <div>
                  <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1.5">
                    Kategori (Konuyu Başka Kategoriye Taşı)
                  </label>
                  <select
                    value={editCategoryId}
                    onChange={(e) => setEditCategoryId(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-md text-sm bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] focus:outline-none focus:border-[#10B981]"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1.5">
                  Etiketler (Virgülle ayırın, en fazla 5 adet)
                </label>
                <input
                  type="text"
                  value={editTags}
                  onChange={(e) => setEditTags(e.target.value)}
                  placeholder="nextjs, react, mimari"
                  className="w-full px-3.5 py-2 rounded-md text-sm font-mono bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
                />
              </div>

              <div>
                <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1.5">
                  İçerik (Markdown)
                </label>
                <MarkdownEditor
                  value={editContent}
                  onChange={setEditContent}
                  rows={8}
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="px-3.5 py-2 rounded-md text-xs font-mono font-semibold bg-[#0D0F12] border border-[#232730] text-[#8B949E] hover:text-[#E6EDF3]"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 rounded-md text-xs font-mono font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] disabled:opacity-50 cursor-pointer"
                >
                  {loading ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
