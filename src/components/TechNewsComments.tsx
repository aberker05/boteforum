'use client';

import React, { useState, useEffect, memo } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import {
  MessageSquare,
  Reply,
  Trash2,
  Send,
  CornerDownRight,
  Edit2,
  Award,
  AlertTriangle,
  Link2,
  Check,
} from 'lucide-react';
import { TechNewsCommentItem } from '@/lib/techNews';
import { getUserLevelInfo } from '@/lib/badges';
import { MarkdownEditor } from './MarkdownEditor';
import { MarkdownRenderer } from './MarkdownRenderer';
import { ReportModalButton } from './ReportModalButton';
import { UserAvatar } from './UserAvatar';
import { formatRelativeTime } from '@/lib/utils';
import { checkContentModeration } from '@/lib/moderation';

interface TechNewsCommentsProps {
  newsId: string;
  comments: TechNewsCommentItem[];
  currentUser: {
    id: string;
    username: string;
    role: string;
  } | null;
}

const NewNewsCommentForm = memo(function NewNewsCommentForm({
  newsId,
  onCommentAdded,
}: {
  newsId: string;
  onCommentAdded: (comment: TechNewsCommentItem) => void;
}) {
  const [newComment, setNewComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;

    const modCheck = checkContentModeration(newComment);
    if (!modCheck.isClean) {
      setError(
        modCheck.reason || 'Yorumunuz topluluk kurallarına aykırı ifadeler içeriyor.'
      );
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/news/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          newsId,
          content: newComment,
          parentId: null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Yorum gönderilemedi.');
      } else {
        setNewComment('');
        if (data.comment) {
          onCommentAdded(data.comment);
        }
      }
    } catch {
      setError('Bağlantı hatası oluştu.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      id="yeni-yorum-formu"
      onSubmit={handleSubmit}
      className="rounded-md border border-[#232730] bg-[#15181E] p-4 sm:p-5 space-y-3"
    >
      <label className="block text-sm font-bold text-[#E6EDF3]">
        Bu Teknolojik Gelişme Hakkında Görüşünüzü Paylaşın
      </label>

      <div className="flex items-start gap-2.5 p-3 rounded-md bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-xs text-[#F59E0B]">
        <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
        <span>
          <strong>Topluluk Kuralları Uyarısı:</strong> Yorumlarda küfür, hakaret, aşağılayıcı ifadeler, nefret söylemi veya zararlı içerik paylaşılması kesinlikle yasaktır. Kurallara aykırı içerikler otomatik filtre tarafından engellenir.
        </span>
      </div>

      {error && (
        <div className="p-3 rounded-md bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400">
          {error}
        </div>
      )}
      <MarkdownEditor
        value={newComment}
        onChange={setNewComment}
        rows={4}
        placeholder="Bu gelişmenin sektöre etkileri, teknik detayları veya geleceği hakkındaki düşüncelerinizi yazın..."
      />
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={submitting || !newComment.trim()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs sm:text-sm font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] disabled:opacity-50 transition-colors cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          {submitting ? 'Gönderiliyor...' : 'Yorumu Gönder'}
        </button>
      </div>
    </form>
  );
});

export function TechNewsComments({
  newsId,
  comments: initialComments,
  currentUser,
}: TechNewsCommentsProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [commentList, setCommentList] = useState<TechNewsCommentItem[]>(initialComments);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyContent, setReplyContent] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  useEffect(() => {
    setCommentList(initialComments);
  }, [initialComments]);

  useEffect(() => {
    const syncHash = () => {
      if (typeof window === 'undefined') return;
      const h = window.location.hash || '';
      if (h.startsWith('#yorum-')) {
        setHighlightedId(h.slice('#yorum-'.length));
      }
    };
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  const handleCopyCommentLink = async (commentId: string) => {
    if (typeof window === 'undefined') return;
    const hash = `#yorum-${commentId}`;
    const fullUrl = `${window.location.origin}${window.location.pathname}${hash}`;
    window.history.replaceState(null, '', hash);
    setHighlightedId(commentId);
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(commentId);
      setTimeout(() => {
        setCopiedId((curr) => (curr === commentId ? null : curr));
      }, 2000);
    } catch {
      // ignore
    }
  };

  const rootComments = commentList.filter((c) => !c.parentId);
  const getReplies = (parentId: string) =>
    commentList.filter((c) => c.parentId === parentId);

  const handleCommentAdded = (comment: TechNewsCommentItem) => {
    setCommentList((prev) => [...prev, comment]);
  };

  const handleReplySubmit = async (e: React.FormEvent, parentId: string) => {
    e.preventDefault();
    if (!replyContent.trim()) return;

    const modCheck = checkContentModeration(replyContent);
    if (!modCheck.isClean) {
      setError(
        modCheck.reason || 'Yorumunuz topluluk kurallarına aykırı ifadeler içeriyor.'
      );
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/news/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          newsId,
          content: replyContent,
          parentId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Yorum gönderilemedi.');
      } else {
        setReplyContent('');
        setReplyingTo(null);
        if (data.comment) {
          setCommentList((prev) => [...prev, data.comment]);
        } else {
          router.refresh();
        }
      }
    } catch {
      setError('Bağlantı hatası oluştu.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent, commentId: string) => {
    e.preventDefault();
    if (!editContent.trim()) return;
    const updatedText = editContent.trim();
    setSubmitting(true);
    const res = await fetch('/api/news/comments', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ commentId, content: updatedText }),
    });
    setSubmitting(false);
    if (res.ok) {
      setCommentList((prev) =>
        prev.map((c) => (c.id === commentId ? { ...c, content: updatedText } : c))
      );
      setEditingId(null);
      setEditContent('');
    }
  };

  const handleDelete = async (commentId: string) => {
    if (!confirm('Bu yorumu silmek istediğinize emin misiniz?')) return;
    const res = await fetch(`/api/news/comments?id=${commentId}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setCommentList((prev) =>
        prev.filter((c) => c.id !== commentId && c.parentId !== commentId)
      );
    }
  };

  const nextQuery = pathname ? `?sonraki=${encodeURIComponent(pathname)}` : '';

  const renderComment = (comment: TechNewsCommentItem, isReply = false) => {
    const canModify =
      !!currentUser &&
      (currentUser.id === comment.author.id ||
        currentUser.role === 'ADMIN' ||
        currentUser.role === 'MODERATOR');

    const replies = getReplies(comment.id);
    const authorLevel = getUserLevelInfo(comment.author.reputation);

    return (
      <div
        key={comment.id}
        id={`yorum-${comment.id}`}
        className={
          isReply
            ? 'mt-3 ml-2.5 sm:ml-9 border-l-2 border-[#232730] pl-2.5 sm:pl-4 scroll-mt-24'
            : 'scroll-mt-24'
        }
      >
        <div
          className={`rounded-md border p-3.5 sm:p-4 transition-all ${
            highlightedId === comment.id
              ? 'bg-[#10B981]/8 border-[#10B981] ring-1 ring-[#10B981]/45'
              : 'bg-[#15181E] border-[#232730]'
          }`}
        >
          {/* Yazar Başlığı */}
          <div className="flex items-start sm:items-center justify-between gap-2 mb-3 pb-2.5 border-b border-[#232730]">
            <div className="flex items-center gap-2.5 flex-wrap">
              {isReply && (
                <CornerDownRight className="w-4 h-4 text-[#8B949E] shrink-0" />
              )}
              <Link
                href={`/kullanici/${comment.author.username}`}
                className="flex items-center gap-2.5 group"
              >
                <UserAvatar
                  name={comment.author.displayName}
                  avatar={comment.author.avatarColor}
                  className="w-8 h-8 rounded-md text-xs border border-[#232730]"
                />
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-sm font-bold text-[#E6EDF3] group-hover:text-[#10B981] transition-colors">
                      {comment.author.displayName}
                    </span>
                    <span className="text-xs font-mono text-[#8B949E]">
                      @{comment.author.username}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-0.5 font-mono">
                    <span
                      className="text-[10px] font-semibold"
                      style={{ color: authorLevel.color }}
                    >
                      Lv.{authorLevel.level} {authorLevel.title}
                    </span>
                    <span className="text-[#232730]">•</span>
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#F59E0B]">
                      <Award className="w-2.5 h-2.5" />
                      {comment.author.reputation}p
                    </span>
                  </div>
                </div>
              </Link>

              {comment.author.role === 'ADMIN' && (
                <span className="px-1.5 py-0.5 font-mono text-[10px] font-semibold rounded-sm bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30">
                  ADMIN
                </span>
              )}
              {comment.author.role === 'MODERATOR' && (
                <span className="px-1.5 py-0.5 font-mono text-[10px] font-semibold rounded-sm bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
                  MOD
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0 text-xs font-mono text-[#8B949E]">
              <span>{formatRelativeTime(comment.createdAt)}</span>
              <button
                type="button"
                onClick={() => handleCopyCommentLink(comment.id)}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border text-[11px] font-semibold transition-colors cursor-pointer ${
                  copiedId === comment.id
                    ? 'bg-[#10B981]/15 border-[#10B981]/50 text-[#10B981]'
                    : 'bg-[#0D0F12] border-[#232730] text-[#8B949E] hover:text-[#10B981]'
                }`}
                title="Yorum Bağlantısını Kopyala"
              >
                {copiedId === comment.id ? (
                  <>
                    <Check className="w-3 h-3" />
                    <span>Kopyalandı</span>
                  </>
                ) : (
                  <Link2 className="w-3 h-3" />
                )}
              </button>
            </div>
          </div>

          {/* Yorum İçeriği veya Düzenleme Formu */}
          {editingId === comment.id ? (
            <form
              onSubmit={(e) => handleSaveEdit(e, comment.id)}
              className="mt-2 space-y-2.5"
            >
              <MarkdownEditor
                value={editContent}
                onChange={setEditContent}
                rows={4}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="px-3 py-1.5 rounded-md text-xs font-mono font-semibold bg-[#0D0F12] border border-[#232730] text-[#8B949E] hover:text-[#E6EDF3] transition-colors cursor-pointer"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={submitting || !editContent.trim()}
                  className="px-3.5 py-1.5 rounded-md text-xs font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {submitting ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}
                </button>
              </div>
            </form>
          ) : (
            <div className="text-sm sm:text-[15px] leading-relaxed">
              <MarkdownRenderer content={comment.content} />
            </div>
          )}

          {/* Alt Aksiyonlar */}
          <div className="mt-3 pt-2.5 border-t border-[#232730] flex items-center justify-between gap-2">
            <div>
              {!isReply && currentUser && (
                <button
                  type="button"
                  onClick={() =>
                    setReplyingTo(replyingTo === comment.id ? null : comment.id)
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-[#0D0F12] border border-[#232730] text-[#8B949E] hover:text-[#E6EDF3] hover:border-[#10B981]/40 transition-colors cursor-pointer"
                >
                  <Reply className="w-3.5 h-3.5" />
                  Yanıtla
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {currentUser?.id !== comment.author.id && (
                <ReportModalButton
                  targetType="NEWS_COMMENT"
                  targetId={comment.id}
                  isLoggedIn={!!currentUser}
                  compact
                />
              )}

              {canModify && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(comment.id);
                      setEditContent(comment.content);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-[#0D0F12] border border-[#232730] text-[#8B949E] hover:text-[#10B981] hover:border-[#10B981]/40 transition-colors cursor-pointer"
                    title="Yorumu Düzenle"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Düzenle</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(comment.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-[#0D0F12] border border-[#232730] text-[#8B949E] hover:text-rose-400 hover:border-rose-500/40 transition-colors cursor-pointer"
                    title="Yorumu Sil"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Sil</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Yanıt Yazma Formu */}
          {replyingTo === comment.id && (
            <form
              onSubmit={(e) => handleReplySubmit(e, comment.id)}
              className="mt-3 pt-3 border-t border-[#232730]"
            >
              {error && (
                <div className="mb-2 p-2.5 rounded-md bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400">
                  {error}
                </div>
              )}
              <MarkdownEditor
                rows={3}
                value={replyContent}
                onChange={setReplyContent}
                placeholder={`@${comment.author.username} kullanıcısına yanıtınız... (@ ile etiketleyebilirsiniz)`}
              />
              <div className="mt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReplyingTo(null)}
                  className="px-3 py-1.5 rounded-md text-xs font-mono font-semibold bg-[#0D0F12] border border-[#232730] text-[#8B949E] hover:text-[#E6EDF3] transition-colors cursor-pointer"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={submitting || !replyContent.trim()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Send className="w-3 h-3" />
                  Yanıtı Gönder
                </button>
              </div>
            </form>
          )}
        </div>

        {replies.length > 0 && (
          <div className="space-y-3">
            {replies.map((r) => renderComment(r, true))}
          </div>
        )}
      </div>
    );
  };

  return (
    <section id="tartisma" className="space-y-5">
      <div className="flex items-center justify-between px-4 py-3 rounded-md border border-[#232730] bg-[#15181E]">
        <h2 className="text-base font-bold text-[#E6EDF3] flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-[#10B981]" />
          Topluluk Tartışması &amp; Yorumlar ({commentList.length})
        </h2>
      </div>

      {/* Yorum Yazma Kutusu */}
      {currentUser ? (
        <NewNewsCommentForm newsId={newsId} onCommentAdded={handleCommentAdded} />
      ) : (
        <div className="rounded-md border border-[#232730] bg-[#15181E] p-6 text-center space-y-3">
          <p className="text-xs sm:text-sm text-[#8B949E]">
            Bu teknolojik gelişme hakkındaki tartışmaya katılmak için giriş yapmalısınız.
          </p>
          <div className="flex justify-center gap-2.5">
            <Link
              href={`/giris${nextQuery}`}
              className="px-4 py-2 rounded-md text-xs sm:text-sm font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] transition-colors"
            >
              Giriş Yap
            </Link>
            <Link
              href={`/kayit${nextQuery}`}
              className="px-4 py-2 rounded-md text-xs sm:text-sm font-semibold border border-[#232730] bg-[#0D0F12] text-[#E6EDF3] hover:border-[#10B981]/50 transition-colors"
            >
              Kayıt Ol
            </Link>
          </div>
        </div>
      )}

      {/* Yorum Listesi */}
      {rootComments.length === 0 ? (
        <div className="rounded-md border border-[#232730] bg-[#15181E] p-8 text-center text-xs sm:text-sm text-[#8B949E]">
          Bu gelişme hakkında henüz yorum yapılmamış. İlk değerlendirmeyi siz yazın!
        </div>
      ) : (
        <div className="space-y-3.5">
          {rootComments.map((comment) => renderComment(comment, false))}
        </div>
      )}
    </section>
  );
}
