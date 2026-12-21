/**
 * Hesap silindiğinde kullanıcıya bağlı kişisel kayıtları da siler:
 * sohbetler, yapay zekâ kayıtları, çalışma geçmişi, sınıf üyelikleri.
 * Öğretmenin açtığı sınıflar öğrencileri de etkilediği için burada silinmez.
 */
async function deleteUserData(userId, models) {
  const byUser = ["AiChatThread", "AiLog", "ProgressEvent"];
  const byStudent = ["ClassMembership", "AssignmentProgress", "ActivityLog"];
  for (const name of byUser) {
    if (models[name]) await models[name].deleteMany({ userId });
  }
  for (const name of byStudent) {
    if (models[name]) await models[name].deleteMany({ studentId: userId });
  }
  await models.User.findByIdAndDelete(userId);
}

module.exports = { deleteUserData };
