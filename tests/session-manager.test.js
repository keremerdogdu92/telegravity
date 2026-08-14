// tests/session-manager.test.js
// Verifies persistent CDP reuse, target selection, endpoint changes, and self-recovery without requiring a live Antigravity instance.

import { describe, it, expect, vi } from 'vitest';
import { CdpSessionManager } from '../src/engine/session-manager.js';

function createPage({ title = 'Antigravity', url = 'https://127.0.0.1:5000/', healthy = true } = {}) {
  let closed = false;
  return {
    title: vi.fn().mockResolvedValue(title),
    url: vi.fn(() => url),
    isClosed: vi.fn(() => closed),
    evaluate: vi.fn(async () => {
      if (!healthy) throw new Error('Renderer unavailable');
      return 'complete';
    }),
    closeForTest: () => { closed = true; }
  };
}

function createBrowser(pages) {
  let disconnectedHandler = null;
  return {
    pages: vi.fn().mockResolvedValue(pages),
    once: vi.fn((event, handler) => { if (event === 'disconnected') disconnectedHandler = handler; }),
    disconnect: vi.fn(),
    disconnectForTest: () => disconnectedHandler?.()
  };
}

describe('CdpSessionManager', () => {
  it('reuses one browser connection while the Antigravity page remains healthy', async () => {
    const page = createPage();
    const browser = createBrowser([page]);
    const fakePuppeteer = { connect: vi.fn().mockResolvedValue(browser) };
    const manager = new CdpSessionManager({ puppeteer: fakePuppeteer });
    const config = { cdpHost: '127.0.0.1', cdpPort: '9333' };

    expect(await manager.getPage(config)).toBe(page);
    expect(await manager.getPage(config)).toBe(page);
    expect(fakePuppeteer.connect).toHaveBeenCalledTimes(1);
    expect(browser.disconnect).not.toHaveBeenCalled();
  });

  it('prefers the Antigravity renderer over unrelated pages', async () => {
    const unrelated = createPage({ title: 'Loading', url: 'data:text/html,test' });
    const antigravity = createPage();
    const fakePuppeteer = { connect: vi.fn().mockResolvedValue(createBrowser([unrelated, antigravity])) };
    const manager = new CdpSessionManager({ puppeteer: fakePuppeteer });

    const page = await manager.getPage({ cdpHost: '127.0.0.1', cdpPort: '9333' });
    expect(page).toBe(antigravity);
  });

  it('reconnects after the browser disconnect event', async () => {
    const firstPage = createPage();
    const secondPage = createPage({ url: 'https://127.0.0.1:5001/' });
    const firstBrowser = createBrowser([firstPage]);
    const secondBrowser = createBrowser([secondPage]);
    const fakePuppeteer = { connect: vi.fn().mockResolvedValueOnce(firstBrowser).mockResolvedValueOnce(secondBrowser) };
    const manager = new CdpSessionManager({ puppeteer: fakePuppeteer });
    const config = { cdpHost: '127.0.0.1', cdpPort: '9333' };

    expect(await manager.getPage(config)).toBe(firstPage);
    firstBrowser.disconnectForTest();
    expect(await manager.getPage(config)).toBe(secondPage);
    expect(fakePuppeteer.connect).toHaveBeenCalledTimes(2);
  });

  it('disconnects and reconnects when the configured endpoint changes', async () => {
    const firstBrowser = createBrowser([createPage()]);
    const secondBrowser = createBrowser([createPage()]);
    const fakePuppeteer = { connect: vi.fn().mockResolvedValueOnce(firstBrowser).mockResolvedValueOnce(secondBrowser) };
    const manager = new CdpSessionManager({ puppeteer: fakePuppeteer });

    await manager.getPage({ cdpHost: '127.0.0.1', cdpPort: '9444' });
    await manager.getPage({ cdpHost: '127.0.0.1', cdpPort: '9333' });

    expect(firstBrowser.disconnect).toHaveBeenCalledTimes(1);
    expect(fakePuppeteer.connect).toHaveBeenCalledTimes(2);
  });
});
