const fs = require('fs');
const os = require('os');
const path = require('path');
const { markdownToTelegramHTML } = require('../utils/markdown');
const { splitMessage } = require('../utils/telegram-helpers');
const { withPage } = require('../engine/cdp');
const { typeAndSend } = require('../engine/actions');

function getBrainDir() {
  return path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
}

function findArtifactFiles() {
  const brainDir = getBrainDir();
  if (!fs.existsSync(brainDir)) return [];

  const artifacts = [];
  try {
    const dirs = fs.readdirSync(brainDir);
    dirs.forEach(dir => {
      const fullDirPath = path.join(brainDir, dir);
      if (fs.statSync(fullDirPath).isDirectory()) {
        const files = fs.readdirSync(fullDirPath);
        files.forEach(file => {
          if (file.endsWith('.md') && !file.startsWith('.')) {
            const filePath = path.join(fullDirPath, file);
            const stat = fs.statSync(filePath);
            artifacts.push({
              name: `${dir.substring(0, 8)}.../${file}`,
              path: filePath,
              mtime: stat.mtimeMs
            });
          }
        });
      }
    });
  } catch (e) {}

  // En son düzenlenenler üstte
  return artifacts.sort((a, b) => b.mtime - a.mtime).slice(0, 10);
}

async function showArtifactList(bot, chatId) {
  const artifacts = findArtifactFiles();

  if (artifacts.length === 0) {
    bot.sendMessage(chatId, '📄 **Henüz artifact dosyası bulunamadı.**', { parse_mode: 'Markdown' });
    return;
  }

  const keyboard = artifacts.map((a, i) => [{
    text: `📄 ${a.name}`,
    callback_data: `art_view_${i}`
  }]);

  bot.sendMessage(chatId, '📄 **Son Oluşturulan Artifactler (Planlar / Raporlar):**', {
    parse_mode: 'Markdown',
    reply_markup: { inline_keyboard: keyboard }
  });
}

async function viewArtifact(bot, chatId, artifactIndex) {
  const artifacts = findArtifactFiles();
  const target = artifacts[artifactIndex];

  if (!target || !fs.existsSync(target.path)) {
    bot.sendMessage(chatId, '❌ Artifact dosyası bulunamadı.');
    return;
  }

  try {
    const rawMd = fs.readFileSync(target.path, 'utf-8');
    const htmlContent = markdownToTelegramHTML(rawMd);
    const chunks = splitMessage(htmlContent, 3800);

    for (const chunk of chunks) {
      await bot.sendMessage(chatId, chunk, { parse_mode: 'HTML' }).catch(async () => {
        // Fallback HTML parse error olursa düz text olarak gönder
        await bot.sendMessage(chatId, rawMd.substring(0, 3900));
      });
    }

    bot.sendMessage(chatId, `📌 **Artifact:** \`${target.name}\`\n\nMasaüstünde devam etmek (Proceed) ister misiniz?`, {
      parse_mode: 'Markdown',
      reply_markup: {
        inline_keyboard: [
          [{ text: '▶️ Devam Et (Proceed)', callback_data: 'art_proceed' }]
        ]
      }
    });
  } catch (err) {
    bot.sendMessage(chatId, `❌ Artifact okuma hatası: ${err.message}`);
  }
}

async function proceedArtifact(bot, chatId, config) {
  const res = await withPage(config, async (page) => {
    await typeAndSend(page, 'Proceed');
  });

  if (!res.error) {
    bot.sendMessage(chatId, '▶️ **"Proceed" komutu masaüstüne iletildi!**', { parse_mode: 'Markdown' });
  } else {
    bot.sendMessage(chatId, `❌ **Hata:** ${res.error}`);
  }
}

module.exports = {
  showArtifactList,
  viewArtifact,
  proceedArtifact,
  findArtifactFiles
};
