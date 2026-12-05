import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ShieldCheck,
  Award,
  Lock,
  ArrowLeft,
  CheckCircle2,
  AlertOctagon,
  MessageSquarePlus,
  Flag,
} from 'lucide-react';
import { getSiteSettings } from '@/lib/siteSettings';
import { LEVEL_TIERS } from '@/lib/badges';

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const fullName = `${settings.siteNamePrimary}${settings.siteNameAccent}`;
  const title = `Topluluk Kuralları, Rozetler ve Gizlilik — ${fullName}`;
  const description = `${fullName} topluluk ilkeleri, itibar puanı ve rozet sistemi rehberi ile gizlilik ve güvenlik politikası.`;
  return {
    title,
    description,
    alternates: {
      canonical: '/kurallar',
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

export default async function RulesPage() {
  const settings = await getSiteSettings();
  const fullName = `${settings.siteNamePrimary}${settings.siteNameAccent}`;

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-[#8B949E] hover:text-[#10B981] transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Foruma Dön
      </Link>

      {/* Üst Başlık */}
      <div className="rounded-md bg-[#15181E] border border-[#232730] p-5 sm:p-6 text-[#E6EDF3]">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm font-mono text-[11px] font-semibold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/40 mb-2.5">
          <ShieldCheck className="w-3.5 h-3.5" /> DOCS // RESMİ TOPLULUK PROTOKOLÜ
        </div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#E6EDF3]">
          Topluluk Kuralları, Puan Sistemi ve Gizlilik
        </h1>
        <p className="text-xs sm:text-sm text-[#8B949E] mt-1.5 max-w-2xl leading-relaxed">
          {fullName}&apos;un herkes için güvenli, üretken ve kaliteli bir bilgi paylaşım ortamı olarak kalması için uyguladığımız temel ilkeler.
        </p>
      </div>

      {/* 1. Topluluk İlkeleri */}
      <section className="rounded-md border border-[#232730] bg-[#15181E] p-5 sm:p-6 space-y-4">
        <h2 className="text-base sm:text-lg font-bold text-[#E6EDF3] flex items-center gap-2">
          <AlertOctagon className="w-4 h-4 text-rose-400" />
          1. Topluluk ve Tartışma Kuralları
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm text-[#8B949E]">
          <div className="p-4 rounded-md bg-[#0D0F12] border border-[#232730] space-y-1.5">
            <h3 className="font-bold text-[#E6EDF3]">
              Saygılı ve Yapıcı İletişim
            </h3>
            <p className="leading-relaxed">
              Küfür, hakaret, kişisel saldırı, ayrımcılık ve nefret söylemi kesinlikle yasaktır. Otomatik moderasyon filtremiz bu tür içerikleri anında engeller.
            </p>
          </div>

          <div className="p-4 rounded-md bg-[#0D0F12] border border-[#232730] space-y-1.5">
            <h3 className="font-bold text-[#E6EDF3]">
              Nitelikli Soru ve Kod Paylaşımı
            </h3>
            <p className="leading-relaxed">
              Teknik sorularınızda aldığınız hatayı ve ilgili kod parçasını Markdown kod bloğu (<code className="font-mono text-[#E6EDF3]">```</code>) içine alarak anlaşılır şekilde paylaşın.
            </p>
          </div>

          <div className="p-4 rounded-md bg-[#0D0F12] border border-[#232730] space-y-1.5">
            <h3 className="font-bold text-[#E6EDF3]">
              Spam ve Zararlı Bağlantı Yasağı
            </h3>
            <p className="leading-relaxed">
              İzinsiz ticari reklamlar, tekrarlayan spam mesajlar ve oltalama (phishing) bağlantıları paylaşan hesaplar kalıcı olarak uzaklaştırılır.
            </p>
          </div>

          <div className="p-4 rounded-md bg-[#0D0F12] border border-[#232730] space-y-1.5">
            <h3 className="font-bold text-[#E6EDF3]">
              Şikayet, Raporlama ve Çözüm İşaretleme
            </h3>
            <p className="leading-relaxed">
              Kurallara aykırı gördüğünüz içerikleri konu içindeki <strong className="text-[#E6EDF3]">Rapor Et</strong> butonuyla veya{' '}
              <Link href="/destek" className="font-mono font-semibold text-[#10B981] hover:underline">
                Destek &amp; Şikayet Merkezi
              </Link>{' '}
              üzerinden yönetime bildirebilir, çözülen konularınızda doğru yanıtı <strong className="text-[#E6EDF3]">Çözüm Seç</strong> ile işaretleyebilirsiniz.
            </p>
          </div>

          <div className="p-4 rounded-md bg-[#0D0F12] border border-[#232730] space-y-1.5 sm:col-span-2">
            <h3 className="font-bold text-[#E6EDF3]">
              Video, Medya ve Telif Hakkı (Kaynak Gösterimi) Kuralları
            </h3>
            <p className="leading-relaxed">
              Konu ve teknoloji gündemi paylaşımlarında eklenen dış videolar platformumuzda kopyalanıp barındırılmaz; yalnızca yayıncıların gömülü oynatmaya (embed) izin verdiği resmi oynatıcılar (YouTube, Vimeo, Loom vb.) kullanılır ve oynatıcı altında{' '}
              <strong className="text-[#E6EDF3]">içerik üreticisi / kaynak kanal adı ile orijinal bağlantı zorunlu olarak gösterilir</strong>. İzinsiz kopyalanmış telifli video yüklemek yasaktır; olası hak sahipliği veya telif bildirimlerinizi{' '}
              <Link href="/destek" className="font-mono font-semibold text-[#10B981] hover:underline">
                Destek &amp; Şikayet Merkezi
              </Link>{' '}
              üzerinden ilettiğinizde ilgili içerik ivedilikle kaldırılır.
            </p>
          </div>
        </div>
      </section>

      {/* 2. Şikayet, Raporlama ve Destek Merkezi Nasıl Kullanılır? */}
      <section
        id="sikayet-ve-destek"
        className="scroll-mt-24 rounded-md border border-[#232730] bg-[#15181E] p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-bold text-[#E6EDF3] flex items-center gap-2">
              <MessageSquarePlus className="w-4 h-4 text-[#10B981]" />
              2. Şikayet, Raporlama ve Destek Merkezi Nasıl Kullanılır?
            </h2>
            <p className="text-xs sm:text-sm text-[#8B949E]">
              Topluluk huzurunu korumak veya yönetime doğrudan ulaşmak için <strong className="text-[#E6EDF3]">iki farklı bildirim kanalını</strong> kullanabilirsiniz:
            </p>
          </div>
          <Link
            href="/destek"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-mono font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] transition-colors"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            Destek &amp; Şikayet Merkezine Git →
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm">
          <div className="p-4 rounded-md border border-[#232730] bg-[#0D0F12] space-y-2.5">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-sm font-mono text-[10px] font-bold bg-[#10B981] text-[#0D0F12]">
                YÖNTEM 1
              </span>
              <h3 className="font-bold text-[#E6EDF3]">
                Destek, Talep &amp; Şikayet Merkezi (/destek)
              </h3>
            </div>
            <p className="text-[#8B949E] leading-relaxed">
              Üst menüdeki veya ana sayfadaki <strong className="text-[#E6EDF3]">Destek</strong> bağlantısına tıklayarak doğrudan site yönetimine özel bilet (ticket) oluşturabilirsiniz:
            </p>
            <ol className="space-y-1.5 text-xs text-[#8B949E] list-decimal pl-4 leading-relaxed">
              <li>
                <strong className="text-[#E6EDF3]">Bildirim Türünü Seçin:</strong> Kural ihlali veya kullanıcı şikayeti için <em>Moderasyon, Şikayet &amp; İtiraz</em>; yeni özellik önerisi için <em>Yeni Kategori &amp; Özellik Talebi</em>; hesap/site hatası için <em>Teknik Destek</em> seçin.
              </li>
              <li>
                <strong className="text-[#E6EDF3]">Öncelik ve Detay Girin:</strong> İlgili konu/yorum bağlantısını veya <code className="font-mono text-[#E6EDF3]">@kullaniciadi</code> bilgisini ekleyin. Acil ihlallerde <strong className="text-[#F59E0B]">Acil / Yüksek Öncelik</strong> işaretleyin.
              </li>
              <li>
                <strong className="text-[#E6EDF3]">Yanıtı Takip Edin:</strong> Talebiniz yalnızca yöneticilere görünür. Yönetici yanıt verdiğinde <strong className="text-[#E6EDF3]">Bildirim Zili</strong> üzerinden bildirim alır ve yanıtı <code className="font-mono text-[#E6EDF3]">/destek</code> sayfasından okuyabilirsiniz.
              </li>
            </ol>
          </div>

          <div className="p-4 rounded-md border border-[#232730] bg-[#0D0F12] space-y-2.5">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-sm font-mono text-[10px] font-bold bg-[#F59E0B] text-[#0D0F12]">
                YÖNTEM 2
              </span>
              <h3 className="font-bold text-[#E6EDF3] flex items-center gap-1.5">
                Konu &amp; Yorum İçi &ldquo;Rapor Et&rdquo; Butonu
                <Flag className="w-3.5 h-3.5 text-[#F59E0B]" />
              </h3>
            </div>
            <p className="text-[#8B949E] leading-relaxed">
              Forumda okuduğunuz bir konuda veya yorumda spam, hakaret, zararlı bağlantı ya da kategori dışı paylaşım gördüğünüzde sayfadan ayrılmadan bildirebilirsiniz:
            </p>
            <ol className="space-y-1.5 text-xs text-[#8B949E] list-decimal pl-4 leading-relaxed">
              <li>
                İlgili konunun veya yorumun altındaki <strong className="text-[#E6EDF3]">Rapor Et</strong> butonuna tıklayın.
              </li>
              <li>
                Açılan pencerede ihlal nedenini (Spam, Hakaret/Küfür, Yanlış Kategori, Zararlı İçerik vb.) kısaca seçip gönderin.
              </li>
              <li>
                Raporunuz doğrudan yönetim moderasyon ekranına düşer ve incelenerek gerekli işlem uygulanır.
              </li>
            </ol>
          </div>
        </div>
      </section>

      {/* 3. İtibar Puanı ve Seviye Sistemi */}
      <section className="rounded-md border border-[#232730] bg-[#15181E] p-5 sm:p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="text-base sm:text-lg font-bold text-[#E6EDF3] flex items-center gap-2">
            <Award className="w-4 h-4 text-[#F59E0B]" />
            3. İtibar Puanı, Seviyeler ve Rozet Sistemi Nasıl Çalışır?
          </h2>
          <p className="text-xs sm:text-sm text-[#8B949E]">
            Her yeni üye <strong className="text-[#E6EDF3]">0 Puan (Seviye 1)</strong> ile başlar. Tüm puanlamalar kolay takip edilebilmesi için <strong className="text-[#E6EDF3]">5 ve 10&apos;un katları</strong> şeklinde hesaplanır.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs sm:text-sm">
          <div className="p-3.5 rounded-md border border-[#232730] bg-[#0D0F12]">
            <span className="text-lg font-mono font-bold text-[#10B981]">
              +10 Puan
            </span>
            <p className="font-bold text-[#E6EDF3] mt-1">
              Yeni Konu Açmak
            </p>
            <p className="text-xs text-[#8B949E] mt-0.5">
              Toplulukta yeni bir tartışma veya teknik soru başlattığınızda kazanılır.
            </p>
          </div>

          <div className="p-3.5 rounded-md border border-[#232730] bg-[#0D0F12]">
            <span className="text-lg font-mono font-bold text-[#3B82F6]">
              +5 Puan
            </span>
            <p className="font-bold text-[#E6EDF3] mt-1">
              Yorum / Yanıt Yazmak
            </p>
            <p className="text-xs text-[#8B949E] mt-0.5">
              Forum konularına veya teknoloji haberlerine yaptığınız her katkı için verilir.
            </p>
          </div>

          <div className="p-3.5 rounded-md border border-[#232730] bg-[#0D0F12]">
            <span className="text-lg font-mono font-bold text-[#F59E0B]">
              +5 Puan
            </span>
            <p className="font-bold text-[#E6EDF3] mt-1">
              Beğeni (Faydalı Oy) Almak
            </p>
            <p className="text-xs text-[#8B949E] mt-0.5">
              Konunuz veya yorumunuz başka bir üye tarafından beğenildiğinde kazanılır.
            </p>
          </div>

          <div className="p-3.5 rounded-md border border-[#232730] bg-[#0D0F12]">
            <span className="text-lg font-mono font-bold text-[#10B981]">
              +25 Puan
            </span>
            <p className="font-bold text-[#E6EDF3] mt-1">
              Kabul Edilen Çözüm
            </p>
            <p className="text-xs text-[#8B949E] mt-0.5">
              Yanıtınız konu sahibi tarafından doğru çözüm olarak onaylandığında kazanılır.
            </p>
          </div>
        </div>

        <div className="space-y-2.5 pt-1">
          <h3 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#8B949E]">
            TOPLULUK SEVİYE (RÜTBE) BASAMAKLARI
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
            {LEVEL_TIERS.map((tier) => (
              <div
                key={tier.level}
                className="p-3.5 rounded-md border border-[#232730] bg-[#0D0F12] flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1 font-mono">
                    <span
                      className="px-2 py-0.5 rounded-sm text-[10px] font-bold bg-[#15181E] border border-[#232730]"
                      style={{ color: tier.color }}
                    >
                      Lv.{tier.level}
                    </span>
                    <span className="text-[10px] font-semibold text-[#8B949E]">
                      {tier.level === 5
                        ? `${tier.minPoints}+ p`
                        : `${tier.minPoints}–${tier.nextLevelPoints - 1} p`}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-[#E6EDF3] mt-1">
                    {tier.title}
                  </p>
                </div>
                <p className="text-[11px] text-[#8B949E] mt-1.5 leading-snug">
                  {tier.description}
                </p>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-[#8B949E] pt-1">
            * Adil sıralama ilkesi gereği; bir beğeni geri çekildiğinde (-5p) veya çözüm işareti kaldırıldığında (-25p) ilgili puan otomatik olarak dengelenir.
          </p>
        </div>
      </section>

      {/* 4. Güvenlik ve Gizlilik */}
      <section
        id="gizlilik"
        className="scroll-mt-24 rounded-md border border-[#232730] bg-[#15181E] p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-bold text-[#E6EDF3] flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#10B981]" />
            4. Veri Güvenliği, Şeffaflık ve Gizlilik İlkeleri
          </h2>
          <Link
            href="/gizlilik"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono font-semibold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/35 hover:bg-[#10B981]/25 transition-colors"
          >
            Detaylı Gizlilik &amp; KVKK Politikası →
          </Link>
        </div>

        <ul className="space-y-2.5 text-xs sm:text-sm text-[#8B949E] leading-relaxed">
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
            <span>
              <strong className="text-[#E6EDF3]">Hangi Veriyi Neden İstiyoruz?:</strong> Görünen adınız ve kullanıcı adınız yalnızca forum paylaşımlarınızda yazar kimliğinizin görünmesi ve <code className="font-mono text-[#E6EDF3]">@etiketleme</code> bildirimleri için kullanılır. Telefon numarası veya ev adresi gibi kişisel veriler asla talep edilmez.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
            <span>
              <strong className="text-[#E6EDF3]">E-posta Gizliliği:</strong> E-posta adresiniz diğer kullanıcılara veya profil sayfanızda <strong className="text-[#E6EDF3]">kesinlikle gösterilmez</strong>; yalnızca giriş, şifre sıfırlama ve hesap güvenliği için kullanılır, üçüncü taraflarla paylaşılmaz.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
            <span>
              <strong className="text-[#E6EDF3]">Bcrypt Şifreleme &amp; HttpOnly Çerezler:</strong> Şifreleriniz veritabanında açık metin olarak tutulmaz; <strong className="text-[#E6EDF3]">bcrypt</strong> kriptografik özetleme ile korunur. Oturum anahtarları (JWT) yalnızca sunucu tarafından okunabilen <strong className="text-[#E6EDF3]">HttpOnly</strong> güvenli çerezlerde saklanır ve reklam/takip çerezi kullanılmaz.
            </span>
          </li>
        </ul>
      </section>
    </div>
  );
}
