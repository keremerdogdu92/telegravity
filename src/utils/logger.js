const log = {
  info: (msg) => console.log(`[INFO] ${new Date().toLocaleTimeString()} - ${msg}`),
  warn: (msg) => console.warn(`[WARN] ${new Date().toLocaleTimeString()} - ${msg}`),
  error: (msg) => console.error(`[ERROR] ${new Date().toLocaleTimeString()} - ${msg}`),
  debug: (msg) => {
    if (process.env.DEBUG === 'true') {
      console.log(`[DEBUG] ${new Date().toLocaleTimeString()} - ${msg}`);
    }
  }
};

module.exports = log;
