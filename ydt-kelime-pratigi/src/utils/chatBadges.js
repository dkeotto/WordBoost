import { BADGES } from "../constants/badges.js";

// Wordy rozetleri "rozet_streak_3" biçiminde yazar; eski cevaplarda yalnız "streak_3" geçer.
// "painter" ve "newbie" İngilizce kelime de olduğu için önek olmadan rozet sayılmaz.
const IDS = Object.keys(BADGES).sort((a, b) => b.length - a.length);
const BARE_IDS = IDS.filter((id) => id.includes("_"));
const PATTERN = `(?<![\\p{L}\\p{N}_])(?:rozet_(${IDS.join("|")})|(${BARE_IDS.join("|")}))(?![\\p{L}\\p{N}_])`;

/** Metni düz parçalara ve rozetlere ayırır: ["…", { badge: "streak_3" }, "…"] */
export function splitBadges(text) {
  const s = String(text || "");
  const out = [];
  let last = 0;
  for (const m of s.matchAll(new RegExp(PATTERN, "giu"))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    out.push({ badge: (m[1] || m[2]).toLowerCase() });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

/** Düz metinde (önizleme, PDF) rozet kodu yerine adını yazar. */
export function badgesToNames(text) {
  return splitBadges(text).map((p) => (typeof p === "string" ? p : BADGES[p.badge].name)).join("");
}

/** Cevap yazılırken sonda yarım kalan rozet kodunu gizler. */
export function hidePartialBadge(text) {
  return String(text || "").replace(/`?rozet_[a-z0-9_]*$/i, (tail) => (splitBadges(tail).some((p) => p.badge) ? tail : ""));
}

const toNode = (part) =>
  typeof part === "string"
    ? { type: "text", value: part }
    : {
        type: "wbBadge",
        data: { hName: "wb-badge", hProperties: { badge: part.badge } },
        children: [{ type: "text", value: BADGES[part.badge].name }],
      };

/** remark eklentisi: yazıdaki ve satır içi koddaki rozet kodlarını rozete çevirir; kod bloklarına dokunmaz. */
export function remarkBadges() {
  const walk = (node) => {
    if (!Array.isArray(node.children)) return;
    node.children = node.children.flatMap((child) => {
      if (child.type === "text" || child.type === "inlineCode") {
        const parts = splitBadges(child.value);
        return parts.some((p) => p.badge) ? parts.map(toNode) : [child];
      }
      walk(child);
      return [child];
    });
  };
  return walk;
}
