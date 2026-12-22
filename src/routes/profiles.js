const express = require('express');
const models = require('../models');
const { User, Word, WordStat, ProgressEvent } = models;
const { requireAuth } = require('../middleware/auth');
const { CLIENT_AWARDABLE_BADGES, normalizeAnswer, scoringKey, scoreAnswerOnce, newlyEarnedBadges } = require('../lib/studyStats');
const { recordAssignmentProgress, taskTypeForModule } = require('../lib/assignmentProgress');
const { deleteUserData } = require('../lib/accountDeletion');
const { isPremiumUser } = require('../lib/premium');
const { pushAdminError } = require('../state');
const { buildUserSearchFilter, buildProfileLookup } = require('../lib/userSearch');
const { searchLimiter, answerLimiter } = require('../middleware/rateLimiters');

const router = express.Router();

/** Eski kayıtlarda bozuk varsayılan avatar ("??") kalmış olabilir; istemci boşta baş harf gösterir. */
const cleanAvatar = (avatar) => (avatar && avatar !== "??" ? avatar : "");

// DELETE PROFILE
router.delete('/profile', async (req, res) => {
  try {
    const user = await requireAuth(req, res);
    if (!user) return;

    await deleteUserData(user._id, models);
    res.json({ success: true, message: "Hesap silindi" });

  } catch (err) {
    pushAdminError(err.message, { path: 'DELETE /api/profile' });
    res.status(500).json({ error: "Hesap silinemedi. Biraz sonra tekrar dene." });
  }
});

router.get('/profile', async (req, res) => {
  try {
    const user = await requireAuth(req, res);
    if (!user) return;

    res.json({
      username: user.username,
      nickname: user.nickname || user.username,
      avatar: cleanAvatar(user.avatar),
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
    const user = await requireAuth(req, res, "username nickname email avatar bio stats streak badges role premiumUntil paddleCustomerId entitlements aiUsage createdAt isVerified wrongWords favorites moduleStats practiceHistory");
    if (!user) return;
    res.json({
      ok: true,
      user: {
        id: user._id,
        username: user.username,
        nickname: user.nickname || user.username,
        email: user.email || null,
        avatar: cleanAvatar(user.avatar),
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
    const user = await requireAuth(req, res);
    if (!user) return;

    // Puan (stats) buradan kabul edilmez; yalnızca /stats/update sayar.
    const { wrongWords, favorites, moduleStats, practiceHistory } = req.body;
    const isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
    const set = {};
    if (Array.isArray(wrongWords)) set.wrongWords = wrongWords.slice(0, 10000);
    if (isObject(favorites)) set.favorites = favorites;
    if (isObject(moduleStats)) set.moduleStats = moduleStats;
    // Geçmiş en yeniden eskiye sıralıdır; sınır aşılınca en eskiler düşer.
    if (Array.isArray(practiceHistory)) set.practiceHistory = practiceHistory.slice(0, 1000);

    if (Object.keys(set).length > 0) await User.updateOne({ _id: user._id }, { $set: set });
    res.json({ success: true });
  } catch (err) {
    console.error("Sync error:", err);
    res.status(500).json({ error: "İlerleme kaydedilemedi" });
  }
});

/** Kullanıcının "Sıfırla" düğmesi: sayaçlar sıfırlanır, seri ve XP korunur. */
router.post('/stats/reset', async (req, res) => {
  const user = await requireAuth(req, res, "stats");
  if (!user) return;
  try {
    await User.updateOne({ _id: user._id }, { $set: { "stats.studied": 0, "stats.known": 0, "stats.unknown": 0 } });
    res.json({ success: true });
  } catch (err) {
    console.error("Stats reset error:", err);
    res.status(500).json({ error: "Sayaçlar sıfırlanamadı" });
  }
});

router.post('/profile/update', async (req, res) => {
  try {
    const user = await requireAuth(req, res);
    if (!user) return;
    const { nickname, bio, avatar, username } = req.body;

    // Kullanıcı adı değişimi ve benzersizlik kontrolü
    if (username && username !== user.username) {
      // Boşluk olmamalı, en az 3 karakter
      if (username.length < 3 || /\s/.test(username)) {
        return res.status(400).json({ error: "Kullanıcı adı en az 3 karakter olmalı ve boşluk içermemelidir." });
      }

      const existing = await User.findOne({ username });
      if (existing) {
        return res.status(400).json({ error: "Bu kullanıcı adı zaten alınmış." });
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
    res.status(500).json({ error: "Profil güncellenemedi" });
  }
});

router.post('/profile/badge', async (req, res) => {
  try {
    const user = await requireAuth(req, res);
    if (!user) return;
    const { badgeId } = req.body;

    if (!CLIENT_AWARDABLE_BADGES.includes(badgeId)) {
        return res.status(400).json({ error: "Geçersiz rozet id'si" });
    }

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
    // Önce en yüksek seri, sonra en çok bilinen kelime
    const users = await User.find({
      username: { $exists: true, $ne: "" },
      "stats.known": { $exists: true },
      isVerified: true // Sadece doğrulanmış kullanıcılar
    })
      .sort({ "streak": -1, "stats.known": -1 }) // ?nce seri, sonra puan
      .limit(50)
      .select("username nickname avatar stats badges streak premiumUntil");

    // Boş kullanıcıları filtrele (ek güvenlik)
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

async function countWordAnswer(wordTerm, known) {
  const term = typeof wordTerm === 'string' ? wordTerm.trim() : '';
  if (!term || term.length >= 200) return;
  try {
    await WordStat.findOneAndUpdate(
      { termNorm: term.toLowerCase() },
      { $inc: known ? { knownCount: 1 } : { unknownCount: 1 }, $setOnInsert: { term } },
      { upsert: true }
    );
  } catch (e) {
    console.error('WordStat update:', e);
    pushAdminError(e.message, { where: 'WordStat' });
  }
}

/**
 * Tek bir cevabı kaydeder: sayaç, seri, rozet, sınıf analizi ve ödev ilerlemesi.
 * Aynı soru günde bir kez sayılır; tekrarında counted:false ve güncel sayaçlar döner.
 */
router.post('/stats/update', answerLimiter, async (req, res) => {
  const user = await requireAuth(req, res, "streak lastStudyDate");
  if (!user) return;
  try {
    const answer = normalizeAnswer(req.body);
    if (!answer) return res.status(400).json({ error: "Geçersiz cevap" });
    const { wordTerm } = req.body;
    const module = String(req.body.module || "").slice(0, 40);
    const now = new Date();

    const key = scoringKey(req.body);
    // Uydurma kelimeyle puan alınamasın: kelime listede olmalı.
    const valid = key && (!key.startsWith('words:') || await Word.exists({ term: { $in: [wordTerm, wordTerm.trim()] } }));
    let updated = valid ? await scoreAnswerOnce(User, user, key, answer, now) : null;
    if (!updated) {
      const current = await User.findById(user._id).select("stats streak badges");
      if (!current) return res.status(404).json({ error: "Kullanıcı bulunamadı" });
      return res.json({
        success: true, counted: false,
        stats: current.stats, streak: current.streak, badges: current.badges, newBadges: []
      });
    }

    const newBadges = newlyEarnedBadges(updated, now);
    if (newBadges.length > 0) {
      updated = await User.findByIdAndUpdate(user._id,
        { $addToSet: { badges: { $each: newBadges.map((b) => b.id) } } },
        { returnDocument: 'after' }).select("stats streak badges");
    }

    await countWordAnswer(wordTerm, answer.known);

    // Yan kayıtlar başarısız olsa da cevap sayılmıştır.
    try {
      await ProgressEvent.create({
        userId: user._id,
        activityType: "word_answer",
        module: module || "words",
        level: String(req.body.level || "").slice(0, 10),
        deltaKnown: answer.known,
        deltaUnknown: answer.unknown,
        meta: wordTerm ? { term: String(wordTerm).slice(0, 80) } : {},
        ts: now
      });
      await recordAssignmentProgress(user._id, taskTypeForModule(module), now);
    } catch (e) {
      console.error('Progress record error:', e);
      pushAdminError(e.message, { where: 'stats/update progress' });
    }

    res.json({
      success: true,
      counted: true,
      stats: updated.stats,
      streak: updated.streak,
      badges: updated.badges,
      newBadges
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Cevap kaydedilemedi" });
  }
});

router.post('/progress/event', answerLimiter, async (req, res) => {
  try {
    const user = await requireAuth(req, res);
    if (!user) return;

    const activityType = String(req.body?.activityType || "").trim();
    if (!activityType) return res.status(400).json({ error: "activityType gerekli" });
    const module = String(req.body?.module || "").trim();
    const level = String(req.body?.level || "").trim();
    const answer = normalizeAnswer(req.body && { known: req.body.deltaKnown, unknown: req.body.deltaUnknown });
    const deltaKnown = answer?.known || 0;
    const deltaUnknown = answer?.unknown || 0;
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
