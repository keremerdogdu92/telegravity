function isAuthorized(userId, config) {
  if (!userId || !config?.allowedUserId) return false;
  return userId.toString() === config.allowedUserId.toString();
}

function isAllowedChat(chat, config) {
  if (!chat) return false;
  if (chat.type === 'private') return true;
  if (!config?.telegramForumChatId) return true;
  return String(chat.id) === String(config.telegramForumChatId);
}

module.exports = {
  isAuthorized,
  isAllowedChat
};
