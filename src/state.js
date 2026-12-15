/**
 * Süreç geneli paylaşılan runtime durumu.
 * Routes/sockets modüllere ayrıldıkça ortak state buradan okunur.
 */

const adminErrorLog = [];

function pushAdminError(msg, meta = {}) {
  const entry = {
    t: new Date().toISOString(),
    msg: String(msg).slice(0, 500),
    ...meta,
  };

  try {
    adminErrorLog.unshift(entry);
    if (adminErrorLog.length > 200) adminErrorLog.pop();
  } catch (_) {
    /* ignore */
  }

  // Kalıcı saklama (best-effort): DB bağlıysa SystemError koleksiyonuna yaz.
  try {
    const mongoose = require('mongoose');
    if (mongoose.connection && mongoose.connection.readyState === 1) {
      const { SystemError } = require('./models');
      SystemError.create({
        message: entry.msg,
        type: meta.type || 'error',
        meta: entry,
      }).catch(() => {});
    }
  } catch (_) {
    /* ignore */
  }
}

module.exports = { adminErrorLog, pushAdminError };
