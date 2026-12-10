const RawTelegramBot = require('node-telegram-bot-api');
const TelegramBot = RawTelegramBot.default || RawTelegramBot.TelegramBot || RawTelegramBot;

function createBot(config) {
  return new TelegramBot(config.token, {
    polling: {
      autoStart: true,
      params: {
        allowed_updates: ['message', 'callback_query', 'my_chat_member']
      }
    }
  });
}

module.exports = {
  createBot
};
