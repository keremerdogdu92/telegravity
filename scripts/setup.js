// scripts/setup.js
// Interactive first-run setup for TeleGravity. Never logs credential values.
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { spawnSync } = require('child_process');
const RawTelegramBot = require('node-telegram-bot-api');
const TelegramBot = RawTelegramBot.default || RawTelegramBot.TelegramBot || RawTelegramBot;
const { createDesktopShortcut } = require('./create-shortcut');

function clean(value, label, { optional = false } = {}) {
  const text = String(value ?? '').trim();
  if (!text && optional) return '';
  if (!text) throw new Error(`${label} is required.`);
  if (/\r|\n/.test(text)) throw new Error(`${label} contains an invalid newline.`);
  return text;
}

function renderEnv(values) {
  return [
    `TELEGRAM_BOT_TOKEN=${clean(values.token, 'Telegram bot token')}`,
    `ALLOWED_USER_ID=${clean(values.allowedUserId, 'Allowed user ID')}`,
    `TELEGRAM_FORUM_CHAT_ID=${clean(values.forumChatId, 'Forum chat ID', { optional: true })}`,
    `AUTO_APPROVE=${values.autoApprove ? 'true' : 'false'}`,
    `CDP_HOST=${clean(values.cdpHost || '127.0.0.1', 'CDP host')}`,
    `CDP_PORT=${clean(values.cdpPort || '9333', 'CDP port')}`,
    `LANG=${clean(values.lang || 'tr', 'Language')}`,
    `OPENAI_API_KEY=${clean(values.openaiApiKey, 'OpenAI API key', { optional: true })}`,
    ''
  ].join('\n');
}
async function validateTelegram(values, Telegram = TelegramBot) {
  const bot = new Telegram(values.token, { polling: false });
  const me = await bot.getMe();
  if (!me?.id) throw new Error('Telegram bot token could not be verified.');
  if (values.forumChatId) {
    const chat = await bot.getChat(values.forumChatId);
    if (!chat?.is_forum) throw new Error('TELEGRAM_FORUM_CHAT_ID is not a Telegram forum supergroup.');
  }
  return { botUsername: me.username || null, forum: Boolean(values.forumChatId) };
}

function createPrompter(input = process.stdin, output = process.stdout) {
  const rl = readline.createInterface({ input, output });
  const ask = (question) => new Promise((resolve) => rl.question(question, resolve));
  const askSecret = (question) => new Promise((resolve) => {
    rl.stdoutMuted = false;
    rl.question(question, (answer) => { rl.stdoutMuted = false; output.write('\n'); resolve(answer); });
    rl.stdoutMuted = true;
  });
  const originalWrite = rl._writeToOutput.bind(rl);
  rl._writeToOutput = (text) => {
    if (!rl.stdoutMuted) return originalWrite(text);
    if (/^[\r\n]+$/.test(text)) return originalWrite(text);
    output.write('*');
  };
  return {
    async collect() {
      output.write('\nTeleGravity first-run setup\n\n');
      const token = await askSecret('Telegram bot token (hidden): ');
      const allowedUserId = await ask('Your Telegram user ID: ');
      const forumChatId = await ask('Forum supergroup chat ID (optional): ');
      const auto = (await ask('Enable AUTO_APPROVE? [y/N]: ')).trim().toLowerCase();
      const openaiApiKey = await askSecret('OpenAI API key for voice (optional, hidden): ');
      return {
        token, allowedUserId, forumChatId,
        autoApprove: auto === 'y' || auto === 'yes',
        cdpHost: '127.0.0.1', cdpPort: '9333', lang: 'tr', openaiApiKey
      };
    },
    close() { rl.close(); }
  };
}
async function runSetup(options = {}) {
  const root = options.root || path.resolve(__dirname, '..');
  const envPath = path.join(root, '.env');
  const log = options.log || ((line) => console.log(line));
  const collect = options.collect;
  if (!collect) throw new Error('Setup answers collector is required.');

  if (fs.existsSync(envPath) && !options.overwrite) {
    throw new Error(`.env already exists at ${envPath}. Re-run with --overwrite to replace it.`);
  }

  const values = await collect();
  log('Verifying Telegram configuration...');
  const telegram = await (options.validateTelegram || validateTelegram)(values);
  log(`Telegram bot verified${telegram.botUsername ? ` (@${telegram.botUsername})` : ''}.`);
  if (values.forumChatId) log('Telegram forum verified.');

  fs.writeFileSync(envPath, renderEnv(values), { encoding: 'utf8', mode: 0o600 });
  log('.env created.');

  if (options.installShortcut !== false) {
    const shortcut = (options.createShortcut || createDesktopShortcut)({ projectDir: root });
    log(shortcut.desktopShortcut ? 'Desktop shortcut created.' : 'Launcher prepared.');
  }

  if (options.runDoctor !== false) {
    const doctor = options.doctor || (() => spawnSync(process.execPath, [path.join(root, 'scripts', 'doctor.js')], {
      cwd: root, stdio: 'inherit', env: process.env
    }));
    const result = doctor();
    if (result?.status && result.status !== 0) throw new Error('Doctor reported a problem.');
  }
  return { ok: true, envPath };
}
async function main() {
  const prompter = createPrompter();
  try {
    await runSetup({
      overwrite: process.argv.includes('--overwrite'),
      collect: () => prompter.collect()
    });
    console.log('\nTeleGravity setup completed. Run the desktop shortcut or `npm start`.');
  } finally {
    prompter.close();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Setup failed: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { clean, renderEnv, validateTelegram, createPrompter, runSetup };
