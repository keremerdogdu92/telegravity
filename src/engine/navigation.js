// src/engine/navigation.js
// Discovers and activates Antigravity projects and conversations across virtualized sidebars with stable IDs and project/standalone scoping.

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
  const raw = await page.evaluate(async () => {
    const clean = (value) => (value || '').replace(/\s+/g, ' ').trim();
    const scroller = document.querySelector('[data-testid="conversation-list-sidebar"]');
    const sidebar = scroller || document.querySelector('[aria-label="Sidebar"]') || document.querySelector('aside') || document.body;
    const projects = [];
    const conversations = [];
    let currentProject = null;
    let inStandalone = false;
    let sawProjectsMode = false;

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

    const scanVisibleDom = () => {
      const hasProjectsSection = Array.from(sidebar.querySelectorAll('[data-testid="section-header"]'))
        .some((node) => clean(node.textContent).toLowerCase() === 'projects');
      const hasModernProjects = Boolean(sidebar.querySelector('[data-testid="project-header"]'));
      if (hasProjectsSection || hasModernProjects) sawProjectsMode = true;

      if (sawProjectsMode) {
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
    };

    if (scroller && scroller.scrollHeight > scroller.clientHeight + 20) {
      const origTop = scroller.scrollTop;
      const step = Math.max(250, Math.floor(scroller.clientHeight * 0.7));
      for (let y = 0; y <= scroller.scrollHeight + step; y += step) {
        scroller.scrollTop = y;
        await new Promise((r) => setTimeout(r, 60));
        scanVisibleDom();
        if (y >= scroller.scrollHeight) break;
      }
      scroller.scrollTop = origTop;
    } else {
      scanVisibleDom();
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
  return page.evaluate(async (id) => {
    const findRow = () => Array.from(document.querySelectorAll('[data-testid="conversation-row-sidebar"]')).find((item) => item.getAttribute('data-cascade-id') === id);
    let row = findRow();
    if (!row) {
      const scroller = document.querySelector('[data-testid="conversation-list-sidebar"]');
      if (scroller && scroller.scrollHeight > scroller.clientHeight + 20) {
        const step = Math.max(250, Math.floor(scroller.clientHeight * 0.7));
        for (let y = 0; y <= scroller.scrollHeight + step; y += step) {
          scroller.scrollTop = y;
          await new Promise((r) => setTimeout(r, 60));
          row = findRow();
          if (row || y >= scroller.scrollHeight) break;
        }
      }
    }
    if (!row) return { ok: false, code: 'CONVERSATION_NOT_FOUND' };
    const link = row.querySelector('a[href*="/c/"]') || row;
    link.click();
    return { ok: true, action: 'open-conversation', id };
  }, conversationId);
}

async function openProject(page, projectName) {
  if (!page || !projectName) return { ok: false, code: 'INVALID_PROJECT' };
  await revealAllProjects(page);
  return page.evaluate(async (name) => {
    const clean = (value) => (value || '').replace(/\s+/g, ' ').trim();
    const findProject = () => {
      const candidates = Array.from(document.querySelectorAll('[data-testid="project-header"], button.group\\/headerbtn, [data-testid*="project-row"], [aria-label^="Project:"]'));
      return candidates.find((node) => {
        const nameNode = node.querySelector?.('[data-testid="project-header-name"]');
        const label = clean(nameNode?.textContent) || node.getAttribute('aria-label')?.replace(/^Project:\s*/i, '') || clean(node.textContent);
        return label === name;
      });
    };
    let target = findProject();
    if (!target) {
      const scroller = document.querySelector('[data-testid="conversation-list-sidebar"]');
      if (scroller && scroller.scrollHeight > scroller.clientHeight + 20) {
        const step = Math.max(250, Math.floor(scroller.clientHeight * 0.7));
        for (let y = 0; y <= scroller.scrollHeight + step; y += step) {
          scroller.scrollTop = y;
          await new Promise((r) => setTimeout(r, 60));
          target = findProject();
          if (target || y >= scroller.scrollHeight) break;
        }
      }
    }
    if (!target) return { ok: false, code: 'PROJECT_NOT_FOUND' };
    if (target.getAttribute('aria-expanded') === 'true') return { ok: true, action: 'project-already-open', name };
    target.click();
    return { ok: true, action: 'open-project', name };
  }, projectName);
}

async function startNewConversation(page, projectName = null) {
  if (!page) return { ok: false, code: 'PAGE_UNAVAILABLE' };
  return page.evaluate(async (targetProject) => {
    const clean = (value) => (value || '').replace(/\s+/g, ' ').trim();
    if (targetProject) {
      const findProjNewBtn = () => {
        const headers = Array.from(document.querySelectorAll('[data-testid="project-header"]'));
        const header = headers.find((node) => clean(node.querySelector('[data-testid="project-header-name"]')?.textContent || node.textContent) === targetProject);
        const container = header?.closest('[data-testid="project-header-container"]') || header?.parentElement;
        return container?.querySelector('a[aria-label="New Conversation in Project"], button[aria-label="New Conversation in Project"]') || null;
      };
      let projNewBtn = findProjNewBtn();
      if (!projNewBtn) {
        const scroller = document.querySelector('[data-testid="conversation-list-sidebar"]');
        if (scroller && scroller.scrollHeight > scroller.clientHeight + 20) {
          const step = Math.max(250, Math.floor(scroller.clientHeight * 0.7));
          for (let y = 0; y <= scroller.scrollHeight + step; y += step) {
            scroller.scrollTop = y;
            await new Promise((r) => setTimeout(r, 60));
            projNewBtn = findProjNewBtn();
            if (projNewBtn || y >= scroller.scrollHeight) break;
          }
        }
      }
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
