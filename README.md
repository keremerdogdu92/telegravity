# 🤖 Antigravity Telegram Bot Köprüsü

Bu proje, **Google Antigravity** ajanlarını Telegram üzerinden uzaktan yönetmenizi sağlar.

## 📁 Proje Dosyaları
- `bot.py` : Antigravity SDK ve Telegram API entegrasyon betiği.
- `.env` : API Token ve Telegram kullanıcı ID bilgileri.
- `run.ps1` : Botu hızlıca başlatmak için PowerShell betiği.
- `venv/` : Gerekli Python kütüphanelerinin bulunduğu sanal ortam.

---

## 🛠️ Sizin Yapmanız Gerekenler (Adım Adım)

### Adım 1: Telegram Bot Token Alın
1. Telegram uygulamanızı açın ve arama çubuğuna `@BotFather` yazın.
2. BotFather ile sohbet başlatıp `/newbot` yazın.
3. Botunuz için bir isim ve kullanıcı adı belirleyin (Örn: `MyAntigravityBot`).
4. BotFather size `TELEGRAM_BOT_TOKEN_EXAMPLE` şeklinde bir **HTTP API Token** verecektir. Bu token'ı kopyalayın.

### Adım 2: Telegram User ID'nizi Öğrenin (Güvenlik İçin)
Botunuzun sadece sizin komutlarınıza yanıt vermesi için kendi ID'nizi girmeniz gerekir:
1. Telegram'da `@userinfobot` veya `@getmyid_bot` aratın.
2. Bot'a mesaj gönderdiğinizde size sayısal ID'nizi gösterecektir (Örn: `987654321`).

### Adım 3: `.env` Dosyasını Düzenleyin
`C:\Users\USER\.gemini\antigravity\scratch\antigravity_telegram_bot\.env` dosyasını Not Defteri veya bir kod editörü ile açın:

```env
TELEGRAM_BOT_TOKEN=TELEGRAM_BOT_TOKEN_EXAMPLE
ALLOWED_USER_ID=987654321
```
*(Yukarıdaki değerleri kendi aldığınız değerlerle değiştirip kaydedin.)*

---

## 🚀 Botu Çalıştırma

Terminalden (PowerShell) proje klasöründeyken şu komutu çalıştırmanız yeterlidir:

```powershell
.\run.ps1
```

Artık Telegram'dan botunuza mesaj attığınızda Antigravity arka planda isteğinizi işleyecek ve sonucu Telegram sohbetinize canlı olarak yazacaktır!
