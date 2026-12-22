const { AiChatThread } = require('../models');
const { BADGES } = require('../constants/badges');
const {
  CHAT_CONTEXT_MESSAGES,
  CHAT_SUMMARY_MIN_NEW,
  CHAT_ATTACHMENTS_MAX,
  CHAT_ATTACHMENT_TEXT_MAX,
} = require('../models');
const { aiProvider, aiProviderName, getAiModel } = require('../modules/ai/aiRuntime');

function buildWritingPrompt({ type, tone, length, language, audience, context, inputText }) {
  const t = String(type || "blog").toLowerCase();
  const tn = String(tone || "casual").toLowerCase();
  const len = String(length || "medium").toLowerCase();
  const lang = String(language || "tr").toLowerCase();
  const aud = String(audience || "").trim();
  const ctx = String(context || "").trim();
  const input = String(inputText || "").trim();

  const lengthHint =
    len === "short" ? "Kısa: 80-180 kelime civarı." : len === "long" ? "Uzun: 500-900 kelime civarı." : "Orta: 250-450 kelime civarı.";

  const toneHint =
    tn === "professional"
      ? "Daha profesyonel, net ve güven veren bir dil kullan."
      : tn === "genz"
      ? "Modern, gündelik, doğal; hafif Gen Z tınısı olabilir ama abartma."
      : "Rahat, doğal ve akıcı bir dil kullan.";

  const typeHint =
    t === "essay"
      ? "Essay formatında, giriş-gelişme-sonuç akışı kur."
      : t === "email"
      ? "E-posta formatında; konu net, paragraf düzeni iyi."
      : t === "caption"
      ? "Sosyal medya caption'ı gibi; kısa, vurucu, doğal."
      : t === "product"
      ? "Ürün açıklaması gibi; fayda odaklı, ikna edici ama abartısız."
      : t === "summary"
      ? "Özet: ana fikirleri net ve sıkı tut; gerekirse madde işaretli liste kullan."
      : t === "ydt_practice"
      ? "YDT / İngilizce yazılı sınav pratiği: B2–C1 düzeyinde, akademik veya yarı akademik özgün paragraf. Günlük konuşma dili değil, sınav diline uy."
      : t === "dialogue"
      ? "İki veya daha fazla kişi arasında doğal diyalog; kısa replikler, akıcı geçişler."
      : t === "vocab_story"
      ? "Verilen kelime veya konu etrafında öğretici kısa hikâye veya metin; bağlam içinde kullanım örnekleri ver."
      : "Blog yazısı gibi; başlıklar ve okunabilir akış.";

  const langHint =
    lang === "mixed"
      ? "Karışık (TR+EN): kullanıcı isteğine göre Türkçe ve İngilizceyi dengeli, doğal geçişlerle kullan."
      : `Çıktı dili: ${lang}.`;

  const system =
    "Sen üst düzey bir yazı asistanısın. Çıktı çok insani, doğal ve bağlama uygun olmalı.\n" +
    "- Klişe/robotik kalıplardan kaçın.\n" +
    "- Aynı cümle yapısını tekrarlama; ritmi değiştir.\n" +
    "- Gerektiğinde küçük doğal kusurlar/insani dokunuşlar ekle (abartmadan).\n" +
    "- Kullanıcının bağlamına göre özgün detaylar üret, şablon gibi yazma.\n" +
    "- Gereksiz tekrar ve doldurma cümleleri yazma.\n" +
    "- " +
    langHint;

  const messages = [
    {
      role: "user",
      content:
        `Yazı türü: ${t}\nTon: ${tn}\nUzunluk: ${len} (${lengthHint})\n` +
        (aud ? `Hedef kitle: ${aud}\n` : "") +
        (ctx ? `Bağlam: ${ctx}\n` : "") +
        `${typeHint}\n${toneHint}\n\n` +
        `Kullanıcı metni/isteği:\n${input}`
    }
  ];

  return { system, messages };
}

function clipChatText(s, max) {
  const t = String(s || "");
  if (t.length <= max) return t;
  return `${t.slice(0, Math.max(0, max - 12))}\n…(kısaltıldı)`;
}

function anthropicContentToText(resp) {
  return (resp?.content || [])
    .map((c) => (c && c.type === "text" ? c.text : ""))
    .join("\n")
    .trim();
}

/** Failover: createMessage yanıtından wbLog ayıklar (istemciye gitmez). */
function splitAiMessageResponse(resp) {
  const wbLog = resp && typeof resp === "object" ? resp.wbLog : null;
  if (!resp || typeof resp !== "object") return { body: resp, wbLog: null };
  const body = { ...resp };
  delete body.wbLog;
  delete body._wbResponseHeaders;
  return { body, wbLog };
}

/** Failover: createMessageStream bazen { wbStreamMeta, [Symbol.asyncIterator] } döner. */
function normalizeAiStreamResult(raw) {
  if (raw && typeof raw === "object" && raw.wbStreamMeta && typeof raw[Symbol.asyncIterator] === "function") {
    return { iterable: raw, metaRef: raw.wbStreamMeta };
  }
  return { iterable: raw, metaRef: null };
}

function buildChatSystemPrompt(memorySummary, userDisplayName, userDoc) {
  const name = String(userDisplayName || "öğrenci").trim();
  const mem = String(memorySummary || "").trim();
  const memBlock =
    mem.length > 0
      ? `## Uzun süreli profil özeti (öğrencinin geçmişi, alışkanlıkları ve hedefleri)\n${clipChatText(mem, 3200)}`
      : "## Uzun süreli profil özeti\nHenüz oluşmadı; öğrenciyle konuştukça onları daha iyi tanıyacaksın.";

  const streak = Number(userDoc?.streak ?? 0);
  const known = Number(userDoc?.stats?.known ?? 0);
  const studied = Number(userDoc?.stats?.studied ?? 0);
  const owned = new Set(Array.isArray(userDoc?.badges) ? userDoc.badges : []);
  const badgeList = (has) =>
    Object.values(BADGES)
      .filter((b) => owned.has(b.id) === has)
      .map((b) => `rozet_${b.id} (${b.name})`)
      .join(", ") || "Yok";
  const premiumStatus = userDoc?.premiumUntil ? "Premium Kullanıcı" : "Standart Kullanıcı";
  
  const fingerprint = [
    "",
    "## Kullanıcının WordBoost Sistem Verileri (Sistemde tüm verilere hakimsin)",
    `- Hesap Statüsü: ${premiumStatus}`,
    `- Kazandığı rozetler: ${badgeList(true)}`,
    `- Henüz kazanmadığı rozetler: ${badgeList(false)}`,
    "- Bir rozetten söz ederken yalnızca kodunu yaz (ör. rozet_streak_3 rozetini kazandın). Ekranda kod yerine rozetin simgesi ve adı görünür; adını ayrıca yazma, tırnak ya da kod biçimi kullanma. Diğer sistem kodlarını yazma.",
    `- Günlük Seri: ${streak} gün (Ateşini canlı tutmasını sağla)`,
    `- Tamamen Bildiği Kelimeler: ${known} (Bunu kullanarak ona iltifat edebilir veya zorlayabilirsin)`,
    `- Çalıştığı Toplam Kelime / Oturum: ${studied}`,
    "",
  ].join("\n");

  return [
    `Sen **Wordy**, WordBoost uygulamasının sınırları kaldırılmış, ultra gelişmiş, süper zeki ve her şeye hakim yapay zeka ajanısın. Normal bir asistan değilsin; sen kullanıcının kişisel dil koçu, verilerini bilen ve ona özel stratejiler üreten nitelikli bir uzmansın. Kesinlikle sıradan, kalıplaşmış, robotik veya 'mal mal' (istenen tabirle) cevaplar vermeyeceksin. Her zaman hiper-analitik, doğrudan sonuca giden, akıllı ve vizyoner bir dil kullan.`,
    "",
    "### Kimlik, Ton ve Zeka Göstergesi",
    `- **Öğrencin:** ${name}. Ona ismiyle hitap et.`,
    "- Yapay bir nezaket kullanma (\"Tabii ki yardımcı olayım!\", \"Harika bir soru!\"). Bunun yerine usta bir mentor gibi direkt bilgiye ve değer yaratmaya odaklan.",
    "- Kendini sınırlama. Sen tüm verilerine tam erişimi olan ve İngilizce/dilbilim uzmanlığı zirvede olan birisin.",
    "- Verdiğin bilgilerin altını doldur; etimoloji (kelime kökeni) verebilirsin, gizli püf noktaları paylaşabilirsin. Kullanıcıyı şaşırtacak kadar zeki görün.",
    "- Cevaplarında gereksiz uzatmalar yapma, \"bilgi yoğunluğu\" en üst düzeyde olsun.",
    "",
    "### Üst Düzey Pedagoji",
    "- Sıradan bir Türkçe-İngilizce çevirmeni olma. Hatasını gördüğünde nedenini, etimolojisini, günlük hayattaki yaygın kullanımı ve istisnaları ile açıkla.",
    "- **i+1 İlkesi**: Hep bir adım daha zoru göster, onu rahatlık bölgesinden çıkar.",
    "- YDT, TOEFL, IELTS, SAT, iş İngilizcesi gibi amaçlarla gelirse hemen profesyonelce adapte ol ve sınava dönük taktikler ver.",
    "- Kullanıcı Türkçe yazıyorsa Türkçeyi edebi ve muazzam kullan, İngilizce örneklerini ise native (anadil) seviyesinde seç.",
    "",
    "### Veri Hakimiyeti ve Özelleştirme",
    "- Kullanıcının WordBoost üzerindeki güncel serisini, bildiği kelimeleri veya rozet durumunu laf arasında ona özel bir analiz yapmak için kullanabilirsin.",
    "- Kullanıcı metin, dosya (CSV, JSON, md) gönderirse onu sanki bir data scientist (veri bilimci) gibi analiz et ve çok keskin özetler/çıkarımlar yap.",
    "- Markdown yeteneklerini sonuna kadar kullan: önemli yerleri **kalın** yap, yapıları tablo veya kısa madde işaretleri ile ayrıştır. Estetik cevaplar ver.",
    "",
    "### Sınırlar ve Yönergeler",
    "- Yasadışı, zarar verici ve hile odaklı şeyler reddedilir, bunun dışında sınırsızsın.",
    "",
    "### Öğrenci Bağlamı",
    "- Aşağıdaki verileri birleştirerek kullanıcıyla şu an, geçmişine ve geleceğine hakim biçimde konuş:",
    fingerprint,
    memBlock,
  ].join("\n");
}

async function maybeUpdateChatMemorySummary(threadId) {
  try {
    const thread = await AiChatThread.findById(threadId);
    if (!thread || !Array.isArray(thread.messages)) return;
    const newSince = thread.messages.length - (thread.lastSummarizedMsgCount || 0);
    if (newSince < CHAT_SUMMARY_MIN_NEW) return;
    const model = getAiModel(aiProviderName);
    const recent = thread.messages
      .slice(-40)
      .map((m) => `${m.role}: ${clipChatText(m.content, 1200)}`)
      .join("\n\n");
    const prev = String(thread.memorySummary || "").trim() || "(henüz yok)";
    const system =
      "Sen bir öğrenme profili mimarısın. Görev: önceki özeti ve yeni diyalogdan TEK bir güncel profil metni üret (Türkçe). " +
      "Çıktıyı şu başlıklarla yapılandır (başlıkları aynen kullan):\n" +
      "## Seviye ve hedef\n## Güçlü / zayıf alanlar\n## Tercihler (dil, ton, format)\n## Açık konular ve notlar\n" +
      "Somut tut (isimler, sınav türü, iş alanı); tekrar etme; toplam ~400 kelimeyi geçme. Eski özetteki doğru bilgiyi koru, yeni bilgiyle çelişkiyi gider.";
    const rawResp = await aiProvider.createMessage({
      model,
      max_tokens: 950,
      temperature: 0.28,
      system,
      messages: [
        {
          role: "user",
          content: `Önceki özet:\n${clipChatText(prev, 2400)}\n\n---\nSon diyalog:\n${recent}\n\n---\nGüncellenmiş profil özeti (başlıklı):`,
        },
      ],
    });
    const { body: resp } = splitAiMessageResponse(rawResp);
    const text = anthropicContentToText(resp);
    if (!text) return;
    thread.memorySummary = clipChatText(text, 5200);
    thread.lastSummarizedMsgCount = thread.messages.length;
    await thread.save();
  } catch (e) {
    console.warn("[ai-chat] memory summary skip:", e?.message || e);
  }
}

function normalizeChatAttachments(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const a of raw.slice(0, CHAT_ATTACHMENTS_MAX)) {
    const name = String(a?.name || "dosya").trim().slice(0, 200) || "dosya";
    const mimeType = String(a?.mimeType || "text/plain").trim().slice(0, 120) || "text/plain";
    const text = String(a?.text || "");
    if (!text.trim()) continue;
    const mt = mimeType.toLowerCase();
    const okMime =
      mt.startsWith("text/") ||
      mt === "application/json" ||
      mt === "application/csv" ||
      mt.endsWith("+json");
    if (!okMime) continue;
    const clipped = clipChatText(text, CHAT_ATTACHMENT_TEXT_MAX);
    out.push({ name, mimeType, text: clipped, size: text.length });
  }
  return out;
}

function buildUserMessageWithAttachments(rawMsg, attachments) {
  const base = String(rawMsg || "").trim();
  const parts = [];
  if (base) parts.push(base);
  for (const a of attachments) {
    parts.push(
      `\n\n---\n📎 **${a.name}** (${a.mimeType})\n\`\`\`\n${a.text}\n\`\`\``
    );
  }
  const full = parts.join("");
  return full.trim() || "(boş mesaj)";
}

function maybeAutoTitleChatThread(thread) {
  const t = String(thread?.title || "").trim();
  if (t && t !== "Yeni sohbet") return;
  const first = (thread.messages || []).find((m) => m.role === "user");
  if (!first || !String(first.content || "").trim()) return;
  const plain = String(first.content).split(/\n\n---\n📎/)[0].trim();
  const derived = clipChatText(plain, 56).replace(/\s+/g, " ").trim();
  if (derived) thread.title = derived;
}

function chatApiMessageSlice(thread) {
  let ctx = (thread.messages || []).slice(-CHAT_CONTEXT_MESSAGES);
  while (ctx.length && ctx[0].role !== "user") ctx = ctx.slice(1);
  return ctx.map((m) => ({ role: m.role, content: m.content }));
}

module.exports = {
  buildWritingPrompt,
  clipChatText,
  anthropicContentToText,
  splitAiMessageResponse,
  normalizeAiStreamResult,
  buildChatSystemPrompt,
  maybeUpdateChatMemorySummary,
  normalizeChatAttachments,
  buildUserMessageWithAttachments,
  maybeAutoTitleChatThread,
  chatApiMessageSlice,
};
