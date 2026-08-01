# 🚀 TeleGravity — Antigravity Telegram Remote Control Köprüsü

**TeleGravity**, bilgisayarınızda çalışan **Google Antigravity IDE** uygulamasını Telegram üzerinden uzaktan kontrol etmenizi, AI yanıtlarını canlı olarak okumanızı, proje sohbetlerini yönetmenizi ve onay mekanizmalarını yürütmenizi sağlayan modüler, güvenli ve metin odaklı bir köprü uygulamasıdır.

---

## ✨ Öne Çıkan Özellikler

* 📄 **Metin Odaklı İletişim (No Screenshot Spam):** Masaüstünden gelen AI yanıtları anında düz metin (Markdown/HTML) olarak Telegram'a aktarılır. Ekran görüntüsü yalnızca açıkça istenirse (`/screen`) çekilir.
* ⚡ **Otomatik & Butonlu Onay Modu:** Komut veya terminal onaylarında (`Yes and Allow`, `Proceed` vb.) otomatik onay (`AUTO_APPROVE=true`) veya Telegram üzerinden butonlu onay alabilme.
* 📂 **Proje & Konuşma Yönetimi (`/projects`):** Masaüstü sidebar'ındaki tüm projeleri ve alt sohbet geçmişlerini Telegram Inline Keyboard üzerinden listeleme, seçme ve yeni sohbet başlatma (`/new`).
* 🏷️ **Telegram Supergroup Topic Eşleşmesi:** Her proje Telegram gruplarında otomatik bir Topic başlığı ile eşleşir. Topic başlığına yazılan mesajlar doğrudan ilgili projeye iletilir.
* 🔄 **Canlı Yanıt Akışı (Streaming Updates):** AI yanıt üretirken 1.5 saniyelik periyotlarla Telegram mesajı canlı olarak güncellenir.
* ❓ **Etkileşimli Soru Modali (Watcher):** Antigravity kullanıcılara çoklu seçimli soru sorduğunda Telegram'da interaktif radio/checkbox butonları belirir.
* 🎙️ **Sesli Komut Desteği (Voice Commands):** Telegram üzerinden atılan sesli mesajlar OpenAI Whisper STT ile metne dönüştürülüp masaüstüne iletilir.
* 💻 **Terminal & Git Diff Görünümü (`/terminal`, `/diff`):** Son terminal komut çıktıları veya git diff değişiklikleri Telegram'dan takip edilebilir.
* 📄 **Artifact & Plan Okuyucu (`/artifacts`):** Projede oluşturulan plan ve rapor dosyaları okunabilir ve `▶️ Proceed` butonu ile akış devam ettirilebilir.

---

## 🏗️ Modüler Mimari

God-File (tek dosyada birikmiş monolithic yapı) yasağı ilkesine uygun olarak proje 4 ana katmana ayrılmıştır:

```
src/
├── bot/                # Telegram bot arayüzü, komutlar, callback ve mesaj işleyiciler
│   ├── telegram.js     # Telegram Bot Instance
│   ├── commands.js     # Bot komutları (/projects, /screen, /terminal vb.)
│   ├── callbacks.js    # Inline keyboard callback handler'ları
│   ├── messages.js     # Kullanıcı metin/ses mesaj işleyicisi
│   └── middleware.js   # Yetkilendirme (Allowed User ID) kontrolü
├── engine/             # Puppeteer/CDP bağlantısı ve DOM tarayıcıları
│   ├── cdp.js          # Port 9222 Chrome DevTools Protocol bağlantısı
│   ├── selectors.js    # DOM CSS seçiciler sözlüğü
│   ├── actions.js      # DOM tıklama, odaklanma ve klavye hareketleri
│   ├── scrapers.js     # Proje/Sohbet/Modal DOM kazıma araçları
│   ├── text-reader.js  # Antigravity AI yanıtlarını metin okuyucu
│   ├── watcher.js      # DOM değişiklik ve soru modali izleyici
│   └── topics.js       # Telegram Forum Topic senkronizasyonu
├── features/           # İş mantığı bileşenleri
│   ├── projects.js     # Proje listeleme ve sohbet değiştirme
│   ├── approvals.js    # Onay butonları mantığı
│   ├── models.js       # AI model seçimi (Flash / Pro / Next)
│   ├── artifacts.js    # Plan/Artifact dosyaları okuma
│   ├── streaming.js    # Periyodik canlı metin akışı
│   ├── voice.js        # Sesli komut (ffmpeg + Whisper)
│   └── screenshots.js  # Anlık ekran görüntüsü servisi
└── utils/              # Konfigürasyon, loglama ve yardımcı araçlar
    ├── config.js       # .env konfigürasyon yükleyici
    ├── logger.js       # Konsol loglama yardımcısı
    ├── markdown.js     # Telegram HTML dönüştürücü
    └── telegram-helpers.js # Uzun metin sayfalama ve ekran görüntüsü gönderici
```

---

## 🚀 Hızlı Başlangıç

### 1. Gereksinimler
- Node.js (v18+)
- Antigravity Masaüstü Uygulaması

### 2. Kurulum
```bash
git clone https://github.com/keremerdogdu92/telegravity.git
cd telegravity
npm install
```

### 3. Yapılandırma (`.env`)
Kök dizinde bir `.env` dosyası oluşturun (`.env.example` dosyasından kopyalayabilirsiniz):
```env
TELEGRAM_BOT_TOKEN=YOUR_TELEGRAM_BOT_TOKEN
ALLOWED_USER_ID=YOUR_TELEGRAM_USER_ID
AUTO_APPROVE=true
CDP_PORT=9222
```

### 4. Masaüstü Kısayolunu Oluşturma
Tek bir komutla hem Antigravity IDE'yi uzaktan kumanda modunda (`port 9222`) hem de botu başlatacak masaüstü kısayolunu oluşturun:
```bash
npm run setup-shortcut
```
*Bu komut Masaüstünüzde **`TeleGravity_Başlat.bat`** dosyasını oluşturacaktır.*

---

## 💻 Kullanım

### Masaüstü Kısayolu İle Çalıştırma (Önerilen)
Masaüstündeki **`TeleGravity_Başlat.bat`** dosyasına çift tıklayın. Antigravity IDE port 9222 ile açılacak ve TeleGravity botu otomatik olarak bağlanacaktır.

### Manuel Çalıştırma
Antigravity masaüstü uygulamasını uzaktan kumanda portuyla başlatın:
```bash
# Windows PowerShell
Start-Process "C:\Users\<Kullanıcı>\AppData\Local\Programs\Antigravity\Antigravity.exe" -ArgumentList "--remote-debugging-port=9222"
```
Ardından botu başlatın:
```bash
npm start
```

---

## 🤖 Telegram Bot Komutları

| Komut | Açıklama |
|-------|----------|
| `/projects` | Projeleri ve alt sohbet geçmişlerini listeler |
| `/new` | Aktif projede yeni bir sohbet başlatır |
| `/screen` | Antigravity masaüstünün anlık ekran görüntüsünü alır |
| `/artifacts` | Oluşturulan son plan ve raporları görüntüler |
| `/model` | AI Modeli değiştirir (Gemini Flash / Pro / Next) |
| `/terminal` | Masaüstündeki son terminal çıktılarını gösterir |
| `/diff` | Son git değişikliklerini (diff) gösterir |
| `/status` | Bağlantı ve otomatik onay durumunu raporlar |
| `/help` | Kullanım rehberini görüntüler |

---

## 🧪 Testler (TDD)

Proje Test-Driven Development (TDD) disipliniyle geliştirilmiştir. Tüm modüller izolasyon testlerine sahiptir:

```bash
npm test
```
*19 birim testi %100 başarı oranıyla çalışmaktadır.*

---

## 🛡️ Güvenlik

- **Yetkilendirme:** Yalnızca `.env` dosyasında tanımlanan `ALLOWED_USER_ID` sahibi kullanıcı botu ve komutları kullanabilir. Yetkisiz istekler engellenir.
- **Port İzolasyonu:** CDP bağlantısı varsayılan olarak yalnızca yerel bilgisayara (`127.0.0.1:9222`) bağlıdır.

---

## 📄 Lisans
MIT License.
