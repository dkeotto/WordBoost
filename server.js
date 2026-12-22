/**
 * Yerel gelistirmede .env kullan. Railway/Render'da sadece platform "Variables"
 * kullanilsin; boylece repoya yanlislikla giren .env deploy'da okunmaz.
 * API anahtarlari (BREVO_API_KEY, ANTHROPIC_API_KEY, vb.) uretimde yalnizca Variables.
 */
const path = require('path');
if (!process.env.RAILWAY_PUBLIC_DOMAIN && !process.env.RENDER_EXTERNAL_URL) {
  require('dotenv').config({ path: path.join(__dirname, '.env') });
}

const http = require('http');
const mongoose = require('mongoose');
const { Server } = require('socket.io');

const { createApp } = require('./src/app');
const { isAllowedOrigin } = require('./src/lib/origins');
const logger = require('./src/lib/logger');
const { registerRoomSocket } = require('./src/sockets/roomSocket');
const { User, AiChatThread } = require('./src/models');
const { ensureMailTransport } = require('./src/mail');
const { pushAdminError } = require('./src/state');

const app = createApp();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) return callback(null, true);
      return callback(new Error('CORS: bu kaynak izinli değil'));
    },
    methods: ["GET", "POST"]
  },
  transports: ['websocket', 'polling'],
  pingTimeout: 60000,
  pingInterval: 25000
});

registerRoomSocket(io);

async function startServer() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    logger.info('MongoDB connected');
    try {
      await AiChatThread.syncIndexes();
    } catch (e) {
      logger.warn({ err: e?.message || e }, '[ai-chat] syncIndexes');
    }
    // Beklenmez: SMTP kapalıysa bu deneme sürerken site açılamıyordu. Hata fırlatmaz, sonucu loga yazar.
    ensureMailTransport();

    // CLEANUP GHOST USERS & UNVERIFIED USERS
    try {
      const deleted = await User.deleteMany({
        $or: [
          { username: { $exists: false } },
          { username: null },
          { username: "" },
          { "username": { $type: "string", $regex: /^\s*$/ } }, // sadece bo?luk i?erenler
          { isVerified: false } // Doğrulanmamış hesapları sil
        ]
      });
      if (deleted.deletedCount > 0) {
        logger.info({ count: deleted.deletedCount }, 'Cleaned up ghost/unverified users');
      }
    } catch (e) {
      logger.error({ err: e?.message || e }, 'Cleanup error');
    }
  } catch (err) {
    logger.error({ err: err?.message || err }, 'Mongo connection error');
    process.exit(1);
  }
}

// Start Server call moved to the very end
async function finalizeAndListen() {
  await startServer();
  const PORT = process.env.PORT || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    logger.info({ port: PORT }, 'WordBoost Server fully ready and listening');
  });
}

finalizeAndListen().catch(err => {
  logger.error({ err: err?.message || err }, 'Failed to start server');
  process.exit(1);
});

// Hata yakalama
process.on('uncaughtException', (err) => {
  logger.error({ err: err && err.message ? err.message : String(err) }, 'Uncaught Exception');
  pushAdminError(err && err.message ? err.message : String(err), { type: 'uncaughtException' });
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error({ reason: String(reason) }, 'Unhandled Rejection');
  pushAdminError(String(reason), { type: 'unhandledRejection' });
});
