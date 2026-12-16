import { BADGES } from "../constants/badges.js";

const KNOWN_STEPS = [
  [100, "known_100"],
  [500, "known_500"],
  [1000, "known_1000"],
];
const STREAK_STEPS = [
  [3, "streak_3"],
  [7, "streak_7"],
  [30, "streak_30"],
];

const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : 0);

function nextStep(value, steps) {
  const step = steps.find(([target]) => value < target);
  if (!step) return null;
  const [target, badgeId] = step;
  return { target, remaining: target - value, pct: Math.round((value / target) * 100), badgeId };
}

function joinedLabel(createdAt) {
  if (!createdAt) return null;
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return null;
  const s = d.toLocaleDateString("tr-TR", { month: "long", year: "numeric", timeZone: "Europe/Istanbul" });
  return s.charAt(0).toLocaleUpperCase("tr-TR") + s.slice(1);
}

/**
 * Profil sayfasında gösterilen her şey, yalnızca kullanıcının gerçek verisinden.
 * @param {object|null} u /api/users/:username veya oturumdaki kullanıcı
 */
export function profileSummary(u) {
  const user = u || {};
  const studied = num(user.stats?.studied);
  const known = num(user.stats?.known);
  const unknown = num(user.stats?.unknown);
  const streak = num(user.streak);
  const successRate = studied > 0 ? Math.min(100, Math.round((known / studied) * 100)) : 0;

  const ids = Array.isArray(user.badges) ? [...new Set(user.badges.filter((b) => typeof b === "string"))] : [];
  const earned = ids.map((id) => BADGES[id] || { id, icon: "🏆", name: id, desc: "" });
  const locked = Object.values(BADGES).filter((b) => !ids.includes(b.id));

  return {
    studied,
    known,
    unknown,
    streak,
    successRate,
    joinedLabel: joinedLabel(user.createdAt),
    earned,
    locked,
    nextKnown: nextStep(known, KNOWN_STEPS),
    nextStreak: nextStep(streak, STREAK_STEPS),
  };
}

/** Avatar bir resim adresi mi (http/https/data:image), yoksa baş harfle mi gösterilmeli. */
export function avatarKind(avatar) {
  if (typeof avatar !== "string") return "initial";
  if (/^https?:\/\//i.test(avatar) || /^data:image\//i.test(avatar)) return "image";
  return "initial";
}
