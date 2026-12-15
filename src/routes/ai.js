const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const {
  User,
  AiLog,
  AiChatThread,
  CHAT_MAX_STORED_MESSAGES,
  CHAT_USER_MESSAGE_MAX,
  CHAT_ASSISTANT_STORE_MAX,
  CHAT_MERGED_BODY_MAX,
} = require('../models');
const { aiLimiter } = require('../middleware/rateLimiters');
const { getAuthTokenFromHeader } = require('../lib/authToken');
const { guardAiPromptLogging } = require('../lib/aiLogging');
const { todayKey, applyDailyAiUsage, isFreeAiAllowed } = require('../lib/aiUsage');
const { hasUnlimitedAiMode, isPremiumUser } = require('../lib/premium');
const {
  aiProvider,
  aiProviderName,
  aiProviderPremium,
  aiProviderPremiumName,
  getAiModel,
} = require('../modules/ai/aiRuntime');
const { formatAiError } = require('../modules/ai/createAiProvider');
const {
  buildWritingPrompt,
  clipChatText,
  splitAiMessageResponse,
  normalizeAiStreamResult,
  buildChatSystemPrompt,
  maybeUpdateChatMemorySummary,
  normalizeChatAttachments,
  buildUserMessageWithAttachments,
  maybeAutoTitleChatThread,
  chatApiMessageSlice,
} = require('../lib/aiChatHelpers');
const { JWT_SECRET } = require('../config');

const router = express.Router();

router.post('/ai/write', aiLimiter, async (req, res) => {
  try {
    const token = req.headers.authorization;
    if (!token) return res.status(401).json({ error: "Token gerekli" });
    const decoded = jwt.verify(getAuthTokenFromHeader(req), JWT_SECRET);
    const user = await User.findById(decoded.id);
    if (!user) return res.status(404).json({ error: "Kullanıcı bulunamadı" });

    const premium = hasUnlimitedAiMode(user);
    const FREE_LIMIT = 3;
    if (!premium && !isFreeAiAllowed(user, FREE_LIMIT)) {
      return res.status(402).json({ error: "free_limit_reached", limitPerDay: FREE_LIMIT });
    }

    const { type, tone, length, language, audience, context, inputText } = req.body || {};
    const input = String(inputText || "").trim();
    if (!input || input.length < 3) return res.status(400).json({ error: "inputText gerekli" });

    const { system, messages } = buildWritingPrompt({ type, tone, length, language, audience, context, inputText: input });
    const model = getAiModel(aiProviderName);

    const startedAt = Date.now();
    const rawResp = await aiProvider.createMessage({
      model,
      max_tokens: 900,
      temperature: 0.85,
      system,
      messages
    });
    const { body: resp, wbLog } = splitAiMessageResponse(rawResp);
    const logProvider = wbLog?.provider || aiProviderName;
    const logModel = wbLog?.model || model;

    const text = (resp?.content || [])
      .map((c) => (c && c.type === "text" ? c.text : ""))
      .join("\n")
      .trim();

    applyDailyAiUsage(user, 1);
    await user.save();

    // DB logging (masked)
    const elapsedMs = Date.now() - startedAt;
    try {
      await AiLog.create({
        userId: user._id,
        mode: "write",
        provider: logProvider,
        model: logModel,
        requestMeta: { type, tone, length, language, audience, context, premium },
        promptMasked: guardAiPromptLogging(JSON.stringify({ system, messages })),
        outputMasked: guardAiPromptLogging(text),
        usage: resp?.usage || null,
        elapsedMs
      });
    } catch (_) {
      // ignore log failures
    }

    res.json({
      ok: true,
      text,
      usage: resp?.usage || null,
      isPremium: premium,
      dayKey: user.aiUsage?.dayKey || todayKey(),
      usedToday: user.aiUsage?.count || 0,
      limitPerDay: premium ? null : FREE_LIMIT
    });
  } catch (e) {
    const f = formatAiError(e, aiProviderName);
    res.status(f.http).json({ error: f.message, code: f.code });
  }
});

router.post('/ai/rewrite', aiLimiter, async (req, res) => {
  try {
    const token = req.headers.authorization;
    if (!token) return res.status(401).json({ error: "Token gerekli" });
    const decoded = jwt.verify(getAuthTokenFromHeader(req), JWT_SECRET);
    const user = await User.findById(decoded.id);
    if (!user) return res.status(404).json({ error: "Kullanıcı bulunamadı" });

    const premium = hasUnlimitedAiMode(user);
    const FREE_LIMIT = 3;
    if (!premium && !isFreeAiAllowed(user, FREE_LIMIT)) {
      return res.status(402).json({ error: "free_limit_reached", limitPerDay: FREE_LIMIT });
    }

    const { mode, tone, language, inputText } = req.body || {};
    const input = String(inputText || "").trim();
    if (!input || input.length < 3) return res.status(400).json({ error: "inputText gerekli" });
    const m = String(mode || "humanize").toLowerCase();
    const tn = String(tone || "casual").toLowerCase();
    const lang = String(language || "tr").toLowerCase();

    const directive =
      m === "clarity"
        ? "Metni daha net ve anlaşılır hale getir; anlamı koru."
        : m === "shorten"
        ? "Metni kısalt; en önemli noktaları koru."
        : m === "expand"
        ? "Metni uzat; örnekler ve detaylarla zenginleştir."
        : m === "tone"
        ? `Metnin tonunu şu tona çevir: ${tn}.`
        : "Metni daha insani/doğal yaz; robotik ifadeleri azalt, tekrarları kır.";

    const model = getAiModel(aiProviderName);
    const startedAt = Date.now();
    const rewriteSystem =
      "Sen bir yeniden yazım/editing asistanısın. Çıktı doğal, insan gibi, akıcı olmalı.\n" +
      "- Klişe kalıplardan kaçın, cümle yapısını çeşitlendir.\n" +
      "- Gereksiz tekrar yapma.\n" +
      "- Dil: " +
      lang;
    const rawResp = await aiProvider.createMessage({
      model,
      max_tokens: 900,
      temperature: 0.9,
      system: rewriteSystem,
      messages: [{ role: "user", content: `${directive}\n\nMetin:\n${input}` }]
    });
    const { body: resp, wbLog } = splitAiMessageResponse(rawResp);
    const logProvider = wbLog?.provider || aiProviderName;
    const logModel = wbLog?.model || model;

    const text = (resp?.content || [])
      .map((c) => (c && c.type === "text" ? c.text : ""))
      .join("\n")
      .trim();

    applyDailyAiUsage(user, 1);
    await user.save();

    const elapsedMs = Date.now() - startedAt;
    try {
      await AiLog.create({
        userId: user._id,
        mode: "rewrite",
        provider: logProvider,
        model: logModel,
        requestMeta: { mode: m, tone: tn, language: lang, premium },
        promptMasked: guardAiPromptLogging(`${directive}\n\n${input}`),
        outputMasked: guardAiPromptLogging(text),
        usage: resp?.usage || null,
        elapsedMs
      });
    } catch (_) {}

    res.json({
      ok: true,
      text,
      usage: resp?.usage || null,
      isPremium: premium,
      dayKey: user.aiUsage?.dayKey || todayKey(),
      usedToday: user.aiUsage?.count || 0,
      limitPerDay: premium ? null : FREE_LIMIT
    });
  } catch (e) {
    const f = formatAiError(e, aiProviderName);
    res.status(f.http).json({ error: f.message, code: f.code });
  }
});

function sseWrite(res, event, data) {
  try {
    if (event) res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  } catch (_) {
    /* ignore */
  }
}

function setSseHeaders(res) {
  res.status(200);
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  if (typeof res.flushHeaders === "function") res.flushHeaders();
}

router.post('/ai/write/stream', aiLimiter, async (req, res) => {
  let aborted = false;
  req.on("close", () => {
    aborted = true;
  });
  try {
    const token = req.headers.authorization;
    if (!token) return res.status(401).json({ error: "Token gerekli" });
    const decoded = jwt.verify(getAuthTokenFromHeader(req), JWT_SECRET);
    const user = await User.findById(decoded.id);
    if (!user) return res.status(404).json({ error: "Kullanıcı bulunamadı" });

    const premium = hasUnlimitedAiMode(user);
    const FREE_LIMIT = 3;
    if (!premium && !isFreeAiAllowed(user, FREE_LIMIT)) {
      return res.status(402).json({ error: "free_limit_reached", limitPerDay: FREE_LIMIT });
    }

    const { type, tone, length, language, audience, context, inputText } = req.body || {};
    const input = String(inputText || "").trim();
    if (!input || input.length < 3) return res.status(400).json({ error: "inputText gerekli" });

    const { system, messages } = buildWritingPrompt({ type, tone, length, language, audience, context, inputText: input });
    const model = getAiModel(aiProviderName);

    setSseHeaders(res);
    sseWrite(res, "meta", { ok: true, mode: "write", isPremium: premium });

    const startedAt = Date.now();
    const streamRaw = await aiProvider.createMessageStream({
      model,
      max_tokens: 900,
      temperature: 0.85,
      system,
      messages
    });
    const { iterable: stream, metaRef: writeStreamMeta } = normalizeAiStreamResult(streamRaw);
    const logProvider = writeStreamMeta?.provider || aiProviderName;
    const logModel = writeStreamMeta?.model || model;

    let out = "";
    let usage = null;

    for await (const event of stream) {
      if (aborted) break;
      if (event?.type === "content_block_delta" && event.delta?.type === "text_delta") {
        const chunk = String(event.delta.text || "");
        if (chunk) {
          out += chunk;
          sseWrite(res, "text", { text: chunk });
        }
      }
      if (event?.type === "message_delta" && event.usage) {
        usage = event.usage;
      }
      if (event?.type === "message_stop" && event.message?.usage) {
        usage = event.message.usage;
      }
    }

    if (!aborted) {
      applyDailyAiUsage(user, 1);
      await user.save();
      const elapsedMs = Date.now() - startedAt;
      try {
        await AiLog.create({
          userId: user._id,
          mode: "write_stream",
          provider: logProvider,
          model: logModel,
          requestMeta: { type, tone, length, language, audience, context, premium },
          promptMasked: guardAiPromptLogging(JSON.stringify({ system, messages })),
          outputMasked: guardAiPromptLogging(out),
          usage,
          elapsedMs
        });
      } catch (_) {}
      sseWrite(res, "done", {
        text: out,
        usage,
        dayKey: user.aiUsage?.dayKey || todayKey(),
        usedToday: user.aiUsage?.count || 0,
        limitPerDay: premium ? null : FREE_LIMIT
      });
      res.end();
    } else {
      res.end();
    }
  } catch (e) {
    const f = formatAiError(e, aiProviderName);
    try {
      if (!res.headersSent) return res.status(f.http).json({ error: f.message, code: f.code });
      sseWrite(res, "error", { error: f.message, code: f.code });
      res.end();
    } catch (_) {
      /* ignore */
    }
  }
});

router.post('/ai/rewrite/stream', aiLimiter, async (req, res) => {
  let aborted = false;
  req.on("close", () => {
    aborted = true;
  });
  try {
    const token = req.headers.authorization;
    if (!token) return res.status(401).json({ error: "Token gerekli" });
    const decoded = jwt.verify(getAuthTokenFromHeader(req), JWT_SECRET);
    const user = await User.findById(decoded.id);
    if (!user) return res.status(404).json({ error: "Kullanıcı bulunamadı" });

    const premium = hasUnlimitedAiMode(user);
    const FREE_LIMIT = 3;
    if (!premium && !isFreeAiAllowed(user, FREE_LIMIT)) {
      return res.status(402).json({ error: "free_limit_reached", limitPerDay: FREE_LIMIT });
    }

    const { mode, tone, language, inputText } = req.body || {};
    const input = String(inputText || "").trim();
    if (!input || input.length < 3) return res.status(400).json({ error: "inputText gerekli" });

    const m = String(mode || "humanize").toLowerCase();
    const tn = String(tone || "casual").toLowerCase();
    const lang = String(language || "tr").toLowerCase();

    const directive =
      m === "clarity"
        ? "Metni daha net ve anlaşılır hale getir; anlamı koru."
        : m === "shorten"
        ? "Metni kısalt; en önemli noktaları koru."
        : m === "expand"
        ? "Metni uzat; örnekler ve detaylarla zenginleştir."
        : m === "tone"
        ? `Metnin tonunu şu tona çevir: ${tn}.`
        : "Metni daha insani/doğal yaz; robotik ifadeleri azalt, tekrarları kır.";

    const model = getAiModel(aiProviderName);

    setSseHeaders(res);
    sseWrite(res, "meta", { ok: true, mode: "rewrite", isPremium: premium });

    const rewriteSystem =
      "Sen bir yeniden yazım/editing asistanısın. Çıktı doğal, insan gibi, akıcı olmalı.\n" +
      "- Klişe kalıplardan kaçın, cümle yapısını çeşitlendir.\n" +
      "- Gereksiz tekrar yapma.\n" +
      "- Dil: " +
      lang;

    const startedAt = Date.now();
    const streamRaw = await aiProvider.createMessageStream({
      model,
      max_tokens: 900,
      temperature: 0.9,
      system: rewriteSystem,
      messages: [{ role: "user", content: `${directive}\n\nMetin:\n${input}` }]
    });
    const { iterable: stream, metaRef: rewriteStreamMeta } = normalizeAiStreamResult(streamRaw);
    const logProvider = rewriteStreamMeta?.provider || aiProviderName;
    const logModel = rewriteStreamMeta?.model || model;

    let out = "";
    let usage = null;

    for await (const event of stream) {
      if (aborted) break;
      if (event?.type === "content_block_delta" && event.delta?.type === "text_delta") {
        const chunk = String(event.delta.text || "");
        if (chunk) {
          out += chunk;
          sseWrite(res, "text", { text: chunk });
        }
      }
      if (event?.type === "message_delta" && event.usage) {
        usage = event.usage;
      }
      if (event?.type === "message_stop" && event.message?.usage) {
        usage = event.message.usage;
      }
    }

    if (!aborted) {
      applyDailyAiUsage(user, 1);
      await user.save();
      const elapsedMs = Date.now() - startedAt;
      try {
        await AiLog.create({
          userId: user._id,
          mode: "rewrite_stream",
          provider: logProvider,
          model: logModel,
          requestMeta: { mode: m, tone: tn, language: lang, premium },
          promptMasked: guardAiPromptLogging(`${directive}\n\n${input}`),
          outputMasked: guardAiPromptLogging(out),
          usage,
          elapsedMs
        });
      } catch (_) {}
      sseWrite(res, "done", {
        text: out,
        usage,
        dayKey: user.aiUsage?.dayKey || todayKey(),
        usedToday: user.aiUsage?.count || 0,
        limitPerDay: premium ? null : FREE_LIMIT
      });
      res.end();
    } else {
      res.end();
    }
  } catch (e) {
    const f = formatAiError(e, aiProviderName);
    try {
      if (!res.headersSent) return res.status(f.http).json({ error: f.message, code: f.code });
      sseWrite(res, "error", { error: f.message, code: f.code });
      res.end();
    } catch (_) {}
  }
});

// --- AI Sohbet (Premium veya AI+; çoklu thread + dosya ekleri + bellek özeti) ---
async function loadAiChatUser(req, res) {
  const token = req.headers.authorization;
  if (!token) {
    res.status(401).json({ error: "Token gerekli" });
    return null;
  }
  try {
    const decoded = jwt.verify(getAuthTokenFromHeader(req), JWT_SECRET);
    const user = await User.findById(decoded.id);
    if (!user) {
      res.status(404).json({ error: "Kullanıcı bulunamadı" });
      return null;
    }
    if (!hasUnlimitedAiMode(user)) {
      res.status(403).json({
        error: "ai_chat_premium_required",
        message: "AI Sohbet yalnızca Premium veya AI+ üyelikle kullanılabilir.",
      });
      return null;
    }
    return user;
  } catch (e) {
    res.status(401).json({ error: "Auth error" });
    return null;
  }
}

router.get("/ai/chat/threads", aiLimiter, async (req, res) => {
  try {
    const user = await loadAiChatUser(req, res);
    if (!user) return;
    const rows = await AiChatThread.find({ userId: user._id })
      .sort({ updatedAt: -1 })
      .limit(80)
      .select("title updatedAt messages")
      .lean();
    const threads = rows.map((row) => {
      const msgs = row.messages || [];
      const last = msgs.length ? msgs[msgs.length - 1] : null;
      const preview = last
        ? clipChatText(String(last.content || "").replace(/\n/g, " "), 72)
        : "";
      return {
        id: String(row._id),
        title: row.title || "Yeni sohbet",
        updatedAt: row.updatedAt,
        messageCount: msgs.length,
        preview,
      };
    });
    res.json({ ok: true, threads });
  } catch (e) {
    res.status(500).json({ error: "threads_list_failed" });
  }
});

router.post("/ai/chat/threads", aiLimiter, async (req, res) => {
  try {
    const user = await loadAiChatUser(req, res);
    if (!user) return;
    const titleIn = String(req.body?.title || "").trim().slice(0, 120);
    const thread = await AiChatThread.create({
      userId: user._id,
      title: titleIn || "Yeni sohbet",
      messages: [],
    });
    res.json({
      ok: true,
      thread: {
        id: String(thread._id),
        title: thread.title,
        updatedAt: thread.updatedAt,
        messageCount: 0,
        preview: "",
      },
    });
  } catch (e) {
    res.status(500).json({ error: "thread_create_failed" });
  }
});

router.patch("/ai/chat/threads/:threadId", aiLimiter, async (req, res) => {
  try {
    const user = await loadAiChatUser(req, res);
    if (!user) return;
    const tid = req.params.threadId;
    if (!mongoose.isValidObjectId(tid)) return res.status(400).json({ error: "invalid_thread" });
    const title = String(req.body?.title || "").trim().slice(0, 120);
    if (!title) return res.status(400).json({ error: "title gerekli" });
    const thread = await AiChatThread.findOneAndUpdate(
      { _id: tid, userId: user._id },
      { $set: { title } },
      { new: true }
    ).lean();
    if (!thread) return res.status(404).json({ error: "thread_not_found" });
    res.json({ ok: true, id: thread._id, title: thread.title });
  } catch (e) {
    res.status(500).json({ error: "thread_patch_failed" });
  }
});

router.delete("/ai/chat/threads/:threadId", aiLimiter, async (req, res) => {
  try {
    const user = await loadAiChatUser(req, res);
    if (!user) return;
    const tid = req.params.threadId;
    if (!mongoose.isValidObjectId(tid)) return res.status(400).json({ error: "invalid_thread" });
    const r = await AiChatThread.deleteOne({ _id: tid, userId: user._id });
    if (!r.deletedCount) return res.status(404).json({ error: "thread_not_found" });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: "thread_delete_failed" });
  }
});

router.get("/ai/chat", aiLimiter, async (req, res) => {
  try {
    const user = await loadAiChatUser(req, res);
    if (!user) return;
    const qid = req.query.threadId ? String(req.query.threadId) : "";
    let thread = null;
    if (qid && mongoose.isValidObjectId(qid)) {
      thread = await AiChatThread.findOne({ _id: qid, userId: user._id }).lean();
    }
    if (!thread) {
      thread = await AiChatThread.findOne({ userId: user._id }).sort({ updatedAt: -1 }).lean();
    }
    if (!thread) {
      return res.json({ ok: true, messages: [], threadId: null, title: null });
    }
    const messages = (thread.messages || []).map((m) => ({
      id: m._id,
      role: m.role,
      content: m.content,
      files: Array.isArray(m.files) ? m.files : [],
      createdAt: m.createdAt,
    }));
    res.json({
      ok: true,
      messages,
      threadId: String(thread._id),
      title: thread.title || "Yeni sohbet",
    });
  } catch (e) {
    res.status(401).json({ error: "Auth error" });
  }
});

router.delete("/ai/chat", aiLimiter, async (req, res) => {
  try {
    const user = await loadAiChatUser(req, res);
    if (!user) return;
    const tid = req.query.threadId ? String(req.query.threadId) : "";
    if (!tid || !mongoose.isValidObjectId(tid)) {
      return res.status(400).json({ error: "threadId gerekli" });
    }
    const r = await AiChatThread.deleteOne({ _id: tid, userId: user._id });
    if (!r.deletedCount) return res.status(404).json({ error: "thread_not_found" });
    res.json({ ok: true });
  } catch (e) {
    res.status(401).json({ error: "Auth error" });
  }
});

router.post("/ai/chat/stream", aiLimiter, async (req, res) => {
  let aborted = false;
  req.on("close", () => {
    aborted = true;
  });
  try {
    const user = await loadAiChatUser(req, res);
    if (!user) return;

    const rawMsg = String(req.body?.message || "").trim();
    const attachments = normalizeChatAttachments(req.body?.attachments);
    if (!rawMsg && attachments.length === 0) {
      return res.status(400).json({ error: "message veya ek gerekli" });
    }
    if (rawMsg.length > CHAT_USER_MESSAGE_MAX) {
      return res.status(400).json({ error: "message_too_long", max: CHAT_USER_MESSAGE_MAX });
    }

    const merged = buildUserMessageWithAttachments(rawMsg, attachments);
    if (merged.length > CHAT_MERGED_BODY_MAX) {
      return res.status(400).json({ error: "message_with_attachments_too_long" });
    }

    const bodyTid = req.body?.threadId ? String(req.body.threadId) : "";
    let thread = null;
    if (bodyTid && mongoose.isValidObjectId(bodyTid)) {
      thread = await AiChatThread.findOne({ _id: bodyTid, userId: user._id });
      if (!thread) {
        return res.status(404).json({ error: "thread_not_found" });
      }
    } else {
      thread = await AiChatThread.create({ userId: user._id, title: "Yeni sohbet", messages: [] });
    }

    const fileMeta = attachments.map((a) => ({
      name: a.name,
      mimeType: a.mimeType,
      size: a.size,
    }));

    thread.messages.push({
      role: "user",
      content: merged,
      files: fileMeta,
      createdAt: new Date(),
    });
    if (thread.messages.length > CHAT_MAX_STORED_MESSAGES) {
      thread.messages = thread.messages.slice(-CHAT_MAX_STORED_MESSAGES);
    }
    maybeAutoTitleChatThread(thread);
    await thread.save();

    const apiMessages = chatApiMessageSlice(thread);
    const display =
      (user.nickname && String(user.nickname).trim()) ||
      (user.username && String(user.username).trim()) ||
      "öğrenci";
    const system = buildChatSystemPrompt(thread.memorySummary, display, user);
    // Premium abonelik kullanıcıları Gemini Pro'yu kullanır; diğerleri standart havuzu
    const isPremiumSub = isPremiumUser(user);
    const activeProvider = isPremiumSub ? aiProviderPremium : aiProvider;
    const activeProviderName = isPremiumSub ? aiProviderPremiumName : aiProviderName;
    const model = getAiModel(isPremiumSub ? "gemini_pro" : activeProviderName);

    setSseHeaders(res);
    sseWrite(res, "meta", {
      ok: true,
      mode: "chat",
      threadId: String(thread._id),
    });

    const startedAt = Date.now();
    const streamRaw = await activeProvider.createMessageStream({
      model,
      max_tokens: 4096,
      temperature: 0.82,
      system,
      messages: apiMessages,
    });
    const { iterable: stream, metaRef: chatStreamMeta } = normalizeAiStreamResult(streamRaw);
    const logProvider = chatStreamMeta?.provider || activeProviderName;
    const logModel = chatStreamMeta?.model || model;

    let out = "";
    let usage = null;

    for await (const event of stream) {
      if (aborted) break;
      if (event?.type === "content_block_delta" && event.delta?.type === "text_delta") {
        const chunk = String(event.delta.text || "");
        if (chunk) {
          out += chunk;
          sseWrite(res, "text", { text: chunk });
        }
      }
      if (event?.type === "message_delta" && event.usage) {
        usage = event.usage;
      }
      if (event?.type === "message_stop" && event.message?.usage) {
        usage = event.message.usage;
      }
    }

    if (!aborted) {
      const storedAssistant = clipChatText(out, CHAT_ASSISTANT_STORE_MAX);
      const t2 = await AiChatThread.findById(thread._id);
      if (t2) {
        t2.messages.push({ role: "assistant", content: storedAssistant, createdAt: new Date() });
        if (t2.messages.length > CHAT_MAX_STORED_MESSAGES) {
          t2.messages = t2.messages.slice(-CHAT_MAX_STORED_MESSAGES);
        }
        maybeAutoTitleChatThread(t2);
        await t2.save();
        setImmediate(() => {
          maybeUpdateChatMemorySummary(t2._id).catch(() => {});
        });
      }

      applyDailyAiUsage(user, 1);
      await user.save();

      const elapsedMs = Date.now() - startedAt;
      try {
        await AiLog.create({
          userId: user._id,
          mode: "chat_stream",
          provider: logProvider,
          model: logModel,
          requestMeta: { premium: true, threadId: String(thread._id), attachmentCount: attachments.length },
          promptMasked: guardAiPromptLogging(
            JSON.stringify({
              systemPreview: system.slice(0, 400),
              userMsgLen: merged.length,
              attachmentCount: attachments.length,
            })
          ),
          outputMasked: guardAiPromptLogging(storedAssistant),
          usage,
          elapsedMs,
        });
      } catch (_) {}

      sseWrite(res, "done", {
        text: out,
        usage,
        threadId: String(thread._id),
        dayKey: user.aiUsage?.dayKey || todayKey(),
        usedToday: user.aiUsage?.count || 0,
        limitPerDay: null,
      });
      res.end();
    } else {
      res.end();
    }
  } catch (e) {
    const f = formatAiError(e, aiProviderName);
    try {
      if (!res.headersSent) return res.status(f.http).json({ error: f.message, code: f.code });
      sseWrite(res, "error", { error: f.message, code: f.code });
      res.end();
    } catch (_) {}
  }
});

// --- AI Tools: Vision (görsel okuma) + Image generation (görsel üretme) ---
function getAiGatewayKeyForTools() {
  return String(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_AI_GATEWAY_API_KEY || "").trim();
}

function getAiGatewayBaseForTools() {
  const raw = String(process.env.AI_GATEWAY_BASE_URL || process.env.VERCEL_AI_GATEWAY_BASE_URL || "https://ai-gateway.vercel.sh/v1").trim();
  return raw.replace(/\/$/, "");
}

function getAiVisionModelForTools() {
  // AI Gateway model is usually "openai/gpt-4o-mini" which supports vision when message content is multimodal.
  return String(process.env.AI_VISION_MODEL || process.env.AI_GATEWAY_MODEL || process.env.VERCEL_AI_GATEWAY_MODEL || "openai/gpt-4o-mini").trim();
}

function getAiImageModelForTools() {
  // Vercel AI Gateway typically supports OpenAI Images API; default chosen to match OpenAI Images.
  return String(process.env.AI_IMAGE_MODEL || "gpt-image-1").trim();
}

function isProbablyDataUrlImage(s) {
  const v = String(s || "").trim();
  return /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(v);
}

router.post("/ai/vision/describe", aiLimiter, async (req, res) => {
  try {
    const user = await loadAiChatUser(req, res);
    if (!user) return;

    const key = getAiGatewayKeyForTools();
    if (!key) return res.status(503).json({ error: "ai_gateway_required", message: "Görsel okuma için AI Gateway (AI_GATEWAY_API_KEY) gerekli." });

    const imageDataUrl = String(req.body?.imageDataUrl || "").trim();
    if (!isProbablyDataUrlImage(imageDataUrl)) {
      return res.status(400).json({ error: "invalid_image", message: "Geçersiz görsel. PNG/JPG/WEBP/GIF data URL bekleniyor." });
    }

    const prompt = String(req.body?.prompt || "").trim();
    const userPrompt = prompt || "Bu görselde ne var? Metin varsa çıkar ve özetle. Sonra YDT odaklı kısa açıklama ve 3 soru üret.";

    const base = getAiGatewayBaseForTools();
    const model = getAiVisionModelForTools();

    const r = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: "Kısa, net ve hatasız Türkçe yaz. Gereksiz uzatma. Markdown kullanabilirsin." },
          {
            role: "user",
            content: [
              { type: "text", text: userPrompt },
              { type: "image_url", image_url: { url: imageDataUrl } },
            ],
          },
        ],
        temperature: 0.35,
        max_tokens: 1200,
      }),
    });

    const textBody = await r.text();
    let json = {};
    try {
      json = textBody ? JSON.parse(textBody) : {};
    } catch {
      json = { error: { message: textBody.slice(0, 200) } };
    }
    if (!r.ok) {
      const msg = String(json?.error?.message || json?.message || "vision_error");
      return res.status(r.status).json({ error: msg });
    }
    const outText = String(json?.choices?.[0]?.message?.content || "").trim();
    return res.json({ ok: true, text: outText });
  } catch (e) {
    const msg = String(e?.message || "vision_failed");
    res.status(500).json({ error: msg });
  }
});

router.post("/ai/image/generate", aiLimiter, async (req, res) => {
  try {
    const user = await loadAiChatUser(req, res);
    if (!user) return;

    const key = getAiGatewayKeyForTools();
    if (!key) return res.status(503).json({ error: "ai_gateway_required", message: "Görsel üretmek için AI Gateway (AI_GATEWAY_API_KEY) gerekli." });

    const prompt = String(req.body?.prompt || "").trim();
    if (!prompt) return res.status(400).json({ error: "prompt_required" });

    const size = String(req.body?.size || "1024x1024").trim();
    const okSize = ["512x512", "1024x1024", "1024x1536", "1536x1024"].includes(size) ? size : "1024x1024";

    const base = getAiGatewayBaseForTools();
    const model = getAiImageModelForTools();

    const r = await fetch(`${base}/images/generations`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        prompt,
        size: okSize,
        // Not sending response_format — some providers don't support it (default is URL)
      }),
    });

    const textBody = await r.text();
    let json = {};
    try {
      json = textBody ? JSON.parse(textBody) : {};
    } catch {
      json = { error: { message: textBody.slice(0, 200) } };
    }
    if (!r.ok) {
      const msg = String(json?.error?.message || json?.message || "image_gen_error");
      return res.status(r.status).json({ error: msg });
    }
    // Handle both b64_json and url response formats
    const b64 = String(json?.data?.[0]?.b64_json || "").trim();
    const imageUrl = String(json?.data?.[0]?.url || "").trim();
    if (b64) {
      return res.json({ ok: true, imageDataUrl: `data:image/png;base64,${b64}` });
    }
    if (imageUrl) {
      // Server-side proxy: fetch the URL and convert to base64 so client never hits CORS
      try {
        const imgResp = await fetch(imageUrl, { headers: { "Accept": "image/*" } });
        if (imgResp.ok) {
          const contentType = imgResp.headers.get("content-type") || "image/png";
          const arrayBuf = await imgResp.arrayBuffer();
          const b64Proxied = Buffer.from(arrayBuf).toString("base64");
          return res.json({ ok: true, imageDataUrl: `data:${contentType};base64,${b64Proxied}` });
        }
      } catch (_) { /* fall through to returning URL */ }
      return res.json({ ok: true, imageUrl });
    }
    return res.status(502).json({ error: "image_empty" });
  } catch (e) {
    const msg = String(e?.message || "image_gen_failed");
    res.status(500).json({ error: msg });
  }
});

module.exports = router;
