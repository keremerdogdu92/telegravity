const puppeteer = require('puppeteer-core');

async function getPage(config) {
  try {
    const browser = await puppeteer.connect({
      browserURL: `http://${config.cdpHost}:${config.cdpPort}`,
      defaultViewport: null
    });

    const pages = await browser.pages();
    for (const page of pages) {
      const title = await page.title();
      if (title.includes('Antigravity') || page.url().includes('localhost') || pages.length === 1) {
        return { browser, page };
      }
    }
    return { browser, page: pages[0] };
  } catch (err) {
    return { error: `Antigravity masaüstü uygulamasına bağlanılamadı (Port: ${config.cdpPort}). Uygulamanın uzaktan kumanda modunda açık olduğundan emin olun.` };
  }
}

async function withPage(config, callback) {
  const res = await getPage(config);
  if (res.error) return { error: res.error };
  try {
    return await callback(res.page, res.browser);
  } finally {
    if (res.browser) res.browser.disconnect();
  }
}

module.exports = {
  getPage,
  withPage
};
