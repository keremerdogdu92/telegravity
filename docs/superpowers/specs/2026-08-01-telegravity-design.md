# 🚀 TeleGravity — Nihai Uygulama Planı ve Tasarım Dokümanı (v3 — Final)

> **Bu doküman TeleGravity projesinin tüm mimari, tasarım ve uygulama fazlarını içerir.**

---

## 📍 Proje Bilgileri

| Alan | Değer |
|---|---|
| **Proje Adı** | TeleGravity |
| **Repo Adı** | `telegravity` |
| **Konum** | `C:\Users\USER\.gemini\antigravity\scratch\antigravity_telegram_bot\` |
| **Dil** | İngilizce öncelikli, Türkçe destek |
| **Lisans** | MIT |
| **Motor** | Node.js + Puppeteer (CDP) + Telegram Bot API |
| **CDP Port** | 9222 |
| **Antigravity Exe** | `C:\Users\USER\AppData\Local\Programs\Antigravity\Antigravity.exe` |

---

## 🎯 Temel Tasarım Kararları (Brainstorming Sonuçları)

### 1. Öncelik Sırası
```
B (Görsel Kumanda & GUI) → C (Çoklu Proje / Topic Desteği) → A (SDK Headless)
```

### 2. Metin-Odaklı İletişim (Screenshot Spam Yok!)
- **Varsayılan:** Antigravity'nin yanıtları **metin olarak** Telegram'a iletilir. Fotoğraf atılmaz.
- **Screenshot sadece şu durumlarda:**
  - Kullanıcı `/screen` komutu verdiğinde
  - Çoklu seçim / UI onay ekranı gibi görsel gerektiren durumlarda
- **Özetleme katmanı YOK:** Antigravity ne yazdıysa olduğu gibi iletilir, araya LLM özet çıkartıcı konulmaz.

### 3. Uzun Yanıt Yönetimi
- 4096 karakter altı → tek mesaj olarak iletilir
- 4096+ karakter → ilk ~2000 karakter gösterilir + altında:
  - `[📄 Kalanını Gör]` → tıklanınca kalan metin gönderilir
  - `[▶️ Proceed]` → plan/artifact ise devam komutu gönderilir

### 4. Telegram Forum Topics (Proje Hiyerarşisi)
- Bot, bir **Telegram Supergroup (Forum Mode)** içinde çalışır.
- Her Antigravity projesi (Fisora, Medikal-Production vb.) otomatik olarak bir **Topic** olur.
- Kullanıcı hangi Topic'e yazarsa, bot masaüstünde o projeyi aktif yapar.
- `#Genel` Topic'i bot komutları ve durum bilgisi için kullanılır.

### 5. İnteraktif Onay ve Soru Sistemi
- Tüm onaylar ve sorular **Inline Keyboard Butonları** ile gösterilir.
- `ask_question` (radio/checkbox) → Telegram'da seçilebilir butonlar
- `Allow/Deny/Proceed` → Telegram'da tek tıkla onay

---

## 📋 Uygulama Fazları

### 🟢 FAZ 1: Metin-Odaklı Refactor (~3-4 saat)
> **Amaç:** Mevcut screenshot-ağırlıklı botu metin-odaklı yaklaşıma çevir.

- `src/engine/text-reader.js`: Chat alanındaki yanıtı metin olarak okuma.
- `src/bot/messages.js`: Screenshot yerine metin yanıtları ve inline buton takibi.
- `src/utils/telegram-helpers.js`: `sendLongText` ve sayfalama.
- `src/bot/callbacks.js`: `show_more_` handler'ları.
- `src/features/screenshots.js`: Yalnızca açıkça istendiğinde screenshot alma.

---

### 🟡 FAZ 2: Approval & Question Watcher Güçlendirme (~4-5 saat)
> **Amaç:** Onay butonları, ask_question modalları ve Proceed butonlarını izleyen Telegram inline buton entegrasyonu.

- `src/engine/watcher.js`: Periyodik DOM tarayıcı.
- `src/engine/scrapers.js`: `getQuestionModal` eklenmesi.
- `src/features/approvals.js`: Radio/Checkbox toggle ve onay işleme.
- `src/bot/callbacks.js`: `approve_`, `question_single`, `question_multi` callback rotaları.

---

### 🔵 FAZ 3: Telegram Forum Topic Desteği (~5-6 saat)
> **Amaç:** Her Antigravity projesi Telegram'da kendi Topic'ine sahip olur.

- `src/engine/topics.js`: Proje-Topic eşleştirme ve otomatik oluşturma.
- `src/bot/messages.js`: Topic ID'ye göre Antigravity projesini aktifleme.
- `src/engine/scrapers.js`: Dinamik proje tespiti (`getHierarchicalProjectsAndThreads`).
- `src/index.js`: Başlangıçta topic senkronizasyonu.

---

### 🟣 FAZ 4: Streaming Metin Akışı Entegrasyonu (~3-4 saat)
> **Amaç:** Agent yanıt üretirken Telegram'daki mesajı canlı güncelleme (metin bazlı).

- `src/features/streaming.js`: Metin akışı güncelleme (max 1 edit / 1.5 sn).

---

### 🔴 FAZ 5: İleri Özellikler (v2.0)
- SDK Headless Modu, Subagent İzleme, Terminal Çıktısı (`/terminal`), Diff Görüntüleme (`/diff`), Docker Sandbox vb.

---

## 📁 Hedef Dizin Yapısı

```
telegravity/
├── package.json
├── .env
├── .env.example
├── README.md                         # EN
├── README.tr.md                      # TR
├── LICENSE                           # MIT
│
├── src/
│   ├── index.js                      # Ana giriş noktası
│   ├── bot/
│   │   ├── telegram.js               # Bot instance
│   │   ├── commands.js               # Tüm / komutları
│   │   ├── callbacks.js              # Inline keyboard callback router
│   │   ├── messages.js               # Düz mesaj, voice, topic yönlendirme
│   │   └── middleware.js             # Yetki kontrolü
│   ├── engine/
│   │   ├── cdp.js                    # Puppeteer bağlantı yöneticisi
│   │   ├── selectors.js              # CSS selector sabitleri
│   │   ├── actions.js                # Tıklama, yazma, bekleme
│   │   ├── scrapers.js               # Proje/thread parse, buton/modal okuma
│   │   ├── text-reader.js            # Chat'ten metin okuma (Faz 1)
│   │   ├── watcher.js                # Periyodik onay/soru izleyici (Faz 2)
│   │   └── topics.js                 # Telegram Forum Topic yönetimi (Faz 3)
│   ├── features/
│   │   ├── projects.js               # Proje/sohbet hiyerarşisi
│   │   ├── approvals.js              # Onay + ask_question handler
│   │   ├── screenshots.js            # Sadece /screen ve UI seçimlerinde
│   │   ├── models.js                 # Model seçimi
│   │   ├── artifacts.js              # Artifact okuma + Proceed
│   │   ├── voice.js                  # Sesli komut (Whisper)
│   │   └── streaming.js              # Canlı metin akışı
│   ├── i18n/
│   │   ├── en.json                   # İngilizce mesajlar
│   │   └── tr.json                   # Türkçe mesajlar
│   └── utils/
│       ├── config.js                 # .env yükleme
│       ├── logger.js                 # Logger
│       ├── markdown.js               # Markdown → Telegram HTML
│       └── telegram-helpers.js       # sendScreenshot, sendLongText, splitMessage
│
└── docs/
    └── superpowers/
        └── specs/
            └── 2026-08-01-telegravity-design.md
```
