// NOTEX BOT advanced system v3.0.0
// AI memory, image aur voice samajhna, poll, giveaway, tournament,
// confession, birthday, slowmode, anti raid aur group summary.
// Koi eval nahi, koi shell nahi, sirf free bina key endpoints.
"use strict";

const VISION_MODELS = [
  "particle-ai/particle-1:free",
  "nvidia/nemotron-3.5-super-vl:free",
  "openrouter/free",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
];
const AUDIO_MODEL = "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free";
const recent = new Map(); // threadId -> [{name, body, at}]
const slowLast = new Map(); // threadId:senderId -> ms
const joinTrack = new Map(); // threadId -> [timestamps]

function registerAdvanced(deps) {
  const { cmd, prefix, thread, user, save, getUserNames, fetchJson, replyImageUrl,
    isAdmin, OWNER_NAME, money, pick, rnd, sendAttachmentUrl } = deps;

  function tdata(ctx) {
    const t = thread(ctx.threadId);
    if (!t.poll || typeof t.poll !== "object") t.poll = null;
    if (!t.giveaway || typeof t.giveaway !== "object") t.giveaway = null;
    if (!t.tournament || typeof t.tournament !== "object") t.tournament = null;
    if (t.slowmode === undefined) t.slowmode = 0;
    if (t.antiraid === undefined) t.antiraid = false;
    if (t.welcomeCard === undefined) t.welcomeCard = true;
    if (!t.birthdayAnnounced || typeof t.birthdayAnnounced !== "object") t.birthdayAnnounced = {};
    return t;
  }
  async function aiChat(messages, model) {
    const data = await fetchJson("https://api.kilo.ai/api/gateway/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "NOTEX-BOT/3.0 (Messenger bot)" },
      body: JSON.stringify({ model: model || "kilo-auto/free", messages }),
    });
    const reply = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!reply) throw new Error("khaali jawab");
    return String(reply).trim();
  }
  const sysMsg = { role: "system", content: "Tum NOTEX BOT ho owner " + OWNER_NAME + " hai command prefix " + prefix() + " hai slash wala prefix kabhi mat batao misaal " + prefix() + "help " + prefix() + "song naam " + prefix() + "reels funny Roman Urdu mein dostana jawab do agar kisi ko baat samajh na aaye to asaan lafzon mein step by step samjhao short rakho punctuation kam rakho" };

  // ---------- AI chat memory ----------
  cmd("chat", "ai", "AI baat yaad ke saath", async (ctx) => {
    if (!ctx.argText) return ctx.send("Bhai baat likho jaise " + prefix() + "chat salaam bhai kese ho");
    const e = user(ctx.senderId);
    if (!Array.isArray(e.aiMemory)) e.aiMemory = [];
    try {
      const reply = await aiChat([sysMsg].concat(e.aiMemory.slice(-12),
        [{ role: "user", content: ctx.argText.slice(0, 1000) }]));
      e.aiMemory.push({ role: "user", content: ctx.argText.slice(0, 500) });
      e.aiMemory.push({ role: "assistant", content: reply.slice(0, 500) });
      e.aiMemory = e.aiMemory.slice(-20);
      save();
      await ctx.send(reply.slice(0, 1500));
    } catch { ctx.send(localChatFallback(ctx.argText)); }
  });

  function localChatFallback(text) {
    const low = String(text || "").toLowerCase();
    if (/help|command|samajh|matlab|kaise|kese/.test(low)) {
      return "Bhai asaan baat hai " + prefix() + "help likho saari commands aa jayengi phir jo command chahiye woh likho jaise " + prefix() + "song naam ya " + prefix() + "reels funny agar phir bhi samajh na aaye to mujhe mention karke pooch lo main samjha dunga";
    }
    if (/song|gaana|gana/.test(low)) return "Bhai gaana sunna hai to " + prefix() + "song ke baad gaane ka naam likho list aayegi phir number reply kar do pura gaana bhej dunga";
    if (/reel|video/.test(low)) return "Bhai video chahiye to " + prefix() + "reels ya " + prefix() + "video ke baad naam likho list aayegi phir number reply kar do direct video bhej dunga";
    if (/pel|fyt|raid/.test(low)) return "Bhai " + prefix() + "pel ke baad bande ko mention karo " + prefix() + "fyt fight mode on off karta hai aur " + prefix() + "raid mention wale bande par hota hai";
    return "Bhai main sun raha hoon baat asaan lafzon mein dobara likho ya " + prefix() + "help likho main step by step samjha dunga";
  }
  async function chatReply(senderId, senderName, text, threadId) {
    const e = user(senderId);
    if (!Array.isArray(e.aiMemory)) e.aiMemory = [];
    const rows = (recent.get(String(threadId)) || []).slice(-8)
      .map((r) => r.name + " " + r.body).join("\n");
    try {
      const reply = await aiChat([sysMsg].concat(e.aiMemory.slice(-8), [{
        role: "user",
        content: "Group ki aakhri baatein\n" + rows + "\n\n" + senderName + " keh raha hai " + String(text || "").slice(0, 800) +
          "\nAgar isay kuch samajh nahi aaya to asaan Roman Urdu mein samjhao warna dostana jawab do",
      }]));
      e.aiMemory.push({ role: "user", content: String(text || "").slice(0, 500) });
      e.aiMemory.push({ role: "assistant", content: reply.slice(0, 500) });
      e.aiMemory = e.aiMemory.slice(-20);
      save();
      return reply.slice(0, 1200);
    } catch { return localChatFallback(text); }
  }
  cmd("aimemory", "ai", "AI ko tumhari kitni baatein yaad hain", (ctx) => {
    const e = user(ctx.senderId);
    const n = Array.isArray(e.aiMemory) ? e.aiMemory.length : 0;
    ctx.send("Bhai AI ko tumhari " + n + " baatein yaad hain\nBhoolne ke liye " + prefix() + "aiforget likho");
  });
  cmd("aiforget", "ai", "AI yaad saaf karo", (ctx) => {
    user(ctx.senderId).aiMemory = []; save();
    ctx.send("Bhai AI ne tumhari saari baatein bhool di hain nayi shuruaat karo");
  });

  // ---------- image samajhna ----------
  async function visionReply(imageUrl, question) {
    const r = await fetch(imageUrl, { signal: AbortSignal.timeout(30000), headers: { "User-Agent": "NOTEX-BOT/3.0" } });
    if (!r.ok) throw new Error("image nahi mili");
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 8 * 1024 * 1024) throw new Error("image bohat bari hai");
    const type = (r.headers.get("content-type") || "image/jpeg").split(";")[0];
    const uri = "data:" + (type.startsWith("image/") ? type : "image/jpeg") + ";base64," + buf.toString("base64");
    let lastErr = null;
    for (const model of VISION_MODELS) {
      try {
        return await aiChat([{ role: "user", content: [
          { type: "text", text: (question || "is tasveer mein kya hai tafseel se batao") + " Roman Urdu mein short jawab do" },
          { type: "image_url", image_url: { url: uri } },
        ] }], model);
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error("vision nahi chala");
  }
  const dekhoHandler = async (ctx) => {
    const url = replyImageUrl(ctx);
    if (!url) return ctx.send("Bhai kisi image par reply karke " + prefix() + "dekho likho ya image ka link do");
    await ctx.send("Bhai tasveer dekh raha hoon ruk jao");
    try { await ctx.send((await visionReply(url, ctx.argText.replace(url, "").trim())).slice(0, 1500)); }
    catch { ctx.send("Bhai tasveer samajh nahi aayi AI vision abhi band hai thodi dair baad try karo"); }
  };
  cmd("dekho", "ai", "image par reply karo AI batayega kya hai", dekhoHandler);
  cmd("imageai", "ai", "image samajhna", dekhoHandler);

  // ---------- voice samajhna ----------
  function replyAudioUrl(ctx) {
    const atts = (ctx.event.messageReply && ctx.event.messageReply.attachments) || ctx.event.attachments || [];
    for (const a of atts) {
      const url = a && (a.url || a.largePreviewUrl || a.previewUrl);
      if (url && (a.type === "audio" || /\.(mp3|m4a|wav|ogg|aac)(\?|$)/i.test(url))) return url;
    }
    return null;
  }
  const sunnoHandler = async (ctx) => {
    const url = replyAudioUrl(ctx);
    if (!url) return ctx.send("Bhai kisi voice message par reply karke " + prefix() + "sunno likho");
    await ctx.send("Bhai awaaz sun raha hoon ruk jao");
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(45000), headers: { "User-Agent": "NOTEX-BOT/3.0" } });
      if (!r.ok) throw new Error("audio nahi mila");
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > 10 * 1024 * 1024) throw new Error("audio bohat bara hai");
      const ct = r.headers.get("content-type") || "";
      const format = /wav/.test(ct) || /\.wav/i.test(url) ? "wav" : /ogg/.test(ct) || /\.ogg/i.test(url) ? "ogg" : "mp3";
      const reply = await aiChat([{ role: "user", content: [
        { type: "text", text: "is awaaz mein jo kaha gaya hai woh Roman Urdu mein likh do phir ek line mein dostana jawab bhi do" },
        { type: "input_audio", input_audio: { data: buf.toString("base64"), format } },
      ] }], AUDIO_MODEL);
      await ctx.send(reply.slice(0, 1500));
    } catch { ctx.send("Bhai awaaz samajh nahi aayi dobara voice bhej kar try karo"); }
  };
  cmd("sunno", "ai", "voice par reply karo AI sun kar jawab dega", sunnoHandler);
  cmd("voiceai", "ai", "voice samajhna", sunnoHandler);

  // ---------- group summary ----------
  cmd("summary", "ai", "group ki aakhri baaton ka khulasa", async (ctx) => {
    const rows = (recent.get(String(ctx.threadId)) || []).slice(-50);
    if (rows.length < 3) return ctx.send("Bhai abhi group mein itni baatein nahi hui khulasa banane ke liye thodi dair baat karo");
    const counts = {};
    rows.forEach((x) => { counts[x.name] = (counts[x.name] || 0) + 1; });
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3)
      .map((x) => x[0] + " " + x[1] + " messages").join("\n");
    try {
      const reply = await aiChat([sysMsg, { role: "user", content:
        "in group messages ka short khulasa Roman Urdu mein do kis ne kya kaha main baatein batao\n" +
        rows.map((x) => x.name + " " + x.body).join("\n").slice(0, 4000) }]);
      await ctx.send("GROUP SUMMARY\n" + reply.slice(0, 1200) + "\nSab se zyada bolne walay\n" + top);
    } catch {
      await ctx.send("GROUP SUMMARY\nKul messages " + rows.length + "\nSab se zyada bolne walay\n" + top +
        "\nAakhri baat " + rows[rows.length - 1].name + " ne ki thi");
    }
  });

  // ---------- member profile ----------
  cmd("member", "info", "member ki poori profile", async (ctx) => {
    const id = String(ctx.mentionId || ctx.senderId);
    const e = user(id);
    const names = await getUserNames(ctx.api, [id]);
    const t = thread(ctx.threadId);
    const msgs = (t.msgCounts && t.msgCounts[id]) || 0;
    const role = (t.roles && t.roles[id]) || "member";
    ctx.send(["MEMBER PROFILE", "Naam " + names[id], "Role " + role,
      "Level " + e.level + " XP " + e.xp, "Balance " + money(e.balance) + " Bank " + money(e.bank),
      "Jeet " + e.wins + " Haar " + e.losses, "Is group mein messages " + msgs,
      "Birthday " + (e.birthday || "set nahi hai")].join("\n"));
  });

  // ---------- welcome card toggle ----------
  cmd("welcomecard", "group", "welcome anime GIF on off", (ctx) => {
    const t = tdata(ctx);
    const sub = (ctx.args[0] || "").toLowerCase();
    if (sub !== "on" && sub !== "off") return ctx.send("Welcome anime GIF " + (t.welcomeCard ? "ON" : "OFF") + " hai bhai\n" + prefix() + "welcomecard on ya off likho");
    t.welcomeCard = sub === "on"; save();
    ctx.send("Welcome anime GIF " + (t.welcomeCard ? "ON" : "OFF") + " ho gaya bhai");
  }, { admin: true });

  // ---------- anti raid aur slowmode ----------
  cmd("antiraid", "group", "anti raid on off", (ctx) => {
    const t = tdata(ctx);
    const sub = (ctx.args[0] || "").toLowerCase();
    if (sub !== "on" && sub !== "off") return ctx.send("Anti raid " + (t.antiraid ? "ON" : "OFF") + " hai bhai\n" + prefix() + "antiraid on ya off likho");
    t.antiraid = sub === "on"; save();
    ctx.send("Anti raid " + (t.antiraid ? "ON" : "OFF") + " ho gaya bhai ek minute mein 5 se zyada naye banday aaye to group lock ho jayega");
  }, { admin: true });
  cmd("slowmode", "group", "slowmode seconds ya off", (ctx) => {
    const t = tdata(ctx);
    const sub = (ctx.args[0] || "").toLowerCase();
    if (sub === "off") { t.slowmode = 0; save(); return ctx.send("Slowmode band ho gaya bhai"); }
    const sec = parseInt(sub, 10);
    if (!sec || sec < 1 || sec > 3600) return ctx.send("Bhai aise likho " + prefix() + "slowmode 10 ya " + prefix() + "slowmode off");
    t.slowmode = sec; save();
    ctx.send("Slowmode lag gaya bhai har banda " + sec + " second baad message karega");
  }, { admin: true });

  // ---------- poll ----------
  cmd("poll", "fun", "poll banao sawal | option | option", (ctx) => {
    const parts = ctx.argText.split("|").map((s) => s.trim()).filter(Boolean);
    if (parts.length < 3) return ctx.send("Bhai aise likho " + prefix() + "poll chai ya coffee | chai | coffee");
    const t = tdata(ctx);
    t.poll = { question: parts[0], options: parts.slice(1, 9), votes: {}, by: ctx.senderId, at: Date.now() };
    save();
    ctx.send("POLL\n" + t.poll.question + "\n" +
      t.poll.options.map((o, i) => (i + 1) + " " + o).join("\n") +
      "\nVote ke liye " + prefix() + "vote number likho");
  });
  cmd("vote", "fun", "poll mein vote do", (ctx) => {
    const t = tdata(ctx);
    if (!t.poll) return ctx.send("Bhai abhi koi poll nahi chal raha " + prefix() + "poll se banao");
    const n = parseInt(ctx.args[0], 10);
    if (!n || n < 1 || n > t.poll.options.length) return ctx.send("Bhai sahi number likho 1 se " + t.poll.options.length + " tak");
    t.poll.votes[ctx.senderId] = n - 1; save();
    ctx.send("Vote lag gaya bhai tum ne chuna " + t.poll.options[n - 1]);
  });
  function pollLines(t) {
    const counts = t.poll.options.map(() => 0);
    Object.values(t.poll.votes).forEach((v) => { if (counts[v] !== undefined) counts[v]++; });
    const total = Object.keys(t.poll.votes).length;
    return ["POLL RESULT", t.poll.question]
      .concat(t.poll.options.map((o, i) => (i + 1) + " " + o + " " + counts[i] + " vote " +
        (total ? Math.round(counts[i] * 100 / total) : 0) + "%"))
      .concat(["Kul vote " + total]).join("\n");
  }
  cmd("pollresult", "fun", "poll ka result dekho", (ctx) => {
    const t = tdata(ctx);
    if (!t.poll) return ctx.send("Bhai abhi koi poll nahi hai");
    ctx.send(pollLines(t));
  });
  cmd("pollend", "fun", "poll khatam karo", (ctx) => {
    const t = tdata(ctx);
    if (!t.poll) return ctx.send("Bhai abhi koi poll nahi hai");
    const lines = pollLines(t);
    t.poll = null; save();
    ctx.send(lines + "\nPoll khatam ho gaya bhai");
  }, { admin: true });

  // ---------- giveaway ----------
  cmd("giveaway", "fun", "giveaway minute inaam", (ctx) => {
    const t = tdata(ctx);
    if (t.giveaway) return ctx.send("Bhai ek giveaway pehle se chal raha hai " + prefix() + "join likh kar hissa lo");
    const mins = Math.min(1440, Math.max(1, parseInt(ctx.args[0], 10) || 0));
    const prize = Math.min(100000, Math.max(100, parseInt(ctx.args[1], 10) || 1000));
    if (!mins) return ctx.send("Bhai aise likho " + prefix() + "giveaway 5 1000 matlab 5 minute mein 1000 ka inaam");
    t.giveaway = { prize, joins: {}, ends: Date.now() + mins * 60000 };
    save();
    ctx.send("GIVEAWAY shuru bhai\nInaam " + money(prize) + "\nWaqt " + mins + " minute\nHissa lene ke liye " + prefix() + "join likho");
    setTimeout(async () => {
      const tt = tdata(ctx);
      if (!tt.giveaway) return;
      const ids = Object.keys(tt.giveaway.joins);
      const prizeNow = tt.giveaway.prize;
      tt.giveaway = null; save();
      if (!ids.length) return ctx.send("Giveaway khatam bhai koi hissa lene nahi aaya inaam bach gaya");
      const winner = pick(ids);
      user(winner).balance += prizeNow; save();
      const names = await getUserNames(ctx.api, [winner]);
      ctx.send("GIVEAWAY WINNER\nMubarak ho " + names[winner] + "\nInaam mila " + money(prizeNow));
    }, mins * 60000);
  }, { admin: true });
  cmd("join", "fun", "giveaway mein hissa lo", (ctx) => {
    const t = tdata(ctx);
    if (!t.giveaway) return ctx.send("Bhai abhi koi giveaway nahi chal raha");
    if (t.giveaway.joins[ctx.senderId]) return ctx.send("Bhai tum pehle se giveaway mein ho");
    t.giveaway.joins[ctx.senderId] = true; save();
    ctx.send("Giveaway mein shamil ho gaye bhai kul banday " + Object.keys(t.giveaway.joins).length);
  });

  // ---------- reminder sab ko ----------
  cmd("remindall", "group", "sab ko reminder minute baat", (ctx) => {
    const mins = Math.min(1440, Math.max(1, parseInt(ctx.args[0], 10) || 0));
    const text = ctx.args.slice(1).join(" ");
    if (!mins || !text) return ctx.send("Bhai aise likho " + prefix() + "remindall 10 khana kha lo");
    ctx.send("Theek hai bhai " + mins + " minute baad sab ko yaad dila dunga");
    setTimeout(() => ctx.send("REMINDER sab sun lo bhai\n" + text), mins * 60000);
  }, { admin: true });

  // ---------- birthday ----------
  cmd("birthday", "fun", "apni birthday set karo din mahina", (ctx) => {
    const m = ctx.argText.match(/(\d{1,2})[-/ ](\d{1,2})/);
    if (!m) return ctx.send("Bhai aise likho " + prefix() + "birthday 15-08 matlab 15 August");
    const d = parseInt(m[1], 10), mo = parseInt(m[2], 10);
    if (d < 1 || d > 31 || mo < 1 || mo > 12) return ctx.send("Bhai sahi tareekh likho din phir mahina");
    user(ctx.senderId).birthday = String(d).padStart(2, "0") + "-" + String(mo).padStart(2, "0");
    save();
    ctx.send("Birthday save ho gayi bhai " + user(ctx.senderId).birthday + " ko group mein mubarak dunga");
  });
  cmd("birthdays", "fun", "group ki birthdays list", async (ctx) => {
    const t = thread(ctx.threadId);
    const ids = Array.from(new Set(Object.keys(t.msgCounts || {}).concat([ctx.senderId]))).filter((id) => user(id).birthday);
    if (!ids.length) return ctx.send("Bhai abhi kisi ne birthday set nahi ki " + prefix() + "birthday se set karo");
    const names = await getUserNames(ctx.api, ids);
    ctx.send("BIRTHDAYS\n" + ids.map((id) => names[id] + " " + user(id).birthday).join("\n"));
  });

  // ---------- confession anonymous ----------
  cmd("confess", "fun", "anonymous baat group mein", async (ctx) => {
    const text = ctx.argText.trim();
    if (!text) return ctx.send("Bhai baat likho jaise " + prefix() + "confess mujhe ek bandi pasand hai");
    try { if (ctx.api.unsendMessage && ctx.event.messageID) ctx.api.unsendMessage(ctx.event.messageID, () => {}); } catch {}
    await ctx.send("ANONYMOUS CONFESSION\n" + text.slice(0, 800) + "\nNaam nahi bataya jayega bhai");
  });
  cmd("confession", "fun", "anonymous confession", async (ctx) => {
    const text = ctx.argText.trim();
    if (!text) return ctx.send("Bhai baat likho jaise " + prefix() + "confession mujhe ek bandi pasand hai");
    try { if (ctx.api.unsendMessage && ctx.event.messageID) ctx.api.unsendMessage(ctx.event.messageID, () => {}); } catch {}
    await ctx.send("ANONYMOUS CONFESSION\n" + text.slice(0, 800) + "\nNaam nahi bataya jayega bhai");
  });

  // ---------- dare wheel aur spin ----------
  const wheelDares = [
    "apni funny selfie bhejo", "agli 5 minute har baat ulta likho", "kisi ko call karke sirf meow bolo",
    "apna nickname ek ghante ke liye Pappu rakho", "bina ruke 30 second apni tareef karo",
    "group mein gaana gaa kar voice bhejo", "apni gallery ki sab se purani tasveer bhejo",
    "ek minute tak sirf emoji mein baat karo", "apne best dost ki tareef mein shayari likho",
    "kal subah sab ko good morning voice bhejni hai",
  ];
  cmd("darewheel", "fun", "dare ka pahiya ghumao", (ctx) => {
    ctx.send("DARE WHEEL ghoom raha hai bhai\nTumhara dare hai " + pick(wheelDares));
  });
  cmd("spin", "economy", "inaam wala pahiya ghumao", (ctx) => {
    const e = user(ctx.senderId);
    const left = 3600000 - (Date.now() - (e.spinAt || 0));
    if (left > 0) return ctx.send("Bhai pahiya thak gaya hai " + Math.ceil(left / 60000) + " minute baad aana");
    e.spinAt = Date.now();
    const prizes = [0, 50, 100, 100, 200, 300, 500, 1000, 2000];
    const prize = pick(prizes);
    e.balance += prize; save();
    ctx.send(prize ? "SPIN jeet gaye bhai inaam " + money(prize) + "\nBalance " + money(e.balance)
      : "SPIN khaali aaya bhai agli dafa kismat chalegi");
  });

  // ---------- tournament ----------
  cmd("tournament", "fun", "tournament shuru karo inaam", (ctx) => {
    const t = tdata(ctx);
    if (t.tournament) return ctx.send("Bhai tournament pehle se chal raha hai " + prefix() + "tjoin likh kar hissa lo");
    const prize = Math.min(100000, Math.max(100, parseInt(ctx.args[0], 10) || 2000));
    t.tournament = { prize, players: {}, round: 0, pairs: [], winners: [] };
    save();
    ctx.send("TOURNAMENT shuru bhai\nInaam " + money(prize) + "\nHissa lene ke liye " + prefix() + "tjoin likho\nShuru karne ke liye admin " + prefix() + "tstart likhega");
  }, { admin: true });
  cmd("tjoin", "fun", "tournament mein hissa lo", (ctx) => {
    const t = tdata(ctx);
    if (!t.tournament) return ctx.send("Bhai abhi koi tournament nahi chal raha");
    if (t.tournament.round > 0) return ctx.send("Bhai tournament shuru ho chuka hai agli dafa hissa lena");
    t.tournament.players[ctx.senderId] = true; save();
    ctx.send("Tournament mein shamil ho gaye bhai kul khiladi " + Object.keys(t.tournament.players).length);
  });
  async function tournamentRound(ctx, ids) {
    const t = tdata(ctx);
    const shuffled = ids.slice().sort(() => Math.random() - 0.5);
    t.tournament.pairs = [];
    t.tournament.winners = [];
    for (let i = 0; i < shuffled.length; i += 2) {
      if (shuffled[i + 1]) t.tournament.pairs.push([shuffled[i], shuffled[i + 1]]);
      else t.tournament.winners.push(shuffled[i]);
    }
    t.tournament.round++;
    save();
    const names = await getUserNames(ctx.api, shuffled);
    const lines = ["TOURNAMENT ROUND " + t.tournament.round];
    t.tournament.pairs.forEach((p, i) => lines.push("Match " + (i + 1) + " " + names[p[0]] + " vs " + names[p[1]]));
    t.tournament.winners.forEach((id) => lines.push(names[id] + " seedha agle round mein gaya"));
    lines.push("Jeetne walay ko admin " + prefix() + "twin mention karke batayega");
    await ctx.send(lines.join("\n"));
  }
  cmd("tstart", "fun", "tournament ke match shuru karo", async (ctx) => {
    const t = tdata(ctx);
    if (!t.tournament) return ctx.send("Bhai pehle " + prefix() + "tournament se shuru karo");
    const ids = Object.keys(t.tournament.players);
    if (ids.length < 2) return ctx.send("Bhai kam az kam 2 khiladi chahiye abhi " + ids.length + " hai");
    await tournamentRound(ctx, ids);
  }, { admin: true });
  cmd("twin", "fun", "match jeetne wala batao", async (ctx) => {
    const t = tdata(ctx);
    if (!t.tournament || !t.tournament.pairs.length) return ctx.send("Bhai abhi koi match nahi chal raha");
    if (!ctx.mentionId) return ctx.send("Bhai jeetne walay ko mention karo jaise " + prefix() + "twin banda");
    const idx = t.tournament.pairs.findIndex((p) => p.includes(String(ctx.mentionId)));
    if (idx < 0) return ctx.send("Bhai ye banda is round ke match mein nahi hai");
    t.tournament.pairs.splice(idx, 1);
    t.tournament.winners.push(String(ctx.mentionId));
    save();
    const names = await getUserNames(ctx.api, [String(ctx.mentionId)]);
    if (t.tournament.pairs.length) {
      return ctx.send(names[ctx.mentionId] + " jeet gaya bhai\nBaaki match " + t.tournament.pairs.length + " reh gaye");
    }
    if (t.tournament.winners.length === 1) {
      const champ = t.tournament.winners[0];
      const prize = t.tournament.prize;
      user(champ).balance += prize;
      user(champ).wins = (user(champ).wins || 0) + 1;
      t.tournament = null; save();
      const cn = await getUserNames(ctx.api, [champ]);
      return ctx.send("TOURNAMENT CHAMPION\nMubarak ho " + cn[champ] + "\nInaam mila " + money(prize));
    }
    await ctx.send(names[ctx.mentionId] + " jeet gaya bhai agla round shuru ho raha hai");
    await tournamentRound(ctx, t.tournament.winners.slice());
  }, { admin: true });
  cmd("tstop", "fun", "tournament band karo", (ctx) => {
    const t = tdata(ctx);
    t.tournament = null; save();
    ctx.send("Tournament band kar diya bhai");
  }, { admin: true });

  // ---------- hooks index ke liye ----------
  function record(threadId, name, body) {
    const key = String(threadId);
    if (!recent.has(key)) recent.set(key, []);
    const rows = recent.get(key);
    rows.push({ name: String(name || "bhai"), body: String(body || "").slice(0, 300), at: Date.now() });
    if (rows.length > 80) rows.splice(0, rows.length - 80);
  }
  function checkSlowmode(threadId, senderId, admin) {
    const t = thread(threadId);
    const sec = t.slowmode || 0;
    if (!sec || admin) return 0;
    const key = String(threadId) + ":" + senderId;
    const last = slowLast.get(key) || 0;
    const wait = sec * 1000 - (Date.now() - last);
    if (wait > 0) return Math.ceil(wait / 1000);
    slowLast.set(key, Date.now());
    return 0;
  }
  // Naya banda aaye to raid check. True matlab raid hai group lock kar do.
  function noteJoin(threadId, count) {
    const t = thread(threadId);
    if (!t.antiraid) return false;
    const key = String(threadId);
    const now = Date.now();
    const arr = (joinTrack.get(key) || []).filter((x) => now - x < 60000);
    for (let i = 0; i < (count || 1); i++) arr.push(now);
    joinTrack.set(key, arr);
    if (arr.length > 5) { joinTrack.set(key, []); return true; }
    return false;
  }
  // Birthday mubarak din mein ek dafa, message aane par check hota hai.
  async function tick(ctx) {
    try {
      const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Karachi" }));
      const today = String(now.getDate()).padStart(2, "0") + "-" + String(now.getMonth() + 1).padStart(2, "0");
      const t = tdata(ctx);
      const dayKey = today + "-" + now.getFullYear();
      const ids = Object.keys(t.msgCounts || {}).filter((id) =>
        user(id).birthday === today && t.birthdayAnnounced[id] !== dayKey);
      for (const id of ids) {
        t.birthdayAnnounced[id] = dayKey; save();
        user(id).balance += 1000; save();
        const names = await getUserNames(ctx.api, [id]);
        await ctx.send("BIRTHDAY MUBARAK\n" + names[id] + " bhai janam din mubarak ho\nBot ki taraf se inaam " + money(1000));
      }
    } catch {}
  }

  return { record, checkSlowmode, noteJoin, tick, recent, visionReply, chatReply, localChatFallback };
}

module.exports = { registerAdvanced };
