// src/features/completion-detector.js
// Pure semantic completion state machine combining Antigravity DOM signals with an adaptive quiet window.

const WAITING_STATUSES = new Set(['waiting_tool', 'waiting_question', 'waiting_approval']);

class CompletionDetector {
  constructor(baseline = {}, options = {}) {
    this.baselineAssistantCount = Number(baseline.assistantCount || 0);
    this.baselineAssistantId = baseline.latestAssistantId || null;
    this.baselineAssistantText = baseline.latestAssistantText || '';
    this.highConfidenceMs = options.highConfidenceMs ?? 350;
    this.mediumConfidenceMs = options.mediumConfidenceMs ?? 900;
    this.multiToolCorridorMs = options.multiToolCorridorMs ?? 2800;

    this.phase = 'WAITING_TURN';
    this.sawToolOrPlan = false;
    this.sawActive = false;
    this.lastText = this.baselineAssistantText;
    this.lastMutationAt = Date.now();
  }

  evaluate(state = {}, now = Date.now()) {
    const messages = Array.isArray(state.messages) ? state.messages : [];
    const assistantMessages = messages.filter((m) => m.role === 'assistant');
    const latest = state.latestAssistant || assistantMessages.at(-1) || null;
    const signals = state.signals || {};
    const progress = state.progress || {};

    if ((progress.toolCalls?.length || 0) > 0 || (progress.planSteps?.length || 0) > 0 || signals.hasRunningTool) {
      this.sawToolOrPlan = true;
    }

    const hasPendingInteraction = Boolean(signals.hasPendingInteraction || WAITING_STATUSES.has(state.status));
    const isBusy = Boolean(
      state.active ||
      signals.hasCancelButton ||
      signals.hasAgentLoading ||
      signals.hasConvSpinner ||
      signals.hasLiveThought ||
      signals.hasRunningTool
    );

    const hasNewAssistant = assistantMessages.length > this.baselineAssistantCount
      || (latest?.id && latest.id !== this.baselineAssistantId)
      || (latest?.text && latest.text !== this.baselineAssistantText);

    const currentText = latest?.text || '';
    if (currentText !== this.lastText) {
      this.lastText = currentText;
      this.lastMutationAt = now;
    }

    if (hasPendingInteraction) {
      this.phase = 'BLOCKED';
      return { phase: 'BLOCKED', quietWindowMs: null, hasNewAssistant, isBusy: false };
    }

    if (isBusy) {
      this.sawActive = true;
      this.phase = 'ACTIVE';
      return { phase: 'ACTIVE', quietWindowMs: null, hasNewAssistant, isBusy: true };
    }

    if (!hasNewAssistant) {
      this.phase = 'WAITING_TURN';
      return { phase: 'WAITING_TURN', quietWindowMs: null, hasNewAssistant: false, isBusy: false };
    }

    const hasWorkedFor = Boolean(signals.hasWorkedFor || latest?.worked);
    const hasResponseToolbar = Boolean(signals.hasResponseToolbar);
    const hasSendReady = signals.hasSendReady !== false && !signals.hasCancelButton;
    const hasPendingPlanSteps = Boolean(signals.hasPendingPlanSteps);
    const hasOutput = Boolean(currentText || hasWorkedFor);

    if (!hasOutput) {
      this.phase = 'ACTIVE';
      return { phase: 'ACTIVE', quietWindowMs: null, hasNewAssistant: true, isBusy: false };
    }

    let quietWindowMs;
    if (hasSendReady && (hasWorkedFor || hasResponseToolbar) && !hasPendingPlanSteps) {
      quietWindowMs = this.highConfidenceMs;
    } else if (this.sawToolOrPlan || hasPendingPlanSteps) {
      quietWindowMs = this.multiToolCorridorMs;
    } else {
      quietWindowMs = this.mediumConfidenceMs;
    }

    this.phase = 'SETTLING';
    return { phase: 'SETTLING', quietWindowMs, hasNewAssistant: true, isBusy: false };
  }
}

module.exports = { CompletionDetector };
