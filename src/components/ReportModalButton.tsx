'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Flag, X, CheckCircle2 } from 'lucide-react';

const REPORT_REASONS = [
  'Küfür, Hakaret veya Nefret Söylemi',
  'Spam veya Reklam İçeriği',
  'Zararlı Bağlantı / Güvenlik Tehdidi',
  'Yanlış Kategori / Konu Dışı',
  'Diğer (Açıklama ekleyin)',
];

import type { ReportTargetType } from '@/lib/reports';

interface ReportModalButtonProps {
  targetType: ReportTargetType;
  targetId: string;
  isLoggedIn: boolean;
  compact?: boolean;
}

export function ReportModalButton({
  targetType,
  targetId,
  isLoggedIn,
  compact = false,
}: ReportModalButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleOpen = () => {
    if (!isLoggedIn) {
      router.push('/giris');
      return;
    }
    setError('');
    setSubmitted(false);
    setDetails('');
    setOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType,
          targetId,
          reason,
          details,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Rapor gönderilemedi.');
      } else {
        setSubmitted(true);
      }
    } catch {
      setError('Bağlantı hatası oluştu.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        title={targetType === 'THREAD' ? 'Konuyu Rapor Et' : 'Yorumu Rapor Et'}
        className={
          compact
            ? 'inline-flex items-center gap-1 px-2 py-1 rounded-sm font-mono text-xs font-medium text-[#8B949E] hover:text-[#F59E0B] hover:bg-[#15181E] transition-colors cursor-pointer'
            : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-mono text-xs font-semibold bg-[#0D0F12] border border-[#232730] text-[#8B949E] hover:text-[#F59E0B] hover:border-[#F59E0B]/45 transition-colors cursor-pointer'
        }
      >
        <Flag className="w-3.5 h-3.5" />
        <span>Rapor Et</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-md border border-[#232730] bg-[#15181E] p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#E6EDF3] flex items-center gap-2">
                <Flag className="w-4 h-4 text-[#F59E0B]" />
                {targetType === 'THREAD' ? 'Konuyu Rapor Et' : 'Yorumu Rapor Et'}
              </h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-md text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#0D0F12]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {submitted ? (
              <div className="text-center py-4 space-y-3">
                <CheckCircle2 className="w-10 h-10 text-[#10B981] mx-auto" />
                <h4 className="text-sm font-bold text-[#E6EDF3]">
                  Bildiriminiz Yönetime İletildi
                </h4>
                <p className="text-xs text-[#8B949E]">
                  Topluluk kurallarını korumamıza yardımcı olduğunuz için teşekkür ederiz. Yöneticiler en kısa sürede inceleyecektir.
                </p>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="mt-2 px-5 py-2 rounded-md text-xs font-mono font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] cursor-pointer"
                >
                  Tamam
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div className="p-3 rounded-md bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400">
                    {error}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-2">
                    Raporlama Nedeni Seçin
                  </label>
                  <div className="space-y-1.5">
                    {REPORT_REASONS.map((r) => (
                      <label
                        key={r}
                        className={`flex items-center gap-2.5 p-2.5 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                          reason === r
                            ? 'border-[#F59E0B] bg-[#F59E0B]/10 text-[#F59E0B]'
                            : 'border-[#232730] bg-[#0D0F12] text-[#E6EDF3] hover:border-[#343B48]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="reportReason"
                          value={r}
                          checked={reason === r}
                          onChange={() => setReason(r)}
                          className="text-[#F59E0B] focus:ring-[#F59E0B]"
                        />
                        {r}
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1">
                    Ek Açıklama (İsteğe Bağlı)
                  </label>
                  <textarea
                    rows={2}
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    placeholder="Yöneticiler için kısa bir not ekleyebilirsiniz..."
                    className="w-full px-3 py-2 rounded-md text-xs bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="px-3.5 py-2 rounded-md text-xs font-mono font-semibold bg-[#0D0F12] border border-[#232730] text-[#8B949E] hover:text-[#E6EDF3]"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-4 py-2 rounded-md text-xs font-mono font-semibold bg-[#F59E0B] hover:bg-[#D97706] text-[#0D0F12] disabled:opacity-50 cursor-pointer"
                  >
                    {loading ? 'Gönderiliyor...' : 'Raporu Gönder'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}

