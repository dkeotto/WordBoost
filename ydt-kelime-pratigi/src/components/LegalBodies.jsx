import React from "react";

/** Gizlilik metni — PrivacyPage ve SiteInfoPage (sekme) ortak */
export const PRIVACY_UPDATED = "23 Aralık 2026";
export const PRIVACY_CONTACT_EMAIL = "wordboost.team@gmail.com";

const ext = { target: "_blank", rel: "noopener noreferrer" };

/** Gizlilik politikası — sitenin gerçek veri akışına göre (kod incelemesiyle doğrulandı). */
export function PrivacyLegalBody() {
  const mail = <a href={`mailto:${PRIVACY_CONTACT_EMAIL}`}>{PRIVACY_CONTACT_EMAIL}</a>;
  return (
    <>
      <header className="legal-header">
        <h1>Gizlilik politikası</h1>
        <p className="legal-meta">Son güncelleme: {PRIVACY_UPDATED}</p>
      </header>

      <section className="legal-section">
        <h2>1. Veri sorumlusu ve iletişim</h2>
        <p>
          Bu metin, wordboost.com.tr adresinde sunulan WordBoost hizmetinde kişisel verilerinin nasıl işlendiğini
          anlatır. Veri sorumlusu WordBoost&apos;tur. Gizlilikle ilgili her soru ve başvuru için: {mail}
        </p>
      </section>

      <section className="legal-section">
        <h2>2. Hangi verileri, ne için işliyoruz</h2>
        <ul>
          <li>
            <strong>Hesap bilgileri:</strong> kullanıcı adı, görünen ad, e-posta adresi, şifre (yalnızca şifrelenmiş
            özeti saklanır), avatar, biyografi ve hesap türü (öğrenci, öğretmen). Google ile giriş yaparsan Google
            hesap kimliğin, adın, e-postan ve profil fotoğrafın da alınır. <em>Amaç:</em> hesabını açmak, giriş
            yapmanı sağlamak ve profilini göstermek.
          </li>
          <li>
            <strong>E-posta doğrulama:</strong> kayıt sırasında e-postana bir doğrulama kodu gönderilir; kod 1 saat
            geçerlidir. <em>Amaç:</em> e-posta adresinin sana ait olduğunu doğrulamak.
          </li>
          <li>
            <strong>Çalışma verileri:</strong> çalıştığın, bildiğin ve bilemediğin kelime sayıları, XP, seri, rozetler,
            yanlış yaptığın kelimeler, favoriler, çalışma geçmişi ve her çalışmanın modülü, seviyesi ve zamanı.{" "}
            <em>Amaç:</em> ilerlemeni kaydetmek, panelini ve tekrar listeni oluşturmak, sıralamayı hesaplamak.
          </li>
          <li>
            <strong>Herkese açık bilgiler:</strong> kullanıcı adın, görünen adın, avatarın, biyografin, rozetlerin ve
            çalışma istatistiklerin profil sayfanda ve sıralama tablosunda başkalarına görünür.
          </li>
          <li>
            <strong>Yapay zekâ özellikleri:</strong> sohbette ve yazma asistanında yazdığın metinler, eklediğin
            dosyaların adı, türü ve boyutu, görsel yorumlatırsan görselin kendisi ve günlük kullanım sayın. Her
            isteğin metni ile yanıtı, kullanılan sağlayıcı, model ve süre bilgisiyle birlikte kayıt altına alınır;
            bu kayıtta e-posta adresleri ve erişim anahtarları gizlenir. <em>Amaç:</em> yanıtı üretmek, sohbet
            geçmişini sana göstermek, günlük kullanım sınırını uygulamak, kötüye kullanımı önlemek ve hataları
            gidermek.
          </li>
          <li>
            <strong>Sınıf özellikleri:</strong> sınıf üyeliğin, ödevlerdeki ilerlemen, duyurular ve sınıf akışı.
            Öğretmenin, sınıfındaki öğrencilerin ilerlemesini görür. Öğretmen öğrencileri e-posta ya da kullanıcı adı
            listesiyle ekleyebilir; hesabı olmayan öğrenciler için geçici şifreli bir hesap açılır.
          </li>
          <li>
            <strong>Arkadaşlarla oda:</strong> odaya katıldığında kullanıcı adın, avatarın ve oda içindeki doğru ve
            yanlış sayıların odadaki diğer kişilerle paylaşılır.
          </li>
          <li>
            <strong>Premium bilgisi:</strong> paket türün ve bitiş tarihin. Ödemeler şu an e-postayla iletişim
            üzerinden düzenlenir; sitede kart bilgisi alınmaz.
          </li>
          <li>
            <strong>Teknik veriler:</strong> siteye ve sunucuya bağlandığında IP adresin ve tarayıcı bilgilerin
            barındırma sağlayıcılarına ulaşır. IP adresi, aşırı istekleri sınırlamak için sunucu belleğinde en fazla
            15 dakika tutulur. Sunucu hataları, hatanın oluştuğu istek bilgisiyle birlikte kayda geçer.{" "}
            <em>Amaç:</em> güvenlik ve hizmetin çalışır kalması.
          </li>
          <li>
            <strong>Cihazında saklananlar:</strong> oturum bilgin, çalışma istatistiklerin, favorilerin, ayarların,
            çerez tercihin ve hızlı açılış için kelime listesi tarayıcının yerel depolamasında tutulur. Bu veriler
            cihazında kalır; oturum bilgin yalnızca kendi sunucumuza gönderilir.
          </li>
        </ul>
        <p>
          <strong>Hukuki sebepler:</strong> hesabın, çalışma ve yapay zekâ özellikleri için sözleşmenin kurulması ve
          ifası; güvenlik, hata giderme ve kötüye kullanımı önleme için meşru menfaat; kişiselleştirilmiş reklam ve
          ziyaret istatistiği (Google Analytics) çerezleri için açık rıza.
        </p>
      </section>

      <section className="legal-section">
        <h2>3. Reklamlar, ziyaret istatistikleri ve çerezler</h2>
        <p>
          Sitede Google AdSense reklamları gösterilebilir. Premium üyelere ve reklamsız paketi olanlara reklam gösterilmez.
        </p>
        <ul>
          <li>
            Google dahil üçüncü taraf reklam sağlayıcıları, bu siteye ve diğer sitelere yaptığın önceki ziyaretlere
            dayanarak reklam göstermek için çerez kullanır.
          </li>
          <li>
            Google&apos;ın reklam çerezleri, Google&apos;ın ve iş ortaklarının bu siteye ve internetteki diğer
            sitelere yaptığın ziyaretlere göre sana reklam sunmasını sağlar. Google&apos;ın bu verileri nasıl
            kullandığını{" "}
            <a href="https://policies.google.com/technologies/partner-sites" {...ext}>
              Google&apos;ın iş ortağı siteleri sayfasında
            </a>{" "}
            okuyabilirsin.
          </li>
          <li>
            Kişiselleştirilmiş reklamları{" "}
            <a href="https://adssettings.google.com" {...ext}>Google Reklam Ayarları</a> sayfasından kapatabilirsin.
            Diğer üçüncü taraf sağlayıcıların kişiselleştirilmiş reklam çerezlerinden{" "}
            <a href="https://www.aboutads.info/choices/" {...ext}>aboutads.info/choices</a> ve Avrupa&apos;da{" "}
            <a href="https://www.youronlinechoices.eu/" {...ext}>youronlinechoices.eu</a> üzerinden çıkabilirsin.
          </li>
        </ul>
        <p>
          <strong>Senin seçimin:</strong> çerez bildiriminde <em>Kabul et</em> dersen kişiselleştirilmiş reklamlar
          gösterilebilir. Henüz seçim yapmadıysan yalnızca kişiselleştirilmemiş reklamlar gösterilir; Google bu
          reklamlarda da sıklık sınırlama, dolandırıcılığı önleme ve ölçüm için çerez kullanabilir.{" "}
          <em>Reddet</em> dersen reklam yüklenmez. Tercihini istediğin zaman menüdeki{" "}
          <strong>Çerez tercihleri</strong> bağlantısından değiştirebilirsin.
        </p>
        <p>
          <strong>Ziyaret istatistikleri (Google Analytics):</strong> yalnızca çerez bildiriminde <em>Kabul et</em>{" "}
          dersen yüklenir; seçim yapmadıysan veya <em>Reddet</em> dediysen hiç yüklenmez ve veri gönderilmez.
          Hangi sayfaların kaç kez açıldığını, sayfada geçen süreyi ve kaydırmayı; cihaz, tarayıcı ve yaklaşık konum
          (ülke, şehir) bilgisini toplar. Bu bilgiler cihazına konan <code>_ga</code> çerezlerindeki rastgele bir
          kimlikle ilişkilendirilir. Hesap bilgilerin, e-posta adresin ve kullanıcı adın gönderilmez; profil
          adresleri kullanıcı adı olmadan, adreslerdeki sorgu bilgileri hiç gönderilmez. Google sinyalleri ve reklam
          kişiselleştirme bu ölçümde kapalıdır. Onayını geri çekersen ölçüm durur ve <code>_ga</code> çerezleri
          silinir. Google&apos;ın tüm sitelerdeki Analytics ölçümünden{" "}
          <a href="https://tools.google.com/dlpage/gaoptout" {...ext}>tarayıcı eklentisiyle</a> de çıkabilirsin.
        </p>
        <p>
          Sitenin kendi işleyişi için kullandığı yerel depolama (oturum, ayarlar, çerez tercihi) reklam veya ölçüm
          amaçlı değildir.
        </p>
      </section>

      <section className="legal-section">
        <h2>4. Verileri kimlerle paylaşıyoruz</h2>
        <p>Verilerini satmıyoruz. Hizmeti sunmak için yalnızca şu sağlayıcılarla, gerekli olduğu kadarını paylaşırız:</p>
        <ul>
          <li><strong>Vercel:</strong> sitenin barındırılması ve istekleri sunucuya iletmesi (IP adresi, istek bilgileri).</li>
          <li><strong>Railway:</strong> sunucunun ve veritabanının barındırılması (bu metinde sayılan hesap, çalışma ve yapay zekâ verileri).</li>
          <li><strong>Google:</strong> Google ile giriş, AdSense reklamları, onay verirsen Google Analytics ziyaret istatistikleri ve yedek yapay zekâ modeli olarak Gemini.</li>
          <li>
            <strong>Yapay zekâ sağlayıcıları:</strong> sohbet ve yazma istekleri önce Groq&apos;a gönderilir.
            Groq yanıt veremez ya da gecikirse aynı istek yedek sağlayıcılara da (NVIDIA, Google Gemini ve Vercel AI
            Gateway üzerinden ilgili model sağlayıcısı) gider. Görsel yorumlama ve görsel üretme istekleri Vercel AI Gateway
            üzerinden işlenir. Bu sağlayıcılara isteğin metni, sohbetin önceki mesajları, gerekirse görsel
            ve yanıtı kişiselleştirmek için görünen adın (yoksa kullanıcı adın) gönderilir; e-posta adresin ve
            şifren gönderilmez.
          </li>
          <li><strong>E-posta gönderimi:</strong> doğrulama ve bildirim e-postaları için Brevo, Resend ya da e-posta sunucumuz (e-posta adresin ve e-postanın içeriği).</li>
          <li><strong>Görsel kaynakları:</strong> varsayılan avatarlar DiceBear&apos;dan, bazı sayfa görselleri Unsplash&apos;ten yüklenir; bu sırada tarayıcın IP adresini bu hizmetlere iletir.</li>
        </ul>
        <p>
          Bu sağlayıcıların sunucuları Türkiye dışında, çoğunlukla ABD ve Avrupa Birliği&apos;nde bulunur; bu nedenle
          verilerin yurt dışına aktarılır. Yasal bir zorunluluk olursa veriler yetkili kurumlarla da paylaşılabilir.
        </p>
      </section>

      <section className="legal-section">
        <h2>5. Ne kadar süre saklıyoruz</h2>
        <ul>
          <li>Hesap, profil ve çalışma verileri: hesabın açık kaldığı sürece. Hesabını silince silinir.</li>
          <li>E-posta doğrulaması tamamlanmayan hesaplar: otomatik olarak silinir.</li>
          <li>Yapay zekâ sohbetleri: sen silene ya da hesabını silene kadar. Her sohbette en fazla son 100 mesaj tutulur.</li>
          <li>Yapay zekâ istek kayıtları: hesabını silene kadar.</li>
          <li>Sınıf üyeliği ve ödev ilerlemesi: öğretmen sınıfı silene ya da sen hesabını silene kadar. Öğretmenin oluşturduğu sınıf, ödev ve duyurular öğretmen silene kadar.</li>
          <li>IP adresi (hız sınırlama): sunucu belleğinde en fazla 15 dakika.</li>
          <li>Tarayıcındaki veriler: sen silene kadar; kelime listesi önbelleği 12 saatte bir yenilenir.</li>
          <li>Google Analytics ziyaret istatistikleri: Analytics hesabımızdaki saklama süresi kadar (en fazla 14 ay); <code>_ga</code> çerezleri en fazla 2 yıl ya da onayını geri çekene kadar.</li>
          <li>Barındırma ve reklam sağlayıcılarının tuttuğu kayıtlar: kendi gizlilik politikalarındaki sürelerle.</li>
        </ul>
      </section>

      <section className="legal-section">
        <h2>6. Hakların ve hesabını silmek</h2>
        <p>
          KVKK&apos;nın 11. maddesi ve GDPR kapsamında; verilerinin işlenip işlenmediğini öğrenme, bilgi isteme,
          işlenme amacını ve aktarıldığı kişileri öğrenme, eksik veya yanlış verilerin düzeltilmesini, silinmesini
          isteme, işlemeye itiraz etme ve zarara uğradıysan giderilmesini talep etme hakların vardır.
        </p>
        <p>
          Hesabını kendin silebilirsin: <strong>Profil → Profili düzenle → Hesabı sil</strong>. Bu işlem profilini,
          çalışma verilerini, yapay zekâ sohbetlerini ve kayıtlarını, sınıf üyeliklerini ve ödev ilerlemeni
          kalıcı olarak siler. Diğer talepler için {mail} adresine yaz; başvurunu en geç 30 gün içinde yanıtlarız.
          Kişisel Verileri Koruma Kurumu&apos;na şikâyette bulunma hakkın saklıdır.
        </p>
      </section>

      <section className="legal-section">
        <h2>7. Güvenlik</h2>
        <p>
          Bağlantılar HTTPS ile şifrelenir, şifreler yalnızca geri döndürülemez özet olarak saklanır ve yönetim
          paneline erişim ayrı bir yetkiyle sınırlıdır.
        </p>
      </section>

      <section className="legal-section">
        <h2>8. Değişiklikler</h2>
        <p>
          Hizmet ya da kullandığımız sağlayıcılar değişirse bu metni güncelleriz; en son güncelleme tarihini sayfanın
          başında görebilirsin.
        </p>
      </section>
    </>
  );
}

/** Kullanım şartları metni — TermsPage ve SiteInfoPage (sekme) ortak */
export function TermsLegalBody() {
  return (
    <>
      <header className="legal-header">
        <h1>Kullanım şartları</h1>
        <p className="legal-meta">
          Son güncelleme: bu sayfa genel bilgilendirme amaçlıdır; yayından önce hukuki inceleme önerilir.
        </p>
      </header>

      <section className="legal-section">
        <h2>Hizmet</h2>
        <p>
          Bu site, İngilizce kelime pratiği ve ilgili eğitim özellikleri sunar. Özellikler zaman içinde güncellenebilir.
        </p>
      </section>

      <section className="legal-section">
        <h2>Hesap</h2>
        <p>
          Hesap bilgilerinizi gizli tutmak sizin sorumluluğunuzdadır. Şüpheli kullanım tespit edilirse hesap askıya
          alınabilir.
        </p>
      </section>

      <section className="legal-section">
        <h2>Ücretli özellikler</h2>
        <p>
          Ücretli planlar şu an e-postayla iletişim üzerinden satın alınır ve faturalandırılır. Fiyat, iade ve iptal
          koşulları satın alma sırasında yazılı olarak bildirilir.
        </p>
      </section>

      <section className="legal-section">
        <h2>İletişim</h2>
        <p>Destek için sitede belirttiğiniz iletişim kanallarını kullanın.</p>
      </section>
    </>
  );
}
