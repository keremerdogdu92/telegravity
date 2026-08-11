// src/engine/navigation.js
// Discovers and activates Antigravity projects and conversations using stable sidebar metadata instead of truncated titles.

const crypto = require('crypto');

function projectKey(name, index) {
  return `p${index}_${crypto.createHash('sha1').update(name).digest('hex').slice(0, 8)}`;
}

async function discoverNavigation(page) {
  if (!page) return { projects: [], conversations: [] };
  const raw = await page.evaluate(() => {
    const clean = (value) => (value || '').replace(/\s+/g, ' ').trim();
    const sidebar = document.querySelector('[aria-label="Sidebar"]') || document.querySelector('aside') || document.body;
    const conversations = Array.from(sidebar.querySelectorAll('[data-testid="conversation-row-sidebar"]')).map((row) => ({
      id: row.getAttribute('data-cascade-id') || row.querySelector('a[href*="/c/"]')?.getAttribute('href')?.split('/c/')[1] || null,
      title: row.querySelector('a[aria-label]')?.getAttribute('aria-label') || clean(row.querySelector('span')?.textContent) || clean(row.textContent),
      selected: row.getAttribute('data-selected') === 'true',
      pinned: row.getAttribute('data-pinned') === 'true'
    })).filter((item) => item.id && item.title);

    const explicitProjects = Array.from(sidebar.querySelectorAll('[data-testid*="project-row"], [data-testid="project-row-sidebar"], [aria-label^="Project:"]'));
    let projectNodes = explicitProjects;
    if (!projectNodes.length) {
      projectNodes = Array.from(sidebar.querySelectorAll('button')).filter((node) =>
        String(node.className || '').includes('group/headerbtn') && clean(node.innerText || node.textContent).length > 0
      );
    }
    if (!projectNodes.length) {
      const headers = Array.from(sidebar.querySelectorAll('[data-testid="section-header"]'));
      const projectHeader = headers.find((node) => clean(node.textContent).toLowerCase() === 'projects');
      const conversationHeader = headers.find((node) => clean(node.textContent).toLowerCase() === 'conversations');
      if (projectHeader && conversationHeader) {
        const all = Array.from(sidebar.querySelectorAll('a,button,[role="button"],[tabindex="0"]'));
        projectNodes = all.filter((node) => {
          if (node.getAttribute('data-testid') === 'sidebar-add-project-button') return false;
          const afterProjects = Boolean(projectHeader.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING);
          const beforeConversations = Boolean(conversationHeader.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_PRECEDING);
          return afterProjects && beforeConversations && clean(node.innerText || node.textContent).length > 0;
        });
      }
    }
    const projects = [];
    for (const node of projectNodes) {
      const name = node.getAttribute('aria-label')?.replace(/^Project:\s*/i, '') || clean(node.innerText || node.textContent);
      if (!name || projects.some((item) => item.name === name)) continue;
      projects.push({ name });
    }
    return { projects, conversations };
  });
  return {
    projects: raw.projects.map((item, index) => ({ ...item, id: projectKey(item.name, index) })),
    conversations: raw.conversations
  };
}

async function openConversation(page, conversationId) {
  if (!page || !conversationId) return { ok: false, code: 'INVALID_CONVERSATION' };
  return page.evaluate((id) => {
    const row = Array.from(document.querySelectorAll('[data-testid="conversation-row-sidebar"]')).find((item) => item.getAttribute('data-cascade-id') === id);
    if (!row) return { ok: false, code: 'CONVERSATION_NOT_FOUND' };
    const link = row.querySelector('a[href*="/c/"]') || row;
    link.click();
    return { ok: true, action: 'open-conversation', id };
  }, conversationId);
}

async function openProject(page, projectName) {
  if (!page || !projectName) return { ok: false, code: 'INVALID_PROJECT' };
  return page.evaluate((name) => {
    const clean = (value) => (value || '').replace(/\s+/g, ' ').trim();
    const sidebar = document.querySelector('[aria-label="Sidebar"]') || document.querySelector('aside') || document.body;
    const candidates = Array.from(sidebar.querySelectorAll('[data-testid*="project"], a, button, [role="button"]'));
    const target = candidates.find((node) => {
      if (node.getAttribute('data-testid') === 'sidebar-add-project-button') return false;
      const label = node.getAttribute('aria-label')?.replace(/^Project:\s*/i, '') || clean(node.innerText || node.textContent);
      return label === name;
    });
    if (!target) return { ok: false, code: 'PROJECT_NOT_FOUND' };
    target.click();
    return { ok: true, action: 'open-project', name };
  }, projectName);
}

async function startNewConversation(page) {
  if (!page) return { ok: false, code: 'PAGE_UNAVAILABLE' };
  return page.evaluate(() => {
    const button = document.querySelector('[data-testid="new-conversation-button"]') || document.querySelector('[aria-label="New Conversation"]');
    if (!button) return { ok: false, code: 'NEW_CONVERSATION_NOT_FOUND' };
    button.click();
    return { ok: true, action: 'new-conversation' };
  });
}


async function openConversationHistory(page) {
  if (!page) return { ok: false, code: 'PAGE_UNAVAILABLE' };
  return page.evaluate(() => {
    const clean = (value) => (value || '').replace(/\s+/g, ' ').trim();
    const candidates = Array.from(document.querySelectorAll('button,a,[role="button"]'));
    const target = candidates.find((node) => clean(node.innerText || node.textContent) === 'Conversation History');
    if (!target) return { ok: false, code: 'CONVERSATION_HISTORY_NOT_FOUND' };
    target.click();
    return { ok: true, action: 'open-conversation-history' };
  });
}
module.exports = { discoverNavigation, openConversation, openProject, startNewConversation, openConversationHistory };

