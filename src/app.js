const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const { securityHeaders } = require('./middleware/securityHeaders');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const session = require('express-session');

const { User, BADGES } = require('./models');
const { isAllowedOrigin } = require('./lib/origins');
const { oauthCodes } = require('./lib/oauthCodes');
const logger = require('./lib/logger');
const { requestId } = require('./middleware/requestId');
const { apiLimiter } = require('./middleware/rateLimiters');

const miscRouter = require('./routes/misc');
const billingRouter = require('./routes/billing');
const collectionRouter = require('./routes/collection');
const authRouter = require('./routes/auth');
const profilesRouter = require('./routes/profiles');
const classesRouter = require('./routes/classes');
const aiRouter = require('./routes/ai');
const adminRouter = require('./routes/admin');
const adminPaintingsRouter = require('./routes/adminPaintings');
const roomsRouter = require('./routes/rooms');
const wordsRouter = require('./routes/words');

const {
  SESSION_SECRET,
  FRONTEND_URL,
  GOOGLE_OAUTH_CALLBACK_URL,
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
} = require('./config');

function createApp() {
  const app = express();
  app.set('trust proxy', true); // Vercel → Railway proxy + X-Forwarded-Host (OAuth session / cookie)
  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(requestId);

  // Session Config (Passport için gerekli)
  app.use(session({
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: process.env.NODE_ENV === 'production' || !!process.env.RENDER_EXTERNAL_URL || !!process.env.RAILWAY_PUBLIC_DOMAIN,
      sameSite: (process.env.NODE_ENV === 'production' || !!process.env.RENDER_EXTERNAL_URL || !!process.env.RAILWAY_PUBLIC_DOMAIN) ? 'none' : 'lax',
      maxAge: 24 * 60 * 60 * 1000 // 24 saat
    }
  }));

  app.use(passport.initialize());
  app.use(passport.session());

  passport.use(new GoogleStrategy({
      clientID: GOOGLE_CLIENT_ID || "GOOGLE_CLIENT_ID_BURAYA",
      clientSecret: GOOGLE_CLIENT_SECRET || "GOOGLE_CLIENT_SECRET_BURAYA",
      callbackURL: GOOGLE_OAUTH_CALLBACK_URL,
      passReqToCallback: true,
      proxy: true // Railway/Render için gerekli
    },
    async (req, accessToken, refreshToken, profile, done) => {
      try {

        // 1. Önce Google ID ile ara
        let user = await User.findOne({ googleId: profile.id });
        if (user) return done(null, user);

        // 2. Email ile ara (hesap eşleştirme)
        const email = profile.emails && profile.emails[0] ? profile.emails[0].value : null;
        if (email) {
          user = await User.findOne({ email });
          if (user) {
            // Mevcut hesaba Google ID ekle
            user.googleId = profile.id;
            // Avatar yoksa Google avatarını ekle ("??" eski bozuk varsayılan)
            if (!user.avatar || user.avatar === '??') {
               user.avatar = profile.photos && profile.photos[0] ? profile.photos[0].value : user.avatar;
            }
            await user.save();
            return done(null, user);
          }
        }

        // 3. Yeni kullanıcı oluştur
        const baseUsername = email ? email.split('@')[0] : profile.displayName.replace(/\s+/g, '').toLowerCase();
        let finalUsername = baseUsername;
        let counter = 1;
        while (await User.findOne({ username: finalUsername })) {
          finalUsername = `${baseUsername}${counter}`;
          counter++;
        }

        user = await User.create({
          googleId: profile.id,
          username: finalUsername,
          email: email, // Email kaydet
          isVerified: true, // Google ile gelenler otomatik onaylı
          nickname: profile.displayName,
          avatar: profile.photos && profile.photos[0] ? profile.photos[0].value : `https://api.dicebear.com/7.x/adventurer/svg?seed=${finalUsername}&backgroundColor=b6e3f4,c0aede,d1d4f9`,
          badges: [BADGES.NEWBIE.id],
          stats: { studied: 0, known: 0, unknown: 0 },
          streak: 0
        });

        return done(null, user);
      } catch (err) {
        return done(err, null);
      }
    }
  ));

  passport.serializeUser((user, done) => {
    done(null, user.id);
  });

  passport.deserializeUser(async (id, done) => {
    try {
      const user = await User.findById(id);
      done(null, user);
    } catch (err) {
      done(err, null);
    }
  });

  // AUTH ROUTES
  app.get('/auth/google',
    passport.authenticate('google', { scope: ['profile', 'email'] })
  );

  app.get('/auth/google/callback', (req, res, next) => {
    passport.authenticate('google', (err, user, info) => {
      if (err) {
        console.error("Google Auth Error:", err);
        // Hata durumunda frontend'e yönlendir
        return res.redirect(`${FRONTEND_URL}/?error=auth_error`);
      }
      if (!user) {
        // Kullanıcı iptal ettiyse veya bulunamadıysa
        return res.redirect(`${FRONTEND_URL}/?error=auth_cancel`);
      }

      req.logIn(user, (loginErr) => {
        if (loginErr) {
          console.error("Login Error:", loginErr);
          return res.redirect(`${FRONTEND_URL}/?error=login_error`);
        }

        // Başarılı giriş: JWT adres çubuğuna konmaz. Tek kullanımlık, ~60 sn'lik
        // kod verilir; frontend onu POST /api/auth/exchange ile JWT'ye çevirir.
        const code = oauthCodes.issue(user._id);
        const q = new URLSearchParams({ code });
        res.redirect(`${FRONTEND_URL}/?${q.toString()}`);
      });
    })(req, res, next);
  });

  app.use(
    cors({
      origin: (origin, callback) => {
        if (isAllowedOrigin(origin)) return callback(null, true);
        const err = new Error('CORS: bu kaynak izinli değil');
        err.status = 403;
        err.code = 'CORS_FORBIDDEN';
        return callback(err);
      },
      credentials: true,
      methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: [
        "Content-Type",
        "Authorization",
        "X-Admin-Token",
        "X-Admin-Key",
        "X-Requested-With",
      ],
    })
  );
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ limit: '5mb', extended: true }));

  // Request loglama (yapılandırılmış): 5xx → error, /api → info, diğer → debug
  app.use((req, res, next) => {
    const isApi = req.url.startsWith('/api/');
    const start = Date.now();
    res.on('finish', () => {
      const payload = {
        reqId: req.id,
        method: req.method,
        url: req.url.split('?')[0], // sorgu kısmı giriş kodu gibi gizli değerler taşıyabilir
        status: res.statusCode,
        ms: Date.now() - start,
      };
      if (res.statusCode >= 500) logger.error(payload, 'request');
      else if (isApi) logger.info(payload, 'request');
      else logger.debug(payload, 'request');
    });
    next();
  });

  // Genel API hız sınırı (IP başına) — brute-force / auth spray'e karşı
  app.use('/api/', apiLimiter);

  app.use('/api', authRouter);
  app.use('/api', profilesRouter);
  app.use('/api', roomsRouter);
  app.use('/api', miscRouter);
  app.use('/api', wordsRouter);
  // --- Admin (ADMIN_SECRET + header X-Admin-Key) ---
  app.use('/api', adminRouter);
  app.use('/api', adminPaintingsRouter);
  app.use('/api/billing', billingRouter);
  app.use('/api/collection', collectionRouter);

  // --- Classroom ---
  app.use('/api', classesRouter);

  app.use('/api', aiRouter);

  // Static files (production için)
  const clientPath = path.join(__dirname, '..', 'ydt-kelime-pratigi', 'dist');
  if (fs.existsSync(clientPath)) {
    logger.debug({ clientPath, files: fs.readdirSync(clientPath).slice(0, 5) }, 'Static Path Exists');
  } else {
    logger.debug({ clientPath }, 'Static Path missing');
  }

  app.use(express.static(clientPath, {
    etag: true,
    lastModified: true,
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.js')) res.setHeader('Content-Type', 'application/javascript');
      if (filePath.endsWith('.css')) res.setHeader('Content-Type', 'text/css');
    }
  }));

  app.get('*', (req, res) => {
    // Don't catch API calls here
    if (req.url.startsWith('/api/')) {
      return res.status(404).json({ error: 'API endpoint not found' });
    }
    res.sendFile(path.join(clientPath, 'index.html'));
  });

  // Merkezi hata yakalayıcı (request id ile)
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err && err.code === 'CORS_FORBIDDEN') {
      logger.warn({ reqId: req.id, origin: req.headers.origin }, 'cors-rejected');
      if (res.headersSent) return next(err);
      return res.status(403).json({ error: 'Bu kaynaktan erişime izin verilmiyor', requestId: req.id });
    }
    logger.error({ reqId: req.id, err: err && err.message ? err.message : String(err) }, 'unhandled-error');
    if (res.headersSent) return next(err);
    res.status(500).json({ error: 'Sunucu hatası', requestId: req.id });
  });

  return app;
}

module.exports = { createApp };
