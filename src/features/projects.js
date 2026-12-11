// src/features/projects.js
// Presents workspace-aware project/conversation navigation with stable IDs and Telegram topic context.

const { withPage } = require('../engine/cdp');
const { discoverNavigation, openConversation, openProject, openConversationHistory, startNewConversation: openNewConversation } = require('../engine/navigation');
const { setInteraction, getInteraction } = require('../engine/interaction-registry');
const { getTopicContext, setActiveConversation, setPendingNewConversation } = require('../engine/topics');
const { wait } = require('../engine/actions');
const { extractAgentState } = require('../engine/state-extractor');
const { sendLongText } = require('../utils/telegram-helpers');
const { syncPinnedStatus } = require('./pinned-status');

function registerNavigation(navigation) {
  for (const project of navigation.projects || []) setInteraction(project.id, { type: 'project', ...project });
  for (const conversation of navigation.conversations || []) setInteraction(conversation.id, { type: 'conversation', ...conversation });
}

async function listProjects(bot, chatId, config, options = {}) {
  const navigation = await withPage(config, async (page) => discoverNavigation(page));
  if (navigation?.error) return bot.sendMessage(chatId, `Connection unavailable: ${navigation.error}`, options);
  registerNavigation(navigation);
  const keyboard = [];
  for (const project of navigation.projects || []) keyboard.push([{ text: `📁 ${project.name}`, callback_data: `nav:project:${project.id}` }]);
  for (const conversation of navigation.conversations || []) keyboard.push([{ text: `${conversation.selected ? '✅ ' : ''}${conversation.title}`, callback_data: `nav:conversation:${conversation.id}` }]);
  keyboard.push([{ text: '➕ New Conversation', callback_data: 'nav:new' }]);
  return bot.sendMessage(chatId, `Antigravity workspace\n${navigation.projects.length} project(s), ${navigation.conversations.length} visible conversation(s)`, { ...options, reply_markup: { inline_keyboard: keyboard } });
}

async function discoverForTopic(config, context) {
  return withPage(config, async (page) => {
    if (context?.type === 'project') {
      const opened = await openProject(page, context.projectName);
      if (!opened?.ok) return opened;
      await wait(250);
    } else if (context?.type === 'standalone') {
      await openConversationHistory(page).catch(() => null);
      await wait(150);
    }
    return discoverNavigation(page);
  });
}

async function listTopicConversations(bot, msg, config) {
  const chatId = msg.chat.id;
  const threadId = msg.message_thread_id;
  const context = getTopicContext(threadId);
  if (!context) return listProjects(bot, chatId, config, { message_thread_id: threadId });
  const navigation = await discoverForTopic(config, context);
  if (navigation?.error || navigation?.ok === false) {
    return bot.sendMessage(chatId, `Conversation list unavailable: ${navigation?.error || navigation?.code || 'unknown error'}`, { message_thread_id: threadId });
  }
  const scopedConversations = (navigation.conversations || []).filter((conversation) => context.type === 'project' ? conversation.projectName === context.projectName : conversation.scope === 'standalone');
  registerNavigation({ ...navigation, conversations: scopedConversations });
  const keyboard = scopedConversations.map((conversation) => [{
    text: `${context.activeConversationId === conversation.id ? '✅ ' : ''}${conversation.title}`,
    callback_data: `nav:conversation:${conversation.id}`
  }]);
  keyboard.push([{ text: '➕ New Conversation', callback_data: 'nav:new' }]);
  const label = context.type === 'project' ? `📁 ${context.projectName}` : '💬 Standalone';
  return bot.sendMessage(chatId, `${label}\nChoose the active conversation for this topic.`, { message_thread_id: threadId, reply_markup: { inline_keyboard: keyboard } });
}
async function handleProjectCallback(bot, query, config, deps = {}) {
  const runWithPage = deps.withPage || withPage;
  const openConv = deps.openConversation || openConversation;
  const sleep = deps.wait || wait;
  const extractState = deps.extractAgentState || extractAgentState;
  const chatId = query.message.chat.id;
  const threadId = query.message.message_thread_id;
  const data = query.data;
  if (data === 'nav:new') {
    const context = getTopicContext(threadId);
    const result = await runWithPage(config, async (page) => {
      if (context?.type === 'project') {
        const projectResult = await openProject(page, context.projectName);
        if (!projectResult?.ok) return projectResult;
        await sleep(200);
      } else if (context?.type === 'standalone') {
        await openConversationHistory(page).catch(() => null);
        await sleep(120);
      }
      const created = await openNewConversation(page, context?.type === 'project' ? context.projectName : null);
      if (!created?.ok) return created;
      await sleep(300);
      const nav = await discoverNavigation(page);
      const selected = nav.conversations.find((item) => item.selected) || null;
      return { ok: true, selected };
    });
    const ok = !result?.error && result?.ok === true;
    if (ok && threadId && result.selected) setActiveConversation(threadId, result.selected);
    else if (ok && threadId) setPendingNewConversation(threadId, true);
    await bot.answerCallbackQuery(query.id, { text: ok ? 'New conversation opened.' : 'New conversation could not be opened.' });
    if (ok) {
      await bot.sendMessage(chatId, '✨ **Yeni sohbete geçildi.** İlk mesajını yazabilirsin.', { parse_mode: 'Markdown', message_thread_id: threadId }).catch(() => {});
    }
    return;
  }

  if (data.startsWith('nav:conversation:')) {
    const id = data.slice('nav:conversation:'.length);
    const cached = getInteraction(id);
    const buttonText = (query.message?.reply_markup?.inline_keyboard || [])
      .flat()
      .find((btn) => btn?.callback_data === data)?.text?.replace(/^✅\s*/, '').trim() || null;
    const interaction = (cached && cached.type === 'conversation')
      ? cached
      : (id ? { type: 'conversation', id, title: buttonText || id } : null);
    if (!interaction) {
      await bot.answerCallbackQuery(query.id, { text: 'Conversation entry expired. Run /conversations again.' });
      return;
    }
    const result = await runWithPage(config, async (page) => {
      const opened = await openConv(page, interaction.id);
      if (!opened?.ok) return opened;
      await sleep(500);
      if (typeof page.waitForFunction === 'function') {
        await page.waitForFunction(
          (targetId) => location.pathname.includes(targetId) && document.querySelectorAll('[data-testid="agent-response"], [data-testid="user-message"], [aria-label="Agent response"]').length > 0,
          { timeout: 2500 },
          interaction.id
        ).catch(() => {});
      }
      const state = await extractState(page).catch(() => null);
      return { ok: true, id: interaction.id, state };
    });
    const ok = !result?.error && result?.ok === true;
    if (ok && threadId) setActiveConversation(threadId, interaction);
    await bot.answerCallbackQuery(query.id, { text: ok ? `Açıldı: ${interaction.title}` : 'Conversation was not found.' });
    if (ok) {
      await bot.editMessageText(`✅ **Seçili sohbet:** ${interaction.title}`, {
        chat_id: chatId,
        message_id: query.message.message_id,
        parse_mode: 'Markdown'
      }).catch(() => {});

      const messages = result.state?.messages || [];
      const lastUser = [...messages].reverse().find((m) => m.role === 'user' && m.text);
      const lastAssistant = result.state?.latestAssistant?.text
        ? result.state.latestAssistant
        : [...messages].reverse().find((m) => m.role === 'assistant' && m.text);

      const lines = [`💬 **Sohbete Geçildi:** \`${interaction.title}\``];
      if (lastUser?.text) {
        const userPreview = lastUser.text.length > 220 ? `${lastUser.text.slice(0, 220)}…` : lastUser.text;
        lines.push(`\n👤 **Son mesajın:** ${userPreview}`);
      }
      if (lastAssistant?.text) {
        lines.push(`\n🤖 **Son yanıt:**\n${lastAssistant.text}`);
      } else if (!lastUser?.text) {
        lines.push('\n_(Bu sohbette henüz görünür mesaj yok.)_');
      }
      await sendLongText(bot, chatId, lines.join('\n'), { message_thread_id: threadId });
      if (typeof bot.pinChatMessage === 'function') {
        syncPinnedStatus(
          bot,
          { chatId, messageThreadId: threadId },
          config,
          { state: result.state, conversationTitle: interaction.title, allowQuotaFetch: false }
        ).catch(() => {});
      }
    }
    return;
  }

  if (data.startsWith('nav:project:')) {
    const id = data.slice('nav:project:'.length);
    const interaction = getInteraction(id);
    if (!interaction || interaction.type !== 'project') return bot.answerCallbackQuery(query.id, { text: 'Project entry expired. Run /projects again.' });
    const result = await withPage(config, async (page) => openProject(page, interaction.name));
    const ok = !result?.error && result?.ok === true;
    await bot.answerCallbackQuery(query.id, { text: ok ? `Opened project: ${interaction.name}` : 'Project was not found.' });
    return;
  }

  if (data.startsWith('open_proj_') || data.startsWith('click_thread_') || data.startsWith('new_chat_in_')) {
    await bot.answerCallbackQuery(query.id, { text: 'This navigation card is outdated. Run /projects again.' });
  }
}

async function startNewConversation(bot, msgOrChatId, config) {
  const msg = typeof msgOrChatId === 'object' ? msgOrChatId : { chat: { id: msgOrChatId } };
  const threadId = msg.message_thread_id;
  const context = getTopicContext(threadId);
  const result = await withPage(config, async (page) => {
    if (context?.type === 'project') {
      const opened = await openProject(page, context.projectName);
      if (!opened?.ok) return opened;
      await wait(200);
    } else if (context?.type === 'standalone') {
      await openConversationHistory(page).catch(() => null);
      await wait(120);
    }
    const created = await openNewConversation(page, context?.type === 'project' ? context.projectName : null);
    if (!created?.ok) return created;
    await wait(300);
    const nav = await discoverNavigation(page);
    return { ok: true, selected: nav.conversations.find((item) => item.selected) || null };
  });
  const ok = !result?.error && result?.ok === true;
  if (ok && threadId && result.selected) setActiveConversation(threadId, result.selected);
  else if (ok && threadId) setPendingNewConversation(threadId, true);
  await bot.sendMessage(msg.chat.id, ok ? (result.selected ? 'New Antigravity conversation opened and selected.' : 'New Antigravity conversation opened. Send the first message to create and bind it.') : `New conversation failed: ${result?.error || result?.code || 'unknown error'}`, { message_thread_id: threadId });
  return ok;
}

module.exports = { listProjects, listTopicConversations, handleProjectCallback, startNewConversation, registerNavigation, discoverForTopic };
