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
    const sidebar = document.querySelector('[aria-label="Sidebar"], [data-testid="conversation-list-sidebar"]') || document.querySelector('aside') || document.body;
    const projectHeader = Array.from(sidebar.querySelectorAll('[data-testid="section-header"]'))
      .find((node) => clean(node.textContent).toLowerCase() === 'projects');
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

    const hasModernProjects = Boolean(sidebar.querySelector('[data-testid="project-header"]'));
    if (projectHeader || hasModernProjects) {
      const ordered = Array.from(sidebar.querySelectorAll(
        '[data-testid="section-header"], [data-testid="project-header"], button.group\\/headerbtn, [data-testid*="project-row"], [aria-label^="Project:"], [data-testid="conversation-row-sidebar"]'
      ));
      for (const node of ordered) {
        const testId = node.getAttribute('data-testid') || '';
        if (testId === 'section-header') {
          const sectionName = clean(node.textContent).toLowerCase();
          if (sectionName === 'projects') {
            currentProject = null;
            inStandalone = false;
          } else if (sectionName === 'conversations' || sectionName === 'outside of project') {
            currentProject = null;
            inStandalone = true;
          }
          continue;
        }
        if (testId === 'conversation-row-sidebar') {
          pushConversationRow(node);
          continue;
        }
        if (testId === 'sidebar-add-project-button') continue;
        const nameNode = node.querySelector?.('[data-testid="project-header-name"]');
        const name = clean(nameNode?.textContent)
          || node.getAttribute('aria-label')?.replace(/^Project:\s*/i, '')
          || clean(node.textContent);
        if (name && !projects.some((entry) => entry.name === name)) {
          projects.push({ name });
        }
        currentProject = name || null;
        inStandalone = false;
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
    const candidates = Array.from(document.querySelectorAll('[data-testid="project-header"], button.group\\/headerbtn, [data-testid*="project-row"], [aria-label^="Project:"]'));
    const target = candidates.find((node) => {
      const nameNode = node.querySelector?.('[data-testid="project-header-name"]');
      const label = clean(nameNode?.textContent) || node.getAttribute('aria-label')?.replace(/^Project:\s*/i, '') || clean(node.textContent);
      return label === name;
    });
    if (!target) return { ok: false, code: 'PROJECT_NOT_FOUND' };
    if (target.getAttribute('aria-expanded') === 'true') return { ok: true, action: 'project-already-open', name };
    target.click();
    return { ok: true, action: 'open-project', name };
  }, projectName);
}

async function startNewConversation(page, projectName = null) {
  if (!page) return { ok: false, code: 'PAGE_UNAVAILABLE' };
  return page.evaluate((targetProject) => {
    const clean = (value) => (value || '').replace(/\s+/g, ' ').trim();
    if (targetProject) {
      const headers = Array.from(document.querySelectorAll('[data-testid="project-header"]'));
      const header = headers.find((node) => clean(node.querySelector('[data-testid="project-header-name"]')?.textContent || node.textContent) === targetProject);
      const container = header?.closest('[data-testid="project-header-container"]') || header?.parentElement;
      const projNewBtn = container?.querySelector('a[aria-label="New Conversation in Project"], button[aria-label="New Conversation in Project"]');
      if (projNewBtn) {
        projNewBtn.click();
        return { ok: true, action: 'new-conversation', projectName: targetProject };
      }
    }
    const button = document.querySelector('[data-testid="new-conversation-button"]') || document.querySelector('[aria-label="New Conversation"]');
    if (!button) return { ok: false, code: 'NEW_CONVERSATION_NOT_FOUND' };
    button.click();
    return { ok: true, action: 'new-conversation' };
  }, projectName);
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
