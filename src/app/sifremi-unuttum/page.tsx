'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  KeyRound,
  ArrowLeft,
  CheckCircle2,
  ShieldCheck,
  Send,
  Eye,
  EyeOff,
  Mail,
} from 'lucide-react';

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<'request' | 'verify' | 'done'>('request');

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');

  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim().toLowerCase(),
          email: email.trim().toLowerCase(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Hesap doğrulanamadı.');
      } else {
        setStep('verify');
      }
    } catch {
      setError('Sunucu ile bağlantı kurulamadı.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (newPassword !== confirmPassword) {
      setError('Yeni şifreler birbiriyle eşleşmiyor.');
      return;
    }

    if (newPassword.length < 8) {
      setError('Güvenliğiniz için yeni şifreniz en az 8 karakter olmalıdır.');
      return;
    }

    if (!/[a-zA-ZğüşöçıİĞÜŞÖÇ]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setError('Yeni şifreniz en az bir harf ve en az bir rakam içermelidir.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          code: code.trim(),
          newPassword,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Şifre sıfırlanamadı.');
      } else {
        setStep('done');
      }
    } catch {
      setError('Sunucu ile bağlantı kurulamadı.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-8">
      <div className="mb-4">
        <Link
          href="/giris"
          className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-[#8B949E] hover:text-[#10B981] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Giriş Ekranına Dön
        </Link>
      </div>

      <div className="rounded-md border border-[#232730] bg-[#15181E] overflow-hidden">
        <div className="p-6 sm:p-7 pb-5 border-b border-[#232730] bg-gradient-to-b from-[#10B981]/[0.06] to-transparent text-center">
          <div className="w-10 h-10 rounded-md bg-[#0D0F12] border border-[#232730] text-[#10B981] flex items-center justify-center mx-auto mb-3">
            <KeyRound className="w-5 h-5" />
          </div>
          <h1 className="text-xl font-bold text-[#E6EDF3] tracking-tight">
            Şifremi Unuttum
          </h1>
          <p className="text-xs text-[#8B949E] mt-1 leading-relaxed">
            {step === 'request' &&
              'Hesabınızı doğrulayarak kayıtlı e-posta adresinize tek kullanımlık sıfırlama kodu gönderin'}
            {step === 'verify' &&
              'E-postanıza gelen 6 haneli doğrulama kodunu ve yeni şifrenizi girin'}
            {step === 'done' &&
              'Şifreniz güvenli bir şekilde güncellendi ve eski oturumlar sonlandırıldı'}
          </p>

          {/* Adım Göstergesi */}
          <div className="grid grid-cols-2 gap-2 mt-4">
            <div
              className={`h-1 rounded-xs transition-colors ${
                step === 'request' || step === 'verify' || step === 'done'
                  ? 'bg-[#10B981]'
                  : 'bg-[#232730]'
              }`}
            />
            <div
              className={`h-1 rounded-xs transition-colors ${
                step === 'verify' || step === 'done'
                  ? 'bg-[#10B981]'
                  : 'bg-[#232730]'
              }`}
            />
          </div>
        </div>

        <div className="p-6 sm:p-7 pt-5">
          {error && (
            <div className="mb-4 p-3 rounded-md bg-rose-500/10 border border-rose-500/30 text-xs font-medium text-rose-400">
              {error}
            </div>
          )}

          {step === 'request' && (
            <form onSubmit={handleRequestCode} className="space-y-4">
              <div>
                <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1.5">
                  Kullanıcı Adınız
                </label>
                <input
                  type="text"
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="kullanici_adi"
                  className="w-full px-3 py-2 rounded-md text-sm font-mono bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
                />
              </div>

              <div>
                <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1.5">
                  Kayıtlı E-posta Adresiniz
                </label>
                <input
                  type="email"
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ornek@eposta.com"
                  className="w-full px-3 py-2 rounded-md text-sm font-mono bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
                />
                <p className="mt-1.5 text-[11px] text-[#8B949E] leading-relaxed">
                  Başka kişilerin hesabınıza izinsiz sıfırlama talebi göndermesini önlemek amacıyla kullanıcı adınız ve kayıtlı e-posta adresiniz birlikte doğrulanır.
                </p>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md text-xs sm:text-sm font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {loading ? 'Kontrol Ediliyor...' : 'Doğrulama Kodu Gönder'}
              </button>
            </form>
          )}

          {step === 'verify' && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div className="p-3 rounded-md bg-[#10B981]/10 border border-[#10B981]/30 text-xs text-[#E6EDF3] leading-relaxed flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                <span>
                  6 haneli doğrulama kodunuz <strong className="font-mono text-[#10B981]">{email}</strong> adresine gönderildi (15 dakika geçerlidir). Gelen kutunuzu ve Spam/Gereksiz klasörünü kontrol edin.
                </span>
              </div>

              <div>
                <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1.5">
                  6 Haneli Doğrulama Kodu
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                  placeholder="123456"
                  className="w-full px-3 py-2 rounded-md text-sm font-mono tracking-widest bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
                />
              </div>

              <div>
                <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1.5">
                  Yeni Şifre (En az 8 karakter, harf ve rakam)
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-3 pr-10 py-2 rounded-md text-sm font-mono bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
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

              <div>
                <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1.5">
                  Yeni Şifre (Tekrar)
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 rounded-md text-sm font-mono bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep('request');
                    setError('');
                  }}
                  className="px-4 py-2.5 rounded-md text-xs font-mono font-semibold bg-[#0D0F12] border border-[#232730] text-[#8B949E] hover:text-[#E6EDF3] hover:border-[#30363D] transition-colors cursor-pointer"
                >
                  Geri
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md text-xs sm:text-sm font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {loading ? 'Güncelleniyor...' : 'Şifremi Sıfırla'}
                </button>
              </div>
            </form>
          )}

          {step === 'done' && (
            <div className="text-center space-y-4 py-2">
              <div className="w-12 h-12 rounded-md bg-[#10B981]/10 border border-[#10B981]/30 text-[#10B981] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-bold text-[#E6EDF3]">
                  Şifreniz Başarıyla Değiştirildi!
                </h3>
                <p className="text-xs text-[#8B949E] leading-relaxed">
                  Güvenliğiniz için diğer cihazlardaki eski oturumlarınız geçersiz kılındı. Artık yeni şifrenizle giriş yapabilirsiniz.
                </p>
              </div>
              <Link
                href="/giris"
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md text-xs sm:text-sm font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] transition-colors"
              >
                Giriş Sayfasına Git
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
