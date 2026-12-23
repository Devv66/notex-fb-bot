// NOTEX BOT funpack v3.8 - kahani meme caption voice galian quiz cricket news
// horoscope tarot khwab shayari muqabla secret santa group pet ghar games loop
// Saare jawab index ke style system se simple bold aur bina punctuation jate hain
"use strict";

function registerFunpack(deps) {
  const { cmd, prefix, thread, user, save, getUserNames, fetchJson, replyImageUrl,
    sendBufferAttachment, loadCardLib, pick, rnd, money, pelTextLang, detectGender,
    mentionPelSend, commands, ownerId, ownerGuardText } = deps;
  const OWNER_ID = String(ownerId || "");
  const isOwnerId = (id) => !!OWNER_ID && String(id) === OWNER_ID;
  const loops = new Map(); // threadId -> {timer,targetId,name,startedBy,count}

  function st(ctx) {
    const t = thread(ctx.threadId);
    if (!t.fun || typeof t.fun !== "object") t.fun = {};
    return t.fun;
  }
  function members(ctx, excludeOwner) {
    return new Promise((resolve) => {
      try {
        ctx.api.getThreadInfo(ctx.threadId, (e, info) => {
          const ids = ((info && info.participantIDs) || []).map(String)
            .filter((id) => id !== ctx.botId &&
              !(excludeOwner && !isOwnerId(ctx.senderId) && isOwnerId(id)));
          resolve(ids.length ? ids : [String(ctx.senderId)]);
        });
      } catch { resolve([String(ctx.senderId)]); }
    });
  }
  async function aiText(prompt, max) {
    const data = await fetchJson("https://api.kilo.ai/api/gateway/v1/chat/completions", {
      method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "NOTEX-BOT/3.8" },
      body: JSON.stringify({ model: "kilo-auto/free", messages: [
        { role: "system", content: "You are NOTEX BOT. Reply in short fun English only. Keep every line separate." },
        { role: "user", content: String(prompt).slice(0, 1200) }] }),
    });
    const reply = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!reply) throw new Error("khaali");
    return String(reply).slice(0, max || 1400);
  }
  function rssTitles(xml, n) {
    const items = String(xml).split(/<item[\s>]/).slice(1);
    const out = [];
    for (const it of items) {
      const m = it.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/);
      if (m) out.push(m[1].replace(/<[^>]+>/g, "").trim());
      if (out.length >= n) break;
    }
    return out;
  }
  async function fetchText(url) {
    const r = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { "User-Agent": "Mozilla/5.0 NOTEX-BOT/3.8" } });
    if (!r.ok) throw new Error("http " + r.status);
    return r.text();
  }

  // ---------- group story AI ----------
  const storyFallback = [
    "At midnight all group members stood in front of an old house and drum sounds came from inside",
    "Suddenly the light went and someone shouted the treasure is on the roof but the ladder is missing",
    "Then a cat came with a key in its mouth and everyone ran after it",
  ];
  cmd("story", "fun", "group kahani AI se shuru karo", async (ctx) => {
    const s = st(ctx); const topic = ctx.argText || "a fun story of group friends";
    s.story = { topic, parts: [], round: 1 };
    let part;
    try { part = await aiText("Write the first part of a fun story in only 5 short English lines, topic is " + topic + " at the end give three choices numbered 1 2 3 for what happens next", 900); }
    catch { part = storyFallback[0] + "\n1 Go inside the old house\n2 Run after the cat\n3 Sit and drink tea"; }
    s.story.parts.push(part); save();
    ctx.send("GROUP KAHANI Hissa 1\n" + part + "\nAage ke liye " + prefix() + "storyagay 1 ya 2 ya 3 likho");
  });
  cmd("storyagay", "fun", "kahani aage barhao choice number se", async (ctx) => {
    const s = st(ctx);
    if (!s.story) return ctx.send("Pehle " + prefix() + "story likh kar kahani shuru karo bhai");
    const choice = ctx.args[0] || "1"; s.story.round++;
    let part;
    try { part = await aiText("Story topic is " + s.story.topic + " previous part was " + s.story.parts[s.story.parts.length - 1].slice(0, 500) + " group chose choice " + choice + " write the next part in only 5 short English lines and give three new choices 1 2 3 at the end", 900); }
    catch { part = pick(storyFallback) + "\n1 Move forward\n2 Run back\n3 Play the drum"; }
    s.story.parts.push(part); save();
    ctx.send("GROUP KAHANI Hissa " + s.story.round + "\n" + part + "\nAage ke liye " + prefix() + "storyagay number likho");
  });
  cmd("storykhatam", "fun", "kahani ka aakhri hissa", async (ctx) => {
    const s = st(ctx);
    if (!s.story) return ctx.send("Koi kahani chal nahi rahi bhai " + prefix() + "story se shuru karo");
    let end;
    try { end = await aiText("Write the fun final part of this story in only 5 English lines, topic is " + s.story.topic + " previous part " + s.story.parts[s.story.parts.length - 1].slice(0, 500), 800); }
    catch { end = "In the end the treasure was a tea kettle and the whole group laughed like crazy. Story ended"; }
    const rounds = s.story.round; delete s.story; save();
    ctx.send("KAHANI KHATAM total " + rounds + " hisay\n" + end);
  });

  // ---------- meme caption apni pic par ----------
  async function memeCaption(ctx) {
    const url = replyImageUrl(ctx);
    const caption = ctx.argText.replace(/https?:\/\/\S+/g, "").trim() || pick(["jab group mein pelai shuru ho jaye", "mera mood aaj kal", "ye wala scene sab ke saath hota hai", "boss ko dekh kar main"]);
    if (!url) return ctx.send("Kisi tasveer par reply karke " + prefix() + "memecaption apni baat likho bhai");
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { "User-Agent": "NOTEX-BOT/3.8" } });
      if (!r.ok) throw new Error("http");
      const buf = Buffer.from(await r.arrayBuffer());
      const { J, fonts } = await loadCardLib();
      let img = await J.Jimp.read(buf);
      const scale = Math.min(1, 800 / img.bitmap.width);
      if (scale < 1) img.resize({ w: Math.round(img.bitmap.width * scale), h: Math.round(img.bitmap.height * scale) });
      const W = img.bitmap.width, barH = Math.max(70, Math.round(W * 0.16));
      const out = new J.Jimp({ width: W, height: img.bitmap.height + barH, color: 0x000000ff });
      out.composite(img, 0, 0);
      const font = W >= 600 ? fonts.w32 : fonts.w16;
      out.print({ font, x: 10, y: img.bitmap.height + 12, text: { text: caption.slice(0, 90), alignmentX: J.HorizontalAlign.CENTER }, maxWidth: W - 20 });
      const png = await out.getBuffer("image/png");
      await sendBufferAttachment(ctx, png, ".png", "Meme tayyar hai bhai");
    } catch { ctx.send("Tasveer par caption nahi lag saka bhai doosri tasveer try karo"); }
  }
  cmd("memecaption", "media", "tasveer par reply karke meme caption lagao", memeCaption);
  cmd("caption", "media", "memecaption ka short naam", memeCaption);

  // ---------- voice note galian ----------
  cmd("voicegalian", "fun", "@banda ko awaaz mein galian sunao", async (ctx) => {
    if (!ctx.mentionId) return ctx.send("Banda mention karo jaise " + prefix() + "voicegalian @banda");
    const name = ctx.mentionName || "banda";
    const text = (name + " oye " + pelTextLang(detectGender(name, ctx.argText), "roman")).slice(0, 175);
    try {
      const r = await fetch("https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=hi&q=" + encodeURIComponent(text),
        { signal: AbortSignal.timeout(20000), headers: { "User-Agent": "Mozilla/5.0" } });
      if (!r.ok) throw new Error("tts");
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length < 1000) throw new Error("chhoti file");
      await sendBufferAttachment(ctx, buf, ".mp3", "Voice galian hazir hain sun lo");
    } catch { ctx.send("Awaaz nahi ban saki bhai dobara try karo"); }
  });

  // ---------- loop galian ----------
  cmd("loop", "fun", "@banda par galian loop chalao dobara likho to band", async (ctx) => {
    const key = String(ctx.threadId);
    const existing = loops.get(key);
    if (existing) {
      // Loop sirf chalane wala ya owner band kar sakta hai.
      if (String(ctx.senderId) !== existing.startedBy && !isOwnerId(ctx.senderId)) {
        if (isOwnerId(existing.targetId)) {
          try { ctx.api.sendMessage(ownerGuardText || "he's the Owner", ctx.threadId, () => {}); } catch {}
          return;
        }
        return ctx.send("Loop sirf chalane wala ya owner band kar sakta hai");
      }
      clearInterval(existing.timer); loops.delete(key);
      return ctx.send("Loop band kar diya hai total " + existing.count + " paragraph gaye hain");
    }
    if (!ctx.mentionId) return ctx.send("Banda mention karo jaise " + prefix() + "loop @banda");
    // Owner par loop sirf owner khud chala sakta hai, baaki ke liye block.
    if (isOwnerId(ctx.mentionId) && !isOwnerId(ctx.senderId)) {
      try { ctx.api.sendMessage(ownerGuardText || "he's the Owner", ctx.threadId, () => {}); } catch {}
      return;
    }
    const targetId = String(ctx.mentionId), name = ctx.mentionName || "banda";
    const gender = detectGender(name, ctx.argText);
    const entry = { targetId, name, startedBy: String(ctx.senderId), count: 0, timer: null };
    const fire = () => {
      if (isOwnerId(targetId) && !isOwnerId(entry.startedBy)) {
        clearInterval(entry.timer); loops.delete(key); return;
      }
      entry.count++;
      try { mentionPelSend(ctx, targetId, name, pelTextLang(gender, "roman")); } catch {}
      if (entry.count >= 200) { clearInterval(entry.timer); loops.delete(key); }
    };
    entry.timer = setInterval(fire, 10000);
    if (entry.timer.unref) entry.timer.unref();
    loops.set(key, entry);
    fire();
  });

  // ---------- song quiz aur movie guess ----------
  const songQuiz = [
    { line: "tum hi ho ab tum hi ho zindagi ab tum hi ho", options: ["Tum Hi Ho", "Pasoori", "Kesariya", "Afreen Afreen"], answer: 0 },
    { line: "dil diyan gallan karange naal naal beh ke", options: ["Raataan Lambiyan", "Dil Diyan Gallan", "Pehli Dafa", "Tera Mera Rishta"], answer: 1 },
    { line: "kesariya tera ishq hai piya rang jaaun jo main haath lagaaun", options: ["Pasoori", "Tum Hi Ho", "Kesariya", "Afreen Afreen"], answer: 2 },
    { line: "raataan lambiyan lambiyan re katte tere sangeyaan", options: ["Dil Diyan Gallan", "Kesariya", "Pehli Dafa", "Raataan Lambiyan"], answer: 3 },
    { line: "afreen afreen afreen afreen tu bhi dekhe agar to kahe humnasheen", options: ["Afreen Afreen", "Pasoori", "Tum Hi Ho", "Kesariya"], answer: 0 },
  ];
  const movieQuiz = [
    { clue: "ek ladka apne baap ki mohabbat ki kahani dohrata hai train wala scene mashhoor hai", options: ["Dilwale Dulhania Le Jayenge", "Sholay", "3 Idiots", "Dangal"], answer: 0 },
    { clue: "do dost ek daku se badla lene gaon jate hain kitne aadmi thay wala dialogue", options: ["Dangal", "Sholay", "Lagaan", "PK"], answer: 1 },
    { clue: "teen dost engineering college mein hain all is well wala gaana", options: ["PK", "Dangal", "3 Idiots", "Sholay"], answer: 2 },
    { clue: "pehlwan baap apni betiyon ko kushti sikhata hai gold medal jeetti hain", options: ["Lagaan", "3 Idiots", "PK", "Dangal"], answer: 3 },
    { clue: "gaon walay angrezon se cricket match khel kar tax maaf karwate hain", options: ["Lagaan", "Sholay", "Dangal", "3 Idiots"], answer: 0 },
  ];
  function quizStart(ctx, kind, bank, title) {
    const s = st(ctx); const q = pick(bank);
    s[kind] = { answer: q.answer, options: q.options, at: Date.now() };
    save();
    const letters = ["A", "B", "C", "D"];
    ctx.send(title + "\n" + (q.line || q.clue) + "\n" +
      q.options.map((o, i) => letters[i] + " " + o).join("\n") +
      "\nJawab do " + prefix() + (kind === "songquiz" ? "songjawab" : "moviejawab") + " A ya B ya C ya D sahi jawab par Rs 300 inaam");
  }
  function quizAnswer(ctx, kind) {
    const s = st(ctx); const q = s[kind];
    if (!q) return ctx.send("Pehle quiz shuru karo bhai " + prefix() + kind);
    const idx = "ABCD".indexOf((ctx.args[0] || "").toUpperCase());
    if (idx < 0) return ctx.send("Jawab A B C ya D mein do bhai");
    delete s[kind];
    if (idx === q.answer) {
      const e = user(ctx.senderId); e.balance += 300; save();
      return ctx.send("Sahi jawab bhai Rs 300 mil gaye naya balance " + money(e.balance));
    }
    save();
    ctx.send("Ghalat jawab bhai sahi jawab tha " + q.options[q.answer]);
  }
  cmd("songquiz", "fun", "gaane ki line pehchano", (ctx) => quizStart(ctx, "songquiz", songQuiz, "SONG QUIZ ye line kis gaane ki hai"));
  cmd("songjawab", "fun", "song quiz ka jawab A B C D", (ctx) => quizAnswer(ctx, "songquiz"));
  cmd("movieguess", "fun", "film pehchano clue se", (ctx) => quizStart(ctx, "movieguess", movieQuiz, "MOVIE GUESS ye konsi film hai"));
  cmd("moviejawab", "fun", "movie guess ka jawab A B C D", (ctx) => quizAnswer(ctx, "movieguess"));

  // ---------- cricket aur news ----------
  cmd("cricket", "utility", "cricket ki taaza khabrein aur score headlines", async (ctx) => {
    try {
      const xml = await fetchText("https://feeds.bbci.co.uk/sport/cricket/rss.xml");
      const titles = rssTitles(xml, 6);
      if (!titles.length) throw new Error("khaali");
      ctx.send("CRICKET TAAZA KHABREIN\n" + titles.map((t, i) => (i + 1) + " " + t).join("\n"));
    } catch { ctx.send("Cricket khabrein abhi nahi aa sakin bhai thodi dair baad try karo"); }
  });
  async function news(ctx) {
    try {
      const xml = await fetchText("https://feeds.bbci.co.uk/urdu/rss.xml");
      const titles = rssTitles(xml, 6);
      if (!titles.length) throw new Error("khaali");
      ctx.send("AAJ KI KHABREIN BBC Urdu\n" + titles.map((t, i) => (i + 1) + " " + t).join("\n"));
    } catch { ctx.send("Khabrein abhi nahi aa sakin bhai thodi dair baad try karo"); }
  }
  cmd("news", "utility", "aaj ki khabrein BBC Urdu se", news);
  cmd("khabar", "utility", "news ka doosra naam", news);

  // ---------- horoscope tarot dream naam ----------
  const signs = { aries: "Hamal", taurus: "Saur", gemini: "Jauza", cancer: "Sartan", leo: "Asad", virgo: "Sunbula", libra: "Meezan", scorpio: "Aqrab", sagittarius: "Qaus", capricorn: "Jadi", aquarius: "Dalv", pisces: "Hoot",
    hamal: "Hamal", saur: "Saur", jauza: "Jauza", sartan: "Sartan", asad: "Asad", sunbula: "Sunbula", meezan: "Meezan", aqrab: "Aqrab", qaus: "Qaus", jadi: "Jadi", dalv: "Dalv", hoot: "Hoot" };
  const luckLines = ["aaj paisa aane ka chance hai lekin kharcha bhi peeche para hai", "aaj kisi purane dost se baat hogi dil khush ho jayega", "aaj gussa control karo warna group mein pelai pakki hai", "aaj mohabbat mein narmi rakho baat ban sakti hai", "aaj kaam mein mehnat rang layegi boss khush hoga", "aaj sehat ka khayal rakho neend poori karo", "aaj koi chhoti si khushi bari khabar ban sakti hai", "aaj safar ka plan bane to soch samajh kar qadam uthao"];
  cmd("horoscope", "fun", "sitara batao aaj ka haal", (ctx) => {
    const key = (ctx.args[0] || "").toLowerCase();
    const sign = signs[key];
    if (!sign) return ctx.send("Apna sitara likho bhai jaise " + prefix() + "horoscope asad ya leo hamal saur jauza sartan sunbula meezan aqrab qaus jadi dalv hoot");
    const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" });
    let h = 0; const seed = sign + day;
    for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
    ctx.send("SITARA " + sign + "\n" + luckLines[h % luckLines.length] +
      "\nLucky number " + ((h % 90) + 1) + "\nLucky rang " + pick(["kala", "safed", "neela", "hara", "lal", "peela"]) +
      "\nYe sirf maza hai bhai asal faisla apni aqal se karo");
  });
  cmd("sitara", "fun", "horoscope ka doosra naam", (ctx) => commands.horoscope.handler(ctx));
  const tarotCards = [
    ["The Sun Sooraj", "khushi kamyabi aur roshni ka waqt aa raha hai"], ["The Moon Chand", "kuch baatein chhupi hain dil ki suno lekin dhoka bhi ho sakta hai"],
    ["The Star Sitara", "umeed zinda hai khwahish poori honay ke qareeb hai"], ["The Tower Burj", "achanak tabdeeli aayegi purani cheez toot kar nayi banegi"],
    ["The Lovers Aashiq", "mohabbat ya bara faisla dil se karna hoga"], ["Wheel of Fortune Qismat ka Pahiya", "qismat ghoom rahi hai acha waqt qareeb hai"],
    ["The Magician Jadugar", "tumhare paas hunar hai bas istemal karna seekho"], ["Strength Taqat", "sabir aur narmi se jeet tumhari hogi"],
    ["The Hermit Darvesh", "kuch waqt akelay sochna faida dega"], ["Judgement Faisla", "purani ghalti sudharne ka mauqa mil raha hai"],
  ];
  cmd("tarot", "fun", "tarot card nikalo qismat dekho", (ctx) => {
    const past = pick(tarotCards); let now = pick(tarotCards); let future = pick(tarotCards);
    if (now === past) now = tarotCards[(tarotCards.indexOf(now) + 1) % tarotCards.length];
    if (future === now || future === past) future = tarotCards[(tarotCards.indexOf(future) + 2) % tarotCards.length];
    ctx.send("TAROT CARD\nMazi " + past[0] + " " + past[1] + "\nHaal " + now[0] + " " + now[1] +
      "\nMustaqbil " + future[0] + " " + future[1] + "\nYe sirf maza hai bhai");
  });
  const dreamMeanings = {
    saanp: "saanp dekhna dushman ya chhupi pareshani ki taraf ishara samjha jata hai lekin saanp maarna jeet ki alamat hai",
    paani: "saaf paani dekhna sukoon aur rizq ki alamat hai ganda paani pareshani ki taraf ishara hai",
    shaadi: "shaadi dekhna nayi zimmedari ya khushi ki khabar samjhi jati hai",
    maut: "maut dekhna lambi umar aur nayi shuruaat ki alamat samjhi jati hai ghabrana nahi",
    paisa: "paisa dekhna mehnat ka phal qareeb honay ki taraf ishara hai",
    car: "car dekhna safar aur taraqqi ki alamat hai tez car jaldi faislay ki taraf ishara hai",
    ghar: "naya ghar dekhna sukoon aur khandan ki khushi ki alamat hai",
    udna: "udna dekhna azaadi aur bulandi ki khwahish ki alamat hai",
    girna: "girna dekhna kisi baat ka dar ya control kho denay ka ehsaas hota hai",
    daant: "daant girna dekhna khandan ki fikar ya umar ka ehsaas samjha jata hai",
    aag: "aag dekhna jazbaat aur gusse ki alamat hai bujhi aag sukoon ki taraf ishara hai",
    baarish: "baarish dekhna rehmat aur khushhali ki alamat samjhi jati hai",
  };
  cmd("dream", "fun", "khwab ka matlab batao", async (ctx) => {
    const text = ctx.argText.trim().toLowerCase();
    if (!text) return ctx.send("Khwab likho bhai jaise " + prefix() + "dream saanp dekha tha");
    for (const key of Object.keys(dreamMeanings)) {
      if (text.includes(key)) return ctx.send("KHWAB KA MATLAB\n" + dreamMeanings[key] + "\nYe purani tabeer hai bhai pakki baat Allah behtar jaanta hai");
    }
    try {
      const reply = await aiText("Give a general meaning of this dream in only 3 English lines " + text, 500);
      ctx.send("KHWAB KA MATLAB\n" + reply + "\nYe sirf aam tabeer hai bhai");
    } catch { ctx.send("Is khwab ki tabeer nahi mili bhai saanp paani shaadi paisa car ghar udna jaisi cheez likh kar dekho"); }
  });
  cmd("khwab", "fun", "dream ka doosra naam", (ctx) => commands.dream.handler(ctx));
  cmd("naammatlab", "utility", "naam ka matlab batao", (ctx) => commands.namemeaning.handler(ctx));

  // ---------- shayari muqabla ----------
  const shayariLines = [
    "dil ki baat labon par aayi to zamana hans para hum ne chup reh kar bhi mohabbat nibha di",
    "teri yaad aayi to neend rooth gayi raat bhar chand se baatein hoti rahin",
    "hum ne manga tha saath umar bhar ka tum ne diya to sirf ek pal ka sahara",
    "zakhm dil ke chhupa kar muskurana seekh liya hai hum ne dard ko bhi dost bana liya hai",
    "mohabbat mein haar kar bhi jeet ka maza aaya kyun ke dil ne sachai se nibhaya",
    "aankhon mein nami hai labon par hansi hai yehi to aashiq ki pehchan hai",
  ];
  cmd("shayarimuqabla", "fun", "@banda se shayari muqabla vote se faisla", async (ctx) => {
    if (!ctx.mentionId) return ctx.send("Banda mention karo jaise " + prefix() + "shayarimuqabla @banda");
    const s = st(ctx);
    const names = await getUserNames(ctx.api, [ctx.senderId, ctx.mentionId]);
    s.shayari = { a: String(ctx.senderId), b: String(ctx.mentionId), votes: {}, at: Date.now() };
    save();
    ctx.send("SHAYARI MUQABLA\n" + names[ctx.senderId] + " ki shayari " + pick(shayariLines) +
      "\n" + names[ctx.mentionId] + " ki shayari " + pick(shayariLines) +
      "\nVote do " + prefix() + "shayarivote 1 pehle ke liye 2 doosre ke liye ek minute baad " + prefix() + "shayariresult");
  });
  cmd("shayarivote", "fun", "shayari muqable mein vote 1 ya 2", (ctx) => {
    const s = st(ctx);
    if (!s.shayari) return ctx.send("Koi muqabla chal nahi raha bhai");
    const v = ctx.args[0];
    if (v !== "1" && v !== "2") return ctx.send("Vote 1 ya 2 likho bhai");
    s.shayari.votes[String(ctx.senderId)] = v; save();
    ctx.send("Vote mil gaya bhai");
  });
  cmd("shayariresult", "fun", "shayari muqable ka result", async (ctx) => {
    const s = st(ctx);
    if (!s.shayari) return ctx.send("Koi muqabla chal nahi raha bhai");
    const votes = Object.values(s.shayari.votes);
    const one = votes.filter((v) => v === "1").length, two = votes.filter((v) => v === "2").length;
    const names = await getUserNames(ctx.api, [s.shayari.a, s.shayari.b]);
    let result = "Muqabla barabar raha bhai dono shayar kamaal hain";
    if (one > two) { result = "Jeet gaya " + names[s.shayari.a] + " Rs 400 inaam"; user(s.shayari.a).balance += 400; }
    if (two > one) { result = "Jeet gaya " + names[s.shayari.b] + " Rs 400 inaam"; user(s.shayari.b).balance += 400; }
    delete s.shayari; save();
    ctx.send("SHAYARI RESULT\n" + names[Object.keys(names)[0]] + " ko " + one + " vote doosre ko " + two + " vote\n" + result);
  });

  // ---------- roast auto ----------
  const roastAutoLines = [
    "teri baatein sun ke lagta hai dimagh chhutti par hai zubaan overtime kar rahi hai",
    "tu itna slow hai kachhua overtake karke peeche mur ke dekhta hai",
    "tera confidence aasman par hai tayyari zameen ke neeche hai",
    "tu bolta hai to lagta hai radio kharab hai awaaz hai matlab nahi",
    "teri akad message tak hai saamne aaye to bheegi billi ban jata hai",
    "tu woh dost hai jisay party mein bulate hain taake khana khatam ho jaye",
  ];
  cmd("roastauto", "fun", "@banda ka auto roast teen round", (ctx) => {
    if (!ctx.mentionId) return ctx.send("Banda mention karo jaise " + prefix() + "roastauto @banda");
    const name = ctx.mentionName || "banda";
    const rounds = [pick(roastAutoLines), pick(roastAutoLines), pick(roastAutoLines)];
    ctx.send("ROAST AUTO " + name + "\nRound 1 " + rounds[0] + "\nRound 2 " + rounds[1] + "\nRound 3 " + rounds[2] +
      "\nScore " + rnd(70, 99) + " number ki pelai ho gayi hai");
  });

  // ---------- confession reply ----------
  cmd("confessreply", "fun", "anonymous confession ka jawab group mein", (ctx) => {
    const text = ctx.argText.trim();
    if (!text) return ctx.send("Jawab likho bhai jaise " + prefix() + "confessreply tumhari baat dil ko lagi");
    ctx.send("CONFESSION KA JAWAB\n" + text.slice(0, 600) + "\nJawab dene wala bhi anonymous hai bhai");
  });
  cmd("confessionreply", "fun", "confessreply ka doosra naam", (ctx) => commands.confessreply.handler(ctx));

  // ---------- secret santa ----------
  cmd("secretsanta", "fun", "group mein secret santa jodi banao", async (ctx) => {
    const ids = await members(ctx);
    if (ids.length < 3) return ctx.send("Secret santa ke liye kam az kam teen banday chahiye bhai");
    const shuffled = ids.slice().sort(() => Math.random() - 0.5);
    const names = await getUserNames(ctx.api, ids);
    const lines = shuffled.map((id, i) => names[id] + " gift dega " + names[shuffled[(i + 1) % shuffled.length]] + " ko");
    ctx.send("SECRET SANTA JODIYAN\n" + lines.join("\n") + "\nGift chhota ho ya bara dil se dena bhai");
  });

  // ---------- group pet aur group ghar ----------
  cmd("grouppet", "fun", "group ka paalto janwar khilao khelo", (ctx) => {
    const s = st(ctx);
    if (!s.groupPet) s.groupPet = { name: pick(["Sheru", "Moti", "Raja", "Chunnu", "Billi Rani"]), level: 1, hunger: 50, happy: 50, fed: 0 };
    const p = s.groupPet; const sub = (ctx.args[0] || "").toLowerCase();
    if (sub === "khilao" || sub === "feed") { p.hunger = Math.max(0, p.hunger - 30); p.happy = Math.min(100, p.happy + 15); p.fed++; if (p.fed % 5 === 0) p.level++; }
    else if (sub === "khelo" || sub === "play") { p.happy = Math.min(100, p.happy + 25); p.hunger = Math.min(100, p.hunger + 10); }
    else if (sub === "naam" && ctx.args[1]) p.name = ctx.args.slice(1).join(" ").slice(0, 24);
    save();
    ctx.send("GROUP PET " + p.name + "\nLevel " + p.level + " Bhook " + p.hunger + "% Khushi " + p.happy + "%" +
      "\n" + prefix() + "grouppet khilao ya khelo ya naam naya naam");
  });
  cmd("groupghar", "fun", "group ka ghar banao sajao", (ctx) => {
    const s = st(ctx);
    if (!s.groupGhar) s.groupGhar = { level: 1, rooms: ["baithak"], coins: 0 };
    const g = s.groupGhar; const sub = (ctx.args[0] || "").toLowerCase();
    const roomNames = ["chai wala kamra", "game room", "library", "chhat wala bagh", "mehman khana", "studio", "gym", "cinema room"];
    if (sub === "banao" || sub === "build") {
      const e = user(ctx.senderId);
      if (e.balance < 500) return ctx.send("Naya kamra banane ke liye Rs 500 chahiye bhai tumhare paas " + money(e.balance) + " hain");
      e.balance -= 500; g.level++;
      const room = roomNames.find((r) => !g.rooms.includes(r)) || "naya kamra " + g.level;
      g.rooms.push(room);
      save();
      return ctx.send("Naya kamra ban gaya hai " + room + "\nGroup ghar level " + g.level + " total kamray " + g.rooms.length);
    }
    save();
    ctx.send("GROUP GHAR Level " + g.level + "\nKamray " + g.rooms.join(" aur ") +
      "\nNaya kamra Rs 500 mein " + prefix() + "groupghar banao");
  });

  // ---------- jail se bhagna chor police ----------
  cmd("jailbreak", "fun", "jail se bhagne ka game number chuno", (ctx) => {
    const s = st(ctx);
    if (!s.jail || s.jail.who !== String(ctx.senderId)) {
      s.jail = { who: String(ctx.senderId), step: 0, secret: rnd(1, 3) }; save();
      return ctx.send("JAIL SE BHAGNA\nTum jail mein ho saamne teen darwaze hain ek par police hai\nDarwaza chuno " + prefix() + "jailbreak 1 ya 2 ya 3");
    }
    const pickDoor = parseInt(ctx.args[0]);
    if (![1, 2, 3].includes(pickDoor)) return ctx.send("Darwaza 1 2 ya 3 chuno bhai");
    if (pickDoor === s.jail.secret) {
      delete s.jail; save();
      return ctx.send("Police ne pakar liya bhai jail mein hi rehna parega dobara try karo " + prefix() + "jailbreak");
    }
    s.jail.step++;
    if (s.jail.step >= 3) {
      delete s.jail; const e = user(ctx.senderId); e.balance += 500; save();
      return ctx.send("Tum jail se bhaag gaye bhai Rs 500 inaam mil gaya naya balance " + money(e.balance));
    }
    s.jail.secret = rnd(1, 3); save();
    ctx.send("Ek darwaza paar kar liya step " + s.jail.step + " ho gaya\nAgla darwaza chuno " + prefix() + "jailbreak 1 ya 2 ya 3");
  });
  cmd("chorpolice", "fun", "chor police game group mein", async (ctx) => {
    const ids = await members(ctx, true);
    if (ids.length < 3) return ctx.send("Chor police ke liye kam az kam teen banday chahiye bhai");
    const names = await getUserNames(ctx.api, ids);
    const chor = pick(ids);
    let police = pick(ids); if (police === chor) police = ids.find((id) => id !== chor);
    const s = st(ctx); s.chorpolice = { chor, police }; save();
    ctx.send("CHOR POLICE SHURU\nPolice hai " + names[police] + "\nChor group mein chhupa hai police guess kare " +
      prefix() + "chorpakro @banda\nSahi pakra to Rs 500 inaam");
  });
  cmd("chorpakro", "fun", "police chor ko pakre mention karke", (ctx) => {
    const s = st(ctx);
    if (!s.chorpolice) return ctx.send("Pehle " + prefix() + "chorpolice se game shuru karo bhai");
    if (String(ctx.senderId) !== s.chorpolice.police) return ctx.send("Sirf police wala banda guess kar sakta hai bhai");
    if (!ctx.mentionId) return ctx.send("Chor ko mention karo bhai");
    if (String(ctx.mentionId) === s.chorpolice.chor) {
      const e = user(ctx.senderId); e.balance += 500; delete s.chorpolice; save();
      return ctx.send("Chor pakra gaya bhai Rs 500 inaam mil gaya naya balance " + money(e.balance));
    }
    delete s.chorpolice; save();
    ctx.send("Ghalat banda pakra bhai chor bhaag gaya game khatam");
  });

  // ---------- race games ----------
  function raceGame(ctx, title, emoji) {
    const idsPromise = members(ctx);
    return idsPromise.then(async (ids) => {
      const racers = ids.slice(0, 6);
      const names = await getUserNames(ctx.api, racers);
      const scores = racers.map((id) => ({ id, name: names[id], score: rnd(1, 100) })).sort((a, b) => b.score - a.score);
      const winner = scores[0];
      const e = user(winner.id); e.balance += 300; save();
      ctx.send(title + "\n" + scores.map((r, i) => (i + 1) + " " + emoji + " " + r.name + " speed " + r.score).join("\n") +
        "\nJeet gaya " + winner.name + " Rs 300 inaam mil gaya");
    });
  }
  cmd("ludorace", "fun", "ludo race group mein", (ctx) => raceGame(ctx, "LUDO RACE", "🎲"));
  cmd("carrace", "fun", "car race group mein", (ctx) => raceGame(ctx, "CAR RACE", "🏎️"));
  cmd("penalty", "fun", "football penalty shootout @banda", (ctx) => {
    const shooter = ctx.mentionName || "tum";
    const corners = ["left top", "right top", "left bottom", "right bottom", "beech mein"];
    const shot = pick(corners), keeper = pick(corners);
    if (shot === keeper) return ctx.send("PENALTY\n" + shooter + " ne " + shot + " mara keeper ne wahi dive lagayi\nGoal ruk gaya bhai keeper jeet gaya");
    const e = user(ctx.mentionId || ctx.senderId); e.balance += 200; save();
    ctx.send("PENALTY\n" + shooter + " ne " + shot + " mara keeper " + keeper + " gaya\nGOAL ho gaya bhai Rs 200 inaam mil gaya");
  });
  cmd("dicewar", "fun", "@banda se dice war zyada number jeeta", async (ctx) => {
    if (!ctx.mentionId) return ctx.send("Banda mention karo jaise " + prefix() + "dicewar @banda");
    const names = await getUserNames(ctx.api, [ctx.senderId, ctx.mentionId]);
    let a = rnd(1, 6) + rnd(1, 6), b = rnd(1, 6) + rnd(1, 6);
    let result;
    if (a === b) result = "Muqabla barabar raha bhai dono ke number ek jaise aaye";
    else {
      const winnerId = a > b ? String(ctx.senderId) : String(ctx.mentionId);
      user(winnerId).balance += 250;
      result = "Jeet gaya " + names[winnerId] + " Rs 250 inaam mil gaya";
    }
    save();
    ctx.send("DICE WAR\n" + names[ctx.senderId] + " ke number " + a + "\n" + names[ctx.mentionId] + " ke number " + b + "\n" + result);
  });

  return { loops };
}

module.exports = { registerFunpack };
