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

async function showUsageStatus(bot, chatId, config, options = {}, deps = {}) {
  const runWithPage = deps.withPage || withPage;
  const extract = deps.extractAgentState || extractAgentState;
  const threadOpts = options.message_thread_id !== undefined ? { message_thread_id: options.message_thread_id } : {};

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
    await bot.sendMessage(chatId, `❌ Kota bilgisi alınamadı: ${res.error}`, threadOpts);
    return res;
  }

  const parsed = parseUsageText(res.usageRaw);
  const message = formatUsageMessage(parsed, { activeModel: res.activeModel, contextUsage: res.contextUsage });
  await bot.sendMessage(chatId, message, { parse_mode: 'Markdown', ...threadOpts });
  return { ok: true, parsed };
}

module.exports = { parseUsageText, formatUsageMessage, showUsageStatus, progressBar };
