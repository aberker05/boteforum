'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
  MessageSquare,
  Reply,
  CheckCircle2,
  Trash2,
  Send,
  Lock,
  CornerDownRight,
  Edit2,
  AlertTriangle,
  Quote,
  Award,
  ArrowUpDown,
  Link2,
  Check,
  Loader2,
  ChevronDown,
} from 'lucide-react';
import { VoteButtons } from './VoteButtons';
import { MarkdownRenderer } from './MarkdownRenderer';
import { MarkdownEditor } from './MarkdownEditor';
import { ReportModalButton } from './ReportModalButton';
import { UserAvatar } from './UserAvatar';
import { formatRelativeTime } from '@/lib/utils';
import { checkContentModeration } from '@/lib/moderation';
import { getUserLevelInfo } from '@/lib/badges';

export interface CommentItem {
  id: string;
  content: string;
  isAccepted: boolean;
  createdAt: string | Date;
  updatedAt?: string | Date;
  parentId: string | null;
  score: number;
  userVote: number;
  author: {
    id: string;
    username: string;
    displayName: string;
    avatarColor: string;
    role: string;
    reputation: number;
  };
}

interface CommentSectionProps {
  threadId: string;
  threadAuthorId: string;
  isLocked: boolean;
  comments: CommentItem[];
  totalCommentsCount?: number;
  totalRootCommentsCount?: number;
  initialHasMore?: boolean;
  currentUser: {
    id: string;
    username: string;
    role: string;
  } | null;
}

// Ana yorum yazma kutusu izole edilerek her harf yazımında mevcut yorumların yeniden render edilmesi önlenir
const NewCommentForm = React.memo(function NewCommentForm({
  threadId,
  quotePayload,
  onCommentCreated,
}: {
  threadId: string;
  quotePayload: { text: string; seq: number } | null;
  onCommentCreated: (created: CommentItem) => void;
}) {
  const draftKey = `novaforum_draft_comment_${threadId}`;
  const [newComment, setNewComment] = useState('');
  const [draftHydrated, setDraftHydrated] = useState(false);
  const [draftSaved, setDraftSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Bu konu için kaydedilmiş yorum taslağı varsa geri yükle
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(draftKey);
      if (saved && saved.trim()) {
        setNewComment(saved);
        setDraftSaved(true);
      }
    } catch {
      // yoksay
    } finally {
      setDraftHydrated(true);
    }
  }, [draftKey]);

  // Yorum yazıldıkça taslağı otomatik kaydet
  useEffect(() => {
    if (!draftHydrated) return;
    const timer = setTimeout(() => {
      try {
        if (newComment.trim()) {
          window.localStorage.setItem(draftKey, newComment);
          setDraftSaved(true);
        } else {
          window.localStorage.removeItem(draftKey);
          setDraftSaved(false);
        }
      } catch {
        // yoksay
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [newComment, draftKey, draftHydrated]);

  useEffect(() => {
    if (quotePayload && quotePayload.seq > 0) {
      setNewComment((prev) =>
        prev.trim() ? `${prev.trim()}\n\n${quotePayload.text}` : quotePayload.text
      );
    }
  }, [quotePayload]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = newComment.trim();
    if (!text) return;

    const modCheck = checkContentModeration(text);
    if (!modCheck.isClean) {
      setError(
        modCheck.reason ||
          'Yorumunuz topluluk kurallarına aykırı ifadeler içeriyor.'
      );
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          threadId,
          content: text,
          parentId: null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Yorum gönderilemedi.');
      } else if (data.comment) {
        setNewComment('');
        setDraftSaved(false);
        try {
          window.localStorage.removeItem(draftKey);
        } catch {
          // yoksay
        }
        onCommentCreated(data.comment);
      }
    } catch {
      setError('Bir bağlantı hatası oluştu.');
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <label className="block text-sm font-bold text-[#E6EDF3]">
          Tartışmaya Yanıt Yazın
        </label>
        <div className="flex items-center gap-3 font-mono">
          {draftSaved && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#10B981]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Taslak kaydedildi
              <button
                type="button"
                onClick={() => {
                  setNewComment('');
                  setDraftSaved(false);
                  try {
                    window.localStorage.removeItem(draftKey);
                  } catch {
                    // yoksay
                  }
                }}
                className="text-rose-400 hover:underline ml-1"
              >
                (Temizle)
              </button>
            </span>
          )}
          <span className="text-[11px] text-[#8B949E]">
            Markdown, kod bloğu ve görsel desteklenir
          </span>
        </div>
      </div>

      <div className="flex items-start gap-2.5 p-3 rounded-md bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-xs text-[#F59E0B]">
        <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
        <span>
          <strong>Topluluk Kuralları Uyarısı:</strong> Yorumlarda küfür, hakaret,
          aşağılayıcı ifadeler, nefret söylemi veya zararlı içerik paylaşılması
          kesinlikle yasaktır. Kurallara aykırı içerikler otomatik filtre
          tarafından engellenir.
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
        rows={5}
        placeholder="Yorumunuzu, teknik analizinizi veya çözüm önerinizi buraya yazın..."
      />
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={submitting || !newComment.trim()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs sm:text-sm font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] disabled:opacity-50 transition-colors cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          {submitting ? 'Gönderiliyor...' : 'Yanıtı Gönder'}
        </button>
      </div>
    </form>
  );
});

export function CommentSection({
  threadId,
  threadAuthorId,
  isLocked,
  comments: initialComments,
  totalCommentsCount,
  totalRootCommentsCount,
  initialHasMore = false,
  currentUser,
}: CommentSectionProps) {
  const [commentList, setCommentList] = useState<CommentItem[]>(initialComments);
  const [totalCount, setTotalCount] = useState<number>(
    totalCommentsCount ?? initialComments.length
  );
  const [totalRootCount, setTotalRootCount] = useState<number>(
    totalRootCommentsCount ?? initialComments.filter((c) => !c.parentId).length
  );
  const [hasMore, setHasMore] = useState<boolean>(initialHasMore);
  const [loadedRootOffset, setLoadedRootOffset] = useState<number>(
    initialComments.filter((c) => !c.parentId).length
  );
  const [loadingMore, setLoadingMore] = useState(false);
  const [commentSort, setCommentSort] = useState<'best' | 'oldest' | 'newest'>('best');
  const [quotePayload, setQuotePayload] = useState<{ text: string; seq: number } | null>(null);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyContent, setReplyContent] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState('');
  const [copiedCommentId, setCopiedCommentId] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const fetchedTargetsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setCommentList(initialComments);
    setTotalCount(totalCommentsCount ?? initialComments.length);
    const initialRoots = initialComments.filter((c) => !c.parentId).length;
    setTotalRootCount(totalRootCommentsCount ?? initialRoots);
    setLoadedRootOffset(initialRoots);
    setHasMore(initialHasMore);
  }, [initialComments, totalCommentsCount, totalRootCommentsCount, initialHasMore]);

  const mergeUniqueComments = (
    prev: CommentItem[],
    incoming: CommentItem[]
  ): CommentItem[] => {
    const map = new Map<string, CommentItem>();
    for (const item of prev) map.set(item.id, item);
    for (const item of incoming) map.set(item.id, item);
    return Array.from(map.values());
  };

  useEffect(() => {
    const syncHashHighlight = async () => {
      if (typeof window === 'undefined') return;
      const hash = window.location.hash || '';
      if (!hash.startsWith('#yorum-')) return;
      const targetId = hash.slice('#yorum-'.length);
      if (!targetId) return;
      setHighlightedId(targetId);

      if (
        commentList.some((c) => c.id === targetId) ||
        fetchedTargetsRef.current.has(targetId)
      ) {
        return;
      }
      fetchedTargetsRef.current.add(targetId);

      // Derin bağlantıyla hedef alınan yorum sonraki sayfalardaysa sunucudan anında getir
      try {
        const res = await fetch(
          `/api/comments?threadId=${encodeURIComponent(threadId)}&targetCommentId=${encodeURIComponent(targetId)}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.comments) && data.comments.length > 0) {
          setCommentList((prev) => mergeUniqueComments(prev, data.comments));
          setTimeout(() => {
            document
              .getElementById(`yorum-${targetId}`)
              ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 80);
        }
      } catch {
        // yoksay
      }
    };
    void syncHashHighlight();
    const onHashChange = () => {
      void syncHashHighlight();
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [threadId, commentList]);

  const handleSortChange = async (nextSort: 'best' | 'oldest' | 'newest') => {
    setCommentSort(nextSort);
    if (!hasMore && totalRootCount <= loadedRootOffset) {
      return;
    }
    setLoadingMore(true);
    try {
      const res = await fetch(
        `/api/comments?threadId=${encodeURIComponent(threadId)}&skip=0&take=30&sort=${nextSort}`
      );
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.comments)) {
          const fetchedRoots = data.comments.filter(
            (c: CommentItem) => !c.parentId
          ).length;
          setCommentList(data.comments);
          setLoadedRootOffset(fetchedRoots);
          if (typeof data.totalRootComments === 'number') {
            setTotalRootCount(data.totalRootComments);
          }
          if (typeof data.totalComments === 'number') {
            setTotalCount(data.totalComments);
          }
          setHasMore(Boolean(data.hasMore));
        }
      }
    } catch {
      // sıralama ağ hatasında mevcut yüklü yorumlar istemcide sıralanmaya devam eder
    } finally {
      setLoadingMore(false);
    }
  };

  const handleLoadMoreComments = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const res = await fetch(
        `/api/comments?threadId=${encodeURIComponent(threadId)}&skip=${loadedRootOffset}&take=30&sort=${commentSort}`
      );
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.comments)) {
          const fetchedRoots = data.comments.filter(
            (c: CommentItem) => !c.parentId
          ).length;
          setCommentList((prev) => mergeUniqueComments(prev, data.comments));
          setLoadedRootOffset((prev) => prev + fetchedRoots);
          if (typeof data.totalRootComments === 'number') {
            setTotalRootCount(data.totalRootComments);
          }
          if (typeof data.totalComments === 'number') {
            setTotalCount(data.totalComments);
          }
          setHasMore(Boolean(data.hasMore));
        }
      }
    } catch {
      setActionError('Daha fazla yanıt yüklenirken bir bağlantı hatası oluştu.');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleCopyCommentLink = async (commentId: string) => {
    if (typeof window === 'undefined') return;
    const hash = `#yorum-${commentId}`;
    const fullUrl = `${window.location.origin}${window.location.pathname}${hash}`;
    window.history.replaceState(null, '', hash);
    setHighlightedId(commentId);
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedCommentId(commentId);
      setTimeout(() => {
        setCopiedCommentId((curr) => (curr === commentId ? null : curr));
      }, 2000);
    } catch {
      // Clipboard izin hatası olursa sessizce geç
    }
  };

  const rootComments = useMemo(() => {
    const roots = commentList.filter((c) => !c.parentId);
    return [...roots].sort((a, b) => {
      if (commentSort === 'best') {
        if (a.isAccepted !== b.isAccepted) return a.isAccepted ? -1 : 1;
        if (b.score !== a.score) return b.score - a.score;
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      if (commentSort === 'newest') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });
  }, [commentList, commentSort]);

  const getReplies = (parentId: string) =>
    commentList.filter((c) => c.parentId === parentId);

  const handleCommentCreated = (created: CommentItem) => {
    setCommentList((prev) => mergeUniqueComments(prev, [created]));
    setTotalCount((prev) => prev + 1);
    if (!created.parentId) {
      setTotalRootCount((prev) => prev + 1);
      setLoadedRootOffset((prev) => prev + 1);
    }
  };

  const handleQuoteComment = (comment: CommentItem) => {
    const cleanLine = comment.content
      .split('\n')
      .map((l) => `> ${l}`)
      .join('\n');
    const formattedQuote = `> **@${comment.author.username}** yazdı:\n${cleanLine}\n\n`;
    setQuotePayload((prev) => ({
      text: formattedQuote,
      seq: (prev?.seq || 0) + 1,
    }));
    const formEl = document.getElementById('yeni-yorum-formu');
    if (formEl) {
      formEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleSubmitReply = async (e: React.FormEvent, parentId: string) => {
    e.preventDefault();
    const text = replyContent.trim();
    if (!text) return;

    const modCheck = checkContentModeration(text);
    if (!modCheck.isClean) {
      setActionError(
        modCheck.reason ||
          'Yanıtınız topluluk kurallarına aykırı ifadeler içeriyor.'
      );
      return;
    }

    setSubmitting(true);
    setActionError('');

    try {
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          threadId,
          content: text,
          parentId,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'Yanıt gönderilemedi.');
      } else if (data.comment) {
        setReplyContent('');
        setReplyingTo(null);
        setCommentList((prev) => mergeUniqueComments(prev, [data.comment]));
        setTotalCount((prev) => prev + 1);
      }
    } catch {
      setActionError('Bir bağlantı hatası oluştu.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleAccept = async (commentId: string) => {
    // Anlık (Optimistic) UI güncellemesi
    setCommentList((prev) =>
      prev.map((c) => {
        if (c.id === commentId) {
          return { ...c, isAccepted: !c.isAccepted };
        }
        return { ...c, isAccepted: false };
      })
    );

    await fetch('/api/comments', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ commentId, action: 'toggleAccept' }),
    });
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!confirm('Bu yorumu silmek istediğinize emin misiniz?')) return;
    const removedCount = commentList.filter(
      (c) => c.id === commentId || c.parentId === commentId
    ).length;
    const isRootDeleted = commentList.some(
      (c) => c.id === commentId && !c.parentId
    );
    // Anında listeden kaldır
    setCommentList((prev) =>
      prev.filter((c) => c.id !== commentId && c.parentId !== commentId)
    );
    setTotalCount((prev) => Math.max(0, prev - Math.max(1, removedCount)));
    if (isRootDeleted) {
      setTotalRootCount((prev) => Math.max(0, prev - 1));
      setLoadedRootOffset((prev) => Math.max(0, prev - 1));
    }
    await fetch(`/api/comments?id=${commentId}`, { method: 'DELETE' });
  };

  const handleSaveEdit = async (e: React.FormEvent, commentId: string) => {
    e.preventDefault();
    const trimmed = editContent.trim();
    if (!trimmed) return;

    if (currentUser?.role !== 'ADMIN') {
      const modCheck = checkContentModeration(trimmed);
      if (!modCheck.isClean) {
        setActionError(modCheck.reason || 'Uygunsuz içerik tespit edildi.');
        return;
      }
    }

    setSubmitting(true);
    setActionError('');
    try {
      const res = await fetch('/api/comments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          commentId,
          action: 'edit',
          content: trimmed,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const nextUpdatedAt = data.comment?.updatedAt || new Date().toISOString();
        setCommentList((prev) =>
          prev.map((c) =>
            c.id === commentId
              ? { ...c, content: trimmed, updatedAt: nextUpdatedAt }
              : c
          )
        );
        setEditingId(null);
        setEditContent('');
      } else {
        setActionError(data.error || 'Yorum güncellenemedi.');
      }
    } catch {
      setActionError('Bağlantı hatası oluştu.');
    } finally {
      setSubmitting(false);
    }
  };

  const canMarkSolution =
    currentUser &&
    (currentUser.id === threadAuthorId ||
      currentUser.role === 'ADMIN' ||
      currentUser.role === 'MODERATOR');

  const renderCommentCard = (
    comment: CommentItem,
    isReply = false,
    postIndex = 2
  ) => {
    const canDelete =
      currentUser &&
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
              : comment.isAccepted
              ? 'bg-[#10B981]/5 border-[#10B981]/50'
              : 'bg-[#15181E] border-[#232730]'
          }`}
        >
          {comment.isAccepted && (
            <div className="mb-3 flex items-center justify-between gap-2 pb-2.5 border-b border-[#10B981]/25 font-mono">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm text-xs font-semibold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/40">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
                ACCEPTED SOLUTION
              </div>
              <span className="text-[11px] font-medium text-[#10B981]">
                Konu sahibi tarafından onaylandı
              </span>
            </div>
          )}

          {/* Yazar Başlığı & Forum Post Meta */}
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

              {comment.author.id === threadAuthorId && (
                <span className="px-1.5 py-0.2 font-mono text-[10px] font-semibold rounded-sm bg-[#0D0F12] border border-[#232730] text-[#10B981]">
                  AUTHOR
                </span>
              )}
              {comment.author.role === 'ADMIN' && (
                <span className="px-1.5 py-0.2 font-mono text-[10px] font-semibold rounded-sm bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30">
                  ADMIN
                </span>
              )}
              {comment.author.role === 'MODERATOR' && (
                <span className="px-1.5 py-0.2 font-mono text-[10px] font-semibold rounded-sm bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
                  MOD
                </span>
              )}
              {comment.author.role === 'BANNED' && (
                <span className="px-1.5 py-0.2 font-mono text-[10px] font-semibold rounded-sm bg-rose-500/15 text-rose-400 border border-rose-500/30">
                  BANNED
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0 text-xs font-mono text-[#8B949E]">
              <span>
                {formatRelativeTime(comment.createdAt)}
                {comment.updatedAt &&
                  new Date(comment.updatedAt).getTime() -
                    new Date(comment.createdAt).getTime() >
                    2_000 && (
                    <span
                      title={`Son düzenleme: ${formatRelativeTime(comment.updatedAt)}`}
                      className="ml-1 text-[11px] text-[#8B949E]/80"
                    >
                      (düzenlendi)
                    </span>
                  )}
              </span>
              <button
                type="button"
                onClick={() => handleCopyCommentLink(comment.id)}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border text-[11px] font-mono font-semibold transition-colors cursor-pointer ${
                  copiedCommentId === comment.id
                    ? 'bg-[#10B981]/15 border-[#10B981]/50 text-[#10B981]'
                    : 'bg-[#0D0F12] border-[#232730] text-[#8B949E] hover:text-[#10B981] hover:border-[#10B981]/40'
                }`}
                title="Bu yanıtın doğrudan bağlantısını kopyala"
              >
                {copiedCommentId === comment.id ? (
                  <>
                    <Check className="w-3 h-3" />
                    <span>Kopyalandı</span>
                  </>
                ) : isReply ? (
                  <Link2 className="w-3 h-3" />
                ) : (
                  <span>#{postIndex}</span>
                )}
              </button>
            </div>
          </div>

          {/* Yorum İçeriği */}
          {editingId === comment.id ? (
            <form
              onSubmit={(e) => handleSaveEdit(e, comment.id)}
              className="mt-2 space-y-2.5"
            >
              {actionError && (
                <div className="p-2.5 rounded-md bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400">
                  {actionError}
                </div>
              )}
              <MarkdownEditor
                value={editContent}
                onChange={setEditContent}
                rows={4}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setActionError('');
                  }}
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
          <div className="mt-4 pt-3 border-t border-[#232730] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <VoteButtons
                commentId={comment.id}
                initialScore={comment.score}
                initialUserVote={comment.userVote}
                vertical={false}
                isLoggedIn={!!currentUser}
              />

              {!isReply && currentUser && !isLocked && (
                <button
                  type="button"
                  onClick={() => {
                    setActionError('');
                    setReplyingTo(replyingTo === comment.id ? null : comment.id);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#0D0F12] border border-[#232730] text-[#8B949E] hover:text-[#E6EDF3] hover:border-[#10B981]/40 transition-colors cursor-pointer"
                >
                  <Reply className="w-3.5 h-3.5" />
                  Yanıtla
                </button>
              )}

              {currentUser && !isLocked && (
                <button
                  type="button"
                  onClick={() => handleQuoteComment(comment)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#0D0F12] border border-[#232730] text-[#8B949E] hover:text-[#E6EDF3] hover:border-[#10B981]/40 transition-colors cursor-pointer"
                  title="Bu mesajı alıntılayarak yanıt yaz"
                >
                  <Quote className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Alıntıla</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {currentUser?.id !== comment.author.id && (
                <ReportModalButton
                  targetType="COMMENT"
                  targetId={comment.id}
                  isLoggedIn={!!currentUser}
                  compact
                />
              )}

              {canMarkSolution && !isReply && (
                <button
                  type="button"
                  onClick={() => handleToggleAccept(comment.id)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                    comment.isAccepted
                      ? 'bg-[#10B981]/15 border-[#10B981]/50 text-[#10B981]'
                      : 'bg-[#0D0F12] border-[#232730] text-[#8B949E] hover:text-[#10B981] hover:border-[#10B981]/40'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {comment.isAccepted ? 'Çözüm Seçildi' : 'Çözüm Seç'}
                </button>
              )}

              {canDelete && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setActionError('');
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
                    onClick={() => handleDeleteComment(comment.id)}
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

          {/* Yanıtlama Formu */}
          {replyingTo === comment.id && (
            <form
              onSubmit={(e) => handleSubmitReply(e, comment.id)}
              className="mt-4 pt-3 border-t border-[#232730]"
            >
              {actionError && (
                <div className="mb-2 p-2.5 rounded-md bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400">
                  {actionError}
                </div>
              )}
              <MarkdownEditor
                rows={3}
                value={replyContent}
                onChange={setReplyContent}
                placeholder={`@${comment.author.username} kullanıcısına yanıt yazın... (@ ile etiketleyebilirsiniz)`}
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

        {/* Alt Yanıtlar */}
        {replies.length > 0 && (
          <div className="space-y-3">
            {replies.map((reply) => renderCommentCard(reply, true, postIndex))}
          </div>
        )}
      </div>
    );
  };

  return (
    <section id="yorumlar" className="mt-8 space-y-5">
      {/* Yorum Başlığı & Sıralama Sekmeleri */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#15181E] px-4 py-3 rounded-md border border-[#232730]">
        <h3 className="text-base font-bold text-[#E6EDF3] flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-[#10B981]" />
          Tartışma Yanıtları ({totalCount})
        </h3>

        {rootComments.length > 1 && (
          <div className="flex items-center gap-1 text-xs font-mono">
            <ArrowUpDown className="w-3.5 h-3.5 text-[#8B949E] mr-1 hidden sm:inline" />
            <button
              type="button"
              onClick={() => handleSortChange('best')}
              disabled={loadingMore}
              className={`px-2.5 py-1 rounded-md font-semibold border transition-colors cursor-pointer disabled:opacity-60 ${
                commentSort === 'best'
                  ? 'bg-[#10B981]/15 border-[#10B981]/50 text-[#10B981]'
                  : 'bg-[#0D0F12] border-[#232730] text-[#8B949E] hover:text-[#E6EDF3]'
              }`}
            >
              Önerilen
            </button>
            <button
              type="button"
              onClick={() => handleSortChange('oldest')}
              disabled={loadingMore}
              className={`px-2.5 py-1 rounded-md font-semibold border transition-colors cursor-pointer disabled:opacity-60 ${
                commentSort === 'oldest'
                  ? 'bg-[#10B981]/15 border-[#10B981]/50 text-[#10B981]'
                  : 'bg-[#0D0F12] border-[#232730] text-[#8B949E] hover:text-[#E6EDF3]'
              }`}
            >
              Kronolojik
            </button>
            <button
              type="button"
              onClick={() => handleSortChange('newest')}
              disabled={loadingMore}
              className={`px-2.5 py-1 rounded-md font-semibold border transition-colors cursor-pointer disabled:opacity-60 ${
                commentSort === 'newest'
                  ? 'bg-[#10B981]/15 border-[#10B981]/50 text-[#10B981]'
                  : 'bg-[#0D0F12] border-[#232730] text-[#8B949E] hover:text-[#E6EDF3]'
              }`}
            >
              En Yeni
            </button>
          </div>
        )}
      </div>

      {/* Yorum Listesi */}
      {rootComments.length === 0 ? (
        <div className="rounded-md border border-[#232730] bg-[#15181E] p-8 text-center text-xs sm:text-sm text-[#8B949E]">
          Henüz yanıt yazılmamış. İlk teknik değerlendirmeyi veya çözümü siz paylaşın!
        </div>
      ) : (
        <div className="space-y-3.5">
          {rootComments.map((comment, idx) =>
            renderCommentCard(comment, false, idx + 2)
          )}

          {hasMore && (
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                onClick={handleLoadMoreComments}
                disabled={loadingMore}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md border border-[#232730] bg-[#15181E] hover:border-[#10B981]/60 text-xs font-mono font-semibold text-[#E6EDF3] hover:text-[#10B981] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {loadingMore ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#10B981]" />
                    Yanıtlar yükleniyor...
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5 text-[#10B981]" />
                    Daha Fazla Yanıt Yükle (
                    {Math.max(1, totalRootCount - rootComments.length)} ana yanıt
                    kaldı)
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Yeni Yorum Yazma Alanı */}
      {isLocked && currentUser?.role === 'MEMBER' ? (
        <div className="rounded-md border border-rose-500/35 bg-rose-500/10 p-4 flex items-center gap-3 text-xs sm:text-sm text-rose-400">
          <Lock className="w-4 h-4 shrink-0" />
          Bu konu moderatör tarafından kilitlenmiştir, yeni yanıt yazılamaz.
        </div>
      ) : currentUser ? (
        <NewCommentForm
          threadId={threadId}
          quotePayload={quotePayload}
          onCommentCreated={handleCommentCreated}
        />
      ) : (
        <div className="rounded-md border border-[#232730] bg-[#15181E] p-6 text-center space-y-3">
          <p className="text-xs sm:text-sm text-[#8B949E]">
            Bu tartışmaya yanıt yazmak, alıntı yapmak ve oy kullanmak için giriş yapmalısınız.
          </p>
          <div className="flex justify-center gap-2.5">
            <Link
              href="/giris"
              className="px-4 py-2 rounded-md text-xs sm:text-sm font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] transition-colors"
            >
              Giriş Yap
            </Link>
            <Link
              href="/kayit"
              className="px-4 py-2 rounded-md text-xs sm:text-sm font-semibold border border-[#232730] bg-[#0D0F12] text-[#E6EDF3] hover:border-[#10B981]/50 transition-colors"
            >
              Kayıt Ol
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
