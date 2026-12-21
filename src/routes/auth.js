const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { User, BADGES } = require('../models');
const { sendVerificationEmail, sendPasswordResetEmail } = require('../mail');
const { authLimiter } = require('../middleware/rateLimiters');
const { JWT_SECRET } = require('../config');
const { oauthCodes } = require('../lib/oauthCodes');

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
      return res.status(400).json({ error: 'Kullanici adi, email ve sifre gerekli' });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(emailNorm)) {
      return res.status(400).json({ error: 'Gecersiz email formati' });
    }

    let user = await User.findOne({ username: usernameTrim });
    if (!user) user = await findUserByEmail(emailNorm);

    const verificationCode = Math.floor(100000 + Math.random() * 900000).toString();
    const hashed = await bcrypt.hash(password, 10);

    if (user) {
      if (!user.isVerified) {
        user.username = usernameTrim;
        user.email = emailNorm;
        user.password = hashed;
        user.verificationCode = verificationCode;
        user.verificationCodeExpires = Date.now() + 3600000;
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
        return res.status(400).json({ error: 'Email zaten kullaniliyor' });
      }
      return res.status(400).json({ error: 'Kullanici adi zaten kullaniliyor' });
    }

    user = await User.create({
      username: usernameTrim,
      email: emailNorm,
      password: hashed,
      nickname: usernameTrim,
      badges: [BADGES.NEWBIE.id],
      isVerified: false,
      verificationCode,
      verificationCodeExpires: Date.now() + 3600000 // 1 saat ge?erli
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
    res.status(500).json({ error: "Register error" });
  }
});

// FORGOT PASSWORD
router.post('/forgot-password', authLimiter, async (req, res) => {
  try {
    const { email } = req.body;
    const user = await findUserByEmail(email);

    if (!user) {
      // G?venlik: Kullan?c? yoksa bile "g?nderildi" de (User enumeration prevention)
      // Ama user experience i?in ?imdilik hata d?nelim
      return res.status(404).json({ error: "Bu email ile kay?tl? kullan?c? bulunamad?" });
    }

    const resetCode = Math.floor(100000 + Math.random() * 900000).toString();
    user.verificationCode = resetCode; // Reuse verification code field
    user.verificationCodeExpires = Date.now() + 3600000; // 1 hour
    await user.save();

    const mailResult = await sendPasswordResetEmail(user.email, resetCode);

    if (!mailResult.success) {
      return res.status(500).json({ error: "?ifre s?f?rlama maili g?nderilemedi" });
    }


    res.json({ success: true, message: "S?f?rlama kodu g?nderildi" });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error sending email" });
  }
});

router.post('/reset-password', authLimiter, async (req, res) => {
  try {
    const { email, code, newPassword } = req.body;
    const user = await findUserByEmail(email);

    if (!user) return res.status(404).json({ error: 'Kullanici bulunamadi' });

    const codeNorm = normalizeVerificationCode(code);
    if (user.verificationCode !== codeNorm || user.verificationCodeExpires < Date.now()) {
      return res.status(400).json({ error: 'Gecersiz veya suresi dolmus kod' });
    }

    const hashed = await bcrypt.hash(newPassword, 10);
    user.password = hashed;
    user.verificationCode = undefined;
    user.verificationCodeExpires = undefined;
    await user.save();

    res.json({ success: true, message: "?ifre ba?ar?yla g?ncellendi" });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Reset error" });
  }
});

router.post('/verify-email', authLimiter, async (req, res) => {
  try {
    const { email, code } = req.body;
    const emailNorm = normalizeEmail(email);
    const codeNorm = normalizeVerificationCode(code);

    if (!emailNorm || !codeNorm) {
      return res.status(400).json({ error: 'Email ve kod gerekli' });
    }

    const user = await findUserByEmail(emailNorm);

    if (!user) return res.status(400).json({ error: 'Kullanici bulunamadi' });
    if (user.isVerified) return res.status(400).json({ error: 'Hesap zaten dogrulanmis' });

    if (user.verificationCode !== codeNorm || user.verificationCodeExpires < Date.now()) {
      return res.status(400).json({ error: 'Gecersiz veya suresi dolmus kod' });
    }

    user.isVerified = true;
    user.verificationCode = undefined;
    user.verificationCodeExpires = undefined;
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
    res.status(500).json({ error: "Verification error" });
  }
});

router.post('/login', authLimiter, async (req, res) => {
  try {
    const { username, password } = req.body;
    const loginId = String(username || '').trim();

    let user = await User.findOne({ username: loginId });
    if (!user) user = await findUserByEmail(loginId);

    if (!user) {
      return res.status(400).json({ error: 'Kullanici bulunamadi' });
    }

    // ?ifre kontrol?
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return res.status(400).json({ error: "?ifre yanl??" });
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
        avatar: user.avatar || "??",
        bio: user.bio || "",
        stats: user.stats,
        streak: user.streak,
        badges: user.badges
      }
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Login error" });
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
          avatar: user.avatar || "??",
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
