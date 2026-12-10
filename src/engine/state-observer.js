// src/engine/state-observer.js
// Bridges Antigravity DOM mutations into deduplicated structured state events and self-heals the injected observer with a lightweight heartbeat.

const { defaultSessionManager } = require('./session-manager');
const { extractAgentState } = require('./state-extractor');

class AgentStateObserver {
  constructor(options = {}) {
    this.sessionManager = options.sessionManager || defaultSessionManager;
    this.extractState = options.extractState || extractAgentState;
    this.heartbeatMs = options.heartbeatMs || 15000;
    this.config = null;
    this.onState = null;
    this.page = null;
    this.timer = null;
    this.running = false;
    this.lastSignature = null;
    this.bindingPages = new WeakSet();
    this.pullInFlight = false;
    this.pullPending = false;
  }

  async _publishCurrentState() {
    if (!this.running || !this.page) return;
    if (this.pullInFlight) { this.pullPending = true; return; }
    this.pullInFlight = true;
    try {
      const state = await this.extractState(this.page);
      const signature = JSON.stringify({
        status: state.status,
        active: state.active,
        activityText: state.activityText,
        messages: state.messages,
        signals: state.signals,
        progress: state.progress
      });
      if (signature !== this.lastSignature) {
        this.lastSignature = signature;
        await this.onState?.(state);
      }
    } finally {
      this.pullInFlight = false;
      if (this.pullPending && this.running) {
        this.pullPending = false;
        queueMicrotask(() => this._publishCurrentState().catch(() => {}));
      }
    }
  }

  async _ensureBinding(page) {
    if (this.bindingPages.has(page)) return;
    if (typeof page.removeExposedFunction === 'function') {
      await page.removeExposedFunction('__telegravityStateChanged').catch(() => {});
    }
    await page.evaluate(() => {
      try { delete window.__telegravityStateChanged; } catch {}
    }).catch(() => {});
    try {
      await page.exposeFunction('__telegravityStateChanged', async () => {
        await this._publishCurrentState();
      });
    } catch (error) {
      if (!/already exists/i.test(error?.message || '')) throw error;
    }
    this.bindingPages.add(page);
  }

  async _inject(page) {
    await this._ensureBinding(page);
    await page.evaluate(() => {
      if (window.__TELEGRAVITY_STATE_OBSERVER) {
        window.__TELEGRAVITY_STATE_OBSERVER.disconnect();
      }
      if (window.__TELEGRAVITY_COMPOSER_OBSERVER) {
        window.__TELEGRAVITY_COMPOSER_OBSERVER.disconnect();
      }
      if (window.__TELEGRAVITY_STATE_TIMER) {
        clearTimeout(window.__TELEGRAVITY_STATE_TIMER);
      }

      const root = document.querySelector('[data-testid="conversation-view"]') || document.body;
      const composerRoot = document.querySelector('#antigravity\\.agentSidePanelInputBox')
        || document.querySelector('[aria-label="Message input"][contenteditable="true"]')?.closest('form, [data-testid], div')
        || null;
      const notify = () => {
        clearTimeout(window.__TELEGRAVITY_STATE_TIMER);
        window.__TELEGRAVITY_STATE_TIMER = setTimeout(() => {
          Promise.resolve(window.__telegravityStateChanged?.()).catch(() => {});
        }, 75);
      };

      const observer = new MutationObserver(notify);
      observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true });
      window.__TELEGRAVITY_STATE_OBSERVER = observer;
      if (composerRoot && composerRoot !== root && !root.contains(composerRoot)) {
        const composerObserver = new MutationObserver(notify);
        composerObserver.observe(composerRoot, { childList: true, subtree: true, attributes: true });
        window.__TELEGRAVITY_COMPOSER_OBSERVER = composerObserver;
      }
      window.__TELEGRAVITY_STATE_OBSERVER_ACTIVE = true;
      return true;
    });
  }

  async _ensureAttached() {
    if (!this.running) return;
    const page = await this.sessionManager.getPage(this.config);
    const pageChanged = page !== this.page;
    this.page = page;

    let active = false;
    if (!pageChanged) {
      try {
        active = await page.evaluate(() => Boolean(window.__TELEGRAVITY_STATE_OBSERVER_ACTIVE && window.__TELEGRAVITY_STATE_OBSERVER));
      } catch {
        active = false;
      }
    }

    if (pageChanged || !active) {
      await this._inject(page);
      this.lastSignature = null;
      await this._publishCurrentState();
    }
  }

  async start(config, onState) {
    if (this.running) return;
    this.config = config;
    this.onState = onState;
    this.running = true;
    await this._ensureAttached();
    this.timer = setInterval(() => {
      this._ensureAttached().catch(() => {});
    }, this.heartbeatMs);
  }

  async stop() {
    this.running = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.page && !this.page.isClosed?.()) {
      await this.page.evaluate(() => {
        window.__TELEGRAVITY_STATE_OBSERVER?.disconnect();
        window.__TELEGRAVITY_STATE_OBSERVER = null;
        window.__TELEGRAVITY_STATE_OBSERVER_ACTIVE = false;
        clearTimeout(window.__TELEGRAVITY_STATE_TIMER);
      }).catch(() => {});
    }
    this.page = null;
    this.lastSignature = null;
    this.pullPending = false;
  }
}

module.exports = { AgentStateObserver };
