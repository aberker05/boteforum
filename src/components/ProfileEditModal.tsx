'use client';

import React, { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  Edit2,
  X,
  Check,
  Lock,
  User,
  Camera,
  Trash2,
} from 'lucide-react';
import {
  UserAvatar,
  parseAvatarValue,
  formatAvatarValue,
  compressAvatarFile,
} from './UserAvatar';

const COLORS = [
  '#6366f1',
  '#ec4899',
  '#10b981',
  '#f59e0b',
  '#3b82f6',
  '#8b5cf6',
  '#14b8a6',
  '#f43f5e',
];

interface ProfileEditModalProps {
  initialDisplayName: string;
  initialEmail?: string;
  initialBio: string;
  initialColor: string;
}

export function ProfileEditModal({
  initialDisplayName,
  initialEmail = '',
  initialBio,
  initialColor,
}: ProfileEditModalProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const parsedInitial = parseAvatarValue(initialColor);

  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'profile' | 'security'>('profile');

  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [email, setEmail] = useState(initialEmail);
  const [bio, setBio] = useState(initialBio);
  const [baseColor, setBaseColor] = useState(parsedInitial.color);
  const [avatarImageUrl, setAvatarImageUrl] = useState(parsedInitial.imageUrl);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const combinedAvatarValue = formatAvatarValue(baseColor, avatarImageUrl);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploadingPhoto(true);
    try {
      const compressed = await compressAvatarFile(file);
      setAvatarImageUrl(compressed);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Fotoğraf yüklenirken bir hata oluştu.'
      );
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (tab === 'security') {
      if (!currentPassword || !newPassword) {
        setError('Lütfen mevcut ve yeni şifrenizi girin.');
        return;
      }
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
    }

    setSaving(true);
    try {
      const payload =
        tab === 'profile'
          ? {
              displayName,
              email,
              bio,
              avatarColor: combinedAvatarValue,
            }
          : { currentPassword, newPassword };

      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Güncelleme başarısız oldu.');
      } else {
        if (tab === 'security') {
          setCurrentPassword('');
          setNewPassword('');
          setConfirmPassword('');
          setSuccessMsg('Şifreniz başarıyla güncellendi.');
        } else {
          setOpen(false);
          router.refresh();
        }
      }
    } catch {
      setError('Bir bağlantı hatası oluştu.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          const fresh = parseAvatarValue(initialColor);
          setDisplayName(initialDisplayName);
          setEmail(initialEmail);
          setBio(initialBio);
          setBaseColor(fresh.color);
          setAvatarImageUrl(fresh.imageUrl);
          setError('');
          setSuccessMsg('');
          setOpen(true);
        }}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-mono font-semibold border border-[#232730] bg-[#0D0F12] text-[#E6EDF3] hover:border-[#10B981]/60 hover:text-[#10B981] transition-colors cursor-pointer"
      >
        <Edit2 className="w-3.5 h-3.5" />
        Profili &amp; Fotoğrafı Düzenle
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-md border border-[#232730] bg-[#15181E] p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base sm:text-lg font-bold text-[#E6EDF3]">
                Hesap &amp; Profil Ayarları
              </h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-md text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#0D0F12]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Sekmeler */}
            <div className="grid grid-cols-2 gap-1.5 p-1 mb-4 rounded-md bg-[#0D0F12] border border-[#232730]">
              <button
                type="button"
                onClick={() => {
                  setTab('profile');
                  setError('');
                  setSuccessMsg('');
                }}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-sm text-xs font-mono font-semibold transition-colors cursor-pointer ${
                  tab === 'profile'
                    ? 'bg-[#10B981] text-[#0D0F12]'
                    : 'text-[#8B949E] hover:text-[#E6EDF3]'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                Profil &amp; Fotoğraf
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('security');
                  setError('');
                  setSuccessMsg('');
                }}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-sm text-xs font-mono font-semibold transition-colors cursor-pointer ${
                  tab === 'security'
                    ? 'bg-[#10B981] text-[#0D0F12]'
                    : 'text-[#8B949E] hover:text-[#E6EDF3]'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                Şifre Değiştir
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-md bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400">
                {error}
              </div>
            )}

            {successMsg && (
              <div className="mb-4 p-3 rounded-md bg-[#10B981]/10 border border-[#10B981]/30 text-xs text-[#10B981]">
                {successMsg}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              {tab === 'profile' ? (
                <>
                  {/* Profil Fotoğrafı Yükleme Bölümü */}
                  <div className="p-3.5 rounded-md border border-[#232730] bg-[#0D0F12] flex items-center gap-4">
                    <UserAvatar
                      name={displayName || initialDisplayName}
                      avatar={combinedAvatarValue}
                      className="w-16 h-16 rounded-md text-2xl border border-[#232730]"
                    />
                    <div className="flex-1 min-w-0 space-y-2">
                      <p className="text-xs font-mono font-bold text-[#E6EDF3]">
                        Profil Fotoğrafı
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          onChange={handlePhotoUpload}
                          className="hidden"
                        />
                        <button
                          type="button"
                          disabled={uploadingPhoto}
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] transition-colors cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          {uploadingPhoto ? 'İşleniyor...' : 'Fotoğraf Seç'}
                        </button>
                        {avatarImageUrl && (
                          <button
                            type="button"
                            onClick={() => setAvatarImageUrl('')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-mono font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Kaldır
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-[#8B949E]">
                        Otomatik kare (1:1) kırpılır ve sıkıştırılır.
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1.5">
                      Görünen Ad Soyad
                    </label>
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full px-3 py-2 rounded-md text-sm bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] focus:outline-none focus:border-[#10B981]"
                    />
                    <p className="mt-1 text-[11px] text-[#8B949E]">
                      Konu ve yorumlarınızda yazar adı olarak herkese açık görünür.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1.5">
                      E-posta Adresi
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-3 py-2 rounded-md text-sm font-mono bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] focus:outline-none focus:border-[#10B981]"
                    />
                    <p className="mt-1 text-[11px] text-[#10B981]">
                      🔒 Gizlidir; profil sayfanızda diğer üyelere asla gösterilmez.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1.5">
                      Hakkımda (Biyografi)
                    </label>
                    <textarea
                      rows={3}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Kendinizden ve ilgi alanlarınızdan kısaca bahsedin..."
                      className="w-full px-3 py-2 rounded-md text-sm bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
                    />
                    <p className="mt-1 text-[11px] text-[#8B949E]">
                      İsteğe bağlıdır. Profil sayfanızda topluluk üyelerine görünür.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-2">
                      Varsayılan Avatar Rengi (Fotoğraf yoksa görünür)
                    </label>
                    <div className="flex items-center gap-2">
                      {COLORS.map((color) => (
                        <button
                          key={color}
                          type="button"
                          onClick={() => setBaseColor(color)}
                          className="w-7 h-7 rounded-sm flex items-center justify-center text-white border border-[#232730] transition-transform hover:scale-105 cursor-pointer"
                          style={{ backgroundColor: color }}
                        >
                          {baseColor === color && <Check className="w-3.5 h-3.5" />}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1.5">
                      Mevcut Şifreniz
                    </label>
                    <input
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3 py-2 rounded-md text-sm font-mono bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1.5">
                      Yeni Şifre (En az 8 karakter, harf ve rakam)
                    </label>
                    <input
                      type="password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3 py-2 rounded-md text-sm font-mono bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1.5">
                      Yeni Şifre (Tekrar)
                    </label>
                    <input
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3 py-2 rounded-md text-sm font-mono bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
                    />
                  </div>
                </>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="px-3.5 py-2 rounded-md text-xs font-mono font-semibold bg-[#0D0F12] border border-[#232730] text-[#8B949E] hover:text-[#E6EDF3]"
                >
                  Kapat
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-md text-xs font-mono font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] disabled:opacity-50 cursor-pointer"
                >
                  {saving
                    ? 'Kaydediliyor...'
                    : tab === 'profile'
                    ? 'Profili Güncelle'
                    : 'Şifreyi Güncelle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
