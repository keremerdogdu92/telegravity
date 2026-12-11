// src/features/usage.js
// Extracts Antigravity model quota limits ("View Usage") and live Context Window % for the /usage command.

const { withPage } = require('../engine/cdp');
const { extractAgentState } = require('../engine/state-extractor');

function progressBar(percent, size = 10) {
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
  const filled = Math.round((clamped / 100) * size);
  return '█'.repeat(filled) + '░'.repeat(size - filled);
}

function parseUsageText(rawText) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const groups = [];
  let currentGroup = null;
  let currentLimit = null;
  let plan = null;

  for (const line of lines) {
    if (/^Google AI (Pro|Ultra|Free|Enterprise)/i.test(line)) {
      plan = line;
      continue;
    }
    if (/^Gemini Models$/i.test(line) || /^Claude and GPT models$/i.test(line) || /models$/i.test(line)) {
      currentGroup = { name: line, limits: [] };
      groups.push(currentGroup);
      currentLimit = null;
      continue;
    }
    if (currentGroup && /^(Weekly limit|5h limit|Daily limit|Hourly limit|Monthly limit)/i.test(line)) {
      currentLimit = { name: line, percentLeft: null, resetsIn: null };
      currentGroup.limits.push(currentLimit);
      continue;
    }
    if (currentLimit) {
      const pctMatch = line.match(/(\d+)\s*%\s*left/i);
      if (pctMatch) {
        currentLimit.percentLeft = Number(pctMatch[1]);
        continue;
      }
      const resetMatch = line.match(/^Resets in\s+(.+)$/i);
      if (resetMatch) {
        currentLimit.resetsIn = resetMatch[1].trim();
        continue;
      }
    }
  }

  return { plan, groups };
}

function formatUsageMessage(parsed, meta = {}) {
  const lines = ['📊 **Antigravity Kota & Context Durumu**'];
  if (meta.activeModel) lines.push(`🧠 **Aktif Model:** \`${meta.activeModel}\``);
  if (parsed.plan) lines.push(`💳 **Plan:** ${parsed.plan}`);
  if (Number.isFinite(meta.contextUsage?.percent)) {
    const pct = meta.contextUsage.percent;
    lines.push(`🪟 **Context:** %${pct} dolu \`[${progressBar(pct)}]\`${pct >= 80 ? ' ⚠️' : ''}`);
  }

  for (const group of parsed.groups || []) {
    lines.push('');
    lines.push(`**${group.name}**`);
    for (const lim of group.limits || []) {
      const pct = lim.percentLeft !== null ? `%${lim.percentLeft} kalan` : '?';
      const bar = lim.percentLeft !== null ? ` \`[${progressBar(lim.percentLeft)}]\`` : '';
      const reset = lim.resetsIn ? ` _(yenilenme: ${lim.resetsIn})_` : '';
      lines.push(`• ${lim.name}: **${pct}**${bar}${reset}`);
    }
  }

  if (!parsed.groups?.length && !meta.contextUsage) {
    lines.push('\n⚠️ Kota bilgisi şu an okunamadı.');
  }

  return lines.join('\n');
}

async function fetchUsageSnapshot(config, deps = {}) {
  const runWithPage = deps.withPage || withPage;
  const extract = deps.extractAgentState || extractAgentState;

  const res = await runWithPage(config, async (page) => {
    const state = await extract(page).catch(() => null);
    let usageRaw = '';
    const opened = await page.evaluate(() => {
      const btn = document.querySelector('[data-testid="model-selector-trigger"]');
      if (!btn || btn.disabled) return false;
      btn.click();
      return true;
    });
    if (opened) {
      await new Promise((r) => setTimeout(r, 300));
      const clickedUsage = await page.evaluate(() => {
        const item = document.querySelector('[data-testid="model-selector-view-usage"]');
        if (!item) return false;
        item.click();
        return true;
      });
      if (clickedUsage) {
        await new Promise((r) => setTimeout(r, 650));
        usageRaw = await page.evaluate(() => {
          const text = document.body.innerText || '';
          const idx = text.lastIndexOf('Gemini Models');
          return idx >= 0 ? text.slice(Math.max(0, idx - 60), idx + 1400) : '';
        });
      }
      await page.keyboard.press('Escape').catch(() => {});
      await new Promise((r) => setTimeout(r, 120));
      await page.keyboard.press('Escape').catch(() => {});
    }
    return {
      usageRaw,
      activeModel: state?.activeModel || null,
      contextUsage: state?.contextUsage || null
    };
  });

  if (res?.error) {
    return { ok: false, error: res.error };
  }

  const parsed = parseUsageText(res?.usageRaw || '');
  return {
    ok: true,
    parsed,
    activeModel: res?.activeModel || null,
    contextUsage: res?.contextUsage || null,
    fetchedAt: Date.now()
  };
}

async function showUsageStatus(bot, chatId, config, options = {}, deps = {}) {
  const threadOpts = options.message_thread_id !== undefined ? { message_thread_id: options.message_thread_id } : {};
  const snap = await fetchUsageSnapshot(config, deps);

  if (!snap.ok) {
    await bot.sendMessage(chatId, `❌ Kota bilgisi alınamadı: ${snap.error}`, threadOpts);
    return { error: snap.error };
  }

  const message = formatUsageMessage(snap.parsed, { activeModel: snap.activeModel, contextUsage: snap.contextUsage });
  await bot.sendMessage(chatId, message, { parse_mode: 'Markdown', ...threadOpts });

  // Also feed shared quota cache & passively refresh existing pinned status if present
  try {
    const { updateCachedQuota, refreshExistingPinnedStatus } = require('./pinned-status');
    if (snap.parsed?.groups?.length) updateCachedQuota(snap.parsed, snap.fetchedAt);
    if (typeof bot.pinChatMessage === 'function') {
      refreshExistingPinnedStatus(
        bot,
        { chatId, messageThreadId: options.message_thread_id },
        config,
        { state: { activeModel: snap.activeModel, contextUsage: snap.contextUsage } }
      ).catch(() => {});
    }
  } catch (_) {}

  return { ok: true, parsed: snap.parsed };
}

module.exports = { parseUsageText, formatUsageMessage, fetchUsageSnapshot, showUsageStatus, progressBar };
