const express = require('express');
const os = require('os');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { User, Word, WordStat, Classroom, ClassMembership, BADGES, ProgressEvent, AiLog } = require('../models');
const { TZ, lastDayKeys, fillDays, clampDays } = require('../lib/adminInsights');
const { requireAdmin, timingSafeEqualStrings } = require('../middleware/auth');
const { adminLoginLimiter } = require('../middleware/rateLimiters');
const { isPremiumUser, hasUnlimitedAiMode } = require('../lib/premium');
const { pushAdminError, adminErrorLog } = require('../state');
const { getAiAdminSnapshot } = require('../modules/ai/createAiProvider');
const { generateClassCode } = require('../lib/classCode');
const { randomTempPassword } = require('../lib/randomPassword');
const { getAdminJwtSecret } = require('../config');

const router = express.Router();

let lastCpuSample = { usage: process.cpuUsage(), wallMs: Date.now() };

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildServerMetrics() {
  const now = Date.now();
  const usage = process.cpuUsage();
  const prev = lastCpuSample;
  const wallSec = prev.wallMs ? (now - prev.wallMs) / 1000 : 0;
  const cpuUserDiff = usage.user - prev.usage.user;
  const cpuSysDiff = usage.system - prev.usage.system;
  lastCpuSample = { usage, wallMs: now };

  let processCpuPercent = null;
  if (wallSec > 0.05) {
    const cpuSec = (cpuUserDiff + cpuSysDiff) / 1e6;
    processCpuPercent = Math.min(100, Math.round((cpuSec / wallSec) * 1000) / 10);
  }

  const mem = process.memoryUsage();
  const totalMem = os.totalmem();
  const freeMem = os.freemem();

  return {
    rssMb: Math.round(mem.rss / 1024 / 1024),
    heapTotalMb: Math.round(mem.heapTotal / 1024 / 1024),
    heapUsedMb: Math.round(mem.heapUsed / 1024 / 1024),
    externalMb: Math.round(mem.external / 1024 / 1024),
    arrayBuffersMb: mem.arrayBuffers ? Math.round(mem.arrayBuffers / 1024 / 1024) : 0,
    systemTotalMemMb: Math.round(totalMem / 1024 / 1024),
    systemFreeMemMb: Math.round(freeMem / 1024 / 1024),
    systemUsedMemPercent: totalMem > 0 ? Math.round((1 - freeMem / totalMem) * 1000) / 10 : 0,
    processCpuPercent,
    loadAvg: os.loadavg(),
    cpuCores: os.cpus().length,
    hostname: os.hostname(),
    platform: os.platform(),
    arch: os.arch(),
    release: os.release(),
    nodeVersion: process.version,
    pid: process.pid,
    socketConnections: 0
  };
}

function parseCSVLine(line) {
  const result = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (c === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
      continue;
    }
    cur += c;
  }
  result.push(cur.trim());
  return result;
}

router.post('/admin/login', adminLoginLimiter, (req, res) => {
  try {
    const expectedUser = String(process.env.ADMIN_USERNAME || '').trim();
    const expectedPass = String(process.env.ADMIN_PASSWORD || '').trim();
    // Yedek şifre yoktur: tanımlı değilse panel girişi kapalıdır.
    if (!expectedUser || !expectedPass) {
      return res.status(503).json({ error: 'Yönetim girişi kapalı: sunucuda ADMIN_USERNAME ve ADMIN_PASSWORD tanımlı değil.' });
    }

    const userOk = timingSafeEqualStrings(String(req.body?.username || '').trim(), expectedUser);
    const passOk = timingSafeEqualStrings(String(req.body?.password || '').trim(), expectedPass);
    if (!userOk || !passOk) {
      return res.status(401).json({ error: 'Kullanıcı adı veya şifre hatalı' });
    }

    const ttlMs = 1000 * 60 * 60 * 8; // 8 saat
    const token = jwt.sign(
      { typ: 'wb_admin', sub: 'panel' },
      getAdminJwtSecret(),
      { expiresIn: Math.floor(ttlMs / 1000) }
    );
    res.json({ ok: true, token, expiresInMs: ttlMs });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.get("/admin/ai-providers", requireAdmin, (req, res) => {
  try {
    res.json(getAiAdminSnapshot());
  } catch (e) {
    pushAdminError(e.message, { path: "admin/ai-providers" });
    res.status(500).json({ error: e.message });
  }
});

router.get('/admin/summary', requireAdmin, async (req, res) => {
  try {
    const [userCount, wordCount, statCount] = await Promise.all([
      User.countDocuments(),
      Word.countDocuments(),
      WordStat.countDocuments()
    ]);
    const serverMetrics = buildServerMetrics();
    try {
      serverMetrics.socketConnections = io.engine.clientsCount ?? 0;
    } catch (_) {
      serverMetrics.socketConnections = 0;
    }
    res.json({
      ok: true,
      userCount,
      wordCount,
      wordStatDocuments: statCount,
      uptimeSec: Math.floor(process.uptime()),
      rssMb: serverMetrics.rssMb,
      serverMetrics,
      recentErrors: adminErrorLog.slice(0, 40)
    });
  } catch (e) {
    pushAdminError(e.message, { path: 'admin/summary' });
    res.status(500).json({ error: e.message });
  }
});

router.get('/admin/users/meta', requireAdmin, async (req, res) => {
  try {
    const now = new Date();
    const [
      total,
      withEmail,
      verified,
      googleLinked,
      withPassword,
      premiumActive,
      aiPlusEntitled
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ email: { $exists: true, $nin: [null, ''] } }),
      User.countDocuments({ isVerified: true }),
      User.countDocuments({ googleId: { $exists: true, $nin: [null, ''] } }),
      User.countDocuments({ password: { $exists: true, $nin: [null, ''] } }),
      User.countDocuments({ premiumUntil: { $gt: now } }),
      User.countDocuments({ 'entitlements.aiPlus': true })
    ]);
    res.json({
      ok: true,
      total,
      withEmail,
      verified,
      googleLinked,
      withPassword,
      premiumActive,
      aiPlusEntitled
    });
  } catch (e) {
    pushAdminError(e.message, { path: 'admin/users/meta' });
    res.status(500).json({ error: e.message });
  }
});

router.get('/admin/users', requireAdmin, async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(5, parseInt(req.query.limit, 10) || 25));
    const q = String(req.query.q || '').trim();
    const sortField = ['createdAt', 'username', 'lastStudyDate', 'streak', 'premiumUntil'].includes(req.query.sort)
      ? req.query.sort
      : 'createdAt';
    const order = req.query.order === 'asc' ? 1 : -1;
    const now = new Date();

    const conditions = [];
    if (q) {
      const rx = escapeRegex(q);
      conditions.push({
        $or: [
          { username: { $regex: rx, $options: 'i' } },
          { nickname: { $regex: rx, $options: 'i' } },
          { email: { $regex: rx, $options: 'i' } }
        ]
      });
    }
    if (req.query.verified === 'true') conditions.push({ isVerified: true });
    if (req.query.verified === 'false') conditions.push({ isVerified: false });
    if (req.query.oauth === 'google') {
      conditions.push({ googleId: { $exists: true, $nin: [null, ''] } });
    }
    if (req.query.oauth === 'local') {
      conditions.push({
        $or: [{ googleId: { $exists: false } }, { googleId: null }, { googleId: '' }]
      });
    }
    if (req.query.premium === 'active') {
      conditions.push({ premiumUntil: { $gt: now } });
    }
    if (req.query.premium === 'none') {
      conditions.push({
        $or: [
          { premiumUntil: { $exists: false } },
          { premiumUntil: null },
          { premiumUntil: { $lte: now } }
        ]
      });
    }
    if (req.query.premium === 'aiplus') {
      conditions.push({ 'entitlements.aiPlus': true });
    }
    if (req.query.role === "teacher" || req.query.role === "student" || req.query.role === "admin") {
      conditions.push({ role: req.query.role });
    }
    if (req.query.role === "staff") {
      conditions.push({ role: { $in: ["teacher", "admin"] } });
    }

    const filter = conditions.length === 0 ? {} : { $and: conditions };

    const skip = (page - 1) * limit;
    const [total, raw] = await Promise.all([
      User.countDocuments(filter),
      User.find(filter)
        .sort({ [sortField]: order })
        .skip(skip)
        .limit(limit)
        .select('-verificationCode -verificationCodeExpires')
        .lean()
    ]);

    const items = raw.map((u) => {
      const hasPassword = Boolean(u.password && String(u.password).length > 0);
      const premiumUntil = u.premiumUntil || null;
      return {
      _id: u._id,
      username: u.username,
      nickname: u.nickname || '',
      email: u.email || null,
      role: u.role || 'student',
      isVerified: Boolean(u.isVerified),
      hasGoogle: Boolean(u.googleId),
      hasPassword,
      bio: u.bio || '',
      avatar: u.avatar || '',
      stats: u.stats || { studied: 0, known: 0, unknown: 0 },
      streak: u.streak ?? 0,
      lastStudyDate: u.lastStudyDate || null,
      badges: (u.badges || []).slice(0, 30),
      createdAt: u.createdAt || null,
      premiumUntil,
      isPremium: isPremiumUser({ premiumUntil }),
      entitlements: u.entitlements && typeof u.entitlements === 'object' ? u.entitlements : {}
    };
    });

    res.json({
      ok: true,
      items,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit) || 1
    });
  } catch (e) {
    pushAdminError(e.message, { path: 'admin/users' });
    res.status(500).json({ error: e.message });
  }
});

router.get("/admin/classrooms", requireAdmin, async (req, res) => {
  try {
    const q = String(req.query.q || "").trim();
    const orgGroup = String(req.query.orgGroup || "").trim();
    const conditions = [];
    if (q) {
      const rx = escapeRegex(q);
      conditions.push({
        $or: [
          { name: { $regex: rx, $options: "i" } },
          { code: { $regex: rx, $options: "i" } },
          { schoolName: { $regex: rx, $options: "i" } },
          { gradeLabel: { $regex: rx, $options: "i" } },
          { orgGroup: { $regex: rx, $options: "i" } },
        ],
      });
    }
    if (orgGroup) conditions.push({ orgGroup });
    const filter = conditions.length === 0 ? {} : { $and: conditions };

    const list = await Classroom.find(filter)
      .sort({ updatedAt: -1 })
      .populate("teacherId", "username nickname email role")
      .limit(200)
      .lean();

    const ids = list.map((c) => c._id);
    let countMap = {};
    if (ids.length) {
      const agg = await ClassMembership.aggregate([
        { $match: { classId: { $in: ids } } },
        { $group: { _id: "$classId", n: { $sum: 1 } } },
      ]);
      countMap = Object.fromEntries(agg.map((x) => [String(x._id), x.n]));
    }

    const items = list.map((c) => ({
      ...c,
      memberCount: countMap[String(c._id)] || 0,
    }));

    res.json({ ok: true, items });
  } catch (e) {
    pushAdminError(e.message, { path: "admin/classrooms" });
    res.status(500).json({ error: e.message });
  }
});

router.post("/admin/classrooms", requireAdmin, async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    const teacherIdRaw = req.body?.teacherId;
    if (!name || name.length < 2) return res.status(400).json({ error: "name gerekli (min 2 karakter)" });
    if (!teacherIdRaw) return res.status(400).json({ error: "teacherId gerekli" });

    const teacher = await User.findById(teacherIdRaw);
    if (!teacher) return res.status(404).json({ error: "teacher_not_found" });
    if (teacher.role !== "teacher" && teacher.role !== "admin") {
      return res.status(400).json({ error: "user_must_be_teacher_or_admin" });
    }

    let code = generateClassCode();
    for (let i = 0; i < 10; i += 1) {
      const exists = await Classroom.findOne({ code });
      if (!exists) break;
      code = generateClassCode();
    }

    const tags = Array.isArray(req.body?.tags)
      ? req.body.tags.map((t) => String(t || "").trim()).filter(Boolean).slice(0, 24)
      : String(req.body?.tagsText || "")
          .split(/[,;]/)
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 24);

    const doc = await Classroom.create({
      name,
      teacherId: teacher._id,
      code,
      description: String(req.body?.description || "").trim(),
      schoolName: String(req.body?.schoolName || "").trim(),
      gradeLabel: String(req.body?.gradeLabel || "").trim(),
      orgGroup: String(req.body?.orgGroup || "").trim(),
      tags,
      adminNote: String(req.body?.adminNote || "").trim(),
      createdByAdmin: true,
    });

    const populated = await Classroom.findById(doc._id).populate("teacherId", "username nickname email role").lean();
    const memN = await ClassMembership.countDocuments({ classId: doc._id });
    res.json({ ok: true, classroom: { ...populated, memberCount: memN } });
  } catch (e) {
    pushAdminError(e.message, { path: "admin/classrooms POST" });
    res.status(500).json({ error: e.message });
  }
});

router.patch("/admin/classrooms/:id", requireAdmin, async (req, res) => {
  try {
    const classroom = await Classroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ error: "class_not_found" });

    if (req.body.name != null) {
      const n = String(req.body.name || "").trim();
      if (n.length >= 2) classroom.name = n;
    }
    if (req.body.description !== undefined) classroom.description = String(req.body.description || "").trim();
    if (req.body.schoolName !== undefined) classroom.schoolName = String(req.body.schoolName || "").trim();
    if (req.body.gradeLabel !== undefined) classroom.gradeLabel = String(req.body.gradeLabel || "").trim();
    if (req.body.orgGroup !== undefined) classroom.orgGroup = String(req.body.orgGroup || "").trim();
    if (req.body.adminNote !== undefined) classroom.adminNote = String(req.body.adminNote || "").trim();

    if (req.body.tags != null) {
      classroom.tags = Array.isArray(req.body.tags)
        ? req.body.tags.map((t) => String(t || "").trim()).filter(Boolean).slice(0, 24)
        : [];
    }

    if (req.body.teacherId) {
      const t = await User.findById(req.body.teacherId);
      if (!t) return res.status(404).json({ error: "teacher_not_found" });
      if (t.role !== "teacher" && t.role !== "admin") {
        return res.status(400).json({ error: "user_must_be_teacher_or_admin" });
      }
      classroom.teacherId = t._id;
    }

    await classroom.save();
    const populated = await Classroom.findById(classroom._id).populate("teacherId", "username nickname email role").lean();
    const memN = await ClassMembership.countDocuments({ classId: classroom._id });
    res.json({ ok: true, classroom: { ...populated, memberCount: memN } });
  } catch (e) {
    pushAdminError(e.message, { path: "admin/classrooms PATCH" });
    res.status(500).json({ error: e.message });
  }
});

router.post('/admin/bulk-users', requireAdmin, async (req, res) => {
  try {
    const users = Array.isArray(req.body?.users) ? req.body.users : [];
    if (users.length === 0) return res.status(400).json({ error: "users gerekli" });
    if (users.length > 500) return res.status(400).json({ error: "limit_500" });

    const created = [];
    const failures = [];
    for (const row of users) {
      try {
        const email = String(row?.email || "").trim().toLowerCase();
        const role = ["student", "teacher", "admin"].includes(row?.role) ? row.role : "student";
        let username = String(row?.username || "").trim();
        if (!username) username = email ? email.split("@")[0] : "user";

        const exists = (email && (await User.findOne({ email }))) || (await User.findOne({ username }));
        if (exists) throw new Error("user_exists");

        let finalUsername = username.replace(/\s+/g, "").slice(0, 24) || "user";
        let counter = 1;
        while (await User.findOne({ username: finalUsername })) {
          finalUsername = `${username}${counter}`;
          counter += 1;
          if (counter > 2000) throw new Error("username_generation_failed");
        }

        const tempPassword = randomTempPassword();
        const hashed = await bcrypt.hash(tempPassword, 10);
        const u = await User.create({
          username: finalUsername,
          email: email || undefined,
          isVerified: true,
          password: hashed,
          role,
          stats: { studied: 0, known: 0, unknown: 0 },
          streak: 0,
          badges: [BADGES.NEWBIE.id]
        });
        created.push({ id: u._id, username: u.username, email: u.email || null, role, tempPassword });
      } catch (e) {
        failures.push({ row, error: e.message || "error" });
      }
    }
    res.json({ ok: true, created, failures });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.put('/admin/users/:id/stats', requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ error: 'id gerekli' });

    const user = await User.findById(id);
    if (!user) return res.status(404).json({ error: 'Kullanıcı bulunamadı' });

    const body = req.body || {};
    const nextStats = body.stats || {};

    const clampInt = (v, name) => {
      if (v === undefined || v === null || v === '') return undefined;
      const n = Number(v);
      if (!Number.isFinite(n)) throw new Error(`${name} sayı olmalı`);
      const i = Math.trunc(n);
      if (i < 0) throw new Error(`${name} negatif olamaz`);
      if (i > 10_000_000) throw new Error(`${name} çok büyük`);
      return i;
    };

    const studied = clampInt(nextStats.studied, 'stats.studied');
    const known = clampInt(nextStats.known, 'stats.known');
    const unknown = clampInt(nextStats.unknown, 'stats.unknown');
    const streak = clampInt(body.streak, 'streak');

    if (studied !== undefined) user.stats.studied = studied;
    if (known !== undefined) user.stats.known = known;
    if (unknown !== undefined) user.stats.unknown = unknown;
    if (streak !== undefined) user.streak = streak;

    if (Object.prototype.hasOwnProperty.call(body, 'lastStudyDate')) {
      const v = body.lastStudyDate;
      if (v === null || v === '' || v === false) {
        user.lastStudyDate = null;
      } else {
        const d = new Date(v);
        if (Number.isNaN(d.getTime())) throw new Error('lastStudyDate geçersiz tarih');
        user.lastStudyDate = d;
      }
    }

    if (Object.prototype.hasOwnProperty.call(body, 'badges')) {
      const badges = Array.isArray(body.badges) ? body.badges : [];
      const cleaned = badges
        .map((x) => String(x || '').trim())
        .filter((x) => x && x.length <= 64)
        .slice(0, 120);
      user.badges = cleaned;
    }

    await user.save();
    res.json({
      ok: true,
      user: {
        _id: user._id,
        username: user.username,
        stats: user.stats,
        streak: user.streak,
        lastStudyDate: user.lastStudyDate || null,
        badges: user.badges || []
      }
    });
  } catch (e) {
    pushAdminError(e.message, { path: 'admin/users/:id/stats' });
    res.status(400).json({ error: e.message });
  }
});

router.put('/admin/users/:id/role', requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    const role = String(req.body?.role || '').trim();
    if (!id) return res.status(400).json({ error: 'id gerekli' });
    if (!['student', 'teacher', 'admin'].includes(role)) {
      return res.status(400).json({ error: 'role geçersiz' });
    }
    const user = await User.findById(id);
    if (!user) return res.status(404).json({ error: 'Kullanıcı bulunamadı' });
    user.role = role;
    await user.save();
    res.json({ ok: true, user: { _id: user._id, username: user.username, role: user.role } });
  } catch (e) {
    pushAdminError(e.message, { path: 'admin/users/:id/role' });
    res.status(400).json({ error: e.message });
  }
});

router.put('/admin/users/:id/premium', requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ error: 'id gerekli' });
    const user = await User.findById(id);
    if (!user) return res.status(404).json({ error: 'Kullanıcı bulunamadı' });

    // premiumUntil: ISO string | null
    const v = req.body?.premiumUntil;
    if (v === null || v === '' || v === false) {
      user.premiumUntil = null;
    } else {
      const d = new Date(v);
      if (Number.isNaN(d.getTime())) return res.status(400).json({ error: 'premiumUntil geçersiz tarih' });
      user.premiumUntil = d;
    }

    // Manuel AI+ (Paddle olmadan): entitlements.aiPlus
    // ve reklamsız paket: entitlements.adFree
    for (const right of ['aiPlus', 'adFree']) {
      if (typeof req.body?.[right] !== 'boolean') continue;
      const next = { ...(user.entitlements || {}) };
      if (req.body[right]) next[right] = true;
      else delete next[right];
      user.entitlements = next;
      user.markModified('entitlements');
    }

    await user.save();
    res.json({
      ok: true,
      user: {
        _id: user._id,
        username: user.username,
        premiumUntil: user.premiumUntil || null,
        isPremium: isPremiumUser(user),
        entitlements: user.entitlements || {},
        hasUnlimitedAi: hasUnlimitedAiMode(user)
      }
    });
  } catch (e) {
    pushAdminError(e.message, { path: 'admin/users/:id/premium' });
    res.status(400).json({ error: e.message });
  }
});

// Genel bakış: günlük kayıt, aktif kullanıcı, cevap ve AI kullanımı (yalnızca okuma)
router.get('/admin/insights', requireAdmin, async (req, res) => {
  try {
    const days = clampDays(req.query.days);
    const now = new Date();
    const since = new Date(now.getTime() - days * 86400000);
    const since7 = new Date(now.getTime() - 7 * 86400000);
    const since30 = new Date(now.getTime() - 30 * 86400000);
    const keys = lastDayKeys(days, now);
    const dayOf = (field) => ({ $dateToString: { format: '%Y-%m-%d', date: field, timezone: TZ } });
    const opt = { maxTimeMS: 8000 };
    const distinctUsers = (from) =>
      ProgressEvent.aggregate([
        { $match: { ts: { $gte: from } } },
        { $group: { _id: '$userId' } },
        { $count: 'n' }
      ]).option(opt).then((r) => r?.[0]?.n || 0);

    const [signups, answers, ai, aiModes, modules, topRaw, wau, mau, roles, newUsers7, newUsers30, totalAi] = await Promise.all([
      User.aggregate([
        { $match: { createdAt: { $gte: since } } },
        { $group: { _id: dayOf('$createdAt'), signups: { $sum: 1 } } }
      ]).option(opt),
      ProgressEvent.aggregate([
        { $match: { ts: { $gte: since } } },
        { $group: { _id: { d: dayOf('$ts'), u: '$userId' }, known: { $sum: '$deltaKnown' }, unknown: { $sum: '$deltaUnknown' } } },
        { $group: { _id: '$_id.d', activeUsers: { $sum: 1 }, known: { $sum: '$known' }, unknown: { $sum: '$unknown' } } }
      ]).option(opt),
      AiLog.aggregate([
        { $match: { createdAt: { $gte: since } } },
        { $group: { _id: dayOf('$createdAt'), ai: { $sum: 1 } } }
      ]).option(opt),
      AiLog.aggregate([
        { $match: { createdAt: { $gte: since } } },
        { $group: { _id: '$mode', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 8 }
      ]).option(opt),
      ProgressEvent.aggregate([
        { $match: { ts: { $gte: since } } },
        { $group: { _id: '$module', answers: { $sum: { $add: ['$deltaKnown', '$deltaUnknown'] } }, known: { $sum: '$deltaKnown' } } },
        { $sort: { answers: -1 } },
        { $limit: 8 }
      ]).option(opt),
      ProgressEvent.aggregate([
        { $match: { ts: { $gte: since7 } } },
        { $group: { _id: '$userId', answers: { $sum: { $add: ['$deltaKnown', '$deltaUnknown'] } }, known: { $sum: '$deltaKnown' } } },
        { $sort: { answers: -1 } },
        { $limit: 10 }
      ]).option(opt),
      distinctUsers(since7),
      distinctUsers(since30),
      User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]).option(opt),
      User.countDocuments({ createdAt: { $gte: since7 } }),
      User.countDocuments({ createdAt: { $gte: since30 } }),
      AiLog.countDocuments({ createdAt: { $gte: since7 } })
    ]);

    const ids = topRaw.map((t) => t._id).filter(Boolean);
    const people = ids.length
      ? await User.find({ _id: { $in: ids } }).select('username nickname avatar streak').lean()
      : [];
    const byId = new Map(people.map((u) => [String(u._id), u]));
    const topLearners = topRaw
      .map((t) => {
        const u = byId.get(String(t._id));
        if (!u) return null;
        return { username: u.username, nickname: u.nickname || '', avatar: u.avatar || '', streak: u.streak || 0, answers: t.answers, known: t.known };
      })
      .filter(Boolean);

    const series = fillDays(signups, keys, ['signups']).map((row, i) => ({
      ...row,
      ...fillDays(answers, keys, ['activeUsers', 'known', 'unknown'])[i],
      ...fillDays(ai, keys, ['ai'])[i]
    }));
    const today = series[series.length - 1] || { activeUsers: 0, signups: 0, known: 0, unknown: 0, ai: 0 };

    res.json({
      ok: true,
      days,
      timezone: TZ,
      series,
      today,
      totals: {
        activeToday: today.activeUsers,
        active7: wau,
        active30: mau,
        newUsers7,
        newUsers30,
        ai7: totalAi
      },
      roles: Object.fromEntries((roles || []).map((r) => [r._id || 'student', r.count])),
      modules: modules.map((m) => ({ module: m._id || 'diğer', answers: m.answers, known: m.known })),
      aiModes: aiModes.map((m) => ({ mode: m._id || 'diğer', count: m.count })),
      topLearners
    });
  } catch (e) {
    pushAdminError(e.message, { path: 'admin/insights' });
    res.status(500).json({ error: e.message });
  }
});

router.get('/admin/word-difficulty', requireAdmin, async (req, res) => {
  try {
    const limit = Math.min(100, Math.max(5, parseInt(req.query.limit, 10) || 50));
    const sort = req.query.sort === 'known' ? 'knownCount' : 'unknownCount';
    const top = await WordStat.find()
      .sort({ [sort]: -1 })
      .limit(limit)
      .lean();
    res.json({ ok: true, sort, items: top });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.get('/admin/levels', requireAdmin, async (req, res) => {
  try {
    const levels = ["A1", "A2", "B1", "B2", "C1", "C2"];
    const raw = await Word.aggregate([
      { $group: { _id: "$level", count: { $sum: 1 } } }
    ]);
    const map = new Map(raw.map((x) => [x._id, x.count]));
    const items = levels.map((lv) => ({ level: lv, count: map.get(lv) || 0 }));
    res.json({ ok: true, items });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.get('/admin/activity', requireAdmin, async (req, res) => {
  try {
    const days = Math.min(60, Math.max(1, parseInt(req.query.days, 10) || 7));
    const limit = Math.min(200, Math.max(5, parseInt(req.query.limit, 10) || 50));

    const since = new Date();
    since.setDate(since.getDate() - days);
    since.setHours(0, 0, 0, 0);

    const activeUsers = await User.find({ lastStudyDate: { $gte: since } })
      .sort({ lastStudyDate: -1 })
      .limit(limit)
      .select("username nickname avatar stats streak lastStudyDate badges")
      .lean();

    const activeCount = await User.countDocuments({ lastStudyDate: { $gte: since } });

    // Streak histogram (bucket'lar)
    const streakBucketsRaw = await User.aggregate([
      {
        $bucket: {
          groupBy: "$streak",
          boundaries: [0, 1, 3, 7, 14, 30, 60, 100, 200],
          default: "200+",
          output: { count: { $sum: 1 } }
        }
      }
    ]);

    const streakBuckets = (streakBucketsRaw || []).map((b) => ({
      streak: String(b._id),
      count: b.count || 0
    }));

    res.json({
      ok: true,
      days,
      sinceISO: since.toISOString(),
      activeCount,
      activeUsers,
      streakBuckets
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.get('/admin/word-quality', requireAdmin, async (req, res) => {
  try {
    const limit = Math.min(100, Math.max(5, parseInt(req.query.limit, 10) || 20));

    const totals = await WordStat.aggregate([
      {
        $group: {
          _id: null,
          sumKnown: { $sum: "$knownCount" },
          sumUnknown: { $sum: "$unknownCount" },
          wordStatDocuments: { $sum: 1 }
        }
      }
    ]);

    const t = totals?.[0] || { sumKnown: 0, sumUnknown: 0, wordStatDocuments: 0 };
    const totalAnswers = (t.sumKnown || 0) + (t.sumUnknown || 0);
    const successRate = totalAnswers > 0 ? (t.sumKnown / totalAnswers) : 0;

    const hardest = await WordStat.aggregate([
      {
        $addFields: {
          total: { $add: ["$knownCount", "$unknownCount"] },
          unknownRatio: {
            $cond: [
              { $eq: [{ $add: ["$knownCount", "$unknownCount"] }, 0] },
              0,
              { $divide: ["$unknownCount", { $add: ["$knownCount", "$unknownCount"] }] }
            ]
          }
        }
      },
      { $match: { total: { $gt: 0 } } },
      { $sort: { unknownRatio: -1, unknownCount: -1 } },
      { $limit: limit },
      { $project: { term: 1, termNorm: 1, unknownCount: 1, knownCount: 1, unknownRatio: 1 } }
    ]);

    const easiest = await WordStat.aggregate([
      {
        $addFields: {
          total: { $add: ["$knownCount", "$unknownCount"] },
          knownRatio: {
            $cond: [
              { $eq: [{ $add: ["$knownCount", "$unknownCount"] }, 0] },
              0,
              { $divide: ["$knownCount", { $add: ["$knownCount", "$unknownCount"] }] }
            ]
          }
        }
      },
      { $match: { total: { $gt: 0 } } },
      { $sort: { knownRatio: -1, knownCount: -1 } },
      { $limit: limit },
      { $project: { term: 1, termNorm: 1, unknownCount: 1, knownCount: 1, knownRatio: 1 } }
    ]);

    res.json({
      ok: true,
      successRate,
      totals: {
        sumKnown: t.sumKnown || 0,
        sumUnknown: t.sumUnknown || 0,
        wordStatDocuments: t.wordStatDocuments || 0
      },
      hardest,
      easiest
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.post('/admin/words', requireAdmin, async (req, res) => {
  try {
    const { term, meaning, hint, example, level, ydt } = req.body;
    if (!term || !meaning) {
      return res.status(400).json({ error: 'term ve meaning zorunlu' });
    }
    const lv = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(level) ? level : 'B1';
    const doc = await Word.create({
      term: String(term).trim(),
      meaning: String(meaning).trim(),
      hint: hint ? String(hint) : '',
      example: example ? String(example) : '',
      level: lv,
      ydt: ydt === true || ydt === 'true'
    });
    res.json({ ok: true, word: doc });
  } catch (e) {
    if (e.code === 11000) {
      return res.status(409).json({ error: 'Bu kelime zaten var (duplicate)' });
    }
    res.status(500).json({ error: e.message });
  }
});

router.post('/admin/words/import', requireAdmin, async (req, res) => {
  try {
    const raw = req.body.csv || req.body.text || '';
    if (!raw || typeof raw !== 'string') {
      return res.status(400).json({ error: 'csv veya text alani gerekli (JSON)' });
    }
    const lines = raw.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 1) {
      return res.status(400).json({ error: 'Bos CSV' });
    }
    const header = parseCSVLine(lines[0]).map((h) => h.toLowerCase().replace(/^\uFEFF/, ''));
    const hasHeader =
      header.includes('term') && header.includes('meaning');
    let start = 0;
    let col = { term: 0, meaning: 1, hint: 2, example: 3, level: 4, ydt: 5 };
    if (hasHeader) {
      col.term = header.indexOf('term');
      col.meaning = header.indexOf('meaning');
      col.hint = header.indexOf('hint');
      col.example = header.indexOf('example');
      col.level = header.indexOf('level');
      col.ydt = header.indexOf('ydt');
      start = 1;
    }
    let inserted = 0;
    let skipped = 0;
    const errors = [];
    for (let i = start; i < lines.length; i++) {
      const cells = parseCSVLine(lines[i]);
      const term = cells[col.term];
      const meaning = cells[col.meaning];
      if (!term || !meaning) {
        skipped++;
        continue;
      }
      const hint = col.hint >= 0 ? cells[col.hint] || '' : '';
      const example = col.example >= 0 ? cells[col.example] || '' : '';
      let level = col.level >= 0 ? cells[col.level] || 'B1' : 'B1';
      if (!['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(level)) level = 'B1';
      const ydtCell = col.ydt >= 0 ? String(cells[col.ydt] || '').trim().toLowerCase() : '';
      const ydt = ['1', 'true', 'evet', 'yes', 'ydt'].includes(ydtCell);
      try {
        await Word.create({
          term: term.trim(),
          meaning: meaning.trim(),
          hint: String(hint).trim(),
          example: String(example).trim(),
          level,
          ydt
        });
        inserted++;
      } catch (e) {
        if (e.code === 11000) skipped++;
        else errors.push({ line: i + 1, msg: e.message });
      }
    }
    res.json({ ok: true, inserted, skipped, errorCount: errors.length, errors: errors.slice(0, 20) });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// --- Admin: Kelime yönetimi (listele / güncelle / sil) ---
router.get("/admin/words", requireAdmin, async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(5, parseInt(req.query.limit, 10) || 25));
    const q = String(req.query.q || "").trim();
    const level = String(req.query.level || "").trim().toUpperCase();
    const sortField = ["createdAt", "updatedAt", "term", "level"].includes(String(req.query.sort || "updatedAt"))
      ? String(req.query.sort || "updatedAt")
      : "updatedAt";
    const order = req.query.order === "asc" ? 1 : -1;

    const conditions = [];
    if (q) {
      const rx = escapeRegex(q);
      conditions.push({
        $or: [
          { term: { $regex: rx, $options: "i" } },
          { meaning: { $regex: rx, $options: "i" } },
          { hint: { $regex: rx, $options: "i" } },
          { example: { $regex: rx, $options: "i" } },
        ],
      });
    }
    if (["A1", "A2", "B1", "B2", "C1", "C2"].includes(level)) {
      conditions.push({ level });
    }
    if (req.query.ydt === "1" || req.query.ydt === "true") conditions.push({ ydt: true });
    else if (req.query.ydt === "0" || req.query.ydt === "false") conditions.push({ ydt: { $ne: true } });
    const filter = conditions.length ? { $and: conditions } : {};

    const skip = (page - 1) * limit;
    const [total, items] = await Promise.all([
      Word.countDocuments(filter),
      Word.find(filter)
        .sort({ [sortField]: order })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    res.json({
      ok: true,
      items,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit) || 1,
    });
  } catch (e) {
    pushAdminError(e.message, { path: "admin/words" });
    res.status(500).json({ error: e.message });
  }
});

router.patch("/admin/words/:id", requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id || "");
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ error: "invalid_word_id" });

    const term = req.body?.term != null ? String(req.body.term).trim() : undefined;
    const meaning = req.body?.meaning != null ? String(req.body.meaning).trim() : undefined;
    const hint = req.body?.hint != null ? String(req.body.hint).trim() : undefined;
    const example = req.body?.example != null ? String(req.body.example).trim() : undefined;
    const levelRaw = req.body?.level != null ? String(req.body.level).trim().toUpperCase() : undefined;
    const level = ["A1", "A2", "B1", "B2", "C1", "C2"].includes(levelRaw) ? levelRaw : undefined;
    const ydtRaw = req.body?.ydt;
    const ydt = ydtRaw === true || ydtRaw === "true" ? true : ydtRaw === false || ydtRaw === "false" ? false : undefined;

    const patch = {};
    if (term !== undefined) patch.term = term;
    if (meaning !== undefined) patch.meaning = meaning;
    if (hint !== undefined) patch.hint = hint;
    if (example !== undefined) patch.example = example;
    if (level !== undefined) patch.level = level;
    if (ydt !== undefined) patch.ydt = ydt;

    if (Object.keys(patch).length === 0) return res.status(400).json({ error: "no_changes" });
    if (patch.term !== undefined && !patch.term) return res.status(400).json({ error: "term_required" });
    if (patch.meaning !== undefined && !patch.meaning) return res.status(400).json({ error: "meaning_required" });

    const doc = await Word.findByIdAndUpdate(id, { $set: patch }, { new: true }).lean();
    if (!doc) return res.status(404).json({ error: "word_not_found" });
    res.json({ ok: true, word: doc });
  } catch (e) {
    pushAdminError(e.message, { path: "admin/words/:id" });
    res.status(500).json({ error: e.message });
  }
});

router.delete("/admin/words/:id", requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id || "");
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ error: "invalid_word_id" });
    const r = await Word.deleteOne({ _id: id });
    if (!r.deletedCount) return res.status(404).json({ error: "word_not_found" });
    res.json({ ok: true });
  } catch (e) {
    pushAdminError(e.message, { path: "admin/words/:id:delete" });
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;
