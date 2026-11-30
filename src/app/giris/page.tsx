'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  LogIn,
  Sparkles,
  Eye,
  EyeOff,
  MessageSquare,
  CheckCircle2,
  Compass,
} from 'lucide-react';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  google_iptal: 'Google ile giriş işlemi iptal edildi.',
  google_guvenlik_dogrulamasi_basarisiz:
    'Google OAuth güvenlik doğrulaması (CSRF State) başarısız oldu. Lütfen tekrar deneyin.',
  google_yapilandirma_eksik:
    'Google OAuth yapılandırması eksik. Lütfen yöneticinizle iletişime geçin.',
  google_token_hatasi:
    'Google oturum anahtarı alınamadı. Lütfen tekrar deneyin.',
  google_profil_hatasi:
    'Google profil veya doğrulanmış e-posta bilgisi alınamadı.',
  google_beklenmeyen_hata:
    'Google ile giriş sırasında beklenmeyen bir hata oluştu.',
  hesap_askiya_alindi:
    'Bu hesap topluluk kuralları ihlali nedeniyle yönetici tarafından askıya alınmıştır.',
};

function getSafeNextPath(raw: string | null): string {
  if (!raw) return '/';
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    trimmed.startsWith('/giris') ||
    trimmed.startsWith('/kayit') ||
    trimmed.startsWith('/api/')
  ) {
    return '/';
  }
  return trimmed;
}

export default function LoginPage() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [nextPath, setNextPath] = useState('/');
  const [timeGreeting, setTimeGreeting] = useState('TOPLULUĞA HOŞ GELDİNİZ');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const hour = new Date().getHours();
      if (hour >= 6 && hour < 12) {
        setTimeGreeting('GÜNAYDIN • HOŞ GELDİNİZ');
      } else if (hour >= 12 && hour < 18) {
        setTimeGreeting('İYİ GÜNLER • HOŞ GELDİNİZ');
      } else if (hour >= 18 && hour < 23) {
        setTimeGreeting('İYİ AKŞAMLAR • HOŞ GELDİNİZ');
      } else {
        setTimeGreeting('İYİ GECELER • HOŞ GELDİNİZ');
      }

      const params = new URLSearchParams(window.location.search);
      const resolvedNext = getSafeNextPath(
        params.get('sonraki') || params.get('redirect')
      );
      setNextPath(resolvedNext);

      const errCode = params.get('error');
      if (errCode && OAUTH_ERROR_MESSAGES[errCode]) {
        setError(OAUTH_ERROR_MESSAGES[errCode]);
      }

      fetch('/api/auth/me', { cache: 'no-store' })
        .then((res) => res.json())
        .then((data) => {
          if (data?.user) {
            window.location.replace(resolvedNext);
          }
        })
        .catch(() => {
          // ignore
        });
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      setError('Lütfen kullanıcı adı/e-posta ve şifrenizi girin.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          rememberMe,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Giriş yapılamadı.');
        setLoading(false);
      } else {
        try {
          sessionStorage.setItem('novaforum_active_tab', '1');
          sessionStorage.removeItem('novaforum_prompt_dismissed');
          localStorage.setItem(
            'novaforum_session_pref',
            rememberMe ? 'keep' : 'ask'
          );
          if (rememberMe) {
            localStorage.setItem('novaforum_session_decided', '1');
          } else {
            localStorage.removeItem('novaforum_session_decided');
          }
        } catch {
          // ignore
        }
        window.location.href = nextPath;
      }
    } catch {
      setError('Bağlantı hatası oluştu.');
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-8">
      <div className="rounded-md border border-[#232730] bg-[#15181E] overflow-hidden">
        {/* Üst Karşılama Alanı */}
        <div className="p-6 sm:p-7 pb-5 border-b border-[#232730] bg-gradient-to-b from-[#10B981]/[0.06] to-transparent">
          <div className="text-center">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-[#10B981]/10 border border-[#10B981]/30 text-[#10B981] font-mono text-[10px] font-semibold tracking-wider mb-3">
              <Sparkles className="w-3 h-3" />
              <span>{timeGreeting}</span>
            </div>

            <h1 className="text-xl sm:text-2xl font-bold text-[#E6EDF3] tracking-tight">
              Tekrar Hoş Geldiniz!
            </h1>
            <p className="text-xs sm:text-[13px] text-[#8B949E] mt-1.5 leading-relaxed">
              Sizi yeniden aramızda görmek çok güzel. Hesabınıza oturum açarak
              tartışmalara katılabilir, sorularınıza çözüm bulabilir ve
              deneyimlerinizi paylaşabilirsiniz.
            </p>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-1.5 text-[10px] font-mono text-[#8B949E]">
            <div className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-sm bg-[#0D0F12] border border-[#232730]">
              <MessageSquare className="w-3 h-3 text-[#10B981] shrink-0" />
              <span className="truncate">Tartışma</span>
            </div>
            <div className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-sm bg-[#0D0F12] border border-[#232730]">
              <CheckCircle2 className="w-3 h-3 text-[#10B981] shrink-0" />
              <span className="truncate">Soru &amp; Çözüm</span>
            </div>
            <div className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-sm bg-[#0D0F12] border border-[#232730]">
              <Compass className="w-3 h-3 text-[#F59E0B] shrink-0" />
              <span className="truncate">Tekno Radar</span>
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-7 pt-5">

        {error && (
          <div className="mb-4 p-3 rounded-md bg-rose-500/10 border border-rose-500/30 text-xs font-medium text-rose-400">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1.5">
              Kullanıcı Adı veya E-posta
            </label>
            <input
              type="text"
              required
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="kullanici_adi veya ornek@eposta.com"
              className="w-full px-3 py-2 rounded-md text-sm font-mono bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] focus:outline-none focus:border-[#10B981]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-mono font-semibold text-[#E6EDF3]">
                Şifre
              </label>
              <Link
                href="/sifremi-unuttum"
                className="text-xs font-mono font-semibold text-[#10B981] hover:underline"
              >
                Şifremi Unuttum?
              </Link>
            </div>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••"
                className="w-full pl-3 pr-10 py-2 rounded-md text-sm font-mono bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] focus:outline-none focus:border-[#10B981]"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8B949E] hover:text-[#E6EDF3]"
                title={showPassword ? 'Şifreyi Gizle' : 'Şifreyi Göster'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <label className="flex items-start gap-2.5 pt-1 text-xs text-[#8B949E] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="mt-0.5 rounded-sm border-[#232730] bg-[#0D0F12] text-[#10B981] focus:ring-[#10B981]"
            />
            <span className="leading-snug">
              <strong className="text-[#E6EDF3]">
                Oturumu bu cihazda açık tut (Beni Hatırla)
              </strong>
              <span className="block text-[11px] text-[#8B949E] mt-0.5">
                İşaretlenmezse siteden çıkarken oturum tercihiniz sorulur veya sekme kapandığında oturum kapatılır.
              </span>
            </span>
          </label>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md text-xs sm:text-sm font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            {loading ? 'Giriş Yapılıyor...' : 'Giriş Yap'}
          </button>
        </form>

        <GoogleSignInButton label="Google ile Giriş Yap" nextPath={nextPath} />

        <div className="mt-5 p-3 rounded-md bg-[#0D0F12] border border-[#232730] text-[11px] text-[#8B949E] leading-relaxed text-center">
          🔒 Oturumunuz <strong>HttpOnly</strong> güvenli çerezlerle korunur, reklam veya takip çerezi kullanılmaz.{' '}
          <Link
            href="/gizlilik"
            className="font-mono font-semibold text-[#10B981] hover:underline"
          >
            Gizlilik &amp; Veri Şeffaflığı Politikası
          </Link>
        </div>

          <p className="mt-5 text-center text-xs text-[#8B949E]">
            Aramıza ilk kez mi katılıyorsunuz?{' '}
            <Link
              href={
                nextPath !== '/'
                  ? `/kayit?sonraki=${encodeURIComponent(nextPath)}`
                  : '/kayit'
              }
              className="font-mono font-semibold text-[#10B981] hover:underline"
            >
              Ücretsiz Kayıt Olun
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
