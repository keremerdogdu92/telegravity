const RawTelegramBot = require('node-telegram-bot-api');
const TelegramBot = RawTelegramBot.default || RawTelegramBot.TelegramBot || RawTelegramBot;

function createBot(config) {
  return new TelegramBot(config.token, { polling: true });
}

module.exports = {
  createBot
};
