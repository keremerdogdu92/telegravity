// src/engine/session-manager.js
// Maintains a reusable Puppeteer/CDP connection to the local Antigravity renderer and self-recovers after renderer or browser disconnects.

const puppeteer = require('puppeteer-core');

class CdpSessionManager {
  constructor(options = {}) {
    this.puppeteer = options.puppeteer || puppeteer;
    this.browser = null;
    this.page = null;
    this.endpoint = null;
    this.connectPromise = null;
  }

  _endpointFor(config) {
    return `http://${config.cdpHost}:${config.cdpPort}`;
  }

  async _isPageHealthy(page) {
    if (!page || page.isClosed()) return false;
    try {
      await page.evaluate(() => document.readyState);
      return true;
    } catch {
      return false;
    }
  }

  async _selectAntigravityPage(browser) {
    const pages = await browser.pages();
    if (pages.length === 0) return null;

    let fallback = null;
    for (const page of pages) {
      if (page.isClosed()) continue;
      const url = page.url();
      let title = '';
      try { title = await page.title(); } catch { continue; }

      const normalizedTitle = title.toLowerCase();
      const normalizedUrl = url.toLowerCase();
      if (normalizedTitle === 'antigravity' || normalizedTitle.includes('antigravity')) return page;
      if (!fallback && normalizedUrl.includes('127.0.0.1')) fallback = page;
      if (!fallback && normalizedUrl.includes('localhost')) fallback = page;
    }

    return fallback || pages.find((page) => !page.isClosed()) || null;
  }

  async _connect(config) {
    const endpoint = this._endpointFor(config);
    const browser = await this.puppeteer.connect({ browserURL: endpoint, defaultViewport: null });
    const page = await this._selectAntigravityPage(browser);

    if (!page) {
      browser.disconnect();
      throw new Error('No usable Antigravity renderer page was found.');
    }

    this.browser = browser;
    this.page = page;
    this.endpoint = endpoint;
    browser.once('disconnected', () => this.reset(false));
    return page;
  }

  async getPage(config) {
    const endpoint = this._endpointFor(config);
    if (this.endpoint !== endpoint) this.reset();
    if (await this._isPageHealthy(this.page)) return this.page;

    this.reset();
    if (!this.connectPromise) {
      this.connectPromise = this._connect(config).finally(() => {
        this.connectPromise = null;
      });
    }
    return this.connectPromise;
  }

  async health(config) {
    try {
      const page = await this.getPage(config);
      return { ok: true, title: await page.title(), url: page.url() };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  }

  reset(disconnect = true) {
    const browser = this.browser;
    this.browser = null;
    this.page = null;
    this.endpoint = null;
    if (disconnect && browser) {
      try { browser.disconnect(); } catch { /* Browser may already be disconnected. */ }
    }
  }
}

const defaultSessionManager = new CdpSessionManager();

module.exports = { CdpSessionManager, defaultSessionManager };
