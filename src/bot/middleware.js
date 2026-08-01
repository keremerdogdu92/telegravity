function isAuthorized(userId, config) {
  return userId.toString() === config.allowedUserId.toString();
}

module.exports = {
  isAuthorized
};
