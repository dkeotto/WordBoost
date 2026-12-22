/**
 * Bir cevabı öğrencinin süren ödevlerine işler. Sayan taraf sunucudur; istemci miktar gönderemez.
 */
const models = require('../models');

/** Cevabın hangi ödev türüne sayıldığı; hiçbiri değilse null. */
function taskTypeForModule(module) {
  if (!module) return 'general_practice';
  return module === 'speaking' ? 'speaking_practice' : null;
}

async function recordAssignmentProgress(userId, taskType, now = new Date(), db = models) {
  const { ClassMembership, Assignment, AssignmentProgress, User, ActivityLog } = db;
  if (!taskType) return 0;
  const memberships = await ClassMembership.find({ studentId: userId }).lean();
  if (memberships.length === 0) return 0;
  const active = await Assignment.find({
    classId: { $in: memberships.map((m) => m.classId) }, taskType, dueDate: { $gt: now },
  }).lean();

  let updated = 0;
  for (const a of active) {
    let doc;
    try {
      doc = await AssignmentProgress.findOneAndUpdate(
        { assignmentId: a._id, studentId: userId, isCompleted: { $ne: true } },
        { $inc: { progress: 1 } },
        { upsert: true, returnDocument: 'after' }
      );
    } catch (e) {
      if (e && e.code === 11000) continue; // ödev zaten tamamlanmış
      throw e;
    }
    updated += 1;
    if (doc.progress < a.targetCount) continue;

    // Ödül bir kez verilsin: tamamlandı işaretini yalnızca ilk istek koyabilir.
    const done = await AssignmentProgress.updateOne(
      { _id: doc._id, isCompleted: { $ne: true } },
      { $set: { isCompleted: true, completedAt: now, progress: a.targetCount } }
    );
    if (!done.modifiedCount) continue;
    const xp = a.rewardXp ?? 50;
    await User.updateOne({ _id: userId }, { $inc: { 'stats.xp': xp } });
    await ActivityLog.create({
      classId: a.classId, type: 'assignment_complete', studentId: userId,
      content: `🎯 Görevi tamamladı ve ${xp} XP kazandı! (${a.title})`,
    });
  }
  return updated;
}

module.exports = { recordAssignmentProgress, taskTypeForModule };
