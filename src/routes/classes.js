const express = require('express');
const jwt = require('jsonwebtoken');
const {
  User,
  Classroom,
  Assignment,
  AssignmentProgress,
  Announcement,
  CustomDeck,
  ProgressEvent,
  WordStat,
  ActivityLog,
  ClassMembership,
  BADGES
} = require('../models');
const { requireAuth } = require('../middleware/auth');
const { getAuthTokenFromHeader } = require('../lib/authToken');
const { generateClassCode } = require('../lib/classCode');
const { randomTempPassword } = require('../lib/randomPassword');
const { JWT_SECRET } = require('../config');

const router = express.Router();

function ensureRole(user, role) {
  if (!user) return false;
  if (user.role === "admin") return true;
  return user.role === role;
}

function parseSimpleCsv(text) {
  const raw = String(text || "");
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
  if (lines.length === 0) return { header: [], rows: [] };

  const sep = lines.some((l) => l.includes(";")) && !lines.some((l) => l.includes(",")) ? ";" : ",";
  const split = (l) => l.split(sep).map((x) => x.trim().replace(/^"|"$/g, ""));

  const header = split(lines[0]).map((h) => h.toLowerCase());
  const dataLines = header.includes("email") || header.includes("username") ? lines.slice(1) : lines;
  const rows = dataLines.map(split);
  return { header, rows };
}

router.post('/classes', async (req, res) => {
  const user = await requireAuth(req, res);
  if (!user) return;
  if (!ensureRole(user, "teacher")) return res.status(403).json({ error: "teacher_only" });

  try {
    const name = String(req.body?.name || "").trim();
    if (!name || name.length < 2) return res.status(400).json({ error: "name gerekli" });

    let code = generateClassCode();
    for (let i = 0; i < 6; i += 1) {
      const exists = await Classroom.findOne({ code });
      if (!exists) break;
      code = generateClassCode();
    }
    const doc = await Classroom.create({ name, teacherId: user._id, code });
    res.json({ ok: true, classroom: doc });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.get('/classes', async (req, res) => {
  const user = await requireAuth(req, res);
  if (!user) return;
  if (!ensureRole(user, "teacher")) return res.status(403).json({ error: "teacher_only" });
  try {
    const classes = await Classroom.find({ teacherId: user._id }).sort({ createdAt: -1 }).lean();
    res.json({ ok: true, items: classes });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.post('/classes/join', async (req, res) => {
  const user = await requireAuth(req, res);
  if (!user) return;
  if (!ensureRole(user, "student")) return res.status(403).json({ error: "student_only" });
  try {
    const code = String(req.body?.code || "").trim().toUpperCase();
    if (!code || code.length < 4) return res.status(400).json({ error: "code gerekli" });
    const classroom = await Classroom.findOne({ code });
    if (!classroom) return res.status(404).json({ error: "class_not_found" });
    await ClassMembership.findOneAndUpdate(
      { classId: classroom._id, studentId: user._id },
      { $setOnInsert: { joinedAt: new Date() } },
      { upsert: true }
    );
    res.json({ ok: true, classroom: { id: classroom._id, name: classroom.name, code: classroom.code } });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.post('/classes/:id/import-csv', async (req, res) => {
  const user = await requireAuth(req, res);
  if (!user) return;
  if (!ensureRole(user, "teacher")) return res.status(403).json({ error: "teacher_only" });
  try {
    const classId = String(req.params.id || "").trim();
    const classroom = await Classroom.findById(classId);
    if (!classroom) return res.status(404).json({ error: "class_not_found" });
    if (String(classroom.teacherId) !== String(user._id) && user.role !== "admin") {
      return res.status(403).json({ error: "forbidden" });
    }

    const csv = String(req.body?.csv || "").trim();
    if (!csv) return res.status(400).json({ error: "csv gerekli" });

    const parsed = parseSimpleCsv(csv);
    const emailIdx = parsed.header.indexOf("email");
    const usernameIdx = parsed.header.indexOf("username");

    const items = parsed.rows
      .map((r) => ({
        email: String(r[emailIdx] || r[0] || "").trim(),
        username: String(r[usernameIdx] || r[1] || "").trim()
      }))
      .filter((x) => x.email || x.username);

    if (items.length === 0) return res.status(400).json({ error: "csv boş" });
    if (items.length > 300) return res.status(400).json({ error: "csv_limit_300" });

    const created = [];
    const existed = [];
    const failures = [];

    for (const row of items) {
      try {
        const email = row.email ? row.email.toLowerCase() : "";
        let u = null;
        if (email) u = await User.findOne({ email });
        if (!u && row.username) u = await User.findOne({ username: row.username });

        let tempPassword = null;
        if (!u) {
          let baseUsername = row.username;
          if (!baseUsername) baseUsername = email ? email.split("@")[0] : "student";
          baseUsername = baseUsername.replace(/\s+/g, "").slice(0, 24) || "student";
          let finalUsername = baseUsername;
          let counter = 1;
          while (await User.findOne({ username: finalUsername })) {
            finalUsername = `${baseUsername}${counter}`;
            counter += 1;
            if (counter > 2000) throw new Error("username_generation_failed");
          }

          tempPassword = randomTempPassword();
          const hashed = await bcrypt.hash(tempPassword, 10);
          u = await User.create({
            username: finalUsername,
            email: email || undefined,
            isVerified: true,
            password: hashed,
            role: "student",
            stats: { studied: 0, known: 0, unknown: 0 },
            streak: 0,
            badges: [BADGES.NEWBIE.id]
          });
          created.push({ id: u._id, username: u.username, email: u.email || null, tempPassword });
        } else {
          existed.push({ id: u._id, username: u.username, email: u.email || null });
        }

        await ClassMembership.findOneAndUpdate(
          { classId: classroom._id, studentId: u._id },
          { $setOnInsert: { joinedAt: new Date() } },
          { upsert: true }
        );
      } catch (e) {
        failures.push({ row, error: e.message || "error" });
      }
    }

    res.json({ ok: true, created, existed, failures });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.get('/classes/me', async (req, res) => {
  const user = await requireAuth(req, res);
  if (!user) return;
  if (!ensureRole(user, "student")) return res.status(403).json({ error: "student_only" });
  try {
    const memberships = await ClassMembership.find({ studentId: user._id }).sort({ createdAt: -1 }).limit(30).lean();
    const classIds = memberships.map((m) => m.classId);
    const classes = await Classroom.find({ _id: { $in: classIds } }).lean();
    const map = new Map(classes.map((c) => [String(c._id), c]));
    const items = memberships
      .map((m) => map.get(String(m.classId)))
      .filter(Boolean)
      .map((c) => ({ id: c._id, name: c.name, code: c.code }));
    res.json({ ok: true, items });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.get('/classes/:id/students', async (req, res) => {
  const user = await requireAuth(req, res);
  if (!user) return;
  if (!ensureRole(user, "teacher")) return res.status(403).json({ error: "teacher_only" });
  try {
    const id = String(req.params.id || "").trim();
    const classroom = await Classroom.findById(id);
    if (!classroom) return res.status(404).json({ error: "class_not_found" });
    if (String(classroom.teacherId) !== String(user._id) && user.role !== "admin") {
      return res.status(403).json({ error: "forbidden" });
    }
    const mem = await ClassMembership.find({ classId: classroom._id }).lean();
    const ids = mem.map((m) => m.studentId);
    const students = await User.find({ _id: { $in: ids } })
      .select("username nickname avatar stats streak lastStudyDate badges createdAt")
      .lean();
    res.json({ ok: true, items: students });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.delete('/classes/:id', async (req, res) => {
  const user = await requireAuth(req, res);
  if (!user) return;
  if (!ensureRole(user, "teacher")) return res.status(403).json({ error: "teacher_only" });
  try {
    const classroom = await Classroom.findById(req.params.id);
    if (!classroom) return res.status(404).json({ error: "Sınıf bulunamadı" });
    if (String(classroom.teacherId) !== String(user._id) && user.role !== "admin") {
      return res.status(403).json({ error: "Yetkisiz" });
    }
    await Classroom.findByIdAndDelete(req.params.id);
    await ClassMembership.deleteMany({ classId: req.params.id });
    await Assignment.deleteMany({ classId: req.params.id });
    await ActivityLog.deleteMany({ classId: req.params.id });
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});
router.get('/classes/:id/dashboard', async (req, res) => {
  const user = await requireAuth(req, res);
  if (!user) return;
  if (!ensureRole(user, "teacher")) return res.status(403).json({ error: "teacher_only" });
  try {
    const id = String(req.params.id || "").trim();
    const classroom = await Classroom.findById(id);
    if (!classroom) return res.status(404).json({ error: "class_not_found" });
    if (String(classroom.teacherId) !== String(user._id) && user.role !== "admin") {
      return res.status(403).json({ error: "forbidden" });
    }
    const memCount = await ClassMembership.countDocuments({ classId: classroom._id });
    const recentActive = await User.find({ lastStudyDate: { $exists: true, $ne: null } })
      .sort({ lastStudyDate: -1 })
      .limit(10)
      .select("username nickname avatar stats streak lastStudyDate")
      .lean();
    res.json({
      ok: true,
      classroom: { id: classroom._id, name: classroom.name, code: classroom.code },
      memberCount: memCount,
      recentActive
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.get('/classes/:id/analytics', async (req, res) => {
  const user = await requireAuth(req, res);
  if (!user) return;
  if (!ensureRole(user, "teacher")) return res.status(403).json({ error: "teacher_only" });
  try {
    const id = String(req.params.id || "").trim();
    const classroom = await Classroom.findById(id);
    if (!classroom) return res.status(404).json({ error: "class_not_found" });
    if (String(classroom.teacherId) !== String(user._id) && user.role !== "admin") {
      return res.status(403).json({ error: "forbidden" });
    }

    const mem = await ClassMembership.find({ classId: classroom._id }).lean();
    const studentIds = mem.map((m) => m.studentId);

    const days = Math.min(60, Math.max(7, parseInt(req.query.days, 10) || 14));
    const since = new Date(Date.now() - days * 86400000);

    const daily = await ProgressEvent.aggregate([
      { $match: { userId: { $in: studentIds }, ts: { $gte: since } } },
      {
        $group: {
          _id: { day: { $dateToString: { date: "$ts", format: "%Y-%m-%d" } } },
          attempts: { $sum: 1 },
          known: { $sum: "$deltaKnown" },
          unknown: { $sum: "$deltaUnknown" },
          activeUsers: { $addToSet: "$userId" }
        }
      },
      {
        $project: {
          day: "$_id.day",
          attempts: 1,
          known: 1,
          unknown: 1,
          active: { $size: "$activeUsers" }
        }
      },
      { $sort: { day: 1 } }
    ]);

    const recent = await ProgressEvent.find({ userId: { $in: studentIds }, ts: { $gte: since } })
      .sort({ ts: -1 })
      .limit(80)
      .lean();

    res.json({
      ok: true,
      classroom: { id: classroom._id, name: classroom.name, code: classroom.code },
      memberCount: studentIds.length,
      daily,
      recent
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/* ======================== ASSIGNMENT ROUTES ======================== */

// GET /api/classes/:id/assignments
router.get('/classes/:id/assignments', async (req, res) => {
  const user = await requireAuth(req, res);
  if (!user) return;
  
  try {
    const classId = req.params.id;
    const isTeacher = user.role === "teacher" || user.role === "admin";
    
    const classroom = await Classroom.findById(classId);
    if (!classroom) return res.status(404).json({ error: "Sınıf bulunamadı" });
    
    if (!isTeacher) {
      const membership = await ClassMembership.findOne({ classId, studentId: user._id });
      if (!membership) return res.status(403).json({ error: "Bu sınıfa üye değilsiniz" });
    }

    const assignments = await Assignment.find({ classId }).sort({ createdAt: -1 }).lean();
    
    if (isTeacher) {
      const assignmentIds = assignments.map(a => a._id);
      const progresses = await AssignmentProgress.find({ assignmentId: { $in: assignmentIds } }).populate("studentId", "username nickname avatar");
      
      const enriched = assignments.map(a => {
        const prog = progresses.filter(p => String(p.assignmentId) === String(a._id));
        return { ...a, progressList: prog };
      });
      return res.json({ items: enriched });
    } else {
      const assignmentIds = assignments.map(a => a._id);
      const progresses = await AssignmentProgress.find({ 
        assignmentId: { $in: assignmentIds }, 
        studentId: user._id 
      }).lean();
      
      const enriched = assignments.map(a => {
        const prog = progresses.find(p => String(p.assignmentId) === String(a._id));
        return { ...a, progress: prog || { progress: 0, isCompleted: false } };
      });
      return res.json({ items: enriched });
    }
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/classes/:id/assignments
router.post('/classes/:id/assignments', async (req, res) => {
  const user = await requireAuth(req, res);
  if (!user) return;
  if (user.role !== "teacher" && user.role !== "admin") return res.status(403).json({ error: "Yetkisiz" });

  try {
    const { title, taskType, targetCount, dueDate } = req.body;
    if (!title || !taskType || !targetCount || !dueDate) {
      return res.status(400).json({ error: "Eksik bilgi" });
    }

    const assignment = await Assignment.create({
      classId: req.params.id,
      title,
      taskType,
      targetCount: Number(targetCount),
      dueDate: new Date(dueDate)
    });
    
    res.json({ assignment });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// DELETE /api/classes/:classId/assignments/:assignmentId
router.delete('/classes/:classId/assignments/:assignmentId', async (req, res) => {
  const user = await requireAuth(req, res);
  if (!user) return;
  if (user.role !== "teacher" && user.role !== "admin") return res.status(403).json({ error: "Yetkisiz" });

  try {
    const assignment = await Assignment.findById(req.params.assignmentId);
    if (!assignment) return res.status(404).json({ error: "Ödev bulunamadı" });
    if (String(assignment.classId) !== String(req.params.classId)) return res.status(400).json({ error: "Geçersiz sınıf" });

    await Assignment.findByIdAndDelete(req.params.assignmentId);
    await AssignmentProgress.deleteMany({ assignmentId: req.params.assignmentId });
    
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/assignments/progress/increment
router.post('/assignments/progress/increment', async (req, res) => {
  const token = req.headers.authorization;
  if (!token) return res.status(401).json({ error: "Token required" });

  try {
    const decoded = jwt.verify(getAuthTokenFromHeader(req), JWT_SECRET);
    const { taskType, amount = 1 } = req.body;
    if (!taskType) return res.status(400).json({ error: "taskType required" });

    const memberships = await ClassMembership.find({ studentId: decoded.id });
    if (memberships.length === 0) return res.json({ success: true, updated: 0 });

    const classIds = memberships.map(m => m.classId);
    const activeAssignments = await Assignment.find({
      classId: { $in: classIds },
      taskType: taskType,
      dueDate: { $gt: new Date() }
    });

    let updatedCount = 0;
    for (const assignment of activeAssignments) {
      let progressDoc = await AssignmentProgress.findOne({ assignmentId: assignment._id, studentId: decoded.id });
      
      if (!progressDoc) {
        progressDoc = new AssignmentProgress({
          assignmentId: assignment._id,
          studentId: decoded.id,
          progress: 0,
          isCompleted: false
        });
      }

      if (!progressDoc.isCompleted) {
        progressDoc.progress += amount;
        if (progressDoc.progress >= assignment.targetCount) {
          progressDoc.progress = assignment.targetCount;
          progressDoc.isCompleted = true;
          progressDoc.completedAt = new Date();
          // AWARD XP
          await User.findByIdAndUpdate(decoded.id, { $inc: { "stats.xp": assignment.rewardXp || 50 } });
          
          await ActivityLog.create({
            classId: assignment.classId,
            type: "assignment_complete",
            studentId: decoded.id,
            content: `🎯 Görevi tamamladı ve ${assignment.rewardXp || 50} XP kazandı! (${assignment.title})`
          });
        }
        await progressDoc.save();
        updatedCount++;
      }
    }

    res.json({ success: true, updated: updatedCount });
  } catch (err) {
    console.error("Assignment increment error", err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/classes/:id/leaderboard
router.get('/classes/:id/leaderboard', async (req, res) => {
  const user = await requireAuth(req, res);
  if (!user) return;
  try {
    const classId = req.params.id;
    const isTeacher = user.role === "teacher" || user.role === "admin";
    if (!isTeacher) {
      const membership = await ClassMembership.findOne({ classId, studentId: user._id });
      if (!membership) return res.status(403).json({ error: "Erişim engellendi" });
    }
    
    const memberships = await ClassMembership.find({ classId }).populate({
       path: 'studentId',
       select: 'username nickname avatar stats'
    });
    
    const leaderboard = memberships
      .map(m => m.studentId)
      .filter(Boolean)
      .sort((a, b) => (b.stats?.xp || 0) - (a.stats?.xp || 0));
      
    res.json({ items: leaderboard });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// GET /api/classes/:id/announcements
router.get('/classes/:id/announcements', async (req, res) => {
  const user = await requireAuth(req, res);
  if (!user) return;
  try {
    const classId = req.params.id;
    const announcements = await Announcement.find({ classId }).sort({ createdAt: -1 }).populate("teacherId", "username avatar role");
    res.json({ items: announcements });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// POST /api/classes/:id/announcements
router.post('/classes/:id/announcements', async (req, res) => {
  const user = await requireAuth(req, res);
  if (!user) return;
  if (user.role !== "teacher" && user.role !== "admin") return res.status(403).json({ error: "Yetkisiz" });
  try {
    const { content } = req.body;
    if (!content) return res.status(400).json({ error: "Boş mesaj!" });
    const announcement = await Announcement.create({ classId: req.params.id, teacherId: user._id, content });
    
    await ActivityLog.create({
      classId: req.params.id,
      type: "announcement",
      studentId: null,
      content: `📢 Sınıfa yeni bir duyuru asıldı! ("${content.length > 20 ? content.substring(0, 20) + '...' : content}")`
    });

    res.json({ announcement });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// DELETE /api/classes/:classId/announcements/:id
router.delete('/classes/:classId/announcements/:id', async (req, res) => {
  const user = await requireAuth(req, res);
  if (!user) return;
  if (user.role !== "teacher" && user.role !== "admin") return res.status(403).json({ error: "Yetkisiz" });
  try {
    await Announcement.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// GET /api/classes/:id/custom-decks
router.get('/classes/:id/custom-decks', async (req, res) => {
  const user = await requireAuth(req, res);
  if (!user) return;
  try {
    const decks = await CustomDeck.find({ classId: req.params.id }).populate('teacherId', 'username');
    res.json({ items: decks });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// POST /api/classes/:id/custom-decks
router.post('/classes/:id/custom-decks', async (req, res) => {
  const user = await requireAuth(req, res);
  if (!user) return;
  if (user.role !== "teacher" && user.role !== "admin") return res.status(403).json({ error: "Yetkisiz" });
  try {
    const { name, terms } = req.body;
    if (!name || !terms || !Array.isArray(terms)) return res.status(400).json({ error: "Geçersiz veriler" });
    const deck = await CustomDeck.create({ classId: req.params.id, teacherId: user._id, name, terms });
    res.json({ deck });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// DELETE /api/classes/:classId/custom-decks/:id
router.delete('/classes/:classId/custom-decks/:id', async (req, res) => {
  const user = await requireAuth(req, res);
  if (!user) return;
  if (user.role !== "teacher" && user.role !== "admin") return res.status(403).json({ error: "Yetkisiz" });
  try {
    await CustomDeck.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// GET /api/classes/:id/activity-feed
router.get('/classes/:id/activity-feed', async (req, res) => {
  const user = await requireAuth(req, res);
  if (!user) return;
  try {
    const logs = await ActivityLog.find({ classId: req.params.id }).sort({ createdAt: -1 }).limit(50).populate('studentId', 'username avatar');
    res.json({ items: logs });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// GET /api/classes/:id/analytics/failed-words
router.get('/classes/:id/analytics/failed-words', async (req, res) => {
  const user = await requireAuth(req, res);
  if (!user) return;
  try {
    const isTeacher = user.role === "teacher" || user.role === "admin";
    if (!isTeacher) return res.status(403).json({ error: "Sadece öğretmenler görebilir" });

    const memberships = await ClassMembership.find({ classId: req.params.id });
    const studentIds = memberships.map(m => m.studentId);
    
    const wordStats = await WordStat.aggregate([
      { $match: { userId: { $in: studentIds }, unknown: { $gt: 0 } } },
      { $group: { _id: "$wordTerm", totalUnknown: { $sum: "$unknown" } } },
      { $sort: { totalUnknown: -1 } },
      { $limit: 10 }
    ]);
    
    res.json({ items: wordStats });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// --- AI Mode (Groq veya Anthropic; AI_PROVIDER / GROQ_API_KEY → createAiProvider) ---

module.exports = router;
