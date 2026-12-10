// src/features/progress-formatter.js
// Accumulates Antigravity turn progress (thinking, plan steps, tool calls) and renders live and frozen Telegram summaries.

function formatElapsed(ms) {
  const sec = Math.max(0, Math.round(ms / 1000));
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s ? `${m}m ${s}s` : `${m}m`;
}

class ProgressAccumulator {
  constructor(startedAt = Date.now()) {
    this.startedAt = startedAt;
    this.planSteps = [];
    this.toolMap = new Map();
    this.thoughtHeader = null;
    this.thoughtPreview = '';
    this.worked = null;
    this.activityText = null;
    this.status = 'thinking';
    this.responseChars = 0;
    this.contextUsage = null;
  }

  update(state = {}) {
    if (!state) return;
    this.status = state.status || this.status;
    if (state.activityText) this.activityText = state.activityText;
    if (state.contextUsage) this.contextUsage = state.contextUsage;
    const latest = state.latestAssistant || null;
    if (latest?.text) this.responseChars = latest.text.length;
    if (latest?.worked || state.progress?.worked) {
      this.worked = latest?.worked || state.progress?.worked;
    }
    const thought = latest?.thought || state.progress?.thought || null;
    if (thought?.header) this.thoughtHeader = thought.header;
    if (thought?.text && thought.text.length >= this.thoughtPreview.length) {
      this.thoughtPreview = thought.text;
    }
    const steps = state.progress?.planSteps || [];
    if (steps.length > 0) this.planSteps = steps;
    const tools = state.progress?.toolCalls || [];
    for (const tool of tools) {
      if (!tool?.label) continue;
      this.toolMap.set(tool.label, tool.status || 'done');
    }
  }

  snapshot(now = Date.now()) {
    return {
      elapsedMs: Math.max(0, now - this.startedAt),
      status: this.status,
      activityText: this.activityText,
      thoughtHeader: this.thoughtHeader,
      thoughtPreview: this.thoughtPreview,
      worked: this.worked,
      planSteps: this.planSteps,
      toolCalls: Array.from(this.toolMap.entries()).map(([label, status]) => ({ label, status })),
      responseChars: this.responseChars,
      contextUsage: this.contextUsage
    };
  }
}

function formatLiveProgress(snap) {
  const lines = [];
  const elapsed = formatElapsed(snap.elapsedMs);
  if (['waiting_tool', 'waiting_question', 'waiting_approval'].includes(snap.status)) {
    lines.push(`⏸️ Onay / yanıt bekleniyor... (${elapsed})`);
  } else {
    lines.push(`⏳ Antigravity çalışıyor... (${elapsed})`);
  }

  if (snap.thoughtHeader || snap.thoughtPreview) {
    lines.push('');
    lines.push(`🧠 ${snap.thoughtHeader || 'Düşünüyor...'}`);
    if (snap.thoughtPreview) {
      const tail = snap.thoughtPreview.slice(-220).replace(/\s+/g, ' ').trim();
      if (tail) lines.push(`   └ ${tail}`);
    }
  }

  if (snap.planSteps.length > 0) {
    const doneCount = snap.planSteps.filter((s) => s.status === 'done').length;
    lines.push('');
    lines.push(`📋 Plan (${doneCount}/${snap.planSteps.length}):`);
    for (const step of snap.planSteps.slice(0, 8)) {
      const icon = step.status === 'done' ? '✅' : step.status === 'active' ? '🔄' : '⬜';
      lines.push(`${icon} ${step.text}`);
    }
  }

  if (snap.toolCalls.length > 0) {
    lines.push('');
    lines.push('🛠️ Araçlar:');
    for (const tool of snap.toolCalls.slice(-5)) {
      const icon = tool.status === 'running' ? '⏳' : '✅';
      lines.push(`${icon} ${tool.label}`);
    }
  } else if (snap.activityText && !snap.thoughtHeader) {
    lines.push('');
    lines.push(`⚙️ ${snap.activityText}`);
  }

  if (snap.responseChars > 0) {
    lines.push('');
    lines.push(`✍️ Yanıt yazılıyor... (${snap.responseChars} karakter)`);
  }

  return lines.join('\n').slice(0, 1500);
}

function formatFrozenSummary(snap, { outcome = 'completed' } = {}) {
  const durationLabel = snap.worked || formatElapsed(snap.elapsedMs);
  const headerIcon = outcome === 'stopped' ? '⏹️ Durduruldu' : outcome === 'timeout' ? '⚠️ Zaman aşımı' : '✅ Süreç Özeti';
  const ctxPct = Number.isFinite(snap.contextUsage?.percent) ? snap.contextUsage.percent : null;
  const ctxBadge = ctxPct !== null ? ` • 📊 Context %${ctxPct}` : '';
  const ctxHint = ctxPct !== null && ctxPct >= 80 ? `\n⚠️ Context %${ctxPct} dolu (/compact veya /new düşünebilirsin)` : '';
  const hasDetails = snap.planSteps.length > 0 || snap.toolCalls.length > 0 || Boolean(snap.thoughtHeader);

  if (!hasDetails && outcome === 'completed') {
    return `✅ Tamamlandı • ${durationLabel}${ctxBadge}${ctxHint}`;
  }

  const lines = [`${headerIcon} • ${durationLabel}${ctxBadge}`];
  if (snap.thoughtHeader) lines.push(`🧠 ${snap.thoughtHeader}`);
  if (snap.planSteps.length > 0) {
    const doneCount = snap.planSteps.filter((s) => s.status === 'done').length;
    lines.push(`📋 Plan: ${doneCount}/${snap.planSteps.length} adım tamamlandı`);
  }
  if (snap.toolCalls.length > 0) {
    const labels = snap.toolCalls.slice(-6).map((t) => t.label.replace(/^Running\s+/i, '').trim());
    lines.push(`🛠️ Araçlar (${snap.toolCalls.length}): ${labels.join(' • ')}`);
  }
  if (ctxHint) lines.push(ctxHint.trim());
  return lines.join('\n').slice(0, 1200);
}

module.exports = { ProgressAccumulator, formatLiveProgress, formatFrozenSummary };
