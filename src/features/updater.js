// src/features/updater.js
// Safe git-based auto-updater and /update command handler for TeleGravity (never overwrites local modifications).

const path = require('path');
const { execFile, spawn } = require('child_process');
const { withPage } = require('../engine/cdp');
const { extractAgentState } = require('../engine/state-extractor');
const log = require('../utils/logger');

const REPO_DIR = path.resolve(__dirname, '../..');
const NPM_CMD = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function defaultRun(cmd, args, cwd = REPO_DIR, timeoutMs = 45000) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { cwd, timeout: timeoutMs, windowsHide: true }, (error, stdout, stderr) => {
      if (error) {
        const detail = (stderr || stdout || error.message || '').trim();
        return reject(new Error(detail || `${cmd} ${args.join(' ')} failed`));
      }
      resolve(stdout || '');
    });
  });
}

async function checkForUpdates(repoDir = REPO_DIR, deps = {}) {
  const run = deps.run || defaultRun;
  try {
    await run('git', ['fetch', 'origin', 'main', '--quiet'], repoDir);
    const localHash = (await run('git', ['rev-parse', 'HEAD'], repoDir)).trim().slice(0, 7);
    const remoteHash = (await run('git', ['rev-parse', 'origin/main'], repoDir)).trim().slice(0, 7);
    const behindRaw = (await run('git', ['rev-list', '--count', 'HEAD..origin/main'], repoDir)).trim();
    const behindCount = Number.parseInt(behindRaw, 10) || 0;
    const statusOut = (await run('git', ['status', '--porcelain'], repoDir)).trim();
    const dirty = statusOut.length > 0;
    return {
      ok: true,
      hasUpdate: behindCount > 0 && localHash !== remoteHash,
      behindCount,
      localHash,
      remoteHash,
      dirty
    };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

async function applyUpdate(repoDir = REPO_DIR, deps = {}) {
  const run = deps.run || defaultRun;
  try {
    const check = await checkForUpdates(repoDir, { run });
    if (!check.ok) return check;
    if (check.dirty) {
      return { ok: false, code: 'DIRTY_WORKTREE', error: 'Yerel dosya değişiklikleri olduğu için otomatik güncelleme atlandı.' };
    }
    if (!check.hasUpdate) {
      return { ok: true, updated: false, fromHash: check.localHash, toHash: check.localHash, depsInstalled: false };
    }

    const changedFiles = (await run('git', ['diff', '--name-only', 'HEAD..origin/main'], repoDir)).trim();
    const needsInstall = /(^|\n)package(-lock)?\.json(\n|$)/.test(changedFiles);

    await run('git', ['pull', '--ff-only', 'origin', 'main'], repoDir);
    if (needsInstall) {
      await run(NPM_CMD, ['ci', '--no-audit', '--no-fund'], repoDir, 120000);
    }
    const newHash = (await run('git', ['rev-parse', 'HEAD'], repoDir)).trim().slice(0, 7);
    return {
      ok: true,
      updated: true,
      fromHash: check.localHash,
      toHash: newHash,
      depsInstalled: needsInstall
    };
  } catch (error) {
    return { ok: false, code: 'UPDATE_FAILED', error: error.message };
  }
}

async function restartSelf(bot, repoDir = REPO_DIR) {
  try {
    if (bot && typeof bot.stopPolling === 'function') {
      await bot.stopPolling().catch(() => {});
    }
  } catch {}
  const child = spawn(process.execPath, ['src/index.js'], {
    cwd: repoDir,
    detached: true,
    stdio: 'ignore',
    windowsHide: true
  });
  child.unref();
  setTimeout(() => process.exit(0), 600);
}

async function handleUpdateCommand(bot, chatId, config, options = {}, deps = {}) {
  const threadOpts = options.message_thread_id !== undefined ? { message_thread_id: options.message_thread_id } : {};
  const statusMsg = await bot.sendMessage(chatId, '🔍 Güncellemeler kontrol ediliyor...', threadOpts);
  const check = await checkForUpdates(REPO_DIR, deps);
  if (!check.ok) {
    await bot.editMessageText(`❌ Güncelleme kontrolü başarısız: ${check.error}`, { chat_id: chatId, message_id: statusMsg.message_id }).catch(() => {});
    return check;
  }
  if (!check.hasUpdate) {
    await bot.editMessageText(`✅ TeleGravity zaten güncel (\`${check.localHash}\`).`, { chat_id: chatId, message_id: statusMsg.message_id, parse_mode: 'Markdown' }).catch(() => {});
    return check;
  }
  if (check.dirty) {
    await bot.editMessageText(`⚠️ ${check.behindCount} yeni güncelleme var (\`${check.localHash}\` → \`${check.remoteHash}\`), ancak yerel değişiklikler olduğu için otomatik çekilmedi.`, { chat_id: chatId, message_id: statusMsg.message_id, parse_mode: 'Markdown' }).catch(() => {});
    return check;
  }

  await bot.editMessageText(`⬇️ ${check.behindCount} yeni güncelleme indiriliyor (\`${check.localHash}\` → \`${check.remoteHash}\`)...`, { chat_id: chatId, message_id: statusMsg.message_id, parse_mode: 'Markdown' }).catch(() => {});
  const res = await applyUpdate(REPO_DIR, deps);
  if (!res.ok) {
    await bot.editMessageText(`❌ Güncelleme başarısız: ${res.error}`, { chat_id: chatId, message_id: statusMsg.message_id }).catch(() => {});
    return res;
  }
  await bot.editMessageText(`✅ **Güncellendi!** (\`${res.fromHash}\` → \`${res.toHash}\`${res.depsInstalled ? ' + paketler yenilendi' : ''})\n🔄 Bot yeniden başlatılıyor...`, { chat_id: chatId, message_id: statusMsg.message_id, parse_mode: 'Markdown' }).catch(() => {});
  if (!deps.skipRestart) await restartSelf(bot, REPO_DIR);
  return res;
}

function startUpdateMonitor(bot, config, deps = {}) {
  const intervalMs = deps.intervalMs || 6 * 60 * 60 * 1000; // 6 hours
  const initialDelayMs = deps.initialDelayMs || 15000;
  let notifiedHash = null;

  const runCheck = async () => {
    const check = await checkForUpdates(REPO_DIR, deps);
    if (!check.ok || !check.hasUpdate || check.dirty) return;

    const targetChatId = config.telegramForumChatId || config.allowedUserId;
    if (!targetChatId) return;

    if (config.autoUpdate) {
      // Only auto-update when Antigravity is idle so we never interrupt active work
      const state = await withPage(config, async (page) => extractAgentState(page)).catch(() => null);
      if (state?.active) {
        log.info('Auto-update deferred because Antigravity is currently active.');
        return;
      }
      const res = await applyUpdate(REPO_DIR, deps);
      if (res.ok && res.updated) {
        await bot.sendMessage(
          targetChatId,
          `🔄 **TeleGravity otomatik güncellendi** (\`${res.fromHash}\` → \`${res.toHash}\`). Yeniden başlatılıyor...`,
          { parse_mode: 'Markdown' }
        ).catch(() => {});
        if (!deps.skipRestart) await restartSelf(bot, REPO_DIR);
      }
      return;
    }

    // Manual mode (AUTO_UPDATE=false): notify once per remote commit with 1-tap button
    if (notifiedHash === check.remoteHash) return;
    notifiedHash = check.remoteHash;
    await bot.sendMessage(
      targetChatId,
      `🆕 **Yeni TeleGravity güncellemesi var!** (${check.behindCount} commit: \`${check.localHash}\` → \`${check.remoteHash}\`)`,
      {
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [[{ text: '🔄 Güncelle ve Yeniden Başlat', callback_data: 'update:apply' }]]
        }
      }
    ).catch(() => {});
  };

  const t1 = setTimeout(() => runCheck().catch(() => {}), initialDelayMs);
  const t2 = setInterval(() => runCheck().catch(() => {}), intervalMs);
  if (typeof t1.unref === 'function') t1.unref();
  if (typeof t2.unref === 'function') t2.unref();
  return () => { clearTimeout(t1); clearInterval(t2); };
}

module.exports = { checkForUpdates, applyUpdate, restartSelf, handleUpdateCommand, startUpdateMonitor };
