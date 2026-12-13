'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Send,
  Tag,
  Sparkles,
  Layers,
  BarChart3,
  Plus,
  Trash2,
  CheckCircle2,
  RotateCcw,
  Film,
  Search,
  ExternalLink,
  Clock,
} from 'lucide-react';
import { MarkdownEditor } from './MarkdownEditor';
import { CategoryIcon } from './CategoryIcon';
import { TopicVideoPicker } from './VideoEmbed';
import { isSafeVideoUrl } from '@/lib/videoUtils';

const NEW_THREAD_DRAFT_KEY = 'novaforum_draft_new_thread';

const QUICK_CUSTOM_TOPICS = [
  { label: 'Siber Güvenlik & Pentest', icon: 'Shield', color: '#f43f5e' },
  { label: 'Kriptografi & Ağ Güvenliği', icon: 'Lock', color: '#ef4444' },
  { label: 'Yapay Zeka & LLM', icon: 'Sparkles', color: '#10b981' },
  { label: 'Oyun Geliştirme', icon: 'Gamepad2', color: '#a855f7' },
  { label: 'DevOps, Linux & Sunucu', icon: 'Terminal', color: '#06b6d4' },
  { label: 'Veri Bilimi & SQL', icon: 'Database', color: '#3b82f6' },
  { label: 'Donanım & Gömülü Sistem', icon: 'Cpu', color: '#f59e0b' },
  { label: 'Eğitim Teknolojileri', icon: 'BookOpen', color: '#6366f1' },
  { label: 'BÖTE & Akademik', icon: 'GraduationCap', color: '#0ea5e9' },
  { label: 'Mobil Uygulama', icon: 'Smartphone', color: '#ec4899' },
  { label: 'Robotik & Otomasyon', icon: 'Bot', color: '#14b8a6' },
];

interface CategoryOption {
  id: string;
  name: string;
  description: string;
  color: string;
  icon?: string;
}

export function NewThreadForm({ categories }: { categories: CategoryOption[] }) {
  const router = useRouter();
  const standardCategories = categories.filter((c) => c.name !== 'Diğer');
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState(standardCategories[0]?.id || 'OTHER');
  const [customTopic, setCustomTopic] = useState('');
  const [tags, setTags] = useState('');
  const [content, setContent] = useState('');
  const [hasPoll, setHasPoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [pollDurationHours, setPollDurationHours] = useState<number>(0);
  const [pollAllowMultiple, setPollAllowMultiple] = useState<boolean>(false);
  const [similarThreads, setSimilarThreads] = useState<
    Array<{
      id: string;
      title: string;
      slug: string;
      isSolved: boolean;
      commentCount: number;
      categoryName: string;
      categoryColor: string;
    }>
  >([]);
  const [searchingSimilar, setSearchingSimilar] = useState(false);
  const [hasVideo, setHasVideo] = useState(false);
  const [videoUrl, setVideoUrl] = useState('');
  const [videoTitle, setVideoTitle] = useState('');
  const [videoSource, setVideoSource] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [draftHydrated, setDraftHydrated] = useState(false);
  const [draftSavedTime, setDraftSavedTime] = useState<string | null>(null);

  // İlk yüklemede kaydedilmiş taslağı geri yükle
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(NEW_THREAD_DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (typeof parsed.title === 'string') setTitle(parsed.title);
          if (typeof parsed.categoryId === 'string' && parsed.categoryId) {
            setCategoryId(parsed.categoryId);
          }
          if (typeof parsed.customTopic === 'string') setCustomTopic(parsed.customTopic);
          if (typeof parsed.tags === 'string') setTags(parsed.tags);
          if (typeof parsed.content === 'string') setContent(parsed.content);
          if (typeof parsed.hasPoll === 'boolean') setHasPoll(parsed.hasPoll);
          if (typeof parsed.pollQuestion === 'string') {
            setPollQuestion(parsed.pollQuestion);
          }
          if (Array.isArray(parsed.pollOptions)) {
            const cleanedOptions = parsed.pollOptions
              .filter((opt: unknown): opt is string => typeof opt === 'string')
              .slice(0, 6);
            while (cleanedOptions.length < 2) {
              cleanedOptions.push('');
            }
            setPollOptions(cleanedOptions);
          }
          if (typeof parsed.pollDurationHours === 'number') {
            setPollDurationHours(parsed.pollDurationHours);
          }
          if (typeof parsed.pollAllowMultiple === 'boolean') {
            setPollAllowMultiple(parsed.pollAllowMultiple);
          }
          if (typeof parsed.hasVideo === 'boolean') setHasVideo(parsed.hasVideo);
          if (typeof parsed.videoUrl === 'string') setVideoUrl(parsed.videoUrl);
          if (typeof parsed.videoTitle === 'string') {
            setVideoTitle(parsed.videoTitle);
          }
          if (typeof parsed.videoSource === 'string') {
            setVideoSource(parsed.videoSource);
          }

          const hasPollDraft =
            Boolean(parsed.hasPoll) &&
            (Boolean(parsed.pollQuestion) ||
              (Array.isArray(parsed.pollOptions) &&
                parsed.pollOptions.some(
                  (opt: unknown) =>
                    typeof opt === 'string' && opt.trim().length > 0
                )));
          const hasVideoDraft =
            Boolean(parsed.hasVideo) &&
            Boolean(parsed.videoUrl || parsed.videoTitle || parsed.videoSource);

          if (
            parsed.title ||
            parsed.content ||
            parsed.tags ||
            parsed.customTopic ||
            hasPollDraft ||
            hasVideoDraft
          ) {
            setDraftSavedTime(parsed.savedAt || 'Az önce');
          }
        }
      } else {
        const params = new URLSearchParams(window.location.search);
        const requestedCatId = params.get('kategoriId');
        if (requestedCatId && categories.some((c) => c.id === requestedCatId)) {
          setCategoryId(requestedCatId);
        }
      }
    } catch {
      // localStorage erişim hatası yoksayılır
    } finally {
      setDraftHydrated(true);
    }
  }, []);

  // Yazılan içerikleri otomatik olarak localStorage taslağına kaydet
  useEffect(() => {
    if (!draftHydrated) return;

    const timer = setTimeout(() => {
      try {
        const hasPollInput =
          hasPoll &&
          (pollQuestion.trim().length > 0 ||
            pollOptions.some((opt) => opt.trim().length > 0));
        const hasVideoInput =
          hasVideo &&
          (videoUrl.trim().length > 0 ||
            videoTitle.trim().length > 0 ||
            videoSource.trim().length > 0);

        const hasAnyInput =
          title.trim().length > 0 ||
          content.trim().length > 0 ||
          tags.trim().length > 0 ||
          customTopic.trim().length > 0 ||
          hasPollInput ||
          hasVideoInput;

        if (!hasAnyInput) {
          window.localStorage.removeItem(NEW_THREAD_DRAFT_KEY);
          setDraftSavedTime(null);
          return;
        }

        const nowStr = new Date().toLocaleTimeString('tr-TR', {
          hour: '2-digit',
          minute: '2-digit',
        });

        window.localStorage.setItem(
          NEW_THREAD_DRAFT_KEY,
          JSON.stringify({
            title,
            categoryId,
            customTopic,
            tags,
            content,
            hasPoll,
            pollQuestion,
            pollOptions,
            pollDurationHours,
            pollAllowMultiple,
            hasVideo,
            videoUrl,
            videoTitle,
            videoSource,
            savedAt: nowStr,
          })
        );
        setDraftSavedTime(nowStr);
      } catch {
        // localStorage kota hatası yoksayılır
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [
    title,
    categoryId,
    customTopic,
    tags,
    content,
    hasPoll,
    pollQuestion,
    pollOptions,
    pollDurationHours,
    pollAllowMultiple,
    hasVideo,
    videoUrl,
    videoTitle,
    videoSource,
    draftHydrated,
  ]);

  const handleClearDraft = () => {
    setTitle('');
    setCustomTopic('');
    setTags('');
    setContent('');
    setHasPoll(false);
    setPollQuestion('');
    setPollOptions(['', '']);
    setPollDurationHours(0);
    setPollAllowMultiple(false);
    setHasVideo(false);
    setVideoUrl('');
    setVideoTitle('');
    setVideoSource('');
    setDraftSavedTime(null);
    try {
      window.localStorage.removeItem(NEW_THREAD_DRAFT_KEY);
    } catch {
      // yoksay
    }
  };

  // Başlık yazıldıkça tekrar konu açılmasını önlemek için benzer mevcut tartışmaları öner
  useEffect(() => {
    const cleanQuery = title.trim();
    if (cleanQuery.length < 6) {
      setSimilarThreads([]);
      setSearchingSimilar(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearchingSimilar(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(cleanQuery)}&mode=feed&take=4`,
          { signal: controller.signal }
        );
        if (!res.ok) return;
        const data = await res.json();
        const matches = Array.isArray(data?.feedThreads)
          ? data.feedThreads.slice(0, 4).map(
              (t: {
                id: string;
                title: string;
                slug: string;
                isSolved?: boolean;
                commentCount?: number;
                category?: { name?: string; color?: string };
              }) => ({
                id: t.id,
                title: t.title,
                slug: t.slug,
                isSolved: Boolean(t.isSolved),
                commentCount: Number(t.commentCount || 0),
                categoryName: t.category?.name || 'Genel',
                categoryColor: t.category?.color || '#10B981',
              })
            )
          : [];
        setSimilarThreads(matches);
      } catch {
        // İptal edilen ara arama sessizce geçilir
      } finally {
        setSearchingSimilar(false);
      }
    }, 420);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [title]);

  const isOtherSelected = categoryId === 'OTHER';
  const selectedCategoryObj = standardCategories.find(
    (c) => c.id === categoryId
  );

  const handleAddOption = () => {
    if (pollOptions.length < 6) {
      setPollOptions([...pollOptions, '']);
    }
  };

  const handleRemoveOption = (index: number) => {
    if (pollOptions.length > 2) {
      setPollOptions(pollOptions.filter((_, i) => i !== index));
    }
  };

  const handleOptionChange = (index: number, val: string) => {
    const next = [...pollOptions];
    next[index] = val;
    setPollOptions(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim() || !categoryId) {
      setError('Lütfen başlık, kategori ve içerik alanlarını doldurun.');
      return;
    }

    if (isOtherSelected && !customTopic.trim()) {
      setError('Diğer seçeneğini işaretlediğiniz için lütfen konunun alanını/başlığını yazın.');
      return;
    }

    if (hasPoll) {
      const validOptions = pollOptions.map((o) => o.trim()).filter(Boolean);
      if (!pollQuestion.trim()) {
        setError('Anket eklediğiniz için lütfen bir anket sorusu yazın.');
        return;
      }
      if (validOptions.length < 2) {
        setError('Anket için en az 2 dolu seçenek girmelisiniz.');
        return;
      }
    }

    if (hasVideo && videoUrl.trim() && !isSafeVideoUrl(videoUrl.trim())) {
      setError(
        'Eklediğiniz video bağlantısı geçersiz. Lütfen geçerli bir YouTube, Vimeo, Loom veya MP4/WebM adresi girin.'
      );
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/threads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          categoryId,
          customTopic: isOtherSelected ? customTopic : undefined,
          tags,
          content,
          videoUrl: hasVideo && videoUrl.trim() ? videoUrl.trim() : undefined,
          videoTitle:
            hasVideo && videoTitle.trim() ? videoTitle.trim() : undefined,
          videoSource:
            hasVideo && videoSource.trim() ? videoSource.trim() : undefined,
          poll: hasPoll
            ? {
                question: pollQuestion.trim(),
                options: pollOptions.map((o) => o.trim()).filter(Boolean),
                durationHours: pollDurationHours > 0 ? pollDurationHours : undefined,
                allowMultiple: pollAllowMultiple,
              }
            : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Konu oluşturulamadı.');
        setLoading(false);
      } else {
        try {
          window.localStorage.removeItem(NEW_THREAD_DRAFT_KEY);
        } catch {
          // yoksay
        }
        router.push(`/konu/${data.thread.slug}`);
      }
    } catch {
      setError('Sunucu ile bağlantı kurulamadı.');
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-[#8B949E] hover:text-[#10B981] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Foruma Dön
        </Link>
      </div>

      <div className="rounded-md border border-[#232730] bg-[#15181E] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-[#0D0F12] border border-[#232730] text-[#10B981] flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-[#E6EDF3]">
                Yeni Konu Başlat
              </h1>
              <p className="text-xs text-[#8B949E]">
                Sorunuzu, projenizi veya tartışmak istediğiniz fikri toplulukla paylaşın.
              </p>
            </div>
          </div>

          {draftSavedTime && (
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#10B981]/10 border border-[#10B981]/30 text-xs font-mono text-[#10B981]">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
              <span>Taslak ({draftSavedTime})</span>
              <button
                type="button"
                onClick={handleClearDraft}
                className="ml-1 inline-flex items-center gap-1 text-[11px] font-bold text-rose-400 hover:underline"
                title="Kaydedilen taslağı temizle"
              >
                <RotateCcw className="w-3 h-3" />
                Temizle
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className="mb-5 p-3.5 rounded-md bg-rose-500/10 border border-rose-500/30 text-xs font-medium text-rose-400">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Kategori Seçimi */}
          <div>
            <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#E6EDF3] mb-2">
              Kategori Seçin
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {standardCategories.map((cat) => {
                const selected = categoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`p-3 rounded-md border text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#10B981] bg-[#10B981]/10'
                        : 'border-[#232730] bg-[#0D0F12] hover:border-[#343B48]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-7 h-7 rounded-sm flex items-center justify-center shrink-0 border border-[#232730] bg-[#15181E]"
                        style={{ color: cat.color }}
                      >
                        <CategoryIcon
                          name={cat.icon || 'MessageSquare'}
                          className="w-4 h-4"
                          color={cat.color}
                        />
                      </span>
                      <span className="text-xs font-bold text-[#E6EDF3]">
                        {cat.name}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#8B949E] mt-1 line-clamp-1">
                      {cat.description}
                    </p>
                  </button>
                );
              })}

              {/* Diğer Seçeneği */}
              <button
                type="button"
                onClick={() => setCategoryId('OTHER')}
                className={`p-3 rounded-md border text-left transition-colors cursor-pointer ${
                  isOtherSelected
                    ? 'border-[#10B981] bg-[#10B981]/10'
                    : 'border-dashed border-[#232730] bg-[#0D0F12] hover:border-[#10B981]/50'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Layers className="w-3.5 h-3.5 text-[#10B981]" />
                  <span className="text-xs font-bold text-[#E6EDF3]">
                    Diğer (Farklı Konu Alanı)
                  </span>
                </div>
                <p className="text-[11px] text-[#8B949E] mt-1 line-clamp-1">
                  Yukarıdaki başlıklara uymayan konularınız için özel alan belirtin.
                </p>
              </button>
            </div>

            {/* Diğer Seçildiğinde Açılan Özel Konu Alanı Kutusu */}
            {isOtherSelected && (
              <div className="mt-3 p-4 rounded-md bg-[#0D0F12] border border-[#232730] space-y-2.5">
                <label className="block text-xs font-mono font-bold text-[#10B981]">
                  Diğer Konu Alanı / Alt Başlığı Seçin veya Yazın *
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_CUSTOM_TOPICS.map((t) => {
                    const active = customTopic === t.label;
                    return (
                      <button
                        key={t.label}
                        type="button"
                        onClick={() => setCustomTopic(t.label)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#10B981] text-[#0D0F12] border-[#10B981]'
                            : 'bg-[#15181E] border-[#232730] text-[#E6EDF3] hover:border-[#10B981]/50'
                        }`}
                      >
                        <CategoryIcon
                          name={t.icon}
                          className="w-3.5 h-3.5"
                          color={active ? '#0D0F12' : t.color}
                        />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  required
                  value={customTopic}
                  onChange={(e) => setCustomTopic(e.target.value)}
                  placeholder="Örn: Siber Güvenlik, Oyun Geliştirme, Donanım Tavsiyesi, Robotik..."
                  className="w-full px-3.5 py-2 rounded-md text-sm bg-[#15181E] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
                />
                <p className="text-[11px] text-[#8B949E]">
                  Yukarıdaki ikonlu alanlardan birine tıklayabilir veya kendi özel konu başlığınızı yazabilirsiniz.
                </p>
              </div>
            )}
          </div>

          {/* Konu Başlığı */}
          <div>
            <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#E6EDF3] mb-2">
              Konu Başlığı
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Örn: Next.js 15'te Server Actions ile form doğrulama nasıl yapılır?"
              className="w-full px-3.5 py-2.5 rounded-md text-sm bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
            />

            {(searchingSimilar || similarThreads.length > 0) && (
              <div className="mt-2.5 rounded-md border border-[#232730] bg-[#0D0F12] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#8B949E]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#F59E0B]">
                    <Search className="w-3.5 h-3.5" />
                    Benzer mevcut tartışmalar (sorunuz daha önce çözülmüş olabilir):
                  </span>
                  {searchingSimilar && (
                    <span className="text-[10px] text-[#10B981]">taranıyor...</span>
                  )}
                </div>
                {similarThreads.length > 0 && (
                  <div className="space-y-1.5">
                    {similarThreads.map((st) => (
                      <a
                        key={st.id}
                        href={`/konu/${st.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border border-[#232730] bg-[#15181E] hover:border-[#10B981]/50 transition-colors group"
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: st.categoryColor }}
                          />
                          <span className="text-xs font-semibold text-[#E6EDF3] group-hover:text-[#10B981] truncate">
                            {st.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 text-[10px] font-mono text-[#8B949E]">
                          {st.isSolved && (
                            <span className="px-1.5 py-0.5 rounded-xs bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 font-semibold">
                              ÇÖZÜLDÜ
                            </span>
                          )}
                          <span>{st.commentCount} yanıt</span>
                          <ExternalLink className="w-3 h-3 text-[#8B949E] group-hover:text-[#10B981]" />
                        </div>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Etiketler */}
          <div>
            <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#E6EDF3] mb-2 flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-[#10B981]" />
              Etiketler (Virgülle ayırın, en fazla 5 adet)
            </label>
            <input
              type="text"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="Örn: nextjs, react, typescript, yardım"
              className="w-full px-3.5 py-2 rounded-md text-sm font-mono bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
            />
          </div>

          {/* Zengin Markdown Editörü */}
          <div>
            <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#E6EDF3] mb-2">
              Konu İçeriği
            </label>
            <MarkdownEditor
              value={content}
              onChange={setContent}
              rows={10}
              placeholder="Konunuzu detaylıca açıklayın. Kod örnekleri, başlıklar ve listeler için üstteki araç çubuğunu kullanabilirsiniz..."
            />
          </div>

          {/* Konu Başlığına Uygun Video Ekleme Alanı */}
          <div className="rounded-md border border-[#232730] bg-[#0D0F12] p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-md bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30 flex items-center justify-center shrink-0">
                  <Film className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#E6EDF3]">
                    Konuya Video Ekle (İsteğe Bağlı)
                  </h3>
                  <p className="text-[11px] text-[#8B949E]">
                    Seçtiğiniz kategoriye ve konu başlığına uygun bir eğitim/inceleme videosu seçin veya YouTube, Vimeo, Loom, MP4 bağlantısı ekleyin.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (hasVideo) {
                    setHasVideo(false);
                    setVideoUrl('');
                    setVideoTitle('');
                  } else {
                    setHasVideo(true);
                  }
                }}
                className={`shrink-0 px-3.5 py-1.5 rounded-md text-xs font-mono font-semibold border transition-colors cursor-pointer ${
                  hasVideo
                    ? 'bg-rose-500/15 text-rose-400 border-rose-500/30 hover:bg-rose-500/25'
                    : 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/40 hover:bg-[#10B981]/25'
                }`}
              >
                {hasVideo ? 'Videoyu Kapat' : '+ Video Ekle'}
              </button>
            </div>

            {hasVideo && (
              <div className="pt-2">
                <TopicVideoPicker
                  videoUrl={videoUrl}
                  onChange={(nextUrl, suggestedTitle, suggestedSource) => {
                    setVideoUrl(nextUrl);
                    if (suggestedTitle) {
                      setVideoTitle(suggestedTitle);
                    } else if (!nextUrl) {
                      setVideoTitle('');
                    }
                    if (suggestedSource !== undefined) {
                      setVideoSource(suggestedSource);
                    }
                  }}
                  categoryName={selectedCategoryObj?.name || ''}
                  customTopic={isOtherSelected ? customTopic : ''}
                  contextTitle={title}
                  mode="thread"
                />
              </div>
            )}
          </div>

          {/* İsteğe Bağlı Anket Oluşturma Alanı */}
          <div className="rounded-md border border-[#232730] bg-[#0D0F12] p-4 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-md bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 flex items-center justify-center shrink-0">
                  <BarChart3 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#E6EDF3]">
                    Konuya Anket Ekle (İsteğe Bağlı)
                  </h3>
                  <p className="text-[11px] text-[#8B949E]">
                    Topluluğun fikrini almak için çoktan seçmeli bir oylama başlatın.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setHasPoll(!hasPoll)}
                className={`shrink-0 px-3.5 py-1.5 rounded-md text-xs font-mono font-semibold border transition-colors cursor-pointer ${
                  hasPoll
                    ? 'bg-rose-500/15 text-rose-400 border-rose-500/30 hover:bg-rose-500/25'
                    : 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/40 hover:bg-[#10B981]/25'
                }`}
              >
                {hasPoll ? 'Anketi Kaldır' : '+ Anket Oluştur'}
              </button>
            </div>

            {hasPoll && (
              <div className="pt-3 border-t border-[#232730] space-y-3">
                <div>
                  <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1">
                    Anket Sorusu *
                  </label>
                  <input
                    type="text"
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    placeholder="Örn: Sizce bu yıl hangi web framework'ü daha çok tercih edilecek?"
                    className="w-full px-3.5 py-2 rounded-md text-sm bg-[#15181E] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
                  />
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-mono font-semibold text-[#E6EDF3]">
                    Seçenekler (En az 2, en fazla 6 seçenek)
                  </label>
                  {pollOptions.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="w-6 text-center text-xs font-mono font-bold text-[#8B949E]">
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => handleOptionChange(idx, e.target.value)}
                        placeholder={`${idx + 1}. Seçenek`}
                        className="flex-1 px-3.5 py-2 rounded-md text-xs sm:text-sm bg-[#15181E] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
                      />
                      {pollOptions.length > 2 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveOption(idx)}
                          className="p-2 rounded-md text-[#8B949E] hover:text-rose-400 hover:bg-[#15181E] transition-colors cursor-pointer"
                          title="Seçeneği Sil"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {pollOptions.length < 6 && (
                  <button
                    type="button"
                    onClick={handleAddOption}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono font-semibold text-[#10B981] bg-[#15181E] border border-[#232730] hover:border-[#10B981]/50 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Yeni Seçenek Ekle ({pollOptions.length}/6)
                  </button>
                )}

                <div className="pt-2 border-t border-[#232730] grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-mono font-semibold text-[#8B949E] mb-1.5 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#10B981]" />
                      Anket Bitiş Süresi
                    </label>
                    <select
                      value={pollDurationHours}
                      onChange={(e) => setPollDurationHours(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-md text-xs font-mono bg-[#15181E] border border-[#232730] text-[#E6EDF3] focus:outline-none focus:border-[#10B981]"
                    >
                      <option value={0}>Süresiz (Açık Kalır)</option>
                      <option value={24}>24 Saat (1 Gün)</option>
                      <option value={72}>72 Saat (3 Gün)</option>
                      <option value={168}>7 Gün (1 Hafta)</option>
                      <option value={720}>30 Gün (1 Ay)</option>
                    </select>
                  </div>

                  <div className="flex items-end">
                    <label className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md border border-[#232730] bg-[#15181E] cursor-pointer hover:border-[#10B981]/50 transition-colors">
                      <input
                        type="checkbox"
                        checked={pollAllowMultiple}
                        onChange={(e) => setPollAllowMultiple(e.target.checked)}
                        className="accent-[#10B981] w-4 h-4 rounded"
                      />
                      <span className="text-xs font-mono font-semibold text-[#E6EDF3]">
                        Çoklu seçime izin ver
                      </span>
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <Link
              href="/"
              className="px-4 py-2.5 rounded-md text-xs font-mono font-semibold bg-[#0D0F12] border border-[#232730] text-[#8B949E] hover:text-[#E6EDF3]"
            >
              İptal
            </Link>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-md text-xs sm:text-sm font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {loading ? 'Yayınlanıyor...' : 'Konuyu Yayınla'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
