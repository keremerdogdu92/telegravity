const topicMap = new Map(); // threadId -> projectName
const projectToTopicMap = new Map(); // projectName -> threadId

async function syncProjectTopics(bot, config, projects) {
  if (!config.telegramForumChatId || !projects || projects.length === 0) {
    return topicMap;
  }

  for (const proj of projects) {
    const projName = proj.name;
    if (!projectToTopicMap.has(projName)) {
      try {
        const createdTopic = await bot.createForumTopic(config.telegramForumChatId, projName);
        if (createdTopic && createdTopic.message_thread_id) {
          const threadId = createdTopic.message_thread_id;
          topicMap.set(threadId, projName);
          projectToTopicMap.set(projName, threadId);
        }
      } catch (err) {
        console.error(`Topic creation error for ${projName}:`, err.message);
      }
    }
  }

  return topicMap;
}

function getProjectForTopic(threadId) {
  return topicMap.get(threadId);
}

function getTopicForProject(projectName) {
  return projectToTopicMap.get(projectName);
}

module.exports = {
  syncProjectTopics,
  getProjectForTopic,
  getTopicForProject,
  topicMap,
  projectToTopicMap
};
