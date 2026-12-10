// src/engine/navigation.js
// Discovers and activates Antigravity projects and conversations with stable IDs and project/standalone scoping.

const crypto = require('crypto');

function projectKey(name, index) {
  return `p${index}_${crypto.createHash('sha1').update(name).digest('hex').slice(0, 8)}`;
}

async function revealAllProjects(page) {
  if (!page) return false;
  const clicked = await page.evaluate(() => {
    const clean = (value) => (value || '').replace(/\s+/g, ' ').trim().toLowerCase();
    const control = Array.from(document.querySelectorAll('button,[role="button"]')).find((node) => clean(node.textContent) === 'show all');
    if (!control) return false;
    control.click();
    return true;
  });
  if (clicked === true) await new Promise((resolve) => setTimeout(resolve, 120));
  return clicked === true;
}

async function discoverNavigation(page) {
  if (!page) return { projects: [], conversations: [] };
  await revealAllProjects(page);
  const raw = await page.evaluate(() => {
    const clean = (value) => (value || '').replace(/\s+/g, ' ').trim();
    const sidebar = document.querySelector('[aria-label="Sidebar"]') || document.querySelector('aside') || document.body;
    const projectHeader = Array.from(sidebar.querySelectorAll('[data-testid="section-header"]'))
      .find((node) => clean(node.textContent).toLowerCase() === 'projects');
    const projectRootItem = projectHeader?.closest('div.bg-sidebar') || projectHeader?.parentElement;
    const root = projectRootItem?.parentElement || sidebar;
    const projects = [];
    const conversations = [];
    let currentProject = null;
    let inStandalone = false;

    const pushConversationRow = (row) => {
      if (!row) return;
      const id = row.getAttribute('data-cascade-id') || row.querySelector('a[href*="/c/"]')?.getAttribute('href')?.split('/c/')[1] || null;
      const title = row.querySelector('a[aria-label]')?.getAttribute('aria-label') || clean(row.querySelector('span')?.textContent) || clean(row.textContent);
      if (!id || !title || conversations.some((entry) => entry.id === id)) return;
      conversations.push({
        id,
        title,
        selected: row.getAttribute('data-selected') === 'true',
        pinned: row.getAttribute('data-pinned') === 'true',
        projectName: inStandalone ? null : currentProject,
        scope: inStandalone || !currentProject ? 'standalone' : 'project'
      });
    };

    if (projectHeader) {
      for (const item of Array.from(root.children || [])) {
        const sectionHeader = item.querySelector?.('[data-testid="section-header"]');
        const sectionName = clean(sectionHeader?.textContent).toLowerCase();
        if (sectionName === 'projects') {
          currentProject = null;
          inStandalone = false;
          continue;
        }
        if (sectionName === 'conversations') {
          currentProject = null;
          inStandalone = true;
          continue;
        }

        const projectButton = item.querySelector?.('button.group\\/headerbtn') ||
          item.querySelector?.('[data-testid*="project-row"], [data-testid="project-row-sidebar"], [aria-label^="Project:"]');
        if (projectButton && projectButton.getAttribute('data-testid') !== 'sidebar-add-project-button') {
          const name = projectButton.getAttribute('aria-label')?.replace(/^Project:\s*/i, '') || clean(projectButton.textContent);
          if (name && !projects.some((entry) => entry.name === name)) projects.push({ name });
          currentProject = name || null;
          inStandalone = false;
          continue;
        }

        pushConversationRow(item.querySelector?.('[data-testid="conversation-row-sidebar"]'));
      }
    } else {
      for (const row of Array.from(sidebar.querySelectorAll('[data-testid="conversation-row-sidebar"]'))) {
        pushConversationRow(row);
      }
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
  await revealAllProjects(page);
  return page.evaluate((name) => {
    const clean = (value) => (value || '').replace(/\s+/g, ' ').trim();
    const candidates = Array.from(document.querySelectorAll('button.group\\/headerbtn, [data-testid*="project-row"], [aria-label^="Project:"]'));
    const target = candidates.find((node) => {
      const label = node.getAttribute('aria-label')?.replace(/^Project:\s*/i, '') || clean(node.textContent);
      return label === name;
    });
    if (!target) return { ok: false, code: 'PROJECT_NOT_FOUND' };
    if (target.getAttribute('aria-expanded') === 'true') return { ok: true, action: 'project-already-open', name };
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
    const target = candidates.find((node) => clean(node.textContent) === 'Conversation History');
    if (!target) return { ok: false, code: 'CONVERSATION_HISTORY_NOT_FOUND' };
    target.click();
    return { ok: true, action: 'open-conversation-history' };
  });
}

module.exports = { discoverNavigation, openConversation, openProject, startNewConversation, openConversationHistory };
