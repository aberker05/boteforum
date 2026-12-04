'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Edit2, Trash2, Sparkles, X, Share2, Check } from 'lucide-react';
import { TechNewsItem, TECH_NEWS_CATEGORIES } from '@/lib/techNews';
import { MarkdownEditor } from './MarkdownEditor';
import { TechNewsCoverPicker } from './TechNewsCover';
import { TopicVideoPicker } from './VideoEmbed';

export function TechNewsDetailActions({
  item,
  canEdit = false,
}: {
  item: TechNewsItem;
  canEdit?: boolean;
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [title, setTitle] = useState(item.title);
  const [category, setCategory] = useState(item.category);
  const [badgeColor, setBadgeColor] = useState(
    item.badgeColor ||
      TECH_NEWS_CATEGORIES.find((c) => c.name === item.category)?.color ||
      '#10b981'
  );
  const [summary, setSummary] = useState(item.summary);
  const [content, setContent] = useState(item.content);
  const [source, setSource] = useState(item.source);
  const [readTime, setReadTime] = useState(item.readTime);
  const [imageUrl, setImageUrl] = useState(item.imageUrl || '');
  const [videoUrl, setVideoUrl] = useState(item.videoUrl || '');
  const [isFeatured, setIsFeatured] = useState(Number(item.isFeatured) === 1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !summary.trim() || !content.trim()) {
      setError('Başlık, özet ve detaylı içerik alanları zorunludur.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/news', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: item.id,
          title,
          category,
          badgeColor,
          summary,
          content,
          source,
          readTime,
          imageUrl,
          videoUrl,
          isFeatured,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Haber güncellenemedi.');
      } else {
        setEditOpen(false);
        router.refresh();
      }
    } catch {
      setError('Bağlantı hatası oluştu.');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (
      !confirm(
        `"${item.title}" başlıklı haberi kalıcı olarak silmek istediğinize emin misiniz?`
      )
    ) {
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/news?id=${item.id}`, { method: 'DELETE' });
      if (res.ok) {
        window.location.href = '/haberler';
      } else {
        setLoading(false);
      }
    } catch {
      setLoading(false);
    }
  };

  const handleShare = async () => {
    if (typeof window === 'undefined') return;
    const shareUrl = window.location.href;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: item.title,
          text: item.summary,
          url: shareUrl,
        });
        return;
      } catch {
        // Kullanıcı paylaşım penceresini kapatırsa veya desteklenmezse kopyalamaya düş
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 font-mono">
        <button
          type="button"
          onClick={handleShare}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
            copied
              ? 'bg-[#10B981]/15 border-[#10B981]/50 text-[#10B981]'
              : 'bg-[#15181E] border-[#232730] text-[#E6EDF3] hover:border-[#10B981]/60 hover:text-[#10B981]'
          }`}
          title="Haberi Paylaş veya Bağlantıyı Kopyala"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>Bağlantı Kopyalandı</span>
            </>
          ) : (
            <>
              <Share2 className="w-3.5 h-3.5 text-[#10B981]" />
              <span>Paylaş</span>
            </>
          )}
        </button>

        {canEdit && (
          <>
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setTitle(item.title);
                setCategory(item.category);
                setBadgeColor(
                  item.badgeColor ||
                    TECH_NEWS_CATEGORIES.find((c) => c.name === item.category)
                      ?.color ||
                    '#10b981'
                );
                setSummary(item.summary);
                setContent(item.content);
                setSource(item.source);
                setReadTime(item.readTime);
                setImageUrl(item.imageUrl || '');
                setVideoUrl(item.videoUrl || '');
                setIsFeatured(Number(item.isFeatured) === 1);
                setError('');
                setEditOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#15181E] border border-[#232730] text-[#10B981] hover:border-[#10B981]/60 transition-colors cursor-pointer"
            >
              <Edit2 className="w-3.5 h-3.5" />
              Haberi Düzenle
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={handleDelete}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#15181E] border border-rose-500/30 text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Haberi Sil
            </button>
          </>
        )}
      </div>

      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-md border border-[#232730] bg-[#15181E] p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base sm:text-lg font-bold text-[#E6EDF3] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#10B981]" />
                Teknolojik Gelişmeyi Düzenle
              </h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="p-1.5 rounded-md text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#0D0F12]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-md bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400">
                {error}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1">
                  Gelişme / Haber Başlığı
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-md text-sm bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] focus:outline-none focus:border-[#10B981]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1">
                    Alan / Kategori
                  </label>
                  <select
                    value={category}
                    onChange={(e) => {
                      const nextCat = e.target.value;
                      setCategory(nextCat);
                      const found = TECH_NEWS_CATEGORIES.find(
                        (c) => c.name === nextCat
                      );
                      if (found) setBadgeColor(found.color);
                    }}
                    className="w-full px-3 py-2 rounded-md text-sm bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] focus:outline-none focus:border-[#10B981]"
                  >
                    {TECH_NEWS_CATEGORIES.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1">
                    Kaynak
                  </label>
                  <input
                    type="text"
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    className="w-full px-3 py-2 rounded-md text-sm bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] focus:outline-none focus:border-[#10B981]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1">
                    Okuma Süresi
                  </label>
                  <input
                    type="text"
                    value={readTime}
                    onChange={(e) => setReadTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-md text-sm bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] focus:outline-none focus:border-[#10B981]"
                  />
                </div>
              </div>

              <TechNewsCoverPicker
                imageUrl={imageUrl}
                category={category}
                onChange={setImageUrl}
                badgeColor={badgeColor}
                onBadgeColorChange={setBadgeColor}
              />

              <TopicVideoPicker
                videoUrl={videoUrl}
                onChange={(nextUrl) => setVideoUrl(nextUrl)}
                categoryName={category}
                contextTitle={title}
                mode="news"
              />

              <div>
                <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1">
                  Kısa Özet
                </label>
                <textarea
                  rows={2}
                  required
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  className="w-full px-3 py-2 rounded-md text-sm bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] focus:outline-none focus:border-[#10B981]"
                />
              </div>

              <div>
                <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1">
                  Detaylı Teknik İnceleme (Markdown)
                </label>
                <MarkdownEditor
                  value={content}
                  onChange={setContent}
                  rows={7}
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#E6EDF3] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                  className="rounded-sm border-[#232730] bg-[#0D0F12] text-[#10B981] focus:ring-[#10B981]"
                />
                Bu gelişmeyi Manşet (Öne Çıkan) olarak işaretle
              </label>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="px-3.5 py-2 rounded-md text-xs font-mono font-semibold bg-[#0D0F12] border border-[#232730] text-[#8B949E] hover:text-[#E6EDF3]"
                >
                  İptal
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
