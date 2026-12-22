/** Sınıf verisine erişim: sınıfın öğretmeni ve admin yönetir, üyeler yalnızca okur. */
const mongoose = require('mongoose');
const models = require('../models');

/**
 * Erişim yoksa yanıtı yazar ve null döner.
 * @returns {Promise<{classroom:object, canManage:boolean}|null>}
 */
async function requireClassAccess(req, res, user, { manage = false } = {}, db = models) {
  const classId = String(req.params.classId || req.params.id || '').trim();
  try {
    const classroom = mongoose.isValidObjectId(classId) ? await db.Classroom.findById(classId) : null;
    if (!classroom) {
      res.status(404).json({ error: 'Sınıf bulunamadı' });
      return null;
    }
    const canManage = user.role === 'admin' ||
      (user.role === 'teacher' && String(classroom.teacherId) === String(user._id));
    if (canManage) return { classroom, canManage: true };
    if (!manage && await db.ClassMembership.findOne({ classId: classroom._id, studentId: user._id })) {
      return { classroom, canManage: false };
    }
    res.status(403).json({ error: manage ? 'Bu sınıfı yönetme yetkin yok' : 'Bu sınıfa üye değilsin' });
    return null;
  } catch (e) {
    console.error('Class access error:', e);
    res.status(500).json({ error: 'Sunucu hatası' });
    return null;
  }
}

module.exports = { requireClassAccess };
