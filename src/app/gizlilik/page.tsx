import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ShieldCheck,
  Lock,
  Eye,
  EyeOff,
  Database,
  Cookie,
  UserCheck,
  ArrowLeft,
  CheckCircle2,
  Server,
  FileText,
  KeyRound,
  Scale,
} from 'lucide-react';
import { getSiteSettings } from '@/lib/siteSettings';

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const fullName = `${settings.siteNamePrimary}${settings.siteNameAccent}`;
  const title = `Gizlilik Politikası, KVKK ve Veri Şeffaflığı — ${fullName}`;
  const description = `${fullName} üzerinde hangi verilerin hangi amaçla istendiği, nasıl şifrelendiği, çerez politikası ve KVKK kapsamındaki kullanıcı haklarınız.`;
  return {
    title,
    description,
    alternates: {
      canonical: '/gizlilik',
    },
    openGraph: {
      title,
      description,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export default async function PrivacyPolicyPage() {
  const settings = await getSiteSettings();
  const fullName = `${settings.siteNamePrimary}${settings.siteNameAccent}`;

  const dataItems = [
    {
      field: 'Ad Soyad / Görünen İsim',
      purpose:
        'Açtığınız konularda, yazdığınız yorumlarda ve topluluk liderlik tablosunda yazar kimliğinizin görünmesi için istenir. Gerçek adınız yerine dilediğiniz bir rumuz da kullanabilirsiniz.',
      visibility: 'Herkese Açık (Profil & Paylaşımlar)',
      isPublic: true,
      storage: 'Profil ayarlarından her zaman değiştirilebilir.',
    },
    {
      field: 'Kullanıcı Adı (@username)',
      purpose:
        'Size özel profil adresinizin (/kullanici/kullanici_adi) oluşturulması ve tartışmalarda @kullanici_adi şeklinde etiketlendiğinizde anlık bildirim alabilmeniz için kullanılır.',
      visibility: 'Herkese Açık (Tekil Kimlik)',
      isPublic: true,
      storage: '3–24 karakter arası küçük harf, rakam ve alt çizgi.',
    },
    {
      field: 'E-posta Adresi',
      purpose:
        'Hesabınızın size ait olduğunu doğrulamak, mükerrer (sahte) kayıtları önlemek, Google OAuth girişlerini eşleştirmek ve şifrenizi unuttuğunuzda sıfırlama kodu göndermek için istenir.',
      visibility: 'Tamamen Gizli (Kimseye Gösterilmez)',
      isPublic: false,
      storage:
        'Diğer üyelere asla gösterilmez; reklam veya üçüncü taraflarla paylaşılmaz.',
    },
    {
      field: 'Hesap Şifresi',
      purpose:
        'Hesabınıza yalnızca sizin erişebilmenizi sağlamak için istenir.',
      visibility: 'Şifrelenmiş (Yöneticiler Dahil Kimse Göremez)',
      isPublic: false,
      storage:
        'Açık metin olarak kaydedilmez; Bcrypt (Salt + Hash) algoritmasıyla tek yönlü özetlenir.',
    },
    {
      field: 'Biyografi (Hakkımda) & Profil Rengi',
      purpose:
        'Tamamen isteğe bağlıdır. Uzmanlık alanlarınızı, ilgi duyduğunuz teknolojileri ve görsel profil temanızı topluluğa tanıtmanız için sunulur.',
      visibility: 'Herkese Açık (İsteğe Bağlı)',
      isPublic: true,
      storage: 'Boş bırakılabilir veya istenildiği zaman silinebilir.',
    },
    {
      field: 'Konular, Yorumlar, Beğeniler ve Anket Oyları',
      purpose:
        'Topluluk içi bilgi paylaşımı, doğru çözümlerin (+15 puan) işaretlenmesi ve katkılarınızın İtibar Puanı / Rozet olarak ödüllendirilmesi için işlenir.',
      visibility: 'Konu/Yorumlar Açık • Anket Tercihi Anonim',
      isPublic: true,
      storage:
        'Anketlerde hangi şıkka oy verdiğiniz diğer kullanıcılara gösterilmez; yalnızca toplam yüzdelik sonuç yansıtılır.',
    },
    {
      field: 'IP Adresi & İstek Kaynağı (Origin)',
      purpose:
        'Kaba kuvvet (Brute-Force) şifre denemelerini, otomatik bot saldırılarını, spam/flood gönderimlerini ve CSRF (Siteler Arası İstek Sahtekarlığı) saldırılarını önlemek için kontrol edilir.',
      visibility: 'Yalnızca Güvenlik Katmanı (Gizli)',
      isPublic: false,
      storage:
        'Hız sınırı (Rate Limiting) kontrolü için sunucu belleğinde (RAM) geçici olarak tutulur; reklam takibi için kullanılmaz.',
    },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8B949E] hover:text-[#10B981] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Foruma Dön
        </Link>

        <Link
          href="/kurallar"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#10B981] hover:underline"
        >
          <FileText className="w-3.5 h-3.5" />
          Topluluk Kuralları &amp; Rozet Rehberi
        </Link>
      </div>

      {/* Üst Hero Banner */}
      <div className="rounded-md bg-[#15181E] p-5 sm:p-7 text-[#E6EDF3] border border-[#232730]">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm font-mono text-[11px] font-semibold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/40">
            <ShieldCheck className="w-3.5 h-3.5" /> PRIVACY // %100 VERİ ŞEFFAFLIĞI &amp; GİZLİLİK TAAHHÜDÜ
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#E6EDF3]">
            Gizlilik Politikası, KVKK Aydınlatma Metni ve Veri Rehberi
          </h1>
          <p className="text-xs sm:text-sm text-[#8B949E] max-w-2xl leading-relaxed">
            {fullName} olarak kullanıcılarımızın gizliliğine en üst düzeyde saygı duyuyoruz. Sitemizde hangi bilginin ne amaçla istendiğini, nasıl korunduğunu ve verileriniz üzerindeki tüm haklarınızı hiçbir soru işareti kalmayacak şekilde aşağıda inceleyebilirsiniz.
          </p>

          {/* Hızlı Bölüm Bağlantıları */}
          <div className="pt-2 flex flex-wrap gap-2 font-mono">
            <a
              href="#veri-tablosu"
              className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#0D0F12] hover:border-[#10B981]/60 text-[#E6EDF3] border border-[#232730] transition-colors"
            >
              01. Veri Envanteri
            </a>
            <a
              href="#cerezler"
              className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#0D0F12] hover:border-[#10B981]/60 text-[#E6EDF3] border border-[#232730] transition-colors"
            >
              02. Çerez Politikası
            </a>
            <a
              href="#guvenlik"
              className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#0D0F12] hover:border-[#10B981]/60 text-[#E6EDF3] border border-[#232730] transition-colors"
            >
              03. Güvenlik Mimarisi
            </a>
            <a
              href="#kvkk"
              className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#0D0F12] hover:border-[#10B981]/60 text-[#E6EDF3] border border-[#232730] transition-colors"
            >
              04. KVKK Hakları
            </a>
          </div>
        </div>
      </div>

      {/* BÖLÜM 1: HANGİ VERİYİ NEDEN İSTİYORUZ? */}
      <section
        id="veri-tablosu"
        className="scroll-mt-24 rounded-md border border-[#232730] bg-[#15181E] p-5 sm:p-6 space-y-4"
      >
        <div className="space-y-1">
          <h2 className="text-base sm:text-lg font-bold text-[#E6EDF3] flex items-center gap-2">
            <Database className="w-4 h-4 text-[#10B981]" />
            1. Hangi Veriyi Neden İstiyoruz? (Açık Veri Envanteri)
          </h2>
          <p className="text-xs sm:text-sm text-[#8B949E] leading-relaxed">
            {fullName}, veri minimizasyonu ilkesini benimser; yalnızca forumun çalışması için zorunlu olan verileri talep eder. Telefon numarası, T.C. kimlik numarası veya ev adresi gibi hassas kişisel veriler <strong className="text-[#E6EDF3]">asla talep edilmez</strong>.
          </p>
        </div>

        <div className="space-y-2.5">
          {dataItems.map((item) => (
            <div
              key={item.field}
              className="p-4 rounded-md border border-[#232730] bg-[#0D0F12] space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#E6EDF3]">
                  {item.field}
                </h3>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm font-mono text-[10px] font-semibold border ${
                    item.isPublic
                      ? 'bg-[#3B82F6]/10 text-[#3B82F6] border-[#3B82F6]/30'
                      : 'bg-[#10B981]/10 text-[#10B981] border-[#10B981]/30'
                  }`}
                >
                  {item.isPublic ? (
                    <Eye className="w-3 h-3" />
                  ) : (
                    <EyeOff className="w-3 h-3" />
                  )}
                  {item.visibility}
                </span>
              </div>

              <p className="text-xs sm:text-sm text-[#8B949E] leading-relaxed">
                <strong className="text-[#E6EDF3]">İstenme Amacı:</strong> {item.purpose}
              </p>

              <p className="text-[11px] sm:text-xs font-mono text-[#8B949E] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                <span>
                  <strong className="text-[#E6EDF3]">Saklama &amp; Kontrol:</strong> {item.storage}
                </span>
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* BÖLÜM 2: ÇEREZ (COOKIE) VE YEREL DEPOLAMA POLİTİKASI */}
      <section
        id="cerezler"
        className="scroll-mt-24 rounded-md border border-[#232730] bg-[#15181E] p-5 sm:p-6 space-y-4"
      >
        <h2 className="text-base sm:text-lg font-bold text-[#E6EDF3] flex items-center gap-2">
          <Cookie className="w-4 h-4 text-[#F59E0B]" />
          2. Çerez (Cookie) ve Tarayıcı Depolama Politikası
        </h2>

        <p className="text-xs sm:text-sm text-[#8B949E] leading-relaxed">
          Sitemizde <strong className="text-[#E6EDF3]">üçüncü taraf reklam, davranışsal profilleme veya çapraz site takip çerezleri (Tracking Cookies) KULLANILMAMAKTADIR</strong>. Yalnızca sitenin temel işlevselliği için zorunlu olan aşağıdaki 2 teknik kayıt kullanılır:
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="p-4 rounded-md border border-[#232730] bg-[#0D0F12] space-y-2">
            <div className="flex items-center justify-between gap-2 font-mono">
              <span className="px-2 py-0.5 rounded-sm text-xs font-bold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
                novaforum_session
              </span>
              <span className="text-[10px] font-semibold text-[#10B981]">
                Zorunlu Oturum Çerezi
              </span>
            </div>
            <p className="text-xs text-[#8B949E] leading-relaxed">
              Giriş yaptığınızda her sayfa geçişinde tekrar şifre girmemeniz için kullanılır. <code className="font-mono text-[#E6EDF3]">HttpOnly</code>, <code className="font-mono text-[#E6EDF3]">SameSite=Lax</code> ve <code className="font-mono text-[#E6EDF3]">Secure</code> bayraklarıyla korunur; çıkış yaptığınızda anında silinir.
            </p>
          </div>

          <div className="p-4 rounded-md border border-[#232730] bg-[#0D0F12] space-y-2">
            <div className="flex items-center justify-between gap-2 font-mono">
              <span className="px-2 py-0.5 rounded-sm text-xs font-bold bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30">
                theme (localStorage)
              </span>
              <span className="text-[10px] font-semibold text-[#8B949E]">
                Görünüm Tercihi
              </span>
            </div>
            <p className="text-xs text-[#8B949E] leading-relaxed">
              Seçtiğiniz görünüm tercihini yalnızca kendi tarayıcınızda hatırlar; sunucuya gönderilmez.
            </p>
          </div>
        </div>
      </section>

      {/* BÖLÜM 3: TEKNİK VERİ GÜVENLİĞİ MİMARİSİ */}
      <section
        id="guvenlik"
        className="scroll-mt-24 rounded-md border border-[#232730] bg-[#15181E] p-5 sm:p-6 space-y-4"
      >
        <h2 className="text-base sm:text-lg font-bold text-[#E6EDF3] flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#10B981]" />
          3. Verilerinizi Nasıl Koruyoruz? (Teknik Güvenlik Mimarisi)
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm text-[#8B949E]">
          <div className="p-4 rounded-md bg-[#0D0F12] border border-[#232730] space-y-1.5">
            <h3 className="font-bold text-[#E6EDF3] flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-[#10B981]" />
              Bcrypt Kriptografik Şifreleme
            </h3>
            <p className="leading-relaxed">
              Parolalarınız veritabanına kaydedilmeden önce tuzlama (salting) ve 10 turlu <strong className="text-[#E6EDF3]">bcrypt</strong> özetleme işleminden geçer. Veritabanı yöneticileri dahi şifrenizi göremez.
            </p>
          </div>

          <div className="p-4 rounded-md bg-[#0D0F12] border border-[#232730] space-y-1.5">
            <h3 className="font-bold text-[#E6EDF3] flex items-center gap-1.5">
              <Server className="w-4 h-4 text-[#10B981]" />
              Satır Düzeyinde Güvenlik (RLS) &amp; SQL Koruması
            </h3>
            <p className="leading-relaxed">
              Tüm veritabanı sorguları parametreli <strong className="text-[#E6EDF3]">Prisma ORM</strong> katmanından geçer ve <strong className="text-[#E6EDF3]">Row Level Security (RLS)</strong> ile dış erişime kapatılmıştır.
            </p>
          </div>

          <div className="p-4 rounded-md bg-[#0D0F12] border border-[#232730] space-y-1.5">
            <h3 className="font-bold text-[#E6EDF3] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#F59E0B]" />
              XSS, SVG ve Zararlı Kod Filtresi
            </h3>
            <p className="leading-relaxed">
              Markdown içeriklerinde çalıştırılabilir <code className="font-mono text-[#E6EDF3]">javascript:</code> bağlantıları ve <code className="font-mono text-[#E6EDF3]">image/svg+xml</code> betikleri otomatik olarak reddedilir.
            </p>
          </div>

          <div className="p-4 rounded-md bg-[#0D0F12] border border-[#232730] space-y-1.5">
            <h3 className="font-bold text-[#E6EDF3] flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-rose-400" />
              Brute-Force (Kaba Kuvvet) Kilidi
            </h3>
            <p className="leading-relaxed">
              Hesabınıza üst üste 5 kez hatalı şifre girildiğinde ilgili hesap otomatik olarak 15 dakika boyunca korumaya alınır.
            </p>
          </div>
        </div>
      </section>

      {/* BÖLÜM 4: KVKK KAPSAMINDA KULLANICI HAKLARI */}
      <section
        id="kvkk"
        className="scroll-mt-24 rounded-md border border-[#232730] bg-[#15181E] p-5 sm:p-6 space-y-4"
      >
        <h2 className="text-base sm:text-lg font-bold text-[#E6EDF3] flex items-center gap-2">
          <Scale className="w-4 h-4 text-[#10B981]" />
          4. KVKK Kapsamında Haklarınız ve Veri Kontrolü
        </h2>

        <p className="text-xs sm:text-sm text-[#8B949E] leading-relaxed">
          6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) ve genel veri koruma ilkeleri uyarınca topluluk üyelerimiz aşağıdaki haklara sahiptir:
        </p>

        <ul className="space-y-2.5 text-xs sm:text-sm text-[#8B949E] leading-relaxed">
          <li className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
            <span>
              <strong className="text-[#E6EDF3]">Bilgilerinizi Anında Güncelleme Hakkı:</strong> Profil sayfanızda yer alan <em>&ldquo;Profili &amp; Fotoğrafı Düzenle&rdquo;</em> butonu üzerinden görünen adınızı, e-posta adresinizi, biyografinizi ve şifrenizi dilediğiniz an değiştirebilirsiniz.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
            <span>
              <strong className="text-[#E6EDF3]">Paylaşımlarınızı Düzenleme ve Silme Hakkı:</strong> Açtığınız konuları ve yazdığınız tüm yorumları kendi profilinizden veya ilgili konu sayfasından doğrudan düzenleyebilir ya da kalıcı olarak silebilirsiniz.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
            <span>
              <strong className="text-[#E6EDF3]">Üçüncü Taraflarla Paylaşılmama Garantisi:</strong> Kayıtlı e-posta adresiniz ve hesap bilgileriniz hiçbir koşulda reklam ağlarına veya üçüncü taraflara satılmaz ve aktarılmaz.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
            <span>
              <strong className="text-[#E6EDF3]">Unutulma ve Hesap Silme Hakkı:</strong> Hesabınızın ve ilişkili tüm verilerinizin sistemden tamamen kaldırılmasını talep etmek için <Link href="/destek" className="font-mono font-semibold text-[#10B981] hover:underline">Destek Merkezi</Link> üzerinden ulaşabilirsiniz.
            </span>
          </li>
        </ul>
      </section>
    </div>
  );
}

