const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { User, BADGES } = require('../models');
const { sendVerificationEmail, sendPasswordResetEmail } = require('../mail');
const { authLimiter } = require('../middleware/rateLimiters');
const { JWT_SECRET } = require('../config');
const { oauthCodes } = require('../lib/oauthCodes');
const { issueCode, checkCode, clearCode } = require('../lib/verificationCodes');

const MIN_PASSWORD = 8;
const PASSWORD_ERROR = `Şifre en az ${MIN_PASSWORD} karakter olmalı`;
const TOO_MANY_CODES = 'Bu hesap için çok fazla kod istendi. Bir saat sonra tekrar dene.';
const CODE_ERRORS = {
  invalid: 'Kod geçersiz veya süresi dolmuş',
  locked: 'Çok fazla yanlış deneme yapıldı. Yeni bir kod iste.',
};

function isValidPassword(p) {
  return typeof p === 'string' && p.length >= MIN_PASSWORD && p.length <= 200;
}

const cleanAvatar = (avatar) => (avatar && avatar !== '??' ? avatar : '');

const router = express.Router();

function normalizeEmail(s) {
  return String(s || '').trim().toLowerCase();
}

function normalizeVerificationCode(code) {
  return String(code || '').replace(/\s/g, '');
}

/** Email buyuk/kucuk harf farkiyle DB'de bulunamama sorununu cozer */
async function findUserByEmail(emailRaw) {
  const emailNorm = normalizeEmail(emailRaw);
  if (!emailNorm || !emailNorm.includes('@')) return null;
  return User.findOne({
    $expr: { $eq: [{ $toLower: '$email' }, emailNorm] }
  });
}

router.post('/register', authLimiter, async (req, res) => {
  try {
    const { username, email, password } = req.body;
    const emailNorm = normalizeEmail(email);
    const usernameTrim = String(username || '').trim();

    if (!usernameTrim || !emailNorm || !password) {
      return res.status(400).json({ error: 'Kullanıcı adı, e-posta ve şifre gerekli' });
    }
    if (!isValidPassword(password)) return res.status(400).json({ error: PASSWORD_ERROR });

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(emailNorm)) {
      return res.status(400).json({ error: 'E-posta adresi geçersiz' });
    }

    let user = await User.findOne({ username: usernameTrim });
    if (!user) user = await findUserByEmail(emailNorm);

    const hashed = await bcrypt.hash(password, 10);

    if (user) {
      if (!user.isVerified) {
        user.username = usernameTrim;
        user.email = emailNorm;
        user.password = hashed;
        const verificationCode = issueCode(user);
        if (!verificationCode) return res.status(429).json({ error: TOO_MANY_CODES });
        await user.save();

        const mailResult = await sendVerificationEmail(emailNorm, usernameTrim, verificationCode);
        if (mailResult.success) {
          return res.json({
            success: true,
            requireVerification: true,
            email: emailNorm,
            message: 'verification_code_sent'
          });
        }

        console.error('Register re-send mail error:', mailResult.error);
        return res.status(503).json({
          success: false,
          error: 'verification_mail_failed',
          detail: mailResult.error || 'unknown'
        });
      }

      if (normalizeEmail(user.email) === emailNorm) {
        return res.status(400).json({ error: 'Bu e-posta zaten kullanılıyor' });
      }
      return res.status(400).json({ error: 'Bu kullanıcı adı zaten kullanılıyor' });
    }

    const codeFields = {};
    const verificationCode = issueCode(codeFields);
    user = await User.create({
      username: usernameTrim,
      email: emailNorm,
      password: hashed,
      nickname: usernameTrim,
      badges: [BADGES.NEWBIE.id],
      isVerified: false,
      ...codeFields
    });

    const mailResult = await sendVerificationEmail(emailNorm, usernameTrim, verificationCode);

    if (mailResult.success) {
      return res.json({
        success: true,
        requireVerification: true,
        email: emailNorm,
        message: 'verification_code_sent'
      });
    }

    console.error('Register mail error:', mailResult.error);
    return res.status(503).json({
      success: false,
      error: "verification_mail_failed",
      detail: mailResult.error || "unknown"
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Kayıt tamamlanamadı. Biraz sonra tekrar dene." });
  }
});

// FORGOT PASSWORD
router.post('/forgot-password', authLimiter, async (req, res) => {
  try {
    const { email } = req.body;
    const user = await findUserByEmail(email);

    if (!user) {
      // Hesabın olmadığını söylemek bilinçli bir tercih: kullanıcı yanlış adres yazdığını anlasın.
      return res.status(404).json({ error: "Bu e-posta ile kayıtlı kullanıcı bulunamadı" });
    }

    const resetCode = issueCode(user);
    if (!resetCode) return res.status(429).json({ error: TOO_MANY_CODES });
    await user.save();

    const mailResult = await sendPasswordResetEmail(user.email, resetCode);

    if (!mailResult.success) {
      return res.status(500).json({ error: "Şifre sıfırlama e-postası gönderilemedi" });
    }


    res.json({ success: true, message: "Sıfırlama kodu gönderildi" });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "E-posta gönderilemedi. Biraz sonra tekrar dene." });
  }
});

router.post('/reset-password', authLimiter, async (req, res) => {
  try {
    const { email, code, newPassword } = req.body;
    if (!isValidPassword(newPassword)) return res.status(400).json({ error: PASSWORD_ERROR });
    const user = await findUserByEmail(email);

    if (!user) return res.status(404).json({ error: 'Kullanıcı bulunamadı' });

    const codeStatus = await checkCode(User, user._id, normalizeVerificationCode(code));
    if (codeStatus !== 'ok') return res.status(400).json({ error: CODE_ERRORS[codeStatus] });

    const hashed = await bcrypt.hash(newPassword, 10);
    user.password = hashed;
    user.passwordChangedAt = new Date(); // eski oturumlar kapanır
    clearCode(user);
    await user.save();

    res.json({ success: true, message: "Şifre başarıyla güncellendi" });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Şifre sıfırlanamadı. Biraz sonra tekrar dene." });
  }
});

router.post('/verify-email', authLimiter, async (req, res) => {
  try {
    const { email, code } = req.body;
    const emailNorm = normalizeEmail(email);
    const codeNorm = normalizeVerificationCode(code);

    if (!emailNorm || !codeNorm) {
      return res.status(400).json({ error: 'E-posta ve kod gerekli' });
    }

    const user = await findUserByEmail(emailNorm);

    if (!user) return res.status(400).json({ error: 'Kullanıcı bulunamadı' });
    if (user.isVerified) return res.status(400).json({ error: 'Hesap zaten doğrulanmış' });

    const codeStatus = await checkCode(User, user._id, codeNorm);
    if (codeStatus !== 'ok') return res.status(400).json({ error: CODE_ERRORS[codeStatus] });

    user.isVerified = true;
    clearCode(user);
    await user.save();

    const token = jwt.sign(
      { id: user._id, username: user.username },
      JWT_SECRET,
      { expiresIn: "30d" }
    );

    res.json({
      success: true,
      token,
      user: {
        username: user.username,
        nickname: user.nickname,
        avatar: user.avatar,
        bio: user.bio,
        stats: user.stats,
        streak: user.streak,
        badges: user.badges
      }
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Doğrulama tamamlanamadı. Biraz sonra tekrar dene." });
  }
});

router.post('/login', authLimiter, async (req, res) => {
  try {
    const { username, password } = req.body;
    const loginId = String(username || '').trim();

    let user = await User.findOne({ username: loginId });
    if (!user) user = await findUserByEmail(loginId);

    if (!user) {
      return res.status(400).json({ error: 'Kullanıcı bulunamadı' });
    }

    if (!user.password) {
      return res.status(400).json({ error: 'Bu hesap Google ile açılmış. "Google ile giriş" düğmesini kullan.' });
    }
    const valid = await bcrypt.compare(String(password || ''), user.password);
    if (!valid) {
      return res.status(400).json({ error: "Şifre yanlış" });
    }

    if (!user.isVerified) {
      return res.status(403).json({
        success: false,
        requireVerification: true,
        email: user.email,
        error: "email_not_verified"
      });
    }

    const token = jwt.sign(
      { id: user._id, username: user.username },
      JWT_SECRET,
      { expiresIn: "30d" }
    );

    res.json({
      success: true,
      token,
      user: {
        username: user.username,
        nickname: user.nickname || user.username,
        avatar: cleanAvatar(user.avatar),
        bio: user.bio || "",
        stats: user.stats,
        streak: user.streak,
        badges: user.badges
      }
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Giriş yapılamadı. Biraz sonra tekrar dene." });
  }
});

/**
 * Google OAuth dönüşündeki tek kullanımlık kodu JWT'ye çevirir.
 * Kod ilk denemede (başarılı ya da değil) silinir; bilinmeyen/süresi dolmuş kod 400.
 */
function createExchangeHandler({ codes, findUserById, signToken }) {
  return async (req, res) => {
    const code = req.body && typeof req.body.code === 'string' ? req.body.code.trim() : '';
    const userId = codes.consume(code);
    if (!userId) {
      return res.status(400).json({ error: 'invalid_code' });
    }
    try {
      const user = await findUserById(userId);
      if (!user) return res.status(400).json({ error: 'invalid_code' });
      const token = signToken(user);
      return res.json({
        success: true,
        token,
        user: {
          username: user.username,
          nickname: user.nickname || user.username,
          avatar: cleanAvatar(user.avatar),
          bio: user.bio || "",
          stats: user.stats,
          streak: user.streak,
          badges: user.badges
        }
      });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: 'Exchange error' });
    }
  };
}

router.post('/auth/exchange', authLimiter, createExchangeHandler({
  codes: oauthCodes,
  findUserById: (id) => User.findById(id),
  signToken: (user) => jwt.sign(
    { id: user._id, username: user.username },
    JWT_SECRET,
    { expiresIn: "30d" }
  ),
}));

module.exports = router;
module.exports.createExchangeHandler = createExchangeHandler;
