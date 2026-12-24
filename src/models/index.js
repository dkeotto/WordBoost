const mongoose = require("mongoose");

const WordSchema = new mongoose.Schema({
  term: { type: String, required: true },
  meaning: { type: String, required: true },
  hint: String,
  example: String,

  level: {
    type: String,
    enum: ["A1", "A2", "B1", "B2", "C1", "C2"],
    default: "B1",
  },
  /** YDT/YDS sınavlarında çıkan veya kaynak listelerinde geçen kelime */
  ydt: { type: Boolean, default: false, index: true },
}, { timestamps: true });

/** Kelime bazli bilinmiyor / bildim sayaclari (admin analizi) */
const WordStatSchema = new mongoose.Schema(
  {
    term: { type: String, required: true },
    termNorm: { type: String, required: true, unique: true },
    unknownCount: { type: Number, default: 0 },
    knownCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const UserSchema = new mongoose.Schema({
  googleId: String,
  username: { type: String, unique: true },
  email: { type: String, unique: true, sparse: true },
  isVerified: { type: Boolean, default: false },
  verificationCode: String,
  verificationCodeExpires: Date,
  verificationAttempts: { type: Number, default: 0 },
  verificationSends: { type: Number, default: 0 },
  verificationWindowStart: Date,
  /** Bundan önce verilmiş oturumlar geçersizdir (şifre sıfırlama). */
  passwordChangedAt: Date,
  password: String,
  nickname: String,
  bio: { type: String, default: "" },
  avatar: { type: String, default: () => `https://api.dicebear.com/7.x/adventurer/svg?seed=${Math.random()}&backgroundColor=b6e3f4,c0aede,d1d4f9` },

  stats: {
    studied: { type: Number, default: 0 },
    known: { type: Number, default: 0 },
    unknown: { type: Number, default: 0 },
    xp: { type: Number, default: 0 },
  },

  streak: { type: Number, default: 0 },
  lastStudyDate: Date,
  /** Bugün puan yazılan sorular: aynı soru günde bir kez sayılır. */
  scored: {
    dayKey: { type: String, select: false },
    keys: { type: [String], default: undefined, select: false },
  },

  badges: [String],

  role: { type: String, enum: ["student", "teacher", "admin"], default: "student" },
  premiumUntil: { type: Date, default: null },
  paddleCustomerId: { type: String, default: "" },
  entitlements: { type: Object, default: {} },
  aiUsage: {
    dayKey: { type: String, default: "" },
    count: { type: Number, default: 0 },
    updatedAt: { type: Date, default: null },
  },

  /** Resim bulmaca koleksiyonu: tablo kimliği → { n: kaç kez, at: ilk kazanma }. */
  artCards: { type: Object, select: false },
  /** Süren bulmacalar: zorluk → { painting, startedAt }. */
  puzzles: { type: Object, select: false },

  wrongWords: { type: Array, default: [] },
  favorites: { type: Object, default: {} },
  moduleStats: { type: Object, default: {} },
  practiceHistory: { type: Array, default: [] },

  createdAt: { type: Date, default: Date.now },
});

const RoomSchema = new mongoose.Schema({
  code: { type: String, unique: true },
  host: String,
  users: [
    {
      username: String,
      avatar: String,
      studied: { type: Number, default: 0 },
      known: { type: Number, default: 0 },
      unknown: { type: Number, default: 0 },
    },
  ],
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

const SubscriptionSchema = new mongoose.Schema(
  {
    provider: { type: String, enum: ["paddle"], required: true },
    subscriptionId: { type: String, required: true, unique: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    status: { type: String, default: "active" },
    planId: { type: String, default: "" },
    currentPeriodEnd: { type: Date, default: null },
    raw: { type: Object, default: {} },
  },
  { timestamps: true }
);

const AiLogSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    mode: { type: String, default: "" },
    provider: { type: String, default: "anthropic" },
    model: { type: String, default: "" },
    requestMeta: { type: Object, default: {} },
    promptMasked: { type: String, default: "" },
    outputMasked: { type: String, default: "" },
    usage: { type: Object, default: null },
    elapsedMs: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const AiChatThreadSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, default: "Yeni sohbet" },
    messages: [
      {
        role: { type: String, enum: ["user", "assistant"], required: true },
        content: { type: String, default: "" },
        files: [
          {
            name: { type: String, default: "" },
            mimeType: { type: String, default: "" },
            size: { type: Number, default: 0 },
          },
        ],
        createdAt: { type: Date, default: Date.now },
      },
    ],
    memorySummary: { type: String, default: "" },
    lastSummarizedMsgCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

AiChatThreadSchema.index({ userId: 1, updatedAt: -1 });

const ProgressEventSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    activityType: { type: String, default: "" },
    module: { type: String, default: "" },
    level: { type: String, default: "" },
    deltaKnown: { type: Number, default: 0 },
    deltaUnknown: { type: Number, default: 0 },
    meta: { type: Object, default: {} },
    ts: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

ProgressEventSchema.index({ userId: 1, ts: -1 });

const ClassroomSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    code: { type: String, unique: true, required: true },
    description: { type: String, default: "" },
    schoolName: { type: String, default: "" },
    gradeLabel: { type: String, default: "" },
    orgGroup: { type: String, default: "" },
    tags: { type: [String], default: [] },
    adminNote: { type: String, default: "" },
    createdByAdmin: { type: Boolean, default: false },
  },
  { timestamps: true }
);

ClassroomSchema.index({ teacherId: 1, updatedAt: -1 });
ClassroomSchema.index({ orgGroup: 1 });

const ClassMembershipSchema = new mongoose.Schema(
  {
    classId: { type: mongoose.Schema.Types.ObjectId, ref: "Classroom", required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    joinedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

ClassMembershipSchema.index({ classId: 1, studentId: 1 }, { unique: true });

const AssignmentSchema = new mongoose.Schema(
  {
    classId: { type: mongoose.Schema.Types.ObjectId, ref: "Classroom", required: true },
    title: { type: String, required: true },
    taskType: { type: String, enum: ["general_practice", "speaking_practice"], required: true },
    targetCount: { type: Number, required: true },
    rewardXp: { type: Number, default: 50 },
    customDeckId: { type: mongoose.Schema.Types.ObjectId, ref: "CustomDeck" },
    dueDate: { type: Date, required: true },
  },
  { timestamps: true }
);
AssignmentSchema.index({ classId: 1 });

const AssignmentProgressSchema = new mongoose.Schema(
  {
    assignmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Assignment", required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    progress: { type: Number, default: 0 },
    isCompleted: { type: Boolean, default: false },
    completedAt: { type: Date },
  },
  { timestamps: true }
);
AssignmentProgressSchema.index({ assignmentId: 1, studentId: 1 }, { unique: true });

const AnnouncementSchema = new mongoose.Schema(
  {
    classId: { type: mongoose.Schema.Types.ObjectId, ref: "Classroom", required: true },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    content: { type: String, required: true },
  },
  { timestamps: true }
);

const CustomDeckSchema = new mongoose.Schema(
  {
    classId: { type: mongoose.Schema.Types.ObjectId, ref: "Classroom", required: true },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true },
    terms: [{ type: String }],
  },
  { timestamps: true }
);

const ActivityLogSchema = new mongoose.Schema(
  {
    classId: { type: mongoose.Schema.Types.ObjectId, ref: "Classroom", required: true },
    type: { type: String, enum: ["assignment_complete", "streak", "leader_board", "announcement"], required: true },
    content: { type: String, required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

const SystemErrorSchema = new mongoose.Schema(
  {
    message: { type: String, required: true },
    type: { type: String, default: "error" },
    meta: { type: mongoose.Schema.Types.Mixed },
  },
  { timestamps: true }
);

/** Yöneticinin koleksiyon tablolarında yaptığı değişiklikler ve eklediği tablolar. */
const PaintingEditSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  title: String,
  artist: String,
  year: Number,
  rarity: String,
  value: Number,
  x: Number,
  y: Number,
  hidden: Boolean,
  image: { type: Buffer, select: false },
  imageVersion: Number,
});

const User = mongoose.model("User", UserSchema);
const Room = mongoose.model("Room", RoomSchema);
const Subscription = mongoose.model("Subscription", SubscriptionSchema);
const Word = mongoose.model("Word", WordSchema);
const WordStat = mongoose.model("WordStat", WordStatSchema);
const AiLog = mongoose.model("AiLog", AiLogSchema);
const AiChatThread = mongoose.model("AiChatThread", AiChatThreadSchema);
const ProgressEvent = mongoose.model("ProgressEvent", ProgressEventSchema);
const Classroom = mongoose.model("Classroom", ClassroomSchema);
const ClassMembership = mongoose.model("ClassMembership", ClassMembershipSchema);
const Assignment = mongoose.model("Assignment", AssignmentSchema);
const AssignmentProgress = mongoose.model("AssignmentProgress", AssignmentProgressSchema);
const Announcement = mongoose.model("Announcement", AnnouncementSchema);
const CustomDeck = mongoose.model("CustomDeck", CustomDeckSchema);
const ActivityLog = mongoose.model("ActivityLog", ActivityLogSchema);
const SystemError = mongoose.model("SystemError", SystemErrorSchema);
const PaintingEdit = mongoose.model("PaintingEdit", PaintingEditSchema);

// BADGE CONSTANTS — src/constants/badges.js (UTF-8 onarımlı)
const { BADGES } = require("../constants/badges");

const CHAT_MAX_STORED_MESSAGES = 100;
const CHAT_CONTEXT_MESSAGES = 40;
const CHAT_SUMMARY_MIN_NEW = 12;
const CHAT_USER_MESSAGE_MAX = 50000;
const CHAT_ASSISTANT_STORE_MAX = 16000;
const CHAT_ATTACHMENTS_MAX = 5;
const CHAT_ATTACHMENT_TEXT_MAX = 32000;
const CHAT_MERGED_BODY_MAX = 140000;

module.exports = {
  User,
  Room,
  Subscription,
  Word,
  WordStat,
  AiLog,
  AiChatThread,
  ProgressEvent,
  Classroom,
  ClassMembership,
  Assignment,
  AssignmentProgress,
  Announcement,
  CustomDeck,
  ActivityLog,
  SystemError,
  PaintingEdit,
  BADGES,
  CHAT_MAX_STORED_MESSAGES,
  CHAT_CONTEXT_MESSAGES,
  CHAT_SUMMARY_MIN_NEW,
  CHAT_USER_MESSAGE_MAX,
  CHAT_ASSISTANT_STORE_MAX,
  CHAT_ATTACHMENTS_MAX,
  CHAT_ATTACHMENT_TEXT_MAX,
  CHAT_MERGED_BODY_MAX,
};
