'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Send,
  CheckCircle2,
  Clock,
  MessageSquare,
  Shield,
  Trash2,
  AlertCircle,
  Sparkles,
  Lock,
} from 'lucide-react';
import {
  SUPPORT_CATEGORIES,
  type SupportTicketCategory,
  type SupportTicketItem,
  type SupportTicketPriority,
} from '@/lib/support';
import { CategoryIcon } from './CategoryIcon';
import { formatRelativeTime } from '@/lib/utils';

interface SupportCenterClientProps {
  initialTickets: SupportTicketItem[];
  currentUser: {
    id: string;
    username: string;
    displayName: string;
    role: string;
  } | null;
}

const STATUS_META: Record<
  SupportTicketItem['status'],
  { label: string; badgeClass: string }
> = {
  OPEN: {
    label: 'İnceleniyor',
    badgeClass: 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/35',
  },
  ANSWERED: {
    label: 'Yönetici Yanıtladı',
    badgeClass: 'bg-[#3B82F6]/15 text-[#60A5FA] border-[#3B82F6]/35',
  },
  RESOLVED: {
    label: 'Çözüldü / Tamamlandı',
    badgeClass: 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/35',
  },
  CLOSED: {
    label: 'Kapatıldı',
    badgeClass: 'bg-[#0D0F12] text-[#8B949E] border-[#232730]',
  },
};

export function SupportCenterClient({
  initialTickets,
  currentUser,
}: SupportCenterClientProps) {
  const [tickets, setTickets] = useState<SupportTicketItem[]>(initialTickets);
  const [category, setCategory] = useState<SupportTicketCategory>('SUPPORT');
  const [priority, setPriority] = useState<SupportTicketPriority>('NORMAL');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successText, setSuccessText] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) {
      setError('Lütfen konu başlığı ve detaylı mesaj alanlarını doldurun.');
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccessText('');

    try {
      const res = await fetch('/api/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          priority,
          subject: subject.trim(),
          message: message.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Talebiniz gönderilemedi.');
      } else if (data.ticket) {
        setTickets((prev) => [data.ticket, ...prev]);
        setSubject('');
        setMessage('');
        setPriority('NORMAL');
        setSuccessText(
          'Talebiniz site yönetimine başarıyla iletildi! Yanıtlandığında bildirim alacaksınız ve sağdaki listeden takip edebilirsiniz.'
        );
      }
    } catch {
      setError('Sunucu ile bağlantı kurulamadı.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTicket = async (id: string) => {
    if (!confirm('Bu destek/talep kaydını silmek istediğinize emin misiniz?')) {
      return;
    }
    const prev = tickets;
    setTickets((list) => list.filter((t) => t.id !== id));
    try {
      const res = await fetch(`/api/support?id=${id}`, { method: 'DELETE' });
      if (!res.ok) setTickets(prev);
    } catch {
      setTickets(prev);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/"
          prefetch={true}
          className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-[#8B949E] hover:text-[#10B981] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Foruma Dön
        </Link>

        {currentUser?.role === 'ADMIN' && (
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono font-semibold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/40 hover:bg-[#10B981]/25 transition-colors"
          >
            <Shield className="w-3.5 h-3.5" />
            Yönetim Panelinde Tüm Talepleri Yönet
          </Link>
        )}
      </div>

      {/* Üst Karşılama Başlığı */}
      <div className="rounded-md bg-[#15181E] p-5 sm:p-6 text-[#E6EDF3] border border-[#232730]">
        <div className="max-w-2xl space-y-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm font-mono text-[11px] font-semibold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/40">
            <Sparkles className="w-3 h-3" />
            SYS:SUPPORT // DOĞRUDAN YÖNETİM İLETİŞİM HATTI
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#E6EDF3]">
            Destek, Talep &amp; Şikayet Merkezi
          </h1>
          <p className="text-xs sm:text-sm text-[#8B949E] leading-relaxed">
            Teknik sorunlarınızı, foruma eklenmesini istediğiniz yeni kategori/özellik önerilerinizi veya moderasyon şikayetlerinizi doğrudan site yönetimine iletin ve yanıtları buradan takip edin.
          </p>
        </div>
      </div>

      {/* Nasıl Kullanılır? (Adım Adım Kullanım Rehberi) */}
      <div className="rounded-md border border-[#232730] bg-[#15181E] p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#E6EDF3] flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#10B981]" />
              Destek, Talep ve Şikayet Sistemi Nasıl Kullanılır?
            </h2>
            <p className="text-xs text-[#8B949E] mt-0.5">
              Gönderdiğiniz tüm bildirimler gizlidir; diğer üyeler tarafından görülmez, yalnızca site yönetimine (Admin) düşer.
            </p>
          </div>
          <Link
            href="/kurallar#sikayet-ve-destek"
            className="text-xs font-mono font-semibold text-[#10B981] hover:underline"
          >
            Topluluk Kuralları &amp; İlkeler →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <div className="p-3 rounded-md bg-[#0D0F12] border border-[#232730] space-y-1.5">
            <span className="inline-flex items-center px-1.5 py-0.5 rounded-sm font-mono text-[10px] font-semibold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
              01 • TÜR SEÇİMİ
            </span>
            <p className="font-bold text-[#E6EDF3]">
              Doğru Kategoriyi Seçin
            </p>
            <p className="text-[#8B949E] leading-relaxed">
              Kural ihlali veya üye şikayeti için <strong className="text-[#E6EDF3]">Şikayet &amp; Moderasyon</strong>; yeni bölüm/özellik için <strong className="text-[#E6EDF3]">Özellik &amp; Kategori Talebi</strong>; hata bildirimi için <strong className="text-[#E6EDF3]">Teknik Destek</strong> seçin.
            </p>
          </div>

          <div className="p-3 rounded-md bg-[#0D0F12] border border-[#232730] space-y-1.5">
            <span className="inline-flex items-center px-1.5 py-0.5 rounded-sm font-mono text-[10px] font-semibold bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30">
              02 • KANIT &amp; DETAY
            </span>
            <p className="font-bold text-[#E6EDF3]">
              Bağlantı veya Kullanıcı Adı Ekleyin
            </p>
            <p className="text-[#8B949E] leading-relaxed">
              Şikayetlerinizde ilgili konunun/yorumun bağlantısını (URL) veya <code className="font-mono text-[#10B981]">@kullaniciadi</code> bilgisini açıklamaya yazın. Acil durumlarda <strong className="text-[#E6EDF3]">⚡ Acil / Yüksek Öncelik</strong> işaretleyin.
            </p>
          </div>

          <div className="p-3 rounded-md bg-[#0D0F12] border border-[#232730] space-y-1.5">
            <span className="inline-flex items-center px-1.5 py-0.5 rounded-sm font-mono text-[10px] font-semibold bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30">
              03 • HIZLI RAPORLAMA
            </span>
            <p className="font-bold text-[#E6EDF3]">
              Konu İçi &ldquo;Rapor Et&rdquo; Seçeneği
            </p>
            <p className="text-[#8B949E] leading-relaxed">
              Bir konu veya yorumdaki anlık kural ihlalini doğrudan ilgili paylaşımın altındaki <strong className="text-[#E6EDF3]">Rapor Et (Bayrak)</strong> butonuyla da tek tıkla yönetime bildirebilirsiniz.
            </p>
          </div>

          <div className="p-3 rounded-md bg-[#0D0F12] border border-[#232730] space-y-1.5">
            <span className="inline-flex items-center px-1.5 py-0.5 rounded-sm font-mono text-[10px] font-semibold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
              04 • YANIT TAKİBİ
            </span>
            <p className="font-bold text-[#E6EDF3]">
              Bildirim &amp; Canlı Durum Takibi
            </p>
            <p className="text-[#8B949E] leading-relaxed">
              Yönetici talebinizi yanıtladığında üst menüdeki <strong className="text-[#E6EDF3]">Bildirim Zili</strong> üzerinden haberdar edilirsiniz ve sağdaki listeden resmi yanıtı okuyabilirsiniz.
            </p>
          </div>
        </div>
      </div>

      {!currentUser ? (
        <div className="rounded-md border border-[#232730] bg-[#15181E] p-8 sm:p-10 text-center space-y-4">
          <div className="w-11 h-11 rounded-md bg-[#0D0F12] border border-[#232730] text-[#10B981] flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-bold text-[#E6EDF3]">
            Destek veya Talep Göndermek İçin Giriş Yapın
          </h2>
          <p className="text-xs sm:text-sm text-[#8B949E] max-w-md mx-auto leading-relaxed">
            Site yönetiminin talebinize yanıt verebilmesi ve bildirim gönderebilmesi için hesabınızla giriş yapmanız gerekmektedir.
          </p>
          <div className="flex items-center justify-center gap-2.5 pt-1">
            <Link
              href="/giris?sonraki=%2Fdestek"
              className="px-5 py-2.5 rounded-md text-xs sm:text-sm font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] transition-colors"
            >
              Giriş Yap
            </Link>
            <Link
              href="/kayit?sonraki=%2Fdestek"
              className="px-5 py-2.5 rounded-md text-xs sm:text-sm font-semibold border border-[#232730] bg-[#0D0F12] text-[#E6EDF3] hover:border-[#10B981]/50 transition-colors"
            >
              Kayıt Ol
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* SOL: Yeni Destek / Talep / Şikayet Formu (6 Sütun) */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-6 rounded-md border border-[#232730] bg-[#15181E] p-5 sm:p-6 space-y-4"
          >
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#E6EDF3]">
                Yeni Bildirim veya Talep Oluştur
              </h2>
              <p className="text-xs text-[#8B949E] mt-0.5">
                Bildiriminiz yalnızca site yöneticileri (Admin) tarafından görüntülenir.
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-md bg-rose-500/10 border border-rose-500/30 text-xs font-medium text-rose-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {successText && (
              <div className="p-3 rounded-md bg-[#10B981]/10 border border-[#10B981]/30 text-xs font-medium text-[#E6EDF3] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#10B981]" />
                <span>{successText}</span>
              </div>
            )}

            {/* 1. Bildirim Türü Seçimi */}
            <div className="space-y-2">
              <label className="block text-[11px] font-mono font-semibold uppercase tracking-wider text-[#8B949E]">
                1. Bildirim Türünü Seçin
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SUPPORT_CATEGORIES.map((cat) => {
                  const selected = category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      className={`p-3 rounded-md border text-left transition-colors cursor-pointer flex items-start gap-2.5 ${
                        selected
                          ? 'border-[#10B981] bg-[#10B981]/10'
                          : 'border-[#232730] bg-[#0D0F12] hover:border-[#343B48]'
                      }`}
                    >
                      <span
                        className="w-8 h-8 rounded-md flex items-center justify-center shrink-0 mt-0.5 border border-[#232730] bg-[#15181E]"
                        style={{ color: cat.color }}
                      >
                        <CategoryIcon
                          name={cat.icon}
                          className="w-4 h-4"
                          color={cat.color}
                        />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#E6EDF3]">
                          {cat.label}
                        </p>
                        <p className="text-[11px] text-[#8B949E] line-clamp-2 mt-0.5 leading-snug">
                          {cat.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Öncelik Seçimi */}
            <div>
              <label className="block text-[11px] font-mono font-semibold uppercase tracking-wider text-[#8B949E] mb-2">
                2. Öncelik Durumu
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPriority('NORMAL')}
                  className={`py-2 px-3 rounded-md border text-xs font-mono font-semibold transition-colors cursor-pointer ${
                    priority === 'NORMAL'
                      ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981]'
                      : 'border-[#232730] bg-[#0D0F12] text-[#8B949E] hover:text-[#E6EDF3]'
                  }`}
                >
                  Normal Öncelik
                </button>
                <button
                  type="button"
                  onClick={() => setPriority('HIGH')}
                  className={`py-2 px-3 rounded-md border text-xs font-mono font-semibold transition-colors cursor-pointer ${
                    priority === 'HIGH'
                      ? 'border-rose-500/60 bg-rose-500/15 text-rose-400'
                      : 'border-[#232730] bg-[#0D0F12] text-[#8B949E] hover:text-[#E6EDF3]'
                  }`}
                >
                  ⚡ Acil / Yüksek Öncelik
                </button>
              </div>
            </div>

            {/* 3. Başlık */}
            <div>
              <label className="block text-[11px] font-mono font-semibold uppercase tracking-wider text-[#8B949E] mb-1.5">
                3. Konu Başlığı *
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Örn: Siber Güvenlik CTF bölümü açılması talebi veya Hesap sorunu"
                className="w-full px-3 py-2 rounded-md text-sm bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
              />
            </div>

            {/* 4. Detaylı Açıklama */}
            <div>
              <label className="block text-[11px] font-mono font-semibold uppercase tracking-wider text-[#8B949E] mb-1.5">
                4. Detaylı Açıklama / Mesajınız *
              </label>
              <textarea
                rows={5}
                required
                maxLength={5000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Talebinizi, önerinizi veya yaşadığınız sorunu tüm detaylarıyla buraya yazabilirsiniz..."
                className="w-full px-3 py-2 rounded-md text-sm bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981] resize-y"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-md text-xs sm:text-sm font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Gönderiliyor...' : 'Site Yönetimine Gönder'}
            </button>
          </form>

          {/* SAĞ: Kullanıcının Gönderdiği Talepler & Yönetici Yanıtları (6 Sütun) */}
          <div className="lg:col-span-6 space-y-3.5">
            <div className="flex items-center justify-between px-3.5 py-2.5 rounded-md border border-[#232730] bg-[#15181E]">
              <h2 className="text-sm sm:text-base font-bold text-[#E6EDF3] flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#10B981]" />
                Gönderdiğim Talepler ve Yanıtlar
              </h2>
              <span className="px-2 py-0.5 rounded-sm font-mono text-xs font-semibold bg-[#0D0F12] border border-[#232730] text-[#10B981]">
                {tickets.length}
              </span>
            </div>

            {tickets.length === 0 ? (
              <div className="rounded-md border border-[#232730] bg-[#15181E] p-10 text-center space-y-2">
                <MessageSquare className="w-7 h-7 text-[#8B949E] mx-auto" />
                <p className="text-sm font-bold text-[#E6EDF3]">
                  Henüz gönderdiğiniz bir destek veya talep bildirimi bulunmuyor.
                </p>
                <p className="text-xs text-[#8B949E]">
                  Soldaki formu kullanarak yönetime ilk talep, öneri veya şikayetinizi iletebilirsiniz.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {tickets.map((t) => {
                  const catInfo =
                    SUPPORT_CATEGORIES.find((c) => c.id === t.category) ||
                    SUPPORT_CATEGORIES[0];
                  const st = STATUS_META[t.status] || STATUS_META.OPEN;
                  return (
                    <div
                      key={t.id}
                      className="rounded-md border border-[#232730] bg-[#15181E] p-4 sm:p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#232730]">
                        <div className="flex flex-wrap items-center gap-1.5 font-mono">
                          <span
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm text-[11px] font-semibold bg-[#0D0F12] border border-[#232730]"
                            style={{ color: catInfo.color }}
                          >
                            <CategoryIcon
                              name={catInfo.icon}
                              className="w-3 h-3"
                              color={catInfo.color}
                            />
                            {catInfo.label}
                          </span>

                          {t.priority === 'HIGH' && (
                            <span className="px-2 py-0.5 rounded-sm text-[10px] font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/35">
                              ⚡ ACİL
                            </span>
                          )}

                          <span
                            className={`px-2 py-0.5 rounded-sm text-[10px] font-semibold border ${st.badgeClass}`}
                          >
                            {st.label}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 text-[11px] font-mono text-[#8B949E]">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatRelativeTime(t.createdAt)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteTicket(t.id)}
                            title="Talebi Sil"
                            className="p-1.5 rounded-md text-[#8B949E] hover:text-rose-400 hover:bg-[#0D0F12] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div>
                        <h3 className="text-sm sm:text-base font-bold text-[#E6EDF3]">
                          {t.subject}
                        </h3>
                        <p className="mt-1.5 text-xs sm:text-sm text-[#8B949E] whitespace-pre-wrap leading-relaxed">
                          {t.message}
                        </p>
                      </div>

                      {t.adminReply ? (
                        <div className="rounded-md border border-[#10B981]/35 bg-[#0D0F12] p-3.5 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 font-mono">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#10B981]">
                              <Shield className="w-3.5 h-3.5 text-[#10B981]" />
                              Site Yönetimi Yanıtı
                            </span>
                            {t.repliedAt && (
                              <span className="text-[10px] text-[#8B949E]">
                                {formatRelativeTime(t.repliedAt)}
                              </span>
                            )}
                          </div>
                          <p className="text-xs sm:text-sm text-[#E6EDF3] whitespace-pre-wrap leading-relaxed">
                            {t.adminReply}
                          </p>
                        </div>
                      ) : (
                        <div className="pt-2.5 border-t border-[#232730] flex items-center gap-1.5 text-[11px] font-mono text-[#8B949E]">
                          <Clock className="w-3.5 h-3.5 text-[#F59E0B]" />
                          <span>
                            Talebiniz yönetici ekranına iletildi. Yanıtlandığında burada görünecek ve bildirim alacaksınız.
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
