import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { splitBadges, badgesToNames, hidePartialBadge, remarkBadges } from "../ydt-kelime-pratigi/src/utils/chatBadges.js";
import { BADGES } from "../ydt-kelime-pratigi/src/constants/badges.js";

const require = createRequire(import.meta.url);

test("rozet kodları önekli ve öneksiz tanınır", () => {
  assert.deepEqual(splitBadges("bugün streak_3 rozetini al"), ["bugün ", { badge: "streak_3" }, " rozetini al"]);
  assert.deepEqual(splitBadges("rozet_streak_30'u"), [{ badge: "streak_30" }, "'u"]);
  assert.equal(badgesToNames("rozet_painter ve known_1000"), "Ressam ve Kelime Kralı");
});

test("İngilizce kelimeler ve benzer yazılar rozet sayılmaz", () => {
  for (const s of ["a painter and a newbie", "streak_35", "my_streak_3", "winning streak"]) assert.deepEqual(splitBadges(s), [s]);
});

test("satır içi kod ve kalın yazı rozete dönüşür, kod bloğu dönüşmez", () => {
  const tree = { type: "root", children: [
    { type: "paragraph", children: [{ type: "inlineCode", value: "streak_3" }, { type: "strong", children: [{ type: "text", value: "rozet_night_owl" }] }] },
    { type: "code", value: "streak_3" },
  ] };
  remarkBadges()(tree);
  const [p, code] = tree.children;
  assert.equal(p.children[0].data.hProperties.badge, "streak_3");
  assert.equal(p.children[1].children[0].data.hProperties.badge, "night_owl");
  assert.equal(code.value, "streak_3");
});

test("yazılırken yarım kalan kod görünmez", () => {
  assert.equal(hidePartialBadge("Bugün rozet_str"), "Bugün ");
  assert.equal(hidePartialBadge("Bugün rozet_streak_3"), "Bugün rozet_streak_3");
  assert.equal(hidePartialBadge("Bugün rozet"), "Bugün rozet");
});

test("yapay zekâya rozetler adlarıyla ve kazanılma durumuyla verilir", () => {
  const { buildChatSystemPrompt } = require("../src/lib/aiChatHelpers.js");
  const prompt = buildChatSystemPrompt("", "Ada", { badges: ["newbie"] });
  assert.match(prompt, /Kazandığı rozetler: rozet_newbie \(Yeni Başlayan\)\n/);
  assert.match(prompt, /Henüz kazanmadığı rozetler: rozet_streak_3 \(3 Günlük Seri\)/);
  assert.deepEqual(Object.values(require("../src/constants/badges.js").BADGES).map((b) => [b.id, b.name]), Object.values(BADGES).map((b) => [b.id, b.name]));
});
