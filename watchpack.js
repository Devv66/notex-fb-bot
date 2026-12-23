// NOTEX BOT watch pack v4.5.0
// Anti delete, edit detect, voice gali Hindi jawab, screenshot roast,
// DP change alert, nickname change alert, group photo change alert.
// Koi eval nahi, koi shell nahi, sirf free bina key endpoints.
"use strict";

const msgCache = new Map(); // messageID -> {threadId,senderId,name,body,kind,at}
const CACHE_MAX = 3000;
const AUDIO_MODEL = "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free";
const VISION_MODELS = [
  "particle-ai/particle-1:free",
  "nvidia/nemotron-3.5-super-vl:free",
  "openrouter/free",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
];
const roastLines = [
  "this screenshot looks like the brain stayed in the screenshot and the person vanished",
  "the group is laughing at this screenshot move and the hero still thinks he won",
  "this screenshot looks so old it feels like it came from the gallery to save pride",
  "big talks in this chat and confidence smaller than the screenshot",
  "the attitude in the screenshot runs first in real life",
  "looking at this screenshot it feels like he was sleeping while typing",
];

function firstName(name) {
  const clean = String(name || "").replace(/^@/, "").trim();
  if (!clean || /^bhai$/i.test(clean)) return "Member";
  return clean.split(/\s+/)[0];
}
// Asal Facebook tag ke liye poora naam lazmi hai, sirf pehla naam tag nahi banta.
function fullName(name) {
  const clean = String(name || "").replace(/^@/, "").replace(/\s+/g, " ").trim();
  if (!clean || /^bhai$/i.test(clean)) return "Member";
  return clean;
}
function attachmentKind(event) {
  const atts = event.attachments || [];
  if (!atts.length) return "message";
  const a = atts[0] || {};
  const type = String(a.type || "").toLowerCase();
  const url = String(a.url || a.largePreviewUrl || a.previewUrl || "");
  if (type === "audio" || /\.(mp3|m4a|wav|ogg|aac)(\?|$)/i.test(url)) return "voice note";
  if (type === "photo" || type === "image" || /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(url)) return "photo";
  if (type === "video" || /\.(mp4|mov|webm)(\?|$)/i.test(url)) return "video";
  if (type === "sticker") return "sticker";
  if (type === "file") return "file";
  return type || "attachment";
}
function audioUrl(event) {
  for (const a of event.attachments || []) {
    const url = a && (a.url || a.largePreviewUrl || a.previewUrl);
    if (url && (a.type === "audio" || /\.(mp3|m4a|wav|ogg|aac)(\?|$)/i.test(url))) return url;
  }
  return null;
}
function cacheMessage(event) {
  if (!event || !event.messageID) return null;
  const row = {
    threadId: String(event.threadID || ""),
    senderId: String(event.senderID || ""),
    name: fullName(event.senderName),
    body: String(event.body || "").slice(0, 1000),
    kind: attachmentKind(event),
    at: Date.now(),
  };
  msgCache.set(String(event.messageID), row);
  while (msgCache.size > CACHE_MAX) msgCache.delete(msgCache.keys().next().value);
  return row;
}

function registerWatch(deps) {
  const { cmd, prefix, thread, save, getUserNames, sendLines, sendSentences,
    sendPelLines, pelTextLang, detectGender, langpel, fetchJson,
    sendBufferAttachment, replyImageUrl, db, isTriggerText, ownerId,
    loadCardLib, makeSingleCard } = deps;
  const pick = (l) => l[Math.floor(Math.random() * l.length)];

  function tdata(threadId) {
    const t = thread(threadId);
    if (t.antidelete === undefined) t.antidelete = true;
    if (t.voiceGali === undefined) t.voiceGali = true;
    if (t.groupAlert === undefined) t.groupAlert = true;
    if (t.dpWatch === undefined) t.dpWatch = false;
    if (!t.dpSnapshot || typeof t.dpSnapshot !== "object") t.dpSnapshot = {};
    return t;
  }
  async function nameOf(api, id, fallback) {
    if (fallback && fallback !== "Member" && String(fallback).includes(" ")) return fullName(fallback);
    if (!id) return "Member";
    const names = await getUserNames(api, [String(id)]);
    return fullName(names[String(id)]);
  }
  function mention(api, threadId, id, name, text) {
    const tag = "@" + fullName(name);
    return sendSentences(api, threadId,
      id ? [{ id: String(id), tag, fromIndex: 0 }] : null, tag + " " + text);
  }

  // ---------- anti delete / edit ----------
  const caughtLines = ["Caught you", "I saw it", "Nice try", "Too late", "Everyone saw it"];
  async function deletedCard(api, senderId, name) {
    const info = await new Promise((r) => {
      try { api.getUserInfo([String(senderId)], (e, i) => r(e ? null : i)); } catch { r(null); }
    });
    const u = (info && info[String(senderId)]) || {};
    const dp = u.thumbSrc || u.profileUrl || u.photoUrl || null;
    return makeSingleCard({ title: "DELETED", name, dp, id: senderId, style: "profile",
      lines: ["Status: " + pick(caughtLines), "Seen: By NOTEX"], accent: 0xff2e63ff });
  }
  async function handleUnsend(api, event, botId) {
    const threadId = event.threadID;
    const senderId = String(event.senderID || "");
    if (!threadId || senderId === String(botId)) return false;
    if (ownerId && senderId === String(ownerId)) {
      msgCache.delete(String(event.messageID || ""));
      return true; // owner ka deleted message kabhi expose nahi hoga
    }
    if (thread(threadId).botOn === false) return false;
    const cached = msgCache.get(String(event.messageID || ""));
    if (cached) msgCache.delete(String(event.messageID));
    const t = tdata(threadId);
    const name = await nameOf(api, senderId, cached && cached.name);
    const shown = cached && cached.body ? cached.body.slice(0, 160)
      : cached ? cached.kind : "message";
    t.lastDeleted = { name, senderId, body: cached ? cached.body : "", kind: cached ? cached.kind : "message", at: Date.now() };
    save();
    if (!t.antidelete) return true;
    const line = "@" + name + " deleted message: " + shown;
    try {
      const png = await deletedCard(api, senderId, name);
      await sendBufferAttachment({ api, threadId }, png, ".png", line,
        [{ id: String(senderId), tag: "@" + name, fromIndex: 0 }]);
    } catch {
      await mention(api, threadId, senderId, name, "deleted message: " + shown);
    }
    return true;
  }
  async function handleEdit(api, event, botId) {
    const threadId = event.threadID;
    const senderId = String(event.senderID || "");
    if (!threadId || senderId === String(botId)) return false;
    if (ownerId && senderId === String(ownerId)) return true; // owner ka edit expose nahi
    if (thread(threadId).botOn === false) return false;
    const cached = msgCache.get(String(event.messageID || ""));
    const oldBody = cached ? String(cached.body || "").slice(0, 120) : "";
    const newBody = String(event.body || event.newBody || event.editedBody || "").slice(0, 120);
    const name = await nameOf(api, senderId, cached && cached.name);
    if (cached && newBody) { cached.body = newBody; cached.at = Date.now(); }
    if (!tdata(threadId).antidelete) return true;
    await mention(api, threadId, senderId, name,
      "edited message" + (oldBody ? ": " + oldBody : "") + (newBody ? " to " + newBody : ""));
    return true;
  }

  // ---------- group photo / nickname / name alerts ----------
  async function handleLogAlert(api, event, botId) {
    const type = String(event.logMessageType || "");
    const known = ["log:thread-image", "log:user-nickname", "log:thread-name",
      "log:thread-icon", "log:thread-color", "log:generic-admin-text"];
    if (!known.includes(type)) return false;
    const threadId = event.threadID;
    if (!threadId || thread(threadId).botOn === false) return true;
    if (!tdata(threadId).groupAlert) return true;
    const data = event.logMessageData || {};
    const actorId = String(event.author || data.actorFbId || data.actorId || data.adminId || "");
    const targetId = String(data.participant_id || data.participantId || data.targetId || data.userId || "");
    const actor = actorId && actorId !== String(botId) ? await nameOf(api, actorId) : "";
    const by = actor ? " by " + actor : "";
    if (type === "log:thread-image") {
      await sendLines(api, threadId, "GROUP PHOTO ALERT group photo changed" + by);
    } else if (type === "log:user-nickname") {
      const target = targetId ? await nameOf(api, targetId) : "Member";
      const nick = String(data.nickname || data.newNickname || "").slice(0, 60);
      await mention(api, threadId, targetId || actorId, target,
        "nickname changed" + (nick ? " to " + nick : "") + by);
    } else if (type === "log:thread-name") {
      const title = String(data.name || data.title || data.newName || "").slice(0, 80);
      await sendLines(api, threadId, "GROUP NAME ALERT group name changed" + (title ? " to " + title : "") + by);
    } else if (type === "log:thread-icon") {
      await sendLines(api, threadId, "GROUP EMOJI ALERT group emoji changed" + by);
    } else if (type === "log:thread-color") {
      await sendLines(api, threadId, "GROUP COLOR ALERT group color changed" + by);
    } else {
      return false;
    }
    return true;
  }

  // ---------- DP watch polling ----------
  let dpTimer = null, dpRunning = false;
  async function checkDpOnce(api) {
    if (dpRunning) return;
    dpRunning = true;
    try {
      for (const [threadId, t] of Object.entries(db.threads || {})) {
        if (!t || !t.dpWatch || t.botOn === false) continue;
        const info = await new Promise((r) => {
          try { api.getThreadInfo(threadId, (e, i) => r(e ? null : i)); } catch { r(null); }
        });
        const ids = ((info && info.participantIDs) || []).slice(0, 100).map(String);
        if (!ids.length) continue;
        const users = await new Promise((r) => {
          try { api.getUserInfo(ids, (e, i) => r(e ? null : i)); } catch { r(null); }
        });
        if (!users) continue;
        const snap = tdata(threadId).dpSnapshot;
        let changed = false;
        for (const id of ids) {
          const u = users[id] || {};
          const pic = String(u.thumbSrc || u.profileUrl || u.photoUrl || u.profilePicUrl || "");
          if (!pic) continue;
          if (snap[id] && snap[id] !== pic) {
            changed = true;
            const name = fullName(u.name);
            await mention(api, threadId, id, name,
              "changed DP, new profile photo is up");
          }
          if (snap[id] !== pic) { snap[id] = pic; changed = true; }
        }
        if (changed) save();
      }
    } catch (e) { console.error("DP watch mein masla:", e.message || e); }
    dpRunning = false;
  }
  function startDpWatch(api) {
    if (dpTimer) return;
    dpTimer = setInterval(() => checkDpOnce(api), 15 * 60 * 1000);
    if (dpTimer.unref) dpTimer.unref();
    setTimeout(() => checkDpOnce(api), 60 * 1000);
  }

  // ---------- voice gali Hindi jawab ----------
  async function transcribe(url) {
    const r = await fetch(url, { signal: AbortSignal.timeout(45000), headers: { "User-Agent": "NOTEX-BOT/4.0" } });
    if (!r.ok) throw new Error("audio nahi mila");
    const buf = Buffer.from(await r.arrayBuffer());
    if (!buf.length || buf.length > 10 * 1024 * 1024) throw new Error("audio size theek nahi");
    const ct = r.headers.get("content-type") || "";
    const format = /wav/.test(ct) || /\.wav/i.test(url) ? "wav"
      : /ogg/.test(ct) || /\.ogg/i.test(url) ? "ogg" : "mp3";
    const data = await fetchJson("https://api.kilo.ai/api/gateway/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "NOTEX-BOT/4.0 (Messenger bot)" },
      body: JSON.stringify({ model: AUDIO_MODEL, messages: [{ role: "user", content: [
        { type: "text", text: "is awaaz mein jo kaha gaya hai sirf wohi Roman Urdu mein likh do koi extra baat nahi" },
        { type: "input_audio", input_audio: { data: buf.toString("base64"), format } },
      ] }] }),
    });
    const reply = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!reply) throw new Error("khaali transcript");
    return String(reply).trim();
  }
  async function hindiVoicePel(api, threadId, senderId, name, gender) {
    const text = (name + " oye " + pelTextLang(gender, "roman")).slice(0, 175);
    try {
      const r = await fetch("https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=hi&q=" +
        encodeURIComponent(text),
        { signal: AbortSignal.timeout(20000), headers: { "User-Agent": "Mozilla/5.0" } });
      if (!r.ok) throw new Error("tts");
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length < 1000) throw new Error("chhoti file");
      await sendBufferAttachment({ api, threadId }, buf, ".mp3",
        "@" + name + " voice reply is here",
        [{ id: String(senderId), tag: "@" + name, fromIndex: 0 }]);
      return true;
    } catch {
      await sendPelLines(api, threadId,
        [{ id: String(senderId), tag: "@" + name, fromIndex: 0 }],
        "@" + name + " " + pelTextLang(gender, "roman"));
      return false;
    }
  }
  async function handleVoice(api, event, botId, opts) {
    const url = audioUrl(event);
    if (!url) return false;
    const threadId = event.threadID;
    const senderId = String(event.senderID || "");
    if (senderId === String(botId) || senderId === String(ownerId || "")) return true;
    if (thread(threadId).botOn === false) return true;
    if (!tdata(threadId).voiceGali) return true;
    const name = await nameOf(api, senderId, event.senderName);
    let transcript = "";
    try { transcript = await transcribe(url); } catch { transcript = ""; }
    const abusive = transcript && (langpel.isAbuseText(transcript) ||
      (isTriggerText && isTriggerText(transcript)));
    const ownerMentioned = (event.mentions &&
      Object.keys(event.mentions).map(String).includes(String(ownerId || ""))) ||
      /\b(salman|notex)\b/i.test(transcript || "");
    if (abusive && ownerMentioned) {
      try { api.sendMessage("he's the Owner", threadId, () => {}); } catch {}
      return true;
    }
    if (abusive || (opts && opts.fight)) {
      await hindiVoicePel(api, threadId, senderId, name, detectGender(name, transcript));
    }
    return true;
  }

  // ---------- screenshot roast ----------
  async function screenshotRoast(ctx) {
    const url = replyImageUrl(ctx);
    if (!url) return ctx.send("Reply to a screenshot and write " + prefix() + "screenshotroast");
    const name = await nameOf(ctx.api, ctx.senderId, ctx.event && ctx.event.senderName);
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { "User-Agent": "NOTEX-BOT/4.0" } });
      if (!r.ok) throw new Error("image nahi mili");
      const buf = Buffer.from(await r.arrayBuffer());
      if (!buf.length || buf.length > 8 * 1024 * 1024) throw new Error("image size theek nahi");
      const type = (r.headers.get("content-type") || "image/jpeg").split(";")[0];
      const uri = "data:" + (type.startsWith("image/") ? type : "image/jpeg") + ";base64," + buf.toString("base64");
      let lastErr = null;
      for (const model of VISION_MODELS) {
        try {
          const data = await fetchJson("https://api.kilo.ai/api/gateway/v1/chat/completions", {
            method: "POST",
            headers: { "Content-Type": "application/json", "User-Agent": "NOTEX-BOT/4.0 (Messenger bot)" },
            body: JSON.stringify({ model, messages: [{ role: "user", content: [
              { type: "text", text: "Look at this screenshot and roast it in one short funny English paragraph. Talk about what is shown. Name is " + name + ". Do not write the word bhai. No punctuation." },
              { type: "image_url", image_url: { url: uri } },
            ] }] }),
          });
          const reply = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
          if (reply) {
            return mention(ctx.api, ctx.threadId, ctx.senderId, name,
              String(reply).replace(/\bbhai\b/gi, "").replace(/\s+/g, " ").trim().slice(0, 900));
          }
        } catch (e) { lastErr = e; }
      }
      throw lastErr || new Error("vision band");
    } catch {
      return mention(ctx.api, ctx.threadId, ctx.senderId, name, pick(roastLines));
    }
  }

  // ---------- commands ----------
  function toggle(name, key, label) {
    cmd(name, "group", label + " on/off", (ctx) => {
      const t = tdata(ctx.threadId);
      const sub = (ctx.args[0] || "").toLowerCase();
      if (sub !== "on" && sub !== "off") {
        return ctx.send(label + " is " + (t[key] ? "ON" : "OFF") + ". Write " + prefix() + name + " on or off");
      }
      t[key] = sub === "on"; save();
      ctx.send(label + " is now " + (t[key] ? "ON" : "OFF"));
    }, { admin: true });
  }
  toggle("antidelete", "antidelete", "Anti delete");
  toggle("voicegali", "voiceGali", "Voice gali reply");
  toggle("groupalert", "groupAlert", "Group alert");
  toggle("dpwatch", "dpWatch", "DP watch");
  cmd("deleted", "group", "last deleted message", (ctx) => {
    const last = tdata(ctx.threadId).lastDeleted;
    if (last && ownerId && String(last.senderId || "") === String(ownerId) &&
        String(ctx.senderId) !== String(ownerId)) {
      try { ctx.api.sendMessage("he's the Owner", ctx.threadId, () => {}); } catch {}
      return;
    }
    if (!last) return ctx.send("No deleted message caught yet");
    ctx.send("Last deleted by " + last.name + ": " +
      (last.body ? last.body.slice(0, 300) : last.kind));
  });
  cmd("caught", "group", "last deleted card again", async (ctx) => {
    const last = tdata(ctx.threadId).lastDeleted;
    if (last && ownerId && String(last.senderId || "") === String(ownerId) &&
        String(ctx.senderId) !== String(ownerId)) {
      try { ctx.api.sendMessage("he's the Owner", ctx.threadId, () => {}); } catch {}
      return;
    }
    if (!last) return ctx.send("No deleted message caught yet");
    const line = last.name + " deleted message: " + (last.body ? last.body.slice(0, 160) : last.kind);
    try {
      const png = await makeSingleCard({ title: "DELETED", name: last.name, dp: null, style: "profile",
        lines: ["Status: " + pick(caughtLines), "Seen: By NOTEX"], accent: 0xff2e63ff });
      await sendBufferAttachment(ctx, png, ".png", line);
    } catch { ctx.send(line); }
  });
  cmd("power", "info", "bot power status", (ctx) => {
    const t = tdata(ctx.threadId);
    ctx.send(["NOTEX BOT POWER", "English replies ON", "AI chat English ON",
      "Anti delete " + (t.antidelete ? "ON" : "OFF"),
      "Voice gali reply " + (t.voiceGali ? "ON" : "OFF"),
      "Group alert " + (t.groupAlert ? "ON" : "OFF"),
      "DP watch " + (t.dpWatch ? "ON" : "OFF"),
      "Galian desi, bakchodi desi, shayari desi"].join("\n"));
  });
  // ---------- photo meme ----------
  const memeLines = ["this face made the group laugh","came to be a hero became a meme",
    "DP attitude is missing in real life","this photo is a full roast","even the camera felt shy",
    "style zero confidence full","this scene will not repeat","new group meme is ready"];
  async function photoMeme(ctx) {
    const url = replyImageUrl(ctx);
    if (!url) return ctx.send("Photo par reply karke " + prefix() + "photomeme likho");
    try {
      const { J, fonts } = await loadCardLib();
      const img = await J.Jimp.read(url);
      const scale = Math.min(1, 900 / img.bitmap.width);
      if (scale < 1) img.resize({ w: Math.round(img.bitmap.width * scale), h: Math.round(img.bitmap.height * scale) });
      const W = img.bitmap.width, barH = Math.max(80, Math.round(W * 0.18));
      const out = new J.Jimp({ width: W, height: img.bitmap.height + barH, color: 0x000000ff });
      out.composite(img, 0, 0);
      const caption = (ctx.argText || pick(memeLines)).slice(0, 90);
      const font = W >= 600 ? fonts.w32 : fonts.w16;
      out.print({ font, x: 10, y: img.bitmap.height + 14,
        text: { text: caption, alignmentX: J.HorizontalAlign.CENTER }, maxWidth: W - 20 });
      const png = await out.getBuffer("image/png");
      await sendBufferAttachment(ctx, png, ".png", "Photo meme tayyar hai");
    } catch { ctx.send("Photo meme nahi ban saka doosri photo try karo"); }
  }
  cmd("photomeme", "media", "photo par reply karke meme banao", photoMeme);
  cmd("memephoto", "media", "photomeme ka doosra naam", photoMeme);

  // ---------- naam poster ----------
  const posterTitles = ["GROUP DON","MEME KING","BAKCHODI KING","CHAT LION",
    "ROAST SURVIVOR","GROUP PRIDE","ALWAYS ONLINE","ROAST TARGET"];
  async function naamPoster(ctx) {
    const id = String(ctx.mentionId || ctx.senderId);
    const info = await new Promise((r) => {
      try { ctx.api.getUserInfo([id], (e, i) => r(e ? null : i)); } catch { r(null); }
    });
    const u = (info && info[id]) || {};
    const name = u.name || ctx.mentionName || "Member";
    const dp = u.thumbSrc || u.profileUrl || u.photoUrl || null;
    try {
      const png = await makeSingleCard({ title: "NAME POSTER", name, dp,
        lines: [pick(posterTitles), "NOTEX BOT"], accent: 0xff2e63ff });
      await sendBufferAttachment(ctx, png, ".png", "@" + fullName(name) + " your name poster is ready", [{ id, tag: "@" + fullName(name), fromIndex: 0 }]);
    } catch { ctx.send("Poster nahi ban saka dobara try karo"); }
  }
  cmd("poster", "media", "@banda ka naam poster banao", naamPoster);
  cmd("naamposter", "media", "naam poster banao", naamPoster);

  // ---------- voice roast ----------
  const voiceRoasts = [
    "oye teri shakl dekh ke camera bhi ulta ho jata hai aur teri baatein sun ke group so jata hai",
    "oye tu hero banne aata hai aur meme ban ke jata hai teri akad sirf DP tak hai",
    "oye teri harkatein dekh ke lagta hai dimagh chhutti par gaya hai aur wapis aane ka mood nahi hai",
    "oye tu group mein aata hai to ronak nahi tamasha shuru ho jata hai sab hansne lagte hain",
    "oye teri baaton mein dum nahi sirf shor hai chup kar ja warna roast aur sakht hoga",
  ];
  cmd("voiceroast", "fun", "@banda ko Hindi voice mein roast sunao", async (ctx) => {
    if (!ctx.mentionId) return ctx.send("Banda mention karo jaise " + prefix() + "voiceroast @banda");
    const name = firstName(ctx.mentionName);
    const tagName = fullName(ctx.mentionName);
    const text = (name + " " + pick(voiceRoasts)).slice(0, 175);
    try {
      const r = await fetch("https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=hi&q=" +
        encodeURIComponent(text),
        { signal: AbortSignal.timeout(20000), headers: { "User-Agent": "Mozilla/5.0" } });
      if (!r.ok) throw new Error("tts");
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length < 1000) throw new Error("chhoti file");
      await sendBufferAttachment(ctx, buf, ".mp3", "@" + tagName + " listen to your voice roast", [{ id: String(ctx.mentionId), tag: "@" + tagName, fromIndex: 0 }]);
    } catch { ctx.send("Voice roast nahi ban saka dobara try karo"); }
  });

  // ---------- group war mode ----------
  function warData(threadId) {
    const t = tdata(threadId);
    if (!t.groupWar || typeof t.groupWar !== "object") t.groupWar = null;
    return t;
  }
  async function warStart(ctx) {
    const info = await new Promise((r) => {
      try { ctx.api.getThreadInfo(ctx.threadId, (e, i) => r(e ? null : i)); } catch { r(null); }
    });
    const ids = ((info && info.participantIDs) || []).map(String)
      .filter((id) => id !== String(ctx.botId || ""));
    if (ids.length < 2) return ctx.send("Group war ke liye kam se kam 2 banday chahiye hain");
    const shuffled = ids.slice().sort(() => Math.random() - 0.5);
    const teams = {};
    shuffled.forEach((id, i) => { teams[id] = i % 2 === 0 ? "A" : "B"; });
    warData(ctx.threadId).groupWar = { teams, scores: { A: 0, B: 0 }, startedAt: Date.now(), lastAnnounce: 0 };
    save();
    const names = await getUserNames(ctx.api, shuffled.slice(0, 20));
    const listA = shuffled.filter((id) => teams[id] === "A").slice(0, 10).map((id) => firstName(names[id])).join(" ");
    const listB = shuffled.filter((id) => teams[id] === "B").slice(0, 10).map((id) => firstName(names[id])).join(" ");
    ctx.send("GROUP WAR shuru ho gaya hai\nTeam A " + listA + "\nTeam B " + listB +
      "\nHar message 1 point gali 5 point photo voice 3 point\nScore dekhne ke liye " + prefix() + "groupwar score");
  }
  function warScoreText(w) {
    return "GROUP WAR SCORE\nTeam A " + w.scores.A + " point\nTeam B " + w.scores.B + " point\n" +
      (w.scores.A === w.scores.B ? "Barabar chal raha hai" : "Team " + (w.scores.A > w.scores.B ? "A" : "B") + " aage hai");
  }
  async function groupWar(ctx) {
    const sub = (ctx.args[0] || "start").toLowerCase();
    const t = warData(ctx.threadId);
    if (sub === "score") {
      if (!t.groupWar) return ctx.send("Group war chal nahi raha hai " + prefix() + "groupwar likho shuru ho jayega");
      return ctx.send(warScoreText(t.groupWar));
    }
    if (sub === "stop" || sub === "band" || sub === "khatam") {
      if (!t.groupWar) return ctx.send("Group war chal nahi raha hai");
      const w = t.groupWar; t.groupWar = null; save();
      const winner = w.scores.A === w.scores.B ? "koi nahi barabar raha" : "Team " + (w.scores.A > w.scores.B ? "A" : "B");
      return ctx.send(warScoreText(w) + "\nGROUP WAR khatam jeetne wali " + winner + " hai mubarak ho");
    }
    return warStart(ctx);
  }
  cmd("groupwar", "fun", "group war mode start score stop", groupWar);
  cmd("war", "fun", "group war ka short naam", groupWar);
  async function noteWarMessage(api, event, body, isTrigger) {
    const t = warData(event.threadID);
    const w = t.groupWar;
    if (!w) return false;
    const team = w.teams[String(event.senderID)];
    if (!team) return false;
    const pts = isTrigger ? 5 : (event.attachments && event.attachments.length ? 3 : 1);
    w.scores[team] += pts;
    const total = w.scores.A + w.scores.B;
    if (total - (w.lastAnnounce || 0) >= 50) {
      w.lastAnnounce = total; save();
      await sendLines(api, event.threadID, warScoreText(w));
    } else save();
    return true;
  }

  cmd("screenshotroast", "fun", "screenshot par reply karke roast karo", screenshotRoast);
  cmd("ssroast", "fun", "screenshot roast ka short naam", screenshotRoast);

  return { cacheMessage, handleUnsend, handleEdit, handleLogAlert, handleVoice,
    startDpWatch, checkDpOnce, msgCache, firstName, fullName, attachmentKind, audioUrl, tdata, noteWarMessage };
}

module.exports = { registerWatch, cacheMessage, msgCache, firstName, fullName, attachmentKind, audioUrl };
