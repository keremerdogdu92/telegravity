# TeleGravity

**Google Antigravity'yi Telegram'dan kontrol et; geliştirme ortamın yine kendi bilgisayarında kalsın.**

TeleGravity, Antigravity masaüstü uygulaması için local-first ve text-first bir Telegram kontrol yüzeyidir. Telefondan prompt gönderebilir, görünür agent aktivitesini ve yanıtları takip edebilir, soru/onay/terminal isteklerini yönetebilir ve aynı anda normal Antigravity arayüzünü kullanmaya devam edebilirsin.

> TeleGravity yalnızca Antigravity arayüzünde görünür olan state'i aktarır; gizli model chain-of-thought çıkarmaya çalışmaz.

[English README](README.md)

## Neler çalışıyor?

- Metin promptları ve Telegram'da canlı yanıt güncellemesi
- Görünür thinking/activity timeline
- Soru, approval ve terminal/tool Run/Skip işlemleri
- Dinamik proje ve conversation keşfi
- Her Antigravity projesi için bir Telegram topic
- Projesiz sohbetler için tek `Standalone` topic
- `/workspace`, `/agents` ve `/inbox` kontrol ekranları
- Aynı lifecycle üzerinden voice input
- Tek tık Windows launcher
- `npm run doctor` ile bağlantı ve capability teşhisi
- `npm run setup` first-run kurulum sihirbazı
- `/pause`, `/resume`, `/stop` acil kontrol komutları
- 5'li sayfalarda güvenli Agent Supervisor taraması

## Gereksinimler

- Node.js **22.12.0+**
- Google Antigravity masaüstü uygulaması
- Telegram bot tokenı
- Botu kullanacak Telegram kullanıcı ID'si
- Voice için opsiyonel: `ffmpeg` + OpenAI API key

## Hızlı kurulum

```bash
git clone https://github.com/keremerdogdu92/telegravity.git
cd telegravity
npm ci
npm run setup
```

Kurulum sihirbazı Telegram botunu ve opsiyonel forumu doğrular, secret değerlerini loglamadan `.env` oluşturur, desteklenen platformda launcher/shortcut kurar ve doctor çalıştırır. Mevcut `.env` izinsiz ezilmez.

Manuel yapılandırma gerekirse `.env` örneği:

```env
TELEGRAM_BOT_TOKEN=YOUR_TELEGRAM_BOT_TOKEN_HERE
ALLOWED_USER_ID=123456789
TELEGRAM_FORUM_CHAT_ID=-1001234567890
AUTO_APPROVE=false
CDP_HOST=127.0.0.1
CDP_PORT=9333
LANG=tr
OPENAI_API_KEY=
```

Ardından:

```bash
npm run doctor
npm start
```

## Windows'ta tek tık

```powershell
npm run setup-shortcut
```
Bu komut Masaüstüne **TeleGravity** kısayolunu oluşturur. Kısayol Antigravity'yi yerel `9333` CDP portuyla açar, TeleGravity botunu arka planda başlatır ve ikinci bir bot instance'ı açılmasını engeller.

## Telegram workspace modeli

TeleGravity her conversation için ayrı topic oluşturmaz:

```text
Antigravity projesi A → Telegram topic A
Antigravity projesi B → Telegram topic B
Projesiz sohbetler      → tek Standalone topic
```

Bir proje topic'i içinde:

- `/workspace` kontrol kartını açar.
- `/conversations` yalnız o projenin sohbetlerini listeler.
- `/new` o proje içinde yeni sohbet başlatır.
- Seçilen conversation topic'in aktif conversation'ı olarak saklanır.
- Yeni sohbetin ilk mesajından sonra oluşan gerçek Antigravity UUID'si otomatik olarak topic'e bağlanır.

`/agents` güvenli **Agent Supervisor** kullanır: conversation'ları beşli sayfalarda, yalnız Antigravity idle iken sırayla mount eder, normalized state snapshot alır ve başlangıçtaki UI seçimini geri getirir. Bir execution aktifleşirse taramayı erteler. `/inbox` ise görünür soru, approval ve tool taleplerini tek yerde toplar.

## Komutlar

| Komut | İşlev |
|---|---|
| `/workspace` | Topic kontrol paneli |
| `/projects` | Proje ve görünür conversation keşfi |
| `/conversations` | Mevcut topic kapsamındaki sohbetler |
| `/new` | Mevcut kapsamda yeni sohbet |
| `/agents` | Conversation/agent görünümü + timeline |
| `/inbox` | Bekleyen soru, approval ve tool talepleri |
| `/topics` | Proje-topic senkronizasyonu |
| `/screen` | Açıkça ekran görüntüsü alır |
| `/model` | Detect edilebildiğinde model seçici |
| `/terminal` | Görünür terminal çıktısı |
| `/diff` | Görünür diff |
| `/pause` | Yeni Telegram promptlarını geçici durdurur |
| `/resume` | Yeni Telegram promptlarını tekrar açar |
| `/stop` | Görünür aktif Antigravity execution'ını durdurur |
| `/status` | Bağlantı ve approval durumu |
| `/help` | Yardım |

## Tanılama

İlk kontrol komutu:

```bash
npm run doctor
npm run check
npm test
npm audit --audit-level=high
npm run release-check
```
`npm run doctor` credential değerlerini yazdırmadan Telegram, forum, CDP, Antigravity renderer ve mevcut UI capability'lerini kontrol eder.

## Güvenlik

- `.env` git tarafından ignore edilir ve commit edilmemelidir.
- Telegram kontrolü `ALLOWED_USER_ID` ile sınırlandırılır.
- CDP portunu güvenilmeyen ağlara açmayın; varsayılan `127.0.0.1:9333` olarak kalmalıdır.
- Yeni kurulumlarda `AUTO_APPROVE=false` daha güvenli varsayılandır.
- Terminal/tool istekleri normal approval'dan ayrı modellenir.
- Hosted relay gerekmez.

Detaylar için [SECURITY.md](SECURITY.md).

Detaylı doğrulama için [Compatibility Matrix](docs/COMPATIBILITY.md), public demo akışı için [Demo Guide](docs/DEMO.md).

## Bilinen sınırlamalar

- Antigravity UI değişirse bazı capability'ler geçici olarak bozulabilir.
- Güvenilir canlı state yalnız aktif/mounted conversation için görülebilir.
- File edit/plan gibi özellikler ilgili Antigravity UI marker'ları detect edilebildiğinde aktiftir.
- Voice transcription için OpenAI API key ve `ffmpeg` gerekir.
- Windows launcher, macOS/Linux launcher'dan daha fazla test edilmiştir.

## Lisans

[MIT](LICENSE)
