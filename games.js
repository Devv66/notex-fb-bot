// NOTEX BOT interesting group games v2.9
// Saare jawab index ke style system se bold aur bina punctuation jate hain
"use strict";

function registerGames(deps) {
  const { cmd, prefix, thread, user, save, getUserNames, sendRelationship,
    sendSentences, sendBufferAttachment, truths, dares, quizQuestions,
    pick, rnd, money, fetchJson, sendMeme, ownerId } = deps;
  const OWNER_ID = String(ownerId || "");
  const isOwnerId = (id) => !!OWNER_ID && String(id) === OWNER_ID;
  const timers = new Map();

  const roastLines = [
    "teri baatein sun ke lagta hai dimagh chhutti par hai aur zubaan overtime kar rahi hai",
    "tu itna slow hai ke kachhua bhi overtake karke peeche mur ke dekhta hai",
    "teri shakal dekh ke hi hansi aa jati hai joke sunane ki zaroorat hi nahi",
    "tu woh dost hai jisay party mein bulate hain taake khana khatam ho jaye",
    "tu bolta hai to lagta hai radio kharab hai awaaz hai matlab nahi",
    "tera confidence aasman par hai aur tayyari zameen ke neeche hai",
    "tu har group ka woh banda hai jo online sab se zyada aur kaam ka sab se kam hai",
    "teri akad message tak hai saamne aaye to bheegi billi ban jata hai",
  ];
  const songs = [
    { title: "Tera Mera Rishta", clue: "rishta aur mohabbat wala purana hit gaana" },
    { title: "Pehli Dafa", clue: "pehli mulaqat par bana romantic gaana" },
    { title: "Tum Hi Ho", clue: "Aashiqui wala mashhoor romantic gaana" },
    { title: "Dil Diyan Gallan", clue: "dil ki baaton wala Punjabi romantic gaana" },
    { title: "Afreen Afreen", clue: "Nusrat sahab ka mashhoor qawwali andaaz gaana" },
    { title: "Pasoori", clue: "Coke Studio ka viral Punjabi gaana" },
    { title: "Kesariya", clue: "Brahmastra film ka romantic gaana" },
    { title: "Raataan Lambiyan", clue: "lambi raaton wala Shershaah gaana" },
  ];
  const emojiStarts = [
    "🌙 🚶 🏠", "🐱 🍕 😂", "🚗 🌧️ ☕", "👑 🐎 🏰",
    "📱 💔 🎵", "🍔 🏃 💨", "🎓 📚 🏆", "🌊 🚢 🐳",
  ];

  function state(ctx) {
    const t = thread(ctx.threadId);
    if (!t.games || typeof t.games !== "object") t.games = {};
    return t.games;
  }
  function pktDate() {
    return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" });
  }
  function hash(text) {
    let h = 0;
    for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
    return h;
  }
  async function members(ctx, excludeOwner) {
    const info = await new Promise((resolve) => {
      try { ctx.api.getThreadInfo(ctx.threadId, (e, i) => resolve(e ? null : i)); }
      catch { resolve(null); }
    });
    return ((info && info.participantIDs) || []).map(String)
      .filter((id) => id !== ctx.botId &&
        !(excludeOwner && !isOwnerId(ctx.senderId) && isOwnerId(id)));
  }
  function shuffled(ids) {
    const arr = ids.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  async function twoMembers(ctx, excludeOwner) {
    const ids = await members(ctx, excludeOwner);
    if (ids.length < 2) return null;
    return shuffled(ids).slice(0, 2);
  }
  function clearTimer(key) {
    if (timers.has(key)) { clearTimeout(timers.get(key)); timers.delete(key); }
  }
  function setTimer(key, fn, ms) {
    clearTimer(key);
    const timer = setTimeout(() => { timers.delete(key); fn(); }, ms);
    if (timer.unref) timer.unref();
    timers.set(key, timer);
  }
  async function mentionPair(ctx, id1, id2, text) {
    const names = await getUserNames(ctx.api, [id1, id2]);
    const tag1 = "@" + String(names[id1]);
    const tag2 = "@" + String(names[id2]);
    const body = text.replace("{1}", tag1).replace("{2}", tag2);
    return sendSentences(ctx.api, ctx.threadId, [
      { id: id1, tag: tag1, fromIndex: body.indexOf(tag1) },
      { id: id2, tag: tag2, fromIndex: body.indexOf(tag2) },
    ], body);
  }

  // ---------- vote battle roast aur meme dono ke liye ----------
  async function finishBattle(ctx, reason) {
    const g = state(ctx);
    const battle = g.battle;
    if (!battle) return false;
    clearTimer("battle:" + ctx.threadId);
    delete g.battle;
    const votes = Object.values(battle.votes || {});
    const v1 = votes.filter((v) => v === 1).length;
    const v2 = votes.filter((v) => v === 2).length;
    const names = await getUserNames(ctx.api, [battle.id1, battle.id2]);
    if (v1 === v2) {
      await ctx.send("Battle barabar ho gaya bhai\n" + names[battle.id1] + " ko " + v1 + " vote mile\n" +
        names[battle.id2] + " ko " + v2 + " vote mile\nDono ko inaam " + money(100));
      user(battle.id1).balance += 100;
      user(battle.id2).balance += 100;
    } else {
      const winner = v1 > v2 ? battle.id1 : battle.id2;
      const loser = v1 > v2 ? battle.id2 : battle.id1;
      user(winner).balance += 300;
      user(winner).wins = (user(winner).wins || 0) + 1;
      user(loser).losses = (user(loser).losses || 0) + 1;
      await ctx.send("Battle khatam bhai\n" + names[battle.id1] + " ko " + v1 + " vote mile\n" +
        names[battle.id2] + " ko " + v2 + " vote mile\nJeet gaya " + names[winner] +
        "\nInaam " + money(300) + " mil gaya");
    }
    save();
    return true;
  }
  async function startBattle(ctx, kind) {
    // Roast/meme battle gandi cheez hai, random mein owner nahi aayega.
    const pair = await twoMembers(ctx, true);
    if (!pair) return ctx.send("Bhai ye game group mein chalao jahan kam az kam 2 members hon");
    const g = state(ctx);
    g.battle = { kind, id1: pair[0], id2: pair[1], votes: {}, started: Date.now() };
    save();
    if (kind === "roast") {
      await mentionPair(ctx, pair[0], pair[1],
        "ROAST BATTLE shuru bhaiyo\n{1} " + pick(roastLines) + "\n{2} " + pick(roastLines) +
        "\nAb vote do vote 1 ya vote 2 likho\nEk minute baad jeetne wala ghoshit hoga");
    } else {
      await mentionPair(ctx, pair[0], pair[1],
        "MEME BATTLE shuru bhaiyo\n{1} pehla meme tumhara hai\n{2} doosra meme tumhara hai\nVote do vote 1 ya vote 2 likho");
      try { await sendMeme(ctx, null); } catch {}
      try { await sendMeme(ctx, "dankmemes"); } catch {}
    }
    setTimer("battle:" + ctx.threadId, () => finishBattle(ctx, "time"), 60000);
  }
  cmd("roastbattle", "fun", "random 2 members roast battle vote ke saath", (ctx) => startBattle(ctx, "roast"));
  cmd("memebattle", "fun", "random 2 members meme battle vote ke saath", (ctx) => startBattle(ctx, "meme"));
  cmd("vote", "fun", "battle mein vote 1 ya vote 2", async (ctx) => {
    const n = parseInt(ctx.args[0], 10);
    if (n !== 1 && n !== 2) return ctx.send("Bhai vote 1 ya vote 2 likho");
    return castVote(ctx, n);
  });
  cmd("battleend", "fun", "chalti battle abhi khatam karo", async (ctx) => {
    if (!state(ctx).battle) return ctx.send("Bhai abhi koi battle nahi chal rahi");
    return finishBattle(ctx, "manual");
  });
  async function castVote(ctx, n) {
    const battle = state(ctx).battle;
    if (!battle) return ctx.send("Bhai abhi koi battle nahi chal rahi");
    battle.votes[ctx.senderId] = n;
    save();
    const votes = Object.values(battle.votes);
    return ctx.send("Vote mil gaya bhai\nPehle ko " + votes.filter((v) => v === 1).length +
      " vote\nDoosre ko " + votes.filter((v) => v === 2).length + " vote");
  }

  // ---------- truth dare chain ----------
  async function nextTruthDare(ctx) {
    const ids = await members(ctx, true);
    if (!ids.length) return ctx.send("Bhai ye game group mein chalao");
    const g = state(ctx);
    if (!g.tdChain) g.tdChain = { round: 0, scores: {} };
    g.tdChain.round++;
    const target = pick(ids);
    const isTruth = g.tdChain.round % 2 === 1;
    g.tdChain.current = target;
    save();
    const names = await getUserNames(ctx.api, [target]);
    const tag = "@" + String(names[target]);
    return sendSentences(ctx.api, ctx.threadId, [{ id: target, tag, fromIndex: 0 }],
      tag + " TRUTH DARE CHAIN round " + g.tdChain.round + "\n" +
      (isTruth ? "Truth " + pick(truths) : "Dare " + pick(dares)) +
      "\nKar ke dikhao phir next likho agla banda aayega\nChain band karni ho to " + prefix() + "tdstop likho");
  }
  cmd("truthdare", "fun", "truth dare chain shuru karo", nextTruthDare);
  cmd("tdchain", "fun", "truth dare chain shuru karo", nextTruthDare);
  cmd("tdstop", "fun", "truth dare chain band karo", (ctx) => {
    const g = state(ctx);
    const rounds = g.tdChain ? g.tdChain.round : 0;
    delete g.tdChain;
    save();
    return ctx.send("Truth dare chain band ho gayi bhai\nKul " + rounds + " round hue");
  });

  // ---------- quiz chain ----------
  async function nextQuiz(ctx, first) {
    const g = state(ctx);
    if (first || !g.quizChain) g.quizChain = { round: 0, scores: {}, qi: -1 };
    const chain = g.quizChain;
    if (chain.round >= 5) return finishQuiz(ctx);
    chain.round++;
    let qi = rnd(0, quizQuestions.length - 1);
    if (qi === chain.qi) qi = (qi + 1) % quizQuestions.length;
    chain.qi = qi;
    chain.answered = {};
    save();
    const item = quizQuestions[qi];
    return ctx.send(["QUIZ CHAIN round " + chain.round + " of 5", item.q]
      .concat(item.o.map((o, i) => "ABCD"[i] + " " + o))
      .concat(["Jawab sirf A B C ya D likho", "Pehla sahi jawab agla round kholega"]).join("\n"));
  }
  async function finishQuiz(ctx) {
    const g = state(ctx);
    const chain = g.quizChain;
    delete g.quizChain;
    save();
    const rows = Object.entries(chain ? chain.scores : {}).sort((a, b) => b[1] - a[1]);
    if (!rows.length) return ctx.send("Quiz chain khatam bhai koi sahi jawab nahi aaya");
    const names = await getUserNames(ctx.api, rows.map((r) => r[0]));
    const winner = rows[0][0];
    user(winner).balance += 500;
    user(winner).quizPoints = (user(winner).quizPoints || 0) + 5;
    save();
    return ctx.send(["QUIZ CHAIN KHATAM"]
      .concat(rows.map((r, i) => (i + 1) + " " + names[r[0]] + " " + r[1] + " sahi"))
      .concat(["Jeet gaya " + names[winner], "Inaam " + money(500) + " aur 5 quiz points"]).join("\n"));
  }
  cmd("quizchain", "fun", "5 round quiz chain", (ctx) => nextQuiz(ctx, true));
  cmd("quizstop", "fun", "quiz chain band karo", (ctx) => {
    delete state(ctx).quizChain;
    save();
    return ctx.send("Quiz chain band ho gayi bhai");
  });

  // ---------- couple daily ----------
  cmd("coupledaily", "fun", "aaj ki fix jodi relationship card", async (ctx) => {
    const ids = (await members(ctx)).sort();
    if (ids.length < 2) return ctx.send("Bhai ye command group mein chalao");
    const h = hash(pktDate() + ":" + ctx.threadId);
    const id1 = ids[h % ids.length];
    let id2 = ids[(h >> 8) % ids.length];
    if (id2 === id1) id2 = ids[(ids.indexOf(id1) + 1) % ids.length];
    await ctx.send("Aaj ki jodi hazir hai bhai kal nayi jodi aayegi");
    return sendRelationship(ctx, id1, id2);
  });

  // ---------- top chatter inaam ----------
  cmd("topchatter", "group", "top chatter list aur roz ka inaam", async (ctx) => {
    const ids = await members(ctx);
    if (!ids.length) return ctx.send("Bhai ye command group mein chalao");
    const counts = thread(ctx.threadId).msgCounts || {};
    const rows = ids.map((id) => ({ id, msgs: counts[id] || 0 }))
      .sort((a, b) => b.msgs - a.msgs).slice(0, 5);
    const names = await getUserNames(ctx.api, rows.map((r) => r.id));
    const medals = ["🥇", "🥈", "🥉"];
    const lines = ["TOP CHATTER"].concat(rows.map((r, i) =>
      (medals[i] || (i + 1) + "") + " " + names[r.id] + " " + r.msgs + " msgs"));
    const g = state(ctx);
    const today = pktDate();
    if (rows[0] && rows[0].msgs > 0 && g.chatterPrizeDate !== today) {
      g.chatterPrizeDate = today;
      user(rows[0].id).balance += 300;
      save();
      lines.push("Aaj ka top chatter inaam " + names[rows[0].id] + " ko " + money(300) + " mil gaya");
    } else if (rows[0] && rows[0].msgs > 0) {
      lines.push("Aaj ka inaam pehle hi diya ja chuka hai bhai kal phir milega");
    } else {
      lines.push("Abhi counting shuru hui hai bhai baatein karo phir inaam milega");
    }
    return ctx.send(lines.join("\n"));
  });

  // ---------- lucky draw ----------
  async function drawLucky(ctx) {
    const g = state(ctx);
    const draw = g.lucky;
    clearTimer("lucky:" + ctx.threadId);
    if (!draw || !draw.joined.length) {
      delete g.lucky;
      save();
      return ctx.send("Lucky draw mein koi shaamil nahi hua bhai draw khaali gaya");
    }
    const winner = pick(draw.joined);
    delete g.lucky;
    user(winner).balance += 1000;
    save();
    const names = await getUserNames(ctx.api, [winner]);
    const tag = "@" + String(names[winner]);
    return sendSentences(ctx.api, ctx.threadId, [{ id: winner, tag, fromIndex: 0 }],
      tag + " LUCKY DRAW jeet gaye bhai\nInaam " + money(1000) + " tumhare balance mein aa gaya");
  }
  cmd("luckydraw", "fun", "lucky draw join start draw", async (ctx) => {
    const sub = (ctx.args[0] || "start").toLowerCase();
    const g = state(ctx);
    if (sub === "join") {
      if (!g.lucky) return ctx.send("Bhai pehle " + prefix() + "luckydraw start chalao");
      if (!g.lucky.joined.includes(ctx.senderId)) g.lucky.joined.push(ctx.senderId);
      save();
      return ctx.send("Tum lucky draw mein shaamil ho gaye bhai\nKul " + g.lucky.joined.length + " banday shaamil hain");
    }
    if (sub === "draw" || sub === "now") {
      if (!g.lucky) {
        const ids = await members(ctx);
        if (!ids.length) return ctx.send("Bhai ye command group mein chalao");
        g.lucky = { joined: ids };
      }
      return drawLucky(ctx);
    }
    g.lucky = { joined: [ctx.senderId] };
    save();
    setTimer("lucky:" + ctx.threadId, () => drawLucky(ctx), 60000);
    return ctx.send("LUCKY DRAW shuru bhaiyo\nShaamil honay ke liye join likho ya " + prefix() +
      "luckydraw join chalao\nEk minute baad jeetne wala niklega inaam " + money(1000));
  });

  // ---------- guess song ----------
  cmd("guesssong", "fun", "gaana suno aur naam guess karo", async (ctx) => {
    const song = pick(songs);
    const g = state(ctx);
    g.guessSong = { title: song.title, started: Date.now() };
    save();
    let sentAudio = false;
    try {
      const data = await fetchJson("https://itunes.apple.com/search?term=" +
        encodeURIComponent(song.title) + "&media=music&limit=3");
      const row = (data.results || []).find((x) => x.previewUrl);
      if (row) {
        const r = await fetch(row.previewUrl, { signal: AbortSignal.timeout(30000) });
        if (r.ok) {
          await sendBufferAttachment(ctx, Buffer.from(await r.arrayBuffer()), ".m4a",
            "GUESS SONG bhaiyo ye dhun suno aur gaanay ka naam likho");
          sentAudio = true;
        }
      }
    } catch {}
    if (!sentAudio) {
      return ctx.send("GUESS SONG bhaiyo\nIshara " + song.clue + "\nGaanay ka naam likho sahi guess par inaam " + money(400));
    }
    return ctx.send("Ishara " + song.clue + "\nNaam likho sahi guess par inaam " + money(400));
  });
  cmd("songstop", "fun", "guess song band karo jawab batao", (ctx) => {
    const g = state(ctx);
    const title = g.guessSong ? g.guessSong.title : null;
    delete g.guessSong;
    save();
    return ctx.send(title ? "Guess song band bhai sahi jawab tha " + title : "Bhai abhi guess song nahi chal raha");
  });

  // ---------- emoji story ----------
  cmd("emojistory", "fun", "emoji kahani chain shuru karo", (ctx) => {
    const g = state(ctx);
    g.emojiStory = { parts: [pick(emojiStarts)], contributors: {} };
    save();
    return ctx.send("EMOJI STORY shuru bhaiyo\n" + g.emojiStory.parts[0] +
      "\nAb har banda sirf emoji bhej kar kahani aage barhaye\nKhatam karni ho to " + prefix() + "storyend likho");
  });
  cmd("storyend", "fun", "emoji kahani khatam karo", async (ctx) => {
    const g = state(ctx);
    const story = g.emojiStory;
    delete g.emojiStory;
    if (!story) return ctx.send("Bhai abhi emoji story nahi chal rahi");
    const ids = Object.keys(story.contributors || {});
    ids.forEach((id) => { user(id).balance += 100; });
    save();
    const names = ids.length ? await getUserNames(ctx.api, ids) : {};
    return ctx.send("EMOJI STORY KHATAM\n" + story.parts.join(" ") +
      (ids.length ? "\nKahani banane walay " + ids.map((id) => names[id]).join(" ") +
        "\nHar ek ko inaam " + money(100) : "\nKisi ne kahani aage nahi barhai bhai"));
  });

  // ---------- group game random start ----------
  cmd("groupgame", "fun", "koi bhi group game random shuru karo", async (ctx) => {
    const games = ["roastbattle", "memebattle", "truthdare", "quizchain",
      "luckydraw", "guesssong", "emojistory", "coupledaily"];
    const chosen = pick(games);
    await ctx.send("GROUP GAME shuru bhaiyo aaj ka game hai " + chosen);
    if (chosen === "roastbattle") return startBattle(ctx, "roast");
    if (chosen === "memebattle") return startBattle(ctx, "meme");
    if (chosen === "truthdare") return nextTruthDare(ctx);
    if (chosen === "quizchain") return nextQuiz(ctx, true);
    const handler = deps.commands && deps.commands[chosen] && deps.commands[chosen].handler;
    if (handler) return handler(ctx);
    return ctx.send("Bhai game shuru nahi ho saka dobara try karo");
  });
  cmd("games", "fun", "saare group games ki list", (ctx) => ctx.send([
    "GROUP GAMES",
    prefix() + "groupgame",
    prefix() + "roastbattle",
    prefix() + "memebattle",
    prefix() + "truthdare",
    prefix() + "quizchain",
    prefix() + "coupledaily",
    prefix() + "topchatter",
    prefix() + "luckydraw",
    prefix() + "guesssong",
    prefix() + "emojistory",
  ].join("\n")));

  // ---------- plain message games hook ----------
  async function handlePlain(ctx, body) {
    const text = String(body || "").trim();
    const low = text.toLowerCase();
    const g = state(ctx);

    if (g.battle) {
      const m = low.match(/^(?:vote\s*)?([12])$/);
      if (m) { await castVote(ctx, parseInt(m[1], 10)); return true; }
    }
    if (g.lucky && /^(join|shaamil|shamil)$/i.test(text)) {
      if (!g.lucky.joined.includes(ctx.senderId)) g.lucky.joined.push(ctx.senderId);
      save();
      await ctx.send("Tum lucky draw mein shaamil ho gaye bhai\nKul " + g.lucky.joined.length + " banday shaamil hain");
      return true;
    }
    if (g.quizChain && /^[A-Da-d]$/.test(text)) {
      const chain = g.quizChain;
      const item = quizQuestions[chain.qi];
      if (chain.answered[ctx.senderId]) {
        await ctx.send("Bhai tum is round ka jawab de chuke ho");
        return true;
      }
      chain.answered[ctx.senderId] = text.toUpperCase();
      if ("ABCD".indexOf(text.toUpperCase()) === item.a) {
        chain.scores[ctx.senderId] = (chain.scores[ctx.senderId] || 0) + 1;
        save();
        const names = await getUserNames(ctx.api, [ctx.senderId]);
        await ctx.send("Sahi jawab " + names[ctx.senderId] + " bhai\nTumhare sahi jawab " + chain.scores[ctx.senderId]);
        await nextQuiz(ctx, false);
      } else {
        save();
        await ctx.send("Ghalat jawab bhai doosron ko mauqa do");
      }
      return true;
    }
    if (g.tdChain && /^(next|agla|done|ho gaya)$/i.test(text)) {
      await nextTruthDare(ctx);
      return true;
    }
    if (g.guessSong) {
      const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
      const answer = norm(g.guessSong.title);
      const guess = norm(text);
      if (guess && (guess.includes(answer) || answer.includes(guess) && guess.length >= 4)) {
        const title = g.guessSong.title;
        delete g.guessSong;
        user(ctx.senderId).balance += 400;
        save();
        const names = await getUserNames(ctx.api, [ctx.senderId]);
        await ctx.send("Sahi guess " + names[ctx.senderId] + " bhai\nGaana tha " + title +
          "\nInaam " + money(400) + " mil gaya");
        return true;
      }
    }
    if (g.emojiStory && /^[\p{Extended_Pictographic}\uFE0F\u200D\s]+$/u.test(text) && text.length <= 40) {
      g.emojiStory.parts.push(text);
      g.emojiStory.contributors[ctx.senderId] = (g.emojiStory.contributors[ctx.senderId] || 0) + 1;
      save();
      if (g.emojiStory.parts.length % 5 === 0) {
        await ctx.send("Kahani ab tak\n" + g.emojiStory.parts.join(" "));
      }
      return true;
    }
    return false;
  }

  return { handlePlain, finishBattle, drawLucky };
}

module.exports = { registerGames };
