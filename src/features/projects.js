// src/features/projects.js
// Presents dynamic Antigravity projects/conversations and navigates using stable IDs instead of truncated titles.

const { withPage } = require('../engine/cdp');
const { discoverNavigation, openConversation, openProject, startNewConversation: openNewConversation } = require('../engine/navigation');
const { setInteraction, getInteraction } = require('../engine/interaction-registry');

function registerNavigation(navigation) {
  for (const project of navigation.projects) setInteraction(project.id, { type: 'project', ...project });
  for (const conversation of navigation.conversations) setInteraction(conversation.id, { type: 'conversation', ...conversation });
}

async function listProjects(bot, chatId, config) {
  const navigation = await withPage(config, async (page) => discoverNavigation(page));
  if (navigation?.error) {
    await bot.sendMessage(chatId, `Connection unavailable: ${navigation.error}`);
    return;
  }
  registerNavigation(navigation);
  const keyboard = [];
  for (const project of navigation.projects) {
    keyboard.push([{ text: `Project: ${project.name}`, callback_data: `nav:project:${project.id}` }]);
  }
  for (const conversation of navigation.conversations) {
    keyboard.push([{ text: `${conversation.selected ? 'Active: ' : ''}${conversation.title}`, callback_data: `nav:conversation:${conversation.id}` }]);
  }
  keyboard.push([{ text: 'New Conversation', callback_data: 'nav:new' }]);
  const summary = navigation.projects.length
    ? `${navigation.projects.length} project(s), ${navigation.conversations.length} conversation(s)`
    : `${navigation.conversations.length} conversation(s) in the current workspace`;
  await bot.sendMessage(chatId, `Antigravity navigation\n${summary}`, { reply_markup: { inline_keyboard: keyboard } });
}

async function handleProjectCallback(bot, query, config) {
  const chatId = query.message.chat.id;
  const data = query.data;
  if (data === 'nav:new') {
    const result = await withPage(config, async (page) => openNewConversation(page));
    const ok = !result?.error && result?.ok === true;
    await bot.answerCallbackQuery(query.id, { text: ok ? 'New conversation opened.' : 'New conversation could not be opened.' });
    return;
  }

  if (data.startsWith('nav:conversation:')) {
    const id = data.slice('nav:conversation:'.length);
    const interaction = getInteraction(id);
    if (!interaction || interaction.type !== 'conversation') {
      await bot.answerCallbackQuery(query.id, { text: 'Conversation entry expired. Run /projects again.' });
      return;
    }
    const result = await withPage(config, async (page) => openConversation(page, interaction.id));
    const ok = !result?.error && result?.ok === true;
    await bot.answerCallbackQuery(query.id, { text: ok ? `Opened: ${interaction.title}` : 'Conversation was not found.' });
    if (ok) await bot.editMessageText(`Active conversation: ${interaction.title}`, { chat_id: chatId, message_id: query.message.message_id }).catch(() => {});
    return;
  }

  if (data.startsWith('nav:project:')) {
    const id = data.slice('nav:project:'.length);
    const interaction = getInteraction(id);
    if (!interaction || interaction.type !== 'project') {
      await bot.answerCallbackQuery(query.id, { text: 'Project entry expired. Run /projects again.' });
      return;
    }
    const result = await withPage(config, async (page) => openProject(page, interaction.name));
    const ok = !result?.error && result?.ok === true;
    await bot.answerCallbackQuery(query.id, { text: ok ? `Opened project: ${interaction.name}` : 'Project was not found.' });
    return;
  }

  // Legacy callbacks are intentionally rejected instead of guessing by truncated titles.
  if (data.startsWith('open_proj_') || data.startsWith('click_thread_') || data.startsWith('new_chat_in_')) {
    await bot.answerCallbackQuery(query.id, { text: 'This navigation card is outdated. Run /projects again.' });
  }
}

async function startNewConversation(bot, chatId, config) {
  const result = await withPage(config, async (page) => openNewConversation(page));
  if (result?.error || result?.ok !== true) {
    await bot.sendMessage(chatId, `New conversation could not be opened: ${result?.error || result?.code || 'unknown error'}`);
    return false;
  }
  await bot.sendMessage(chatId, 'New Antigravity conversation opened.');
  return true;
}

module.exports = { listProjects, handleProjectCallback, startNewConversation, registerNavigation };
