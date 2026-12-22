import { BADGES } from "../constants/badges.js";

// Wordy rozetleri "rozet_streak_3" biçiminde yazar; eski cevaplarda yalnız "streak_3" geçer.
// "painter" ve "newbie" İngilizce kelime de olduğu için öneksiz hâlleri yalnız rozetten söz edilirken rozet sayılır.
const IDS = Object.keys(BADGES).sort((a, b) => b.length - a.length);
const CODE_IDS = IDS.filter((id) => id.includes("_"));
const WORD_IDS = IDS.filter((id) => !id.includes("_"));
const EDGE = "[\\p{L}\\p{N}_]";
const CODES = `rozet_(${IDS.join("|")})|(${CODE_IDS.join("|")})`;
// "a painter", "painter kelimesi" ve "painter (ressam)" kelime olarak kullanımdır.
const WORDS = `(${WORD_IDS.join("|")})(?!\\s*(?:\\(|=|kelime|sözcü))`;
const pattern = (withWords) =>
  new RegExp(`(?:${CODES}${withWords ? `|${WORDS}` : ""})(?!${EDGE})`, "giu");


/** Eşleşmenin öncesi uygun mu? (Eski Safari geriye bakan düzenli ifadeleri desteklemediği için ayrı bakılır.) */
function startsCleanly(s, m) {
  const before = s.slice(0, m.index);
  if (/[\p{L}\p{N}_]$/u.test(before)) return false;
  return !(m[3] && /(?:^|[^\p{L}])(?:a|an|the)\s+$/iu.test(before));
}

const findBadges = (s, withWords) => [...s.matchAll(pattern(withWords))].filter((m) => startsCleanly(s, m));

/** Metin rozetlerden söz ediyor mu? */
function mentionsBadge(text) {
  return /rozet/i.test(text) || findBadges(text, false).length > 0;
}

/** Metni düz parçalara ve rozetlere ayırır: ["…", { badge: "streak_3" }, "…"] */
export function splitBadges(text, withWords = mentionsBadge(String(text || ""))) {
  const s = String(text || "");
  const out = [];
  let last = 0;
  for (const m of findBadges(s, withWords)) {
    if (m.index > last) out.push(s.slice(last, m.index));
    out.push({ badge: (m[1] || m[2] || m[3]).toLowerCase() });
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

const BLOCKS = new Set(["paragraph", "heading", "tableRow"]);

/** remark eklentisi: yazıdaki ve satır içi koddaki rozet kodlarını rozete çevirir; kod bloklarına dokunmaz. */
export function remarkBadges() {
  const textOf = (node) => (node.children ? node.children.map(textOf).join(" ") : node.value || "");
  let inMessage = false;
  const walk = (node, inBlock) => {
    if (!Array.isArray(node.children)) return;
    if (BLOCKS.has(node.type)) inBlock = mentionsBadge(textOf(node));
    node.children = node.children.flatMap((child) => {
      if (child.type === "text" || child.type === "inlineCode") {
        // Cümlede rozet geçiyorsa ya da mesaj rozetleri anlatıp kodu tek başına yazıyorsa ("- newbie").
        const alone = inMessage && WORD_IDS.includes(child.value.trim().toLowerCase());
        const parts = splitBadges(child.value, inBlock || alone);
        return parts.some((p) => p.badge) ? parts.map(toNode) : [child];
      }
      walk(child, inBlock);
      return [child];
    });
  };
  return (tree) => {
    inMessage = mentionsBadge(textOf(tree));
    walk(tree, false);
  };
}
