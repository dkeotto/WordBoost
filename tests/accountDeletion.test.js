const test = require("node:test");
const assert = require("node:assert/strict");
const { deleteUserData } = require("../src/lib/accountDeletion");

function fakeModel(name, log) {
  return {
    deleteMany: async (filter) => { log.push([name, "deleteMany", filter]); return { deletedCount: 1 }; },
    findByIdAndDelete: async (id) => { log.push([name, "findByIdAndDelete", id]); return {}; },
  };
}

test("hesap silinince kullanıcıya bağlı tüm kayıtlar silinir", async () => {
  const log = [];
  const names = ["User", "AiChatThread", "AiLog", "ProgressEvent", "ClassMembership", "AssignmentProgress", "ActivityLog"];
  const models = Object.fromEntries(names.map((n) => [n, fakeModel(n, log)]));
  await deleteUserData("u1", models);
  const seen = new Map(log.map(([n, op, f]) => [n, { op, f }]));
  assert.deepEqual(seen.get("AiChatThread"), { op: "deleteMany", f: { userId: "u1" } });
  assert.deepEqual(seen.get("AiLog"), { op: "deleteMany", f: { userId: "u1" } });
  assert.deepEqual(seen.get("ProgressEvent"), { op: "deleteMany", f: { userId: "u1" } });
  assert.deepEqual(seen.get("ClassMembership"), { op: "deleteMany", f: { studentId: "u1" } });
  assert.deepEqual(seen.get("AssignmentProgress"), { op: "deleteMany", f: { studentId: "u1" } });
  assert.deepEqual(seen.get("ActivityLog"), { op: "deleteMany", f: { studentId: "u1" } });
  assert.deepEqual(log[log.length - 1], ["User", "findByIdAndDelete", "u1"]);
});
