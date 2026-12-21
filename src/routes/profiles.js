const express = require('express');
const jwt = require('jsonwebtoken');
const models = require('../models');
const { User, WordStat, ProgressEvent, BADGES } = models;
const { deleteUserData } = require('../lib/accountDeletion');
const { getAuthTokenFromHeader } = require('../lib/authToken');
const { isPremiumUser } = require('../lib/premium');
const { pushAdminError } = require('../state');
const { JWT_SECRET } = require('../config');
const { buildUserSearchFilter, buildProfileLookup } = require('../lib/userSearch');
const { searchLimiter } = require('../middleware/rateLimiters');

const router = express.Router();

// DELETE PROFILE
router.delete('/profile', async (req, res) => {
  try {
    const token = req.headers.authorization;
    if (!token) return res.status(401).json({ error: "Token gerekli" });

    const decoded = jwt.verify(getAuthTokenFromHeader(req), JWT_SECRET);
    const user = await User.findById(decoded.id);

    if (!user) return res.status(404).json({ error: "Kullan?c? bulunamad?" });

    await deleteUserData(user._id, models);
    res.json({ success: true, message: "Hesap silindi" });

  } catch (err) {
    pushAdminError(err.message, { path: 'DELETE /api/profile' });
    res.status(500).json({ error: "Hesap silinemedi. Biraz sonra tekrar dene." });
  }
});

router.get('/profile', async (req, res) => {
  try {
    const token = req.headers.authorization;

    if (!token) {
      return res.status(401).json({ error: "Token gerekli" });
    }

    const decoded = jwt.verify(getAuthTokenFromHeader(req), JWT_SECRET);

    const user = await User.findById(decoded.id);
    if (!user) return res.status(404).json({ error: "Kullanıcı bulunamadı" });

    res.json({
      username: user.username,
      nickname: user.nickname || user.username,
      avatar: user.avatar || "??",
      bio: user.bio || "",
      stats: user.stats,
      streak: user.streak,
      badges: user.badges,
      createdAt: user.createdAt,
      wrongWords: user.wrongWords || [],
      favorites: user.favorites || {},
      moduleStats: user.moduleStats || {},
      practiceHistory: user.practiceHistory || [],
      premiumUntil: user.premiumUntil || null,
      isPremium: isPremiumUser(user)
    });

  } catch (err) {
    res.status(401).json({ error: "Auth error" });
  }
});

router.get('/me', async (req, res) => {
  try {
    const token = req.headers.authorization;
    if (!token) return res.status(401).json({ error: "Token gerekli" });
    const decoded = jwt.verify(getAuthTokenFromHeader(req), JWT_SECRET);
    const user = await User.findById(decoded.id).select("username nickname email avatar bio stats streak badges role premiumUntil paddleCustomerId entitlements aiUsage createdAt isVerified wrongWords favorites moduleStats practiceHistory");
    if (!user) return res.status(404).json({ error: "Kullanıcı bulunamadı" });
    res.json({
      ok: true,
      user: {
        id: user._id,
        username: user.username,
        nickname: user.nickname || user.username,
        email: user.email || null,
        avatar: user.avatar || "??",
        bio: user.bio || "",
        isVerified: Boolean(user.isVerified),
        role: user.role || "student",
        premiumUntil: user.premiumUntil || null,
        isPremium: isPremiumUser(user),
        entitlements: user.entitlements || {},
        stats: user.stats || { studied: 0, known: 0, unknown: 0 },
        streak: user.streak ?? 0,
        badges: user.badges || [],
        aiUsage: user.aiUsage || { dayKey: "", count: 0, updatedAt: null },
        createdAt: user.createdAt || null,
        wrongWords: user.wrongWords || [],
        favorites: user.favorites || {},
        moduleStats: user.moduleStats || {},
        practiceHistory: user.practiceHistory || []
      }
    });
  } catch (err) {
    res.status(401).json({ error: "Auth error" });
  }
});

router.post('/profile/sync', async (req, res) => {
  try {
    const token = req.headers.authorization;
    if (!token) return res.status(401).json({ error: "Token gerekli" });
    const decoded = jwt.verify(getAuthTokenFromHeader(req), JWT_SECRET);

    const { wrongWords, favorites, moduleStats, practiceHistory, stats } = req.body;

    const user = await User.findById(decoded.id);
    if (!user) return res.status(404).json({ error: "Kullanıcı bulunamadı" });

    if (Array.isArray(wrongWords)) user.wrongWords = wrongWords;
    if (typeof favorites === "object" && favorites !== null) user.favorites = favorites;
    if (typeof moduleStats === "object" && moduleStats !== null) user.moduleStats = moduleStats;
    if (Array.isArray(practiceHistory)) {
      user.practiceHistory = practiceHistory.slice(-1000);
    }
    if (typeof stats === "object" && stats !== null) {
      user.stats = { ...user.stats.toObject(), ...stats };
    }

    await user.save();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Sync error: " + err.message });
  }
});

router.post('/profile/update', async (req, res) => {
  try {
    const token = req.headers.authorization;
    if (!token) return res.status(401).json({ error: "Token gerekli" });

    const decoded = jwt.verify(getAuthTokenFromHeader(req), JWT_SECRET);
    const { nickname, bio, avatar, username } = req.body;

    const user = await User.findById(decoded.id);
    if (!user) return res.status(404).json({ error: "Kullan?c? bulunamad?" });

    // Username de?i?imi ve unique kontrol?
    if (username && username !== user.username) {
      // Format kontrol? (bo?luk olmamal?, min 3 karakter)
      if (username.length < 3 || /\s/.test(username)) {
        return res.status(400).json({ error: "Kullan?c? ad? en az 3 karakter olmal? ve bo?luk i?ermemelidir." });
      }

      const existing = await User.findOne({ username });
      if (existing) {
        return res.status(400).json({ error: "Bu kullan?c? ad? zaten al?nm??." });
      }
      user.username = username;
    }

    if (nickname) user.nickname = nickname;
    if (bio !== undefined) user.bio = bio;
    if (avatar) user.avatar = avatar;

    await user.save();

    res.json({ success: true, user: { 
      username: user.username,
      nickname: user.nickname,
      avatar: user.avatar,
      bio: user.bio,
      stats: user.stats,
      streak: user.streak,
      badges: user.badges
    }});

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Update error: " + err.message });
  }
});

router.post('/profile/badge', async (req, res) => {
  try {
    const token = req.headers.authorization;
    if (!token) return res.status(401).json({ error: "Token gerekli" });

    const decoded = jwt.verify(getAuthTokenFromHeader(req), JWT_SECRET);
    const { badgeId } = req.body;

    if (!badgeId || !Object.values(BADGES).find(b => b.id === badgeId)) {
        return res.status(400).json({ error: "Geçersiz rozet id'si" });
    }

    const user = await User.findById(decoded.id);
    if (!user) return res.status(404).json({ error: "Kullanıcı bulunamadı" });

    if (!user.badges.includes(badgeId)) {
        user.badges.push(badgeId);
        await user.save();
        return res.json({ success: true, badges: user.badges, isNew: true });
    }

    res.json({ success: true, badges: user.badges, isNew: false });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Badge ekleme hatası" });
  }
});

router.get('/users/search', searchLimiter, async (req, res) => {
  try {
    const filter = buildUserSearchFilter(req.query.q);
    if (!filter) return res.json([]);

    const users = await User.find(filter)
    .select("username nickname avatar stats streak badges premiumUntil")
    .limit(10)
    .maxTimeMS(2000);

    res.json(
      users.map((u) => ({
        _id: u._id,
        username: u.username,
        nickname: u.nickname,
        avatar: u.avatar,
        stats: u.stats,
        streak: u.streak,
        badges: u.badges,
        isPremium: isPremiumUser(u)
      }))
    );
  } catch (err) {
    res.status(500).json({ error: "Search error" });
  }
});

router.get('/users/:username', async (req, res) => {
  try {
    const fields = "username nickname avatar bio stats streak badges createdAt premiumUntil";
    // Önce birebir ad; bulunamazsa harf büyüklüğüne bakmadan (adres elle yazılmış olabilir)
    let user = await User.findOne({ username: req.params.username }).select(fields);
    const loose = user ? null : buildProfileLookup(req.params.username);
    if (loose) user = await User.findOne(loose).select(fields).maxTimeMS(2000);

    if (!user) return res.status(404).json({ error: "User not found" });

    const o = user.toObject();
    const { premiumUntil: _omitUntil, ...publicUser } = o;
    res.json({
      ...publicUser,
      isPremium: isPremiumUser(user)
    });
  } catch (err) {
    res.status(500).json({ error: "Profile fetch error" });
  }
});

router.get('/leaderboard', async (req, res) => {
  try {
    // STREAK'e g?re s?rala (?nce en y?ksek seri, sonra en ?ok bilinen kelime)
    const users = await User.find({
      username: { $exists: true, $ne: "" },
      "stats.known": { $exists: true },
      isVerified: true // Sadece do?rulanm?? kullan?c?lar
    })
      .sort({ "streak": -1, "stats.known": -1 }) // ?nce seri, sonra puan
      .limit(50)
      .select("username nickname avatar stats badges streak premiumUntil");

    // Bo? kullan?c?lar? filtrele (ek g?venlik)
    const filteredUsers = users
      .filter((u) => u.username && u.username.trim().length > 0)
      .map((u) => ({
        _id: u._id,
        username: u.username,
        nickname: u.nickname,
        avatar: u.avatar,
        stats: u.stats,
        badges: u.badges,
        streak: u.streak,
        isPremium: isPremiumUser(u)
      }));

    res.json(filteredUsers);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Leaderboard error" });
  }
});

router.post('/stats/update', async (req, res) => {
  try {
    const token = req.headers.authorization;
    if (!token) return res.status(401).json({ error: "Token gerekli" });

    const decoded = jwt.verify(getAuthTokenFromHeader(req), JWT_SECRET);
    const { studied, known, unknown, wordTerm } = req.body;

    const user = await User.findById(decoded.id);
    if (!user) return res.status(404).json({ error: "Kullan?c? bulunamad?" });

    // Stats g?ncelle
    if (studied) user.stats.studied += studied;
    if (known) user.stats.known += known;
    if (unknown) user.stats.unknown += unknown;

    if (wordTerm && typeof wordTerm === 'string') {
      const tn = wordTerm.trim().toLowerCase();
      if (tn.length > 0 && tn.length < 200) {
        try {
          if (unknown) {
            await WordStat.findOneAndUpdate(
              { termNorm: tn },
              { $inc: { unknownCount: 1 }, $setOnInsert: { term: wordTerm.trim() } },
              { upsert: true }
            );
          } else if (known) {
            await WordStat.findOneAndUpdate(
              { termNorm: tn },
              { $inc: { knownCount: 1 }, $setOnInsert: { term: wordTerm.trim() } },
              { upsert: true }
            );
          }
        } catch (e) {
          console.error('WordStat update:', e);
          pushAdminError(e.message, { where: 'WordStat' });
        }
      }
    }

    // Streak Logic
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    let lastStudy = user.lastStudyDate ? new Date(user.lastStudyDate) : null;
    if (lastStudy) lastStudy.setHours(0, 0, 0, 0);

    if (!lastStudy) {
      // ?lk defa ?al???yor
      user.streak = 1;
      user.lastStudyDate = new Date();
    } else if (today.getTime() === lastStudy.getTime()) {
      // Bug?n zaten ?al??m??, streak de?i?mez
      user.lastStudyDate = new Date();
    } else if (today.getTime() === lastStudy.getTime() + 86400000) {
      // D?n ?al??m??, streak artar
      user.streak += 1;
      user.lastStudyDate = new Date();
    } else {
      // D?nden ?nce ?al??m??, streak s?f?rlan?r (veya 1 olur)
      user.streak = 1;
      user.lastStudyDate = new Date();
    }

    // Badge Logic
    const newBadges = [];
    const checkBadge = (id, condition) => {
      if (condition && !user.badges.includes(id)) {
        user.badges.push(id);
        newBadges.push(BADGES[Object.keys(BADGES).find(k => BADGES[k].id === id)]);
      }
    };

    checkBadge(BADGES.STREAK_3.id, user.streak >= 3);
    checkBadge(BADGES.STREAK_7.id, user.streak >= 7);
    checkBadge(BADGES.STREAK_30.id, user.streak >= 30);
    checkBadge(BADGES.KNOWN_100.id, user.stats.known >= 100);
    checkBadge(BADGES.KNOWN_500.id, user.stats.known >= 500);
    checkBadge(BADGES.KNOWN_1000.id, user.stats.known >= 1000);

    // Time based badges
    const hour = new Date().getHours();
    const day = new Date().getDay(); // 0 = Sunday, 6 = Saturday

    if (hour >= 0 && hour < 5) checkBadge(BADGES.NIGHT_OWL.id, true);
    if (hour >= 5 && hour < 9) checkBadge(BADGES.EARLY_BIRD.id, true);
    if (day === 0 || day === 6) checkBadge(BADGES.WEEKEND_WARRIOR.id, true);

    await user.save();

    // progress event (for classroom analytics)
    try {
      const dk = known ? Number(known) : 0;
      const du = unknown ? Number(unknown) : 0;
      if (dk || du) {
        await ProgressEvent.create({
          userId: user._id,
          activityType: "word_answer",
          module: "words",
          level: String(req.body?.level || user?.lastLevel || ""),
          deltaKnown: dk,
          deltaUnknown: du,
          meta: wordTerm ? { term: String(wordTerm).slice(0, 80) } : {},
          ts: new Date()
        });
      }
    } catch (_) {}

    res.json({ 
      success: true, 
      stats: user.stats, 
      streak: user.streak, 
      badges: user.badges,
      newBadges 
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Stats update error" });
  }
});

router.post('/progress/event', async (req, res) => {
  try {
    const token = req.headers.authorization;
    if (!token) return res.status(401).json({ error: "Token gerekli" });
    const decoded = jwt.verify(getAuthTokenFromHeader(req), JWT_SECRET);
    const user = await User.findById(decoded.id);
    if (!user) return res.status(404).json({ error: "Kullanıcı bulunamadı" });

    const activityType = String(req.body?.activityType || "").trim();
    if (!activityType) return res.status(400).json({ error: "activityType gerekli" });
    const module = String(req.body?.module || "").trim();
    const level = String(req.body?.level || "").trim();
    const deltaKnown = parseInt(req.body?.deltaKnown || 0, 10) || 0;
    const deltaUnknown = parseInt(req.body?.deltaUnknown || 0, 10) || 0;
    const meta = req.body?.meta && typeof req.body.meta === "object" ? req.body.meta : {};

    await ProgressEvent.create({
      userId: user._id,
      activityType: activityType.slice(0, 40),
      module: module.slice(0, 40),
      level: level.slice(0, 10),
      deltaKnown,
      deltaUnknown,
      meta,
      ts: new Date()
    });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;
