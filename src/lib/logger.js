/**
 * Yapılandırılmış logger (pino). Seviye: LOG_LEVEL env veya prod'da info, aksi halde debug.
 */
const pino = require('pino');

const level =
  String(process.env.LOG_LEVEL || '').trim() ||
  (process.env.NODE_ENV === 'production' ? 'info' : 'debug');

const logger = pino({
  level,
  base: { service: 'wordboost' },
  timestamp: pino.stdTimeFunctions.isoTime,
});

module.exports = logger;
