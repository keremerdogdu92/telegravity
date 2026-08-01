import os
import sys
import logging
import asyncio
import time
from pathlib import Path
from dotenv import load_dotenv

from telegram import Update
from telegram.ext import (
    ApplicationBuilder,
    CommandHandler,
    MessageHandler,
    filters,
    ContextTypes,
)

from google.antigravity import Agent, LocalAgentConfig, CapabilitiesConfig

# Logging yapılandırması
logging.basicConfig(
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    level=logging.INFO
)
logger = logging.getLogger("AntigravityTelegramBot")

# .env dosyasını yükle
env_path = Path(__file__).parent / ".env"
load_dotenv(dotenv_path=env_path)

TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
ALLOWED_USER_ID_RAW = os.getenv("ALLOWED_USER_ID", "").strip()
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()

try:
    ALLOWED_USER_ID = int(ALLOWED_USER_ID_RAW) if ALLOWED_USER_ID_RAW.isdigit() else None
except ValueError:
    ALLOWED_USER_ID = None

if not TELEGRAM_BOT_TOKEN or TELEGRAM_BOT_TOKEN == "BURAYA_TOKEN_GELECEK":
    logger.error("HATA: TELEGRAM_BOT_TOKEN .env dosyasında ayarlanmamış!")

if not ALLOWED_USER_ID:
    logger.error("HATA: ALLOWED_USER_ID .env dosyasında geçerli bir sayısal ID olarak ayarlanmamış!")

if GEMINI_API_KEY and GEMINI_API_KEY != "BURAYA_GEMINI_API_KEY_GELECEK":
    os.environ["GEMINI_API_KEY"] = GEMINI_API_KEY


async def start_command(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Start ve Hoş geldin mesajı"""
    user_id = update.effective_user.id
    if ALLOWED_USER_ID and user_id != ALLOWED_USER_ID:
        await update.message.reply_text("⛔ Yetkisiz erişim. Bu bot kişisel kullanıma özeldir.")
        return

    welcome_text = (
        "🚀 **Antigravity Telegram Köprüsü Aktif!**\n\n"
        "Bana yapmak istediğiniz kodlama, analiz veya geliştirme görevlerini yazabilirsiniz.\n\n"
        "**Komutlar:**\n"
        "• `/start` veya `/help` - Yardım ve komut listesi\n"
        "• `/status` - Bot ve ortam durumunu kontrol et\n\n"
        "Doğrudan mesaj yazarak Antigravity ajanını çalıştırabilirsiniz!"
    )
    await update.message.reply_text(welcome_text, parse_mode="Markdown")


async def status_command(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Bot ve sistem durumu"""
    user_id = update.effective_user.id
    if ALLOWED_USER_ID and user_id != ALLOWED_USER_ID:
        return

    api_key_status = "✅ Tanımlı" if (os.getenv("GEMINI_API_KEY") and os.getenv("GEMINI_API_KEY") != "BURAYA_GEMINI_API_KEY_GELECEK") else "❌ Eksik"
    status_text = (
        "✅ **Sistem Durumu: Aktif**\n"
        f"• Python Sürümü: {sys.version.split()[0]}\n"
        f"• Yetkili Kullanıcı ID: `{ALLOWED_USER_ID}`\n"
        f"• Gemini API Key: {api_key_status}\n"
        "• Antigravity SDK: Entegre"
    )
    await update.message.reply_text(status_text, parse_mode="Markdown")


async def handle_message(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Gelen mesajları Antigravity ajanına iletir ve yanıtı canlı aktarır."""
    user_id = update.effective_user.id
    if ALLOWED_USER_ID and user_id != ALLOWED_USER_ID:
        await update.message.reply_text("⛔ Yetkisiz erişim.")
        return

    prompt = update.message.text
    if not prompt:
        return

    curr_api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not curr_api_key or curr_api_key == "BURAYA_GEMINI_API_KEY_GELECEK":
        await update.message.reply_text(
            "🔑 **Gemini API Key Eksik!**\n\n"
            "Lütfen `.env` dosyasına `GEMINI_API_KEY` değerinizi ekleyin.\n"
            "Ücretsiz anahtar almak için: https://aistudio.google.com/app/apikey"
        )
        return

    status_msg = await update.message.reply_text("⏳ *Antigravity yanıt hazırlıyor...*", parse_mode="Markdown")

    config = LocalAgentConfig(
        api_key=curr_api_key,
        system_instructions="Sen Telegram üzerinden yönlendirilen uzman bir Antigravity AI geliştirici asistanısın.",
        capabilities=CapabilitiesConfig()  # Komut çalıştırma ve dosya düzenleme yetkisi
    )

    full_response = ""
    last_update_time = time.time()

    try:
        async with Agent(config) as agent:
            response = await agent.chat(prompt)
            async for token in response:
                full_response += token
                current_time = time.time()
                # Telegram düzenleme limitlerine takılmamak için 1.5 saniyede bir güncelle
                if current_time - last_update_time > 1.5:
                    last_update_time = current_time
                    preview_text = full_response[-3900:] + "\n\n*(Yazılıyor...)*"
                    try:
                        await status_msg.edit_text(preview_text)
                    except Exception:
                        pass

        # Tamamlanan yanıtı gönder
        if not full_response.strip():
            full_response = "✅ İşlem tamamlandı."

        # Uzun yanıtları 4000 karakterlik parçalara böl
        if len(full_response) <= 4000:
            try:
                await status_msg.edit_text(full_response)
            except Exception:
                await status_msg.edit_text(full_response)
        else:
            await status_msg.delete()
            for i in range(0, len(full_response), 4000):
                chunk = full_response[i:i+4000]
                await update.message.reply_text(chunk)

    except Exception as e:
        logger.error(f"Hata oluştu: {e}", exc_info=True)
        try:
            await status_msg.edit_text(f"❌ **Hata Oluştu:**\n`{str(e)}`", parse_mode="Markdown")
        except Exception:
            await update.message.reply_text(f"❌ **Hata Oluştu:**\n`{str(e)}`")


def main():
    if not TELEGRAM_BOT_TOKEN or TELEGRAM_BOT_TOKEN == "BURAYA_TOKEN_GELECEK":
        print("\n❌ HATA: Lütfen önce .env dosyasına TELEGRAM_BOT_TOKEN ekleyin!")
        print("Detaylar için README.md veya .env.example dosyasına bakabilirsiniz.\n")
        sys.exit(1)

    if not ALLOWED_USER_ID:
        print("\n❌ HATA: Lütfen önce .env dosyasına ALLOWED_USER_ID ekleyin!")
        print("Detaylar için README.md dosyasına bakabilirsiniz.\n")
        sys.exit(1)

    app = ApplicationBuilder().token(TELEGRAM_BOT_TOKEN).build()

    app.add_handler(CommandHandler("start", start_command))
    app.add_handler(CommandHandler("help", start_command))
    app.add_handler(CommandHandler("status", status_command))
    app.add_handler(MessageHandler(filters.TEXT & (~filters.COMMAND), handle_message))

    print("🚀 Antigravity Telegram Botu Dinlemede...")
    print(f"👤 İzin Verilen Kullanıcı ID: {ALLOWED_USER_ID}")
    print("Durdurmak için Ctrl+C tuşlarına basın.")

    app.run_polling()


if __name__ == "__main__":
    main()
