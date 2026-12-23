// NOTEX BOT v4.5.0 - Professional Messenger Bot
// Owner: 𝙉𝙊𝙏𝙀𝙓 🖤 | English replies, desi galian | Prefix: -
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const login = require("@nirzon-islam/omega-fca");
const config = require("./config.json");
const langpel = require("./langpel");
const { englishify } = require("./english");

const VERSION = "4.5.0";
const OWNER_NAME = config.owner || "𝙉𝙊𝙏𝙀𝙓 🖤";
const OWNER_ID = String(config.ownerId || "");
const startTime = Date.now();
const fightThreads = new Set();
const nameCache = new Map();
const stats = { messages: 0, commands: 0, started: new Date().toISOString() };

// ---------- local database (data.json) ----------
const DATA_FILE = path.join(__dirname, "data.json");
let db = { users: {}, threads: {}, admins: [], banned: [], prefix: config.prefix || "-" };
try {
  if (fs.existsSync(DATA_FILE)) db = Object.assign(db, JSON.parse(fs.readFileSync(DATA_FILE, "utf8")));
} catch (e) { console.error("data.json parhne mein masla, nayi file banegi:", e.message); }
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { fs.writeFileSync(DATA_FILE + ".tmp", JSON.stringify(db, null, 2)); fs.renameSync(DATA_FILE + ".tmp", DATA_FILE); }
    catch (e) { console.error("data save fail:", e.message); }
  }, 300);
}
function user(id) {
  id = String(id);
  if (!db.users[id]) db.users[id] = { balance: 1000, bank: 0, xp: 0, level: 1, daily: 0, work: 0, beg: 0, notes: [], todos: [], wins: 0, losses: 0 };
  return db.users[id];
}
function thread(id) {
  id = String(id);
  if (!db.threads[id]) db.threads[id] = {};
  const t = db.threads[id];
  if (t.rules === undefined) t.rules = "";
  if (t.welcome === undefined) t.welcome = "";
  if (t.welcomeOn === undefined) t.welcomeOn = true;
  if (t.botOn === undefined) t.botOn = true;
  if (t.muted === undefined) t.muted = false;
  if (t.antilink === undefined) t.antilink = false;
  if (t.antispam === undefined) t.antispam = false;
  if (t.badwords === undefined) t.badwords = false;
  if (t.locked === undefined) t.locked = false;
  if (!t.autoreplies || typeof t.autoreplies !== "object") t.autoreplies = {};
  if (!t.strikes || typeof t.strikes !== "object") t.strikes = {};
  return t;
}
const spamTrack = new Map(); // thread:sender -> [timestamps]
const spamMuted = new Map(); // thread:sender -> until ms
const prefix = () => db.prefix || "-";
const isOwner = (id) => String(id) === OWNER_ID;
const isAdmin = (id) => isOwner(id) || (config.adminIds || []).map(String).includes(String(id)) || db.admins.includes(String(id));

// ---------- owner protection ----------
// Achi cheezon mein owner ko mention karke har koi command de sakta hai
// (love, hug, ship, shadi, king, izzat, dosti waghera). Sirf gandi cheezon
// mein owner par command block hai aur bot sirf "he's the Owner" likhta hai.
// Owner khud apne upar jo chahe chala sakta hai.
const OWNER_GUARD_TEXT = "he's the Owner";
const OWNER_DIRTY_COMMANDS = new Set([
  "pel", "pelurdu", "pelpunjabi", "pelroman", "loop", "raid", "fyt",
  "voicegalian", "voiceroast", "roast", "roastauto", "fuck", "slap",
  "butslap", "trash", "toilet", "kick", "ban", "warn", "suspend",
  "nickname", "rob", "jail", "wanted", "villain", "divorce",
  "screenshotroast", "ssroast", "photomeme", "memephoto",
  "memecaption", "caption", "chorpakro", "removeadmin", "unsend",
  "delete", "off", "out", "stop",
  // bakchodi pack ki gandi wali
  "beizzati", "troll", "dushmani", "breakup", "barbaadi", "chor",
  "gareeb", "mareez",
]);
function ownerMentioned(event) {
  return !!(OWNER_ID && event && event.mentions &&
    Object.keys(event.mentions).map(String).includes(OWNER_ID));
}
function ownerReplied(event) {
  return !!(OWNER_ID && event && event.messageReply &&
    String(event.messageReply.senderID || "") === OWNER_ID);
}
function ownerNameInText(text) {
  return /\b(salman|notex)\b/i.test(String(text || ""));
}
function ownerTargeted(event, argText) {
  if (!OWNER_ID) return false;
  if (ownerMentioned(event) || ownerReplied(event)) return true;
  return new RegExp("(^|\\D)" + OWNER_ID + "(\\D|$)").test(String(argText || ""));
}
function isAbuseText(text) {
  const low = " " + String(text || "").toLowerCase() + " ";
  return triggerWords.some((w) => low.includes(w)) || langpel.isAbuseText(text);
}
// Gandi command owner par hai ya kisi command mein owner ko gali di gayi hai.
function ownerDirtyCommand(name, event, argText) {
  if (!OWNER_ID) return false;
  const targeted = ownerTargeted(event, argText) || ownerNameInText(argText);
  if (!targeted) return false;
  if (name === "gadmin") return /\bremove\b/i.test(String(argText || ""));
  return OWNER_DIRTY_COMMANDS.has(name) || isAbuseText(argText);
}
function sendOwnerGuard(api, threadId) {
  return sendRawOne(api, threadId, OWNER_GUARD_TEXT, null);
}

// ---------- helpers ----------
const rnd = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const money = (n) => "Rs " + Number(n).toLocaleString("en-PK");
function uptimeText() {
  const s = Math.floor((Date.now() - startTime) / 1000);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return (d ? d + " days " : "") + h + " hours " + m + " minutes " + (s % 60) + " seconds";
}
function loadAppState() {
  const file = path.join(__dirname, config.appStateFile || "account.txt");
  if (!fs.existsSync(file)) { console.error("account.txt nahi mili. Cookies wali file is folder mein rakho."); process.exit(1); }
  const data = JSON.parse(fs.readFileSync(file, "utf8").trim());
  if (data && Array.isArray(data.cookies)) {
    return data.cookies.map((c) => ({ key: c.name, value: c.value, domain: String(c.domain || "").replace(/^\./, ""), path: c.path || "/", hostOnly: !!c.hostOnly, creation: Date.now(), lastAccessed: Date.now() }));
  }
  return data;
}
function safeCalc(expr) {
  // Safe parser, koi eval nahi. Sirf number aur + - * / % ( ) chalte hain.
  const text = String(expr || "").replace(/\s+/g, "");
  if (!text || text.length > 80 || !/^[\d.+\-*/()%]+$/.test(text)) return null;
  let pos = 0;
  function parseExpr() {
    let v = parseTerm();
    while (text[pos] === "+" || text[pos] === "-") { const op = text[pos++]; const r = parseTerm(); v = op === "+" ? v + r : v - r; }
    return v;
  }
  function parseTerm() {
    let v = parseFactor();
    while (text[pos] === "*" || text[pos] === "/" || text[pos] === "%") {
      const op = text[pos++]; const r = parseFactor();
      if ((op === "/" || op === "%") && r === 0) throw new Error("zero");
      v = op === "*" ? v * r : op === "/" ? v / r : v % r;
    }
    return v;
  }
  function parseFactor() {
    if (text[pos] === "+") { pos++; return parseFactor(); }
    if (text[pos] === "-") { pos++; return -parseFactor(); }
    if (text[pos] === "(") { pos++; const v = parseExpr(); if (text[pos] !== ")") throw new Error("paren"); pos++; return v; }
    const m = text.slice(pos).match(/^\d+(\.\d+)?/);
    if (!m) throw new Error("number");
    pos += m[0].length;
    let v = parseFloat(m[0]);
    if (text[pos] === "%" && !/[\d(]/.test(text[pos + 1] || "")) { pos++; v = v / 100; }
    return v;
  }
  try {
    const val = parseExpr();
    if (pos !== text.length || !isFinite(val)) return null;
    return Math.round(val * 1e10) / 1e10;
  } catch { return null; }
}

// ---------- content ----------
const jokes = [
  "Teacher: If you eat 2 of 5 mangoes, what is left? Student: The peels and the seeds, sir.",
  "Doctor: You badly need rest. Patient: Then send the bill slowly too.",
  "My phone said 1 percent battery. I said one more video. Phone said goodbye.",
  "Friend: I cannot sleep. Other friend: Take a loan, sleep and peace both will leave.",
  "Student: Sir, the dog ate my homework. Teacher: Where is the dog? Student: Digested with the homework.",
];
const shayari = [
  "Dil ki baat labon par laana mushkil hai, har zakham ko sab ko dikhana mushkil hai.",
  "Waqt ne sikha diya hai khamoshi ka hunar, ab har baat par jawab nahi dete.",
  "Mohabbat mein nahi hai farq jeene aur marne ka, usi ko dekh kar jeete hain jis kaafir pe dam nikle.",
  "Hazaaron khwahishen aisi ke har khwahish pe dam nikle, bahut nikle mere armaan lekin phir bhi kam nikle.",
  "Dard ho dil mein to dawa keejiye, dil hi jab dard ho to kya keejiye.",
  "Khudi ko kar buland itna ke har taqdeer se pehle, Khuda bande se khud poochhe bata teri raza kya hai.",
];
const quotes = [
  "Work so quietly that success makes the noise.",
  "Everyone gets their time, patience and hard work are the condition.",
  "The one who falls and stands again is the real winner.",
  "Knowledge is wealth that grows when you share it.",
  "If you want a better tomorrow, do not waste today.",
  "Those who give up never reach the destination.",
];
const facts = [
  "Honey never spoils, thousand year old honey can still be eaten.",
  "An octopus has three hearts.",
  "The strongest bone in the human body is the thigh bone.",
  "On the moon your weight is one sixth of Earth.",
  "The longest wall in the world is in China, about 21000 kilometers.",
  "A person takes about 20000 breaths in a day.",
];
const truths = ["Tell your most embarrassing moment.", "When did you last lie and why?", "Who is your biggest crush in this group, say the name.", "What was the last word in your search history?", "Have you ever shared a friend secret? Tell the truth."];
const dares = ["Send your funniest selfie in the group.", "Write every message backwards for the next 5 minutes.", "Call a friend and only say meow.", "Keep your nickname as I Am Pappu for 1 hour.", "Praise yourself for 30 seconds without stopping."];
const wyr = ["Always tell the truth or always catch a lie?", "Rich but alone, or poor with friends?", "Fly or become invisible?", "One week without mobile, or one week without friends?", "Every food sweet, or every food salty?"];
const eightBall = ["Yes, absolutely.", "No, not at all.", "Maybe, time will tell.", "Yes, but you will have to work hard.", "It looks difficult.", "Definitely yes, trust it.", "Not now, be patient.", "The answer is in your heart."];
const funnyLines = ["You are so funny that people laugh at your face, no joke needed.", "Listening to you feels like the brain is on leave and the tongue is doing overtime.", "You are so slow that a turtle overtakes you and looks back.", "You are that friend who is invited so the food finishes.", "When you speak it feels like a broken radio, sound yes meaning no."];
const ownerLines = ["Owner is NOTEX, speak with respect or I will roast you.", "My owner is NOTEX, everyone else is a guest here.", "NOTEX rules here, whoever fights him fights me."];
const achiLines = ["May Allah keep you happy, you are a good person.", "Work hard, success will be yours in sha Allah.", "Friends like you are found by lucky people.", "A real friend stands in trouble, you look like that friend."];
const triggerWords = ["bc","mc","bhenchod","madarchod","chutiya","gandu","harami","kutta","suar","randi","phudi","lun","gaand","tatti","bhosdi","lodu","jhantu","chinal","dalal","hijra","namard","beghairat","zalil","kamina","ullu","bewakoof","jahil","gawar","nalayak","nikamma","phattu","darpok","bhagoda","chor","dhokebaaz","jhoota","makkar","fitna","shaitaan","iblis","lanat","thoo","bakwas","faltu","wahiyat","ghatiya","neech","kameena","badmash","lafanga","awara","sharabi","nashedi","juaari","satbaaz","tharki","hawasi","kameeni","badtameez","badzubaan","munhphat","akdu","magroor","ghamandi","zalim","sitamgar","qatil","khooni","daku","lutera","thag","fraud","dhongi","pakhandi","munafiq","kaafir","murtad","gustakh","beadab","baya","chamcha","talwa","girgit","saamp","bichhu","kida","keeda","machhar","makhi","gandagi","kachra","kooda","gutter","naala","badboo","sada","gala","basi","kharab","toota","phoota","ujda","barbaad","tabah","fanaa","mitti","raakh","dhuaan","aag","shola","bijli","toofaan","zalzala","sailaab","qayamat","jahannam","dozakh","azaab","saza","qaid","zanjeer","phansi","sooli","qabar","kafan","janaza","mayyat","laash","murda","bhoot","chudail","jin","pari","dev","rakshas","asur","daanav","haiwaan","janwar","darinda","bhediya","lomdi","geedar","bandar","langoor","gadha","khachar","ghoda","bail","bhains","bakra","murga","kabootar","kawwa","ullu","chamgadar","chuha","billaa","kutta","pilla"];
const femaleNames = new Set(["nora","sweetiie","sweetie","alizey","rimsha","amrpali","jannat","aisha","ayesha","fatima","zainab","maryam","maria","sana","hira","iqra","mahnoor","noor","ayza","aliza","anaya","areeba","arooj","asma","bushra","dania","eman","emaan","farah","fariha","hania","hiba","hoor","ifra","imama","irum","javeria","kanwal","khadija","kinza","komal","laiba","maham","mahira","malaika","manahil","mehak","mehwish","minahil","misha","momal","munazza","nadia","naila","nazia","neha","nida","nimra","noreen","pari","rabia","raheela","ramsha","rida","rimsha","roshni","rubab","rukhsar","saba","sabina","sadia","safa","saima","sajal","salma","samina","samra","sanam","sania","sara","sarah","sehrish","shabana","shagufta","shaista","shama","shazia","shiza","sidra","simra","sobia","sonia","sumbal","sundas","tabassum","tahira","tania","tayyaba","tooba","urooj","uzma","warda","wajiha","yumna","zahra","zainab","zakia","zara","zareen","zarnab","zeenat","zoya","zunaira","priya","pooja","neha","kavita","anjali","deepika","kajal","komal","payal","rani","rekha","seema","shilpa","simran","sonam","sunita","usha","vandana","geeta","meena","radha","sita","gita","lata","asha","kiran","mala","nisha","ritu","sarita","shanti","suman","tara","uma","veena","vidya","yashoda","chudail","bandi","larki","ladki","aurat","baji","api","didi","behen","behn"]);
function detectGender(name, extraText) {
  const extra = " " + String(extraText || "").toLowerCase() + " ";
  if (/( bandi | larki | ladki | female | she | her | aurat | baji )/.test(extra)) return "female";
  if (/( banda | larka | ladka | male | he | him | bhai )/.test(extra)) return "male";
  const first = String(name || "").toLowerCase().replace(/[^a-z]/g, "");
  if (femaleNames.has(first)) return "female";
  if (/(a|i|ee|ya|na|ra|ma|ta|sha)$/.test(first) && ["nora","sana","hira","zara","sara","maria","rida","saba","hiba","noor"].includes(first)) return "female";
  return "male";
}
// Maa ya behn sirf ek har paragraph mein, har dafa naya andaaz, chota paragraph
triggerWords.push("madarchod","bhenchod","behenchod","bhen ke","maa ke","maa ki","behn ki","phuddi","phudda","kanjri","gashti","chut","lund","gaand","tatti","bhosdike","bhosdi ke","haramzade","haramzada","kamine","kutte","kutti","suar ke","randi ke","chinal","dalal","hijre","namard","beghairat","zaleel","kamina","ullu ke","bewakoof","jahil","gawar","nalayak","nikamma","phattu","darpok","bhagoda","chor","jhoota","makkar","fitna","shaitaan","lanat","thoo","bakwas","ghatiya","neech","badmash","lafanga","awara","sharabi","nashedi","tharki","badtameez","badzubaan","akdu","magroor","zalim","daku","thag","fraud","munafiq","chamcha","saamp","bichhu","keeda","machhar","makhi","gandagi","kachra","gutter","naala","badboo","barbaad","tabah","qabar","kafan","janaza","laash","murda","bhoot","chudail","rakshas","haiwaan","janwar","darinda","bhediya","lomdi","bandar","langoor","gadha","ghoda","bhains","bakra","murga","kabootar","kawwa","chuha","pilla","salya","puttra","dhakkana","keereya","badrooha","khopdi","bhonkan","fitneya","choor","raajeya","badshaha","gawara","bachya","bachiye","deya","diya","pain da","kanjri deya","gashti deya","teri maa","teri behn","tera lun","maa chud","behn chud","chutiya","gandu","lodu","jhantu");
const pelMale = [
"Oye madarchod teri bakwas sun ke dimagh ghoom gaya hai. Tu gutter ka keeda hai jo har jagah gandagi phelata hai. Apni gaand sambhal ke baith warna pel pel ke tera bhoosa nikaal dunga",
"Abay bhenchod keyboard ka sher bana phirta hai. Saamne aaye to teri taangein kaanp jayengi aur munh se awaaz nahi niklegi. Chup chaap kone mein ghus ja warna sab ke saamne zaleel kar dunga",
"Oye chutiya harami teri shakal dekh ke hi log rasta badal lete hain. Teri zubaan se badboo aati hai aur dimagh bilkul khaali hai. Dobara bakwas ki to kaan garam kar dunga",
"Sun be gandu suar peeche se bhonkna band kar. Himmat hai to saamne aa ke bol warna apni auqaat mein reh. Museebat dekh ke sab se pehle bhaagne wala tu hi hota hai",
"Abay madarchod tu woh banda hai jisay dost bhi mazaaq urane ke liye bulate hain. Teri akad sirf message tak hai asal mein tu bheegi billi hai. Dobara munh khola to poori kundli khol dunga",
"Oye bhosdi walay teri har baat mein gandagi bhari hai. Ghar walay bhi tujhe bardasht nahi karte aur dost peeche hanste hain. Munh band rakh warna pelai pakki hai",
"Sun be lodu jhantu tera dimagh ghutno mein hai. Samajhdaari tujh se koson door hai aur sharam kabhi paas se nahi guzri. Chup ho ja warna aisi sunaunga ke rona aa jayega",
"Abay harami kutte jahan jata hai wahan fasaad phelata hai. Teri sohbat hi kharab hai is liye log tujh se door rehte hain. Harkatein sudhaar warna group se bahar phenk diya jayega",
"Oye madarchod namard tu zindagi mein kuch kar nahi saka is liye doosron par bhonkta hai. Hasad teri rag rag mein bhara hai. Apna ilaaj kara warna ye pelai roz milegi",
"Sun be chutiya dalal teri fitrat hi bechne wali hai. Tu dost bhi bech deta hai aur izzat bhi bech deta hai. Tujh par bharosa karne wala khud bewakoof hai",
"Abay bhenchod tharki teri nazar bhi gandi hai aur niyat bhi gandi hai. Group mein sharafat se reh warna pelai ke saath bahar bhi jayega. Samajh gaya to chup kar ja",
"Oye beghairat harami tujhe sharam naam ki cheez chhoo kar nahi guzri. Har roz nayi harkat karta hai aur har roz zaleel hota hai. Phir bhi sudharta nahi besharam kahin ka",
"Sun be nikamme madarchod kaam ka na kaaj ka dushman anaaj ka. Sirf khana aur bakwas yehi teri zindagi hai. Kuch kar le warna umar bhar aise hi pelega",
"Abay jahil gawar baat karne ka saleeqa seekh pehle. Teri zubaan se gutter ki badboo aati hai aur dimagh se khaali pan. Chup rehna hi tere liye behtar hai",
"Oye makkar harami teri chaalein sab samajhte hain. Meetha ban ke zeher ugalta hai tu har jagah. Dobara chaal chali to seedha pel dunga sab ke saamne",
"Sun be bhenchod fitna jahan tu hota hai wahan larai pakki hoti hai. Tu aman ka dushman hai aur fasaad ka dost hai. Group chor de warna nikaal diya jayega",
"Abay phattu madarchod bari bari baatein karta hai lekin asal mein khokhla dabba hai. Awaaz zyada hai aur dum kuch bhi nahi hai. Dobara munh khola to munh dikhane ke qabil nahi rahega",
"Oye kamina suar teri haisiyat makhi se zyada nahi hai. Idhar udhar bhinbhinata rehta hai aur sab ko tang karta hai. Ek thappad parega to saari akad hawa ho jayegi",
"Sun be harami bewakoof tera dimagh khaali dabba hai. Tu bolta hai to lagta hai gutter khul gaya hai. Apni zubaan sambhal warna jawab is se bhi bura hoga",
"Abay zaleel chutiya tu apne aap ko tees maar khan samajhta hai. Asal mein teri auqaat pair ki jooti jitni bhi nahi hai. Auqaat mein reh warna pel pel ke seedha kar dunga",
"Sun be madarchod teri maa ne tujhe paida karke khud sharminda hui hogi. Tu sirf peeche se bhonkta hai saamne aate hi dum daba leta hai. Dobara bola to sab ke saamne teri izzat utaar dunga",
"Oye behnchod teri behn bhi teri harkaton se tang aa chuki hogi. Tera dimagh khaali hai aur zubaan zeher se bhari hai. Samajh aa gayi ho to dafa ho ja yahan se",
"Abay harami teri maa ki izzat teri zubaan se roz neelam hoti hai. Tu doston ki peeth mein chhura ghonpne wala hai. Ye aakhri warning hai is ke baad seedhi pelai hogi",
"Sun be zaleel teri behn ka naam lete hue bhi tujhe sharam nahi aati. Tera munh khulta hai to lagta hai naali ka dhakkan khul gaya hai. Ab munh band kar warna pelai aur sakht hogi",
"Oye kutte ke pille teri maa ne tujhe insaan banana tha tu janwar ban gaya. Tu group mein sirf gandagi phailane aata hai. Aaj ke baad auqaat mein reh warna roz yehi milega",
"Abay beghairat teri behn ke saamne bhi tu aisi gandi harkatein karta hoga. Teri gandi soch teri shakl se zyada badsoorat hai. Apni hadd mein reh warna hadd tor dunga",
"Sun be dallay teri maa ki parwarish par tu roz kalank lagata hai. Tu hasad mein jalta hai aur doosron ki khushi se marta hai. Chup rehna seekh warna zaleel hota rahega",
"Oye suar ke bachay teri behn bhi tujhe bhai kehte hue darti hogi. Teri shakl par laanat aur harkaton par thoo hai. Chup kar ja warna group se bahar phenk diya jayega",
"Abay kamine teri maa ne doodh pilaya tha tu zeher ugalne laga hai. Tu sirf screen ke peeche sher hai asal mein chuha hai. Phir bakwas ki to jawab is se bhi bura hoga",
"Sun be namak haram teri behn ki izzat bhi teri wajah se kharab hoti hogi. Teri harkatein dekh kar kutta bhi sharma jaye. Munh sambhal warna zubaan kheench lunga",
"Oye gutter ke keere teri maa ka dil tere karname dekh kar rota hoga. Tu apne aap ko tees maar khan samajhta hai asal mein zero hai. Dobara bola to sab ke saamne teri izzat utaar dunga",
"Abay phattu teri behn tujh se zyada mard hai tu sirf munh chalata hai. Teri zubaan gutter hai aur dimagh kachre ka dabba hai. Samajh aa gayi ho to dafa ho ja yahan se",
"Sun be laanti teri maa ne tujhe akal di thi tu ne bech khayi hai. Tu kaam ka na kaaj ka sirf bakwas ka badshah hai. Ye aakhri warning hai is ke baad seedhi pelai hogi",
"Oye haram khor teri behn bhi teri soorat dekh kar munh pher leti hogi. Teri baaton mein dum nahi sirf badboo hai. Ab munh band kar warna pelai aur sakht hogi",
"Abay zaleel insaan teri maa ki duaen bhi tere kaam nahi aati. Tu jahan khara hota hai wahan badboo pehle pohanch jati hai. Aaj ke baad auqaat mein reh warna roz yehi milega",
"Sun be besharam teri behn ke hisse ki sharam bhi tu kha gaya hai. Teri akad khokhli hai aur andar kuch bhi nahi hai. Apni hadd mein reh warna hadd tor dunga",
"Oye nikamme teri maa ne tujhe bojh samajh kar paala hoga. Tu har roz zaleel hota hai phir bhi sudharta nahi hai. Chup rehna seekh warna zaleel hota rahega",
"Abay tharki teri behn bhi teri nazar se mehfooz nahi hogi. Teri auqaat jooti ke neeche wali mitti jitni bhi nahi hai. Chup kar ja warna group se bahar phenk diya jayega",
"Sun be makkar teri maa ko bhi tu dhoka dene se baaz nahi aata. Tu jhoot bol bol kar apni asaliyat sab ko dikha chuka hai. Phir bakwas ki to jawab is se bhi bura hoga",
"Oye fitna teri behn bhi tere jhoot se tang aa gayi hogi. Tera koi usool nahi hai tu hawa ke saath palat jata hai. Munh sambhal warna zubaan kheench lunga",
"Sun be madarchod teri maa ne tujhe paida karke khud sharminda hui hogi. Tu sirf peeche se bhonkta hai saamne aate hi dum daba leta hai aur ye baat poora group jaanta hai. Dobara bola to sab ke saamne teri izzat utaar dunga",
"Oye behnchod teri behn bhi teri harkaton se tang aa chuki hogi. Tera dimagh khaali hai aur zubaan zeher se bhari hai aur teri yehi pehchan ban chuki hai. Samajh aa gayi ho to dafa ho ja yahan se",
"Abay harami teri maa ki izzat teri zubaan se roz neelam hoti hai. Tu doston ki peeth mein chhura ghonpne wala hai aur is par sab hanste hain. Ye aakhri warning hai is ke baad seedhi pelai hogi",
"Sun be zaleel teri behn ka naam lete hue bhi tujhe sharam nahi aati. Tera munh khulta hai to lagta hai naali ka dhakkan khul gaya hai aur tu phir bhi akad dikhata hai. Ab munh band kar warna pelai aur sakht hogi",
"Oye kutte ke pille teri maa ne tujhe insaan banana tha tu janwar ban gaya. Tu group mein sirf gandagi phailane aata hai aur ye baat poora group jaanta hai. Aaj ke baad auqaat mein reh warna roz yehi milega",
"Abay beghairat teri behn ke saamne bhi tu aisi gandi harkatein karta hoga. Teri gandi soch teri shakl se zyada badsoorat hai aur teri yehi pehchan ban chuki hai. Apni hadd mein reh warna hadd tor dunga",
"Sun be dallay teri maa ki parwarish par tu roz kalank lagata hai. Tu hasad mein jalta hai aur doosron ki khushi se marta hai aur is par sab hanste hain. Chup rehna seekh warna zaleel hota rahega",
"Oye suar ke bachay teri behn bhi tujhe bhai kehte hue darti hogi. Teri shakl par laanat aur harkaton par thoo hai aur tu phir bhi akad dikhata hai. Chup kar ja warna group se bahar phenk diya jayega",
"Abay kamine teri maa ne doodh pilaya tha tu zeher ugalne laga hai. Tu sirf screen ke peeche sher hai asal mein chuha hai aur ye baat poora group jaanta hai. Phir bakwas ki to jawab is se bhi bura hoga",
"Sun be namak haram teri behn ki izzat bhi teri wajah se kharab hoti hogi. Teri harkatein dekh kar kutta bhi sharma jaye aur teri yehi pehchan ban chuki hai. Munh sambhal warna zubaan kheench lunga",
"Oye gutter ke keere teri maa ka dil tere karname dekh kar rota hoga. Tu apne aap ko tees maar khan samajhta hai asal mein zero hai aur is par sab hanste hain. Dobara bola to sab ke saamne teri izzat utaar dunga",
"Abay phattu teri behn tujh se zyada mard hai tu sirf munh chalata hai. Teri zubaan gutter hai aur dimagh kachre ka dabba hai aur tu phir bhi akad dikhata hai. Samajh aa gayi ho to dafa ho ja yahan se",
"Sun be laanti teri maa ne tujhe akal di thi tu ne bech khayi hai. Tu kaam ka na kaaj ka sirf bakwas ka badshah hai aur ye baat poora group jaanta hai. Ye aakhri warning hai is ke baad seedhi pelai hogi",
"Oye haram khor teri behn bhi teri soorat dekh kar munh pher leti hogi. Teri baaton mein dum nahi sirf badboo hai aur teri yehi pehchan ban chuki hai. Ab munh band kar warna pelai aur sakht hogi",
"Abay zaleel insaan teri maa ki duaen bhi tere kaam nahi aati. Tu jahan khara hota hai wahan badboo pehle pohanch jati hai aur is par sab hanste hain. Aaj ke baad auqaat mein reh warna roz yehi milega",
"Sun be besharam teri behn ke hisse ki sharam bhi tu kha gaya hai. Teri akad khokhli hai aur andar kuch bhi nahi hai aur tu phir bhi akad dikhata hai. Apni hadd mein reh warna hadd tor dunga",
"Oye nikamme teri maa ne tujhe bojh samajh kar paala hoga. Tu har roz zaleel hota hai phir bhi sudharta nahi hai aur ye baat poora group jaanta hai. Chup rehna seekh warna zaleel hota rahega",
"Abay tharki teri behn bhi teri nazar se mehfooz nahi hogi. Teri auqaat jooti ke neeche wali mitti jitni bhi nahi hai aur teri yehi pehchan ban chuki hai. Chup kar ja warna group se bahar phenk diya jayega",
"Sun be makkar teri maa ko bhi tu dhoka dene se baaz nahi aata. Tu jhoot bol bol kar apni asaliyat sab ko dikha chuka hai aur is par sab hanste hain. Phir bakwas ki to jawab is se bhi bura hoga",
"Oye fitna teri behn bhi tere jhoot se tang aa gayi hogi. Tera koi usool nahi hai tu hawa ke saath palat jata hai aur tu phir bhi akad dikhata hai. Munh sambhal warna zubaan kheench lunga"
];
const pelFemale = [
"Oye randi bandi teri bakwas sun ke dimagh ghoom gaya hai. Tu har jagah gandagi phelati hai aur phir shareef banti hai. Apni auqaat mein reh warna pel pel ke seedhi kar dunga",
"Abay chinal keyboard ki sherni bani phirti hai. Saamne aaye to teri taangein kaanp jayengi aur munh se awaaz nahi niklegi. Chup chaap kone mein ghus ja warna sab ke saamne zaleel kar dunga",
"Oye harami bandi teri shakal dekh ke hi log rasta badal lete hain. Teri zubaan se badboo aati hai aur dimagh bilkul khaali hai. Dobara bakwas ki to kaan garam kar dunga",
"Sun be darpok bandi peeche se bhonkna band kar. Himmat hai to saamne aa ke bol warna apni auqaat mein reh. Museebat dekh ke sab se pehle bhaagne wali tu hi hoti hai",
"Abay randi wali harkatein band kar aur group mein sharafat se reh. Teri akad sirf message tak hai asal mein tu bheegi billi hai. Dobara munh khola to poori kundli khol dunga",
"Oye bhosdi wali teri har baat mein gandagi bhari hai. Ghar walay bhi tujhe bardasht nahi karte aur dost peeche hanste hain. Munh band rakh warna pelai pakki hai",
"Sun be jhantu bandi tera dimagh ghutno mein hai. Samajhdaari tujh se koson door hai aur sharam kabhi paas se nahi guzri. Chup ho ja warna aisi sunaunga ke rona aa jayega",
"Abay kamini harami jahan jati hai wahan fasaad phelati hai. Teri sohbat hi kharab hai is liye log tujh se door rehte hain. Harkatein sudhaar warna group se bahar phenk di jayegi",
"Oye zaleel bandi tu zindagi mein kuch kar nahi saki is liye doosron par bhonkti hai. Hasad teri rag rag mein bhara hai. Apna ilaaj kara warna ye pelai roz milegi",
"Sun be chinal teri harkatein sab ko pata hain. Idhar udhar munh maarti phirti hai aur phir shareef banti hai. Drama band kar warna asaliyat khol dunga",
"Abay tharki bandi teri nazar bhi gandi hai aur niyat bhi gandi hai. Group mein sharafat se reh warna pelai ke saath bahar bhi jayegi. Samajh gayi to chup kar ja",
"Oye beghairat bandi tujhe sharam naam ki cheez chhoo kar nahi guzri. Har roz nayi harkat karti hai aur har roz zaleel hoti hai. Phir bhi sudharti nahi besharam kahin ki",
"Sun be nikammi randi kaam ki na kaaj ki dushman anaaj ki. Sirf khana aur bakwas yehi teri zindagi hai. Kuch kar le warna umar bhar aise hi pelegi",
"Abay jahil gawar bandi baat karne ka saleeqa seekh pehle. Teri zubaan se gutter ki badboo aati hai aur dimagh se khaali pan. Chup rehna hi tere liye behtar hai",
"Oye makkar bandi teri chaalein sab samajhte hain. Meethi ban ke zeher ugalti hai tu har jagah. Dobara chaal chali to seedha pel dunga sab ke saamne",
"Sun be fitna bandi jahan tu hoti hai wahan larai pakki hoti hai. Tu aman ki dushman hai aur fasaad ki dost hai. Group chor de warna nikaal di jayegi",
"Abay phattu bandi bari bari baatein karti hai lekin asal mein khokhli hai. Awaaz zyada hai aur dum kuch bhi nahi hai. Dobara munh khola to munh dikhane ke qabil nahi rahegi",
"Oye ghatiya kutti teri haisiyat makhi se zyada nahi hai. Idhar udhar bhinbhinati rehti hai aur sab ko tang karti hai. Ek jhaapad parega to saari akad hawa ho jayegi",
"Sun be harami bewakoof bandi tera dimagh khaali dabba hai. Tu bolti hai to lagta hai gutter khul gaya hai. Apni zubaan sambhal warna jawab is se bhi bura hoga",
"Abay zaleel chinal tu apne aap ko bari cheez samajhti hai. Asal mein teri auqaat pair ki jooti jitni bhi nahi hai. Auqaat mein reh warna pel pel ke seedhi kar dunga",
"Sun be madarchod bandi teri maa ne tujhe paida karke khud sharminda hui hogi. Tu sirf peeche se bhonkti hai saamne aate hi dum daba leti hai. Dobara boli to sab ke saamne teri izzat utaar dunga",
"Oye behnchod bandi teri behn bhi teri harkaton se tang aa chuki hogi. Tera dimagh khaali hai aur zubaan zeher se bhari hai. Samajh aa gayi ho to dafa ho ja yahan se",
"Abay harami bandi teri maa ki izzat teri zubaan se roz neelam hoti hai. Tu doston ki peeth mein chhura ghonpne wali hai. Ye aakhri warning hai is ke baad seedhi pelai hogi",
"Sun be zaleel bandi teri behn ka naam lete hue bhi tujhe sharam nahi aati. Tera munh khulta hai to lagta hai naali ka dhakkan khul gaya hai. Ab munh band kar warna pelai aur sakht hogi",
"Oye kutti teri maa ne tujhe insaan banana tha tu janwar ban gayi. Tu group mein sirf gandagi phailane aati hai. Aaj ke baad auqaat mein reh warna roz yehi milega",
"Abay beghairat bandi teri behn ke saamne bhi tu aisi gandi harkatein karti hogi. Teri gandi soch teri shakl se zyada badsoorat hai. Apni hadd mein reh warna hadd tor dunga",
"Sun be dalli teri maa ki parwarish par tu roz kalank lagati hai. Tu hasad mein jalti hai aur doosron ki khushi se marti hai. Chup rehna seekh warna zaleel hoti rahegi",
"Oye suarni teri behn bhi tujhe behn kehte hue darti hogi. Teri shakl par laanat aur harkaton par thoo hai. Chup kar ja warna group se bahar phenk di jayegi",
"Abay kamini teri maa ne doodh pilaya tha tu zeher ugalne lagi hai. Tu sirf screen ke peeche sherni hai asal mein chuwi hai. Phir bakwas ki to jawab is se bhi bura hoga",
"Sun be namak haram bandi teri behn ki izzat bhi teri wajah se kharab hoti hogi. Teri harkatein dekh kar kutti bhi sharma jaye. Munh sambhal warna zubaan kheench lunga",
"Oye gutter ki keeri teri maa ka dil tere karname dekh kar rota hoga. Tu apne aap ko bari cheez samajhti hai asal mein zero hai. Dobara boli to sab ke saamne teri izzat utaar dunga",
"Abay phattu bandi teri behn tujh se zyada bahadur hai tu sirf munh chalati hai. Teri zubaan gutter hai aur dimagh kachre ka dabba hai. Samajh aa gayi ho to dafa ho ja yahan se",
"Sun be laanti bandi teri maa ne tujhe akal di thi tu ne bech khayi hai. Tu kaam ki na kaaj ki sirf bakwas ki malika hai. Ye aakhri warning hai is ke baad seedhi pelai hogi",
"Oye haram khor bandi teri behn bhi teri soorat dekh kar munh pher leti hogi. Teri baaton mein dum nahi sirf badboo hai. Ab munh band kar warna pelai aur sakht hogi",
"Abay zaleel bandi teri maa ki duaen bhi tere kaam nahi aati. Tu jahan khari hoti hai wahan badboo pehle pohanch jati hai. Aaj ke baad auqaat mein reh warna roz yehi milega",
"Sun be besharam bandi teri behn ke hisse ki sharam bhi tu kha gayi hai. Teri akad khokhli hai aur andar kuch bhi nahi hai. Apni hadd mein reh warna hadd tor dunga",
"Oye nikammi bandi teri maa ne tujhe bojh samajh kar paala hoga. Tu har roz zaleel hoti hai phir bhi sudharti nahi hai. Chup rehna seekh warna zaleel hoti rahegi",
"Abay tharki bandi teri behn bhi teri nazar se mehfooz nahi hogi. Teri auqaat jooti ke neeche wali mitti jitni bhi nahi hai. Chup kar ja warna group se bahar phenk di jayegi",
"Sun be makkar bandi teri maa ko bhi tu dhoka dene se baaz nahi aati. Tu jhoot bol bol kar apni asaliyat sab ko dikha chuki hai. Phir bakwas ki to jawab is se bhi bura hoga",
"Oye fitna bandi teri behn bhi tere jhoot se tang aa gayi hogi. Tera koi usool nahi hai tu hawa ke saath palat jati hai. Munh sambhal warna zubaan kheench lunga",
"Sun be madarchod bandi teri maa ne tujhe paida karke khud sharminda hui hogi. Tu sirf peeche se bhonkti hai saamne aate hi dum daba leti hai aur ye baat poora group jaanta hai. Dobara boli to sab ke saamne teri izzat utaar dunga",
"Oye behnchod bandi teri behn bhi teri harkaton se tang aa chuki hogi. Tera dimagh khaali hai aur zubaan zeher se bhari hai aur teri yehi pehchan ban chuki hai. Samajh aa gayi ho to dafa ho ja yahan se",
"Abay harami bandi teri maa ki izzat teri zubaan se roz neelam hoti hai. Tu doston ki peeth mein chhura ghonpne wali hai aur is par sab hanste hain. Ye aakhri warning hai is ke baad seedhi pelai hogi",
"Sun be zaleel bandi teri behn ka naam lete hue bhi tujhe sharam nahi aati. Tera munh khulta hai to lagta hai naali ka dhakkan khul gaya hai aur tu phir bhi akad dikhati hai. Ab munh band kar warna pelai aur sakht hogi",
"Oye kutti teri maa ne tujhe insaan banana tha tu janwar ban gayi. Tu group mein sirf gandagi phailane aati hai aur ye baat poora group jaanta hai. Aaj ke baad auqaat mein reh warna roz yehi milega",
"Abay beghairat bandi teri behn ke saamne bhi tu aisi gandi harkatein karti hogi. Teri gandi soch teri shakl se zyada badsoorat hai aur teri yehi pehchan ban chuki hai. Apni hadd mein reh warna hadd tor dunga",
"Sun be dalli teri maa ki parwarish par tu roz kalank lagati hai. Tu hasad mein jalti hai aur doosron ki khushi se marti hai aur is par sab hanste hain. Chup rehna seekh warna zaleel hoti rahegi",
"Oye suarni teri behn bhi tujhe behn kehte hue darti hogi. Teri shakl par laanat aur harkaton par thoo hai aur tu phir bhi akad dikhati hai. Chup kar ja warna group se bahar phenk di jayegi",
"Abay kamini teri maa ne doodh pilaya tha tu zeher ugalne lagi hai. Tu sirf screen ke peeche sherni hai asal mein chuwi hai aur ye baat poora group jaanta hai. Phir bakwas ki to jawab is se bhi bura hoga",
"Sun be namak haram bandi teri behn ki izzat bhi teri wajah se kharab hoti hogi. Teri harkatein dekh kar kutti bhi sharma jaye aur teri yehi pehchan ban chuki hai. Munh sambhal warna zubaan kheench lunga",
"Oye gutter ki keeri teri maa ka dil tere karname dekh kar rota hoga. Tu apne aap ko bari cheez samajhti hai asal mein zero hai aur is par sab hanste hain. Dobara boli to sab ke saamne teri izzat utaar dunga",
"Abay phattu bandi teri behn tujh se zyada bahadur hai tu sirf munh chalati hai. Teri zubaan gutter hai aur dimagh kachre ka dabba hai aur tu phir bhi akad dikhati hai. Samajh aa gayi ho to dafa ho ja yahan se",
"Sun be laanti bandi teri maa ne tujhe akal di thi tu ne bech khayi hai. Tu kaam ki na kaaj ki sirf bakwas ki malika hai aur ye baat poora group jaanta hai. Ye aakhri warning hai is ke baad seedhi pelai hogi",
"Oye haram khor bandi teri behn bhi teri soorat dekh kar munh pher leti hogi. Teri baaton mein dum nahi sirf badboo hai aur teri yehi pehchan ban chuki hai. Ab munh band kar warna pelai aur sakht hogi",
"Abay zaleel bandi teri maa ki duaen bhi tere kaam nahi aati. Tu jahan khari hoti hai wahan badboo pehle pohanch jati hai aur is par sab hanste hain. Aaj ke baad auqaat mein reh warna roz yehi milega",
"Sun be besharam bandi teri behn ke hisse ki sharam bhi tu kha gayi hai. Teri akad khokhli hai aur andar kuch bhi nahi hai aur tu phir bhi akad dikhati hai. Apni hadd mein reh warna hadd tor dunga",
"Oye nikammi bandi teri maa ne tujhe bojh samajh kar paala hoga. Tu har roz zaleel hoti hai phir bhi sudharti nahi hai aur ye baat poora group jaanta hai. Chup rehna seekh warna zaleel hoti rahegi",
"Abay tharki bandi teri behn bhi teri nazar se mehfooz nahi hogi. Teri auqaat jooti ke neeche wali mitti jitni bhi nahi hai aur teri yehi pehchan ban chuki hai. Chup kar ja warna group se bahar phenk di jayegi",
"Sun be makkar bandi teri maa ko bhi tu dhoka dene se baaz nahi aati. Tu jhoot bol bol kar apni asaliyat sab ko dikha chuki hai aur is par sab hanste hain. Phir bakwas ki to jawab is se bhi bura hoga",
"Oye fitna bandi teri behn bhi tere jhoot se tang aa gayi hogi. Tera koi usool nahi hai tu hawa ke saath palat jati hai aur tu phir bhi akad dikhati hai. Munh sambhal warna zubaan kheench lunga"
];

// Library 120 male aur 120 female tak barhai gayi hai.
// Neeche walay hisay mila kar har paragraph alag banta hai.
(function expandPel() {
  const openM = ["Oye madarchod","Abay bhenchod","Sun be harami","Oye chutiya","Abay zaleel","Sun be kamine","Oye beghairat","Abay nikamme","Sun be phattu","Oye gutter ke keere","Abay tharki","Sun be makkar"];
  const midM = ["teri maa ki izzat teri zubaan se roz girti hai","teri behn bhi teri harkaton se tang hai","teri maa ne tujhe insaan banana tha tu janwar ban gaya","teri behn ke saamne bhi tu sharafat nahi dikhata","teri maa ka dil tere karname dekh kar rota hoga","teri behn tujh se zyada himmat wali hai"];
  const endM = ["tu sirf peeche se bhonkta hai saamne dum daba leta hai","tera dimagh khaali hai aur zubaan zeher se bhari hai","tu doston ki peeth mein chhura ghonpne wala hai","teri shakl par laanat aur harkaton par thoo hai","tu hasad mein jalta hai aur doosron ki khushi se marta hai","teri auqaat jooti ke neeche wali mitti jitni bhi nahi hai","tu kaam ka na kaaj ka sirf bakwas ka badshah hai","tera munh khulta hai to naali ka dhakkan khul jata hai","tu screen ke peeche sher hai asal mein chuha hai","teri akad khokhli hai andar kuch bhi nahi hai"];
  const closeM = ["dobara bola to sab ke saamne izzat utaar dunga","samajh aa gayi ho to dafa ho ja yahan se","ye aakhri warning hai is ke baad seedhi pelai hogi","ab munh band kar warna pelai aur sakht hogi","auqaat mein reh warna roz yehi milega","apni hadd mein reh warna hadd tor dunga"];
  for (let i = 0; i < 60; i++) {
    pelMale.push(openM[i % 12] + " " + midM[Math.floor(i / 10) % 6] + ". " + endM[i % 10] + " aur ye baat poora group jaanta hai. " + closeM[i % 6]);
  }
  const openF = ["Oye madarchod bandi","Abay bhenchod bandi","Sun be harami bandi","Oye chutiya bandi","Abay zaleel bandi","Sun be kamini bandi","Oye beghairat bandi","Abay nikammi bandi","Sun be phattu bandi","Oye gutter ki keeri bandi","Abay tharki bandi","Sun be makkar bandi"];
  const midF = ["teri maa ki izzat teri zubaan se roz girti hai","teri behn bhi teri harkaton se tang hai","teri maa ne tujhe insaan banana tha tu janwar ban gayi","teri behn ke saamne bhi tu sharafat nahi dikhati","teri maa ka dil tere karname dekh kar rota hoga","teri behn tujh se zyada himmat wali hai"];
  const endF = ["tu sirf peeche se bhonkti hai saamne dum daba leti hai","tera dimagh khaali hai aur zubaan zeher se bhari hai","tu doston ki peeth mein chhura ghonpne wali hai","teri shakl par laanat aur harkaton par thoo hai","tu hasad mein jalti hai aur doosron ki khushi se marti hai","teri auqaat jooti ke neeche wali mitti jitni bhi nahi hai","tu kaam ki na kaaj ki sirf bakwas ki rani hai","tera munh khulta hai to naali ka dhakkan khul jata hai","tu screen ke peeche sherni hai asal mein chuhiya hai","teri akad khokhli hai andar kuch bhi nahi hai"];
  const closeF = ["dobara boli to sab ke saamne izzat utaar dunga","samajh aa gayi ho to dafa ho ja yahan se","ye aakhri warning hai is ke baad seedhi pelai hogi","ab munh band kar warna pelai aur sakht hogi","auqaat mein reh warna roz yehi milega","apni hadd mein reh warna hadd tor dunga"];
  for (let i = 0; i < 60; i++) {
    pelFemale.push(openF[i % 12] + " " + midF[Math.floor(i / 10) % 6] + ". " + endF[i % 10] + " aur ye baat poora group jaanta hai. " + closeF[i % 6]);
  }
})();

// Lambi desi Punjabi mix sakht galian. Structure naam ke baad Oye se shuru,
// beech mein ajeeb o ghareeb scene, aakhir mein sakht bandish. Har jagah nayi.
// Library 200 male aur 200 female, saari unique, shuffle bag se repeat nahi hoti.
(function sakhtGalian() {
  const titleM = ["kanjri deya bachya","gashti deya puttra","phuddi deya dhakkana","lun fakir haramia","gaandu badmasha","chutiye badzubana","randi deya jammeya","kutti deya pilleya","suar deya bachya","beghairat badmaasha","namard nikammeya","tharki badnaseeba","makkar fitneya","zaleel badbakhta","haram khor dallaya","bhosdi deya keereya","gutter deya raajeya","phattu badshaha","jahil gawara","laanti badrooha"];
  const titleF = ["kanjri diye bachiye","gashti diye dhiye","phuddi diye dhakkaniye","chut fakir haramiye","gaandu badmashniye","chutiye badzubaniye","randi diye jammiye","kutti diye pilliye","suarni diye bachiye","beghairat badmashniye","nikammi badnaseebiye","tharki badbakhtiye","makkar fitniye","zaleel badroohiye","haram khor dalliye","bhosdi diye keeriye","gutter diye raaniye","phattu badshahniye","jahil gawarniye","laanti badbakhtiye"];
  const maaScene = [
    "teri maa di chut vich tractor da silencer ghusa ke dhuaan kadh dawan ga",
    "teri maa de phudde vich rickshaw da horn vajaa ke mohalla jaga dawan ga",
    "teri maa di shalwar vich munh ghusa ke billi wangu meow meow karaan ga",
    "teri maa de phudde utte bijli da meter la ke bill tere naam kadh dawan ga",
    "teri maa di chut vich cricket di ball phasa ke stadium vich chhakka maran ga",
    "teri maa de phudde vich gas cylinder da regulator fit karke chulha baal dawan ga",
    "teri maa di gaand vich mirchan bhar ke tujhe naachna sikha dawan ga",
    "teri maa de phudde vich school da basta lukaa ke master nu shikayat la dawan ga",
    "teri maa di chut vich paani di motor la ke kheton nu sailaab kar dawan ga",
    "teri maa de phudde utte apna naam likh ke bazaar vich board la dawan ga",
    "teri maa di shalwar vich sar ghusa ke apne aap nu gumshuda elaan kar dawan ga",
    "teri maa de phudde vich mobile charger la ke battery full kar dawan ga",
    "teri maa di chut vich chai di ketli rakh ke sab nu chai pila dawan ga",
    "teri maa de phudde vich train di patri vichhaa ke signal laal kar dawan ga",
    "teri maa di gaand utte dhol vaja ke baraat kadh dawan ga",
    "teri maa de phudde vich aata goondh ke rotiyan paka dawan ga",
    "teri maa di chut vich jhaadoo pher ke saara kachra tere munh te sutt dawan ga",
    "teri maa de phudde vich speaker la ke DJ wali raat bana dawan ga",
    "teri maa di shalwar da naada khol ke teri izzat hawa vich udaa dawan ga",
    "teri maa de phudde vich baraf di silli rakh ke thand paa dawan ga",
    "teri maa di chut vich kheer paka ke poore group nu khila dawan ga",
    "teri maa de phudde vich hathora maar ke keel thok dawan ga",
    "teri maa di gaand vich hawa bhar ke gubbara bana ke udaa dawan ga",
    "teri maa de phudde utte mehndi la ke dulhan bana dawan ga",
    "teri maa di chut vich duniya da naqsha bana ke rasta labh dawan ga"
  ];
  const behnScene = [
    "teri behn de phudde vich lun ghusa ke teri shaan mitti vich mila dawan ga",
    "teri behn di chut phaar ke tujhe khara tamasha vekhna paa dawan ga",
    "teri behn de school wale bag vich lun lukaa ke master de saamne khol dawan ga",
    "teri behn di shalwar vich munh ghusa ke apna naam bhool jawan ga",
    "teri behn de phudde utte taxi da meter chala ke kiraya tere ton wasool karaan ga",
    "teri behn di chut vich garam samosa rakh ke chutney naal kha jawan ga",
    "teri behn di gaand maar ke us nu group di mashoor bandi bana dawan ga",
    "teri behn de phudde vich cricket da bat ghusa ke century maar dawan ga",
    "teri behn di chut vich doodh ubal ke kheer bana dawan ga",
    "teri behn de phudde utte poster la ke gali gali elaan kar dawan ga",
    "teri behn di shalwar da naada kheench ke teri naak katwa dawan ga",
    "teri behn de phudde vich ghanti vaja ke school di chhutti karwa dawan ga",
    "teri behn di chut vich barish da paani bhar ke machhliyan paal dawan ga",
    "teri behn de phudde vich sui dhaga la ke phata hoya muqaddar see dawan ga",
    "teri behn di gaand utte tabla vaja ke mehfil jama dawan ga",
    "teri behn de phudde vich aalu bhar ke pakoray tal dawan ga",
    "teri behn di chut vich surang khod ke doosre sheher nikal jawan ga",
    "teri behn de phudde utte bijli di taar la ke bulb jala dawan ga",
    "teri behn di shalwar vich sar lukaa ke police ton bach jawan ga",
    "teri behn de phudde vich phool sajaa ke bahaar le aawan ga",
    "teri behn di chut vich dahi jamaa ke lassi bana dawan ga",
    "teri behn de phudde vich keel thok ke tasveer tang dawan ga",
    "teri behn di gaand vich hawa bhar ke cycle chala dawan ga",
    "teri behn de phudde utte haldi la ke mayoun bitha dawan ga",
    "teri behn di chut vich chabi ghumaa ke taala khol dawan ga"
  ];
  const midM = [
    "tu sara din ghar di bijli bacha ke behn di penti khareedan wala banda hai",
    "tu kha ke kheer te phir bakwas karan wala kanjri da bachya hai",
    "teri zubaan naali hai te dimagh kachre da dabba hai",
    "tu peeche ton bhonkda hai saamne aande hi dum dabaa lenda hai",
    "teri akad khokhli hai andar sirf hawa bhari hai",
    "tu dostan di peeth vich chhura ghonpan wala harami hai",
    "teri shakl vekh ke kutta vi munh pher lenda hai",
    "tu kaam da na kaaj da sirf bakwas da badshah hai",
    "teri harkatan te thoo hai te shakl te laanat hai",
    "tu hasad vich sarda hai te doojeyan di khushi vekh ke marda hai",
    "teri auqaat jooti de thalle wali mitti jinni vi nahi hai",
    "tu screen de peeche sher hai asal vich chuha hai",
    "tera munh khulda hai te lagda hai gutter da dhakkan khul gaya hai",
    "tu jhoot bol bol ke apni asaliyat sab nu dikha chuka hai",
    "teri gandi soch teri shakl ton zyada badsoorat hai",
    "tu har roz zaleel honda hai phir vi sudharda nahi hai",
    "tera koi usool nahi tu hawa de naal palat janda hai",
    "tu group vich sirf gandagi phailan aanda hai",
    "teri baatan vich dum nahi sirf badboo hai",
    "tu apne aap nu tees maar khan samajhda hai asal vich zero hai"
  ];
  const midF = [
    "tu sara din ghar di bijli bacha ke behn di penti khareedan wali bandi hai",
    "tu kha ke kheer te phir bakwas karan wali kanjri di bachi hai",
    "teri zubaan naali hai te dimagh kachre da dabba hai",
    "tu peeche ton bhonkdi hai saamne aande hi dum dabaa lendi hai",
    "teri akad khokhli hai andar sirf hawa bhari hai",
    "tu dostan di peeth vich chhura ghonpan wali harami hai",
    "teri shakl vekh ke kutti vi munh pher lendi hai",
    "tu kaam di na kaaj di sirf bakwas di rani hai",
    "teri harkatan te thoo hai te shakl te laanat hai",
    "tu hasad vich sardi hai te doojeyan di khushi vekh ke mardi hai",
    "teri auqaat jooti de thalle wali mitti jinni vi nahi hai",
    "tu screen de peeche sherni hai asal vich chuhiya hai",
    "tera munh khulda hai te lagda hai gutter da dhakkan khul gaya hai",
    "tu jhoot bol bol ke apni asaliyat sab nu dikha chuki hai",
    "teri gandi soch teri shakl ton zyada badsoorat hai",
    "tu har roz zaleel hondi hai phir vi sudhardi nahi hai",
    "tera koi usool nahi tu hawa de naal palat jandi hai",
    "tu group vich sirf gandagi phailan aandi hai",
    "teri baatan vich dum nahi sirf badboo hai",
    "tu apne aap nu bari cheez samajhdi hai asal vich zero hai"
  ];
  const closeM = [
    "jaldi likh nahi te agli pelai is ton vi gandi hovegi",
    "dobara bolya te sab de saamne teri izzat utaar dawan ga",
    "auqaat vich reh nahi te roz eh gaaliyan khayenga",
    "samajh aa gayi hai te dafa ho ja ithon",
    "eh aakhri warning hai is ton baad seedhi pelai hovegi",
    "apni hadd vich reh nahi te hadd tor dawan ga",
    "munh band kar nahi te zubaan kheench lawan ga",
    "chup kar ja nahi te group ton bahar sutt ditta jayenga"
  ];
  const closeF = [
    "jaldi likh nahi te agli pelai is ton vi gandi hovegi",
    "dobara boli te sab de saamne teri izzat utaar dawan ga",
    "auqaat vich reh nahi te roz eh gaaliyan khayengi",
    "samajh aa gayi hai te dafa ho ja ithon",
    "eh aakhri warning hai is ton baad seedhi pelai hovegi",
    "apni hadd vich reh nahi te hadd tor dawan ga",
    "munh band kar nahi te zubaan kheench lawan ga",
    "chup kar ja nahi te group ton bahar sutt ditti jayengi"
  ];
  pelMale.length = 0; pelFemale.length = 0;
  for (let i = 0; i < 200; i++) {
    const maa = maaScene[i % 25];
    const behn = behnScene[(i * 11 + 3) % 25];
    const band = Math.floor(i / 25);
    pelMale.push("Oye " + titleM[(i * 7) % 20] + " " + maa + " oye " + behn + " " +
      midM[(band * 3 + i) % 20] + " " + closeM[band % 8]);
    pelFemale.push("Oye " + titleF[(i * 7) % 20] + " " + maa + " oye " + behn + " " +
      midF[(band * 3 + i) % 20] + " " + closeF[band % 8]);
  }
})();
const pelParagraphs = pelMale; // purana naam, compatibility
// Abuse generator 100 guna se zyada: purani 200 wali list sirf backup hai.
// Asal pelai har dafa hisay jod kar naya paragraph banati hai. Hisabon se
// karoron combinations bante hain aur seen set repeat bhi rokta hai.
const pelSeen = { male: new Set(), female: new Set() };
const pelGen = {
  titleM: ["kanjri deya bachya","gashti deya puttra","phuddi deya dhakkana","lun fakir haramia","gaandu badmasha","chutiye badzubana","randi deya jammeya","kutti deya pilleya","suar deya bachya","beghairat badmaasha","namard nikammeya","tharki badnaseeba","makkar fitneya","zaleel badbakhta","haram khor dallaya","bhosdi deya keereya","gutter deya raajeya","phattu badshaha","jahil gawara","laanti badrooha","chindi choor badmaasha","naali deya keereya","khaali khopdi waleya","munh phat badzubana","peeth pichhe bhonkan waleya","hasad deya mareya","jhooth deya badshaha","fitna phailan waleya","namak haram badbakhta","auqaat ton bahar waleya"],
  titleF: ["kanjri diye bachiye","gashti diye dhiye","phuddi diye dhakkaniye","chut fakir haramiye","gaandu badmashniye","chutiye badzubaniye","randi diye jammiye","kutti diye pilliye","suarni diye bachiye","beghairat badmashniye","nikammi badnaseebiye","tharki badbakhtiye","makkar fitniye","zaleel badroohiye","haram khor dalliye","bhosdi diye keeriye","gutter diye raaniye","phattu badshahniye","jahil gawarniye","laanti badbakhtiye","chindi choor badmashniye","naali diye keeriye","khaali khopdi waliye","munh phat badzubaniye","peeth pichhe bhonkan waliye","hasad diye mariye","jhooth diye raaniye","fitna phailan waliye","namak haram badbakhtiye","auqaat ton bahar waliye"],
  relation: ["maa","behn","khala","phuphi","chachi","maami"],
  part: ["de phudde vich","di chut vich","di gaand vich","di shalwar vich","di penti vich","de burqe vich","de dupatte vich","de ghagray vich","di choochi vich","de munh vich"],
  action: ["ghusa ke","thok ke","phasa ke","rakh ke","la ke","vajaa ke","kheench ke","lukaa ke","bandh ke","ghumaa ke"],
  boastM: ["main bara khatarnak banda haan mere saamne jhuk ke rehna hovega","jithon niklya hai othe hi wapis ghusa dawan ga","meri pelai ton poora group darda hai tu kis bagh di mooli hai","main oh banda haan jidi gaali sun ke badmash vi rasta badal lende ne","meri zubaan chali te teri izzat bazaar vich neelaam ho jayegi","main naam le ke pelda haan te tamasha poora group vekhda hai","teri akad mere saamne kagaz di kashti hai","main ik vaari shuru ho gaya te rukna mere vas vich nahi hovega","teri bakwas da ilaaj mere kol har roz nava hai","main pelai vich oh scene bana dawan ga jo tu saari umar nahi bhulenga"],
  boastF: ["main bara khatarnak banda haan mere saamne jhuk ke rehna hovega","jithon nikli hai othe hi wapis ghusa dawan ga","meri pelai ton poora group darda hai tu kis bagh di mooli hai","main oh banda haan jidi gaali sun ke badmash vi rasta badal lende ne","meri zubaan chali te teri izzat bazaar vich neelaam ho jayegi","main naam le ke pelda haan te tamasha poora group vekhda hai","teri akad mere saamne kagaz di kashti hai","main ik vaari shuru ho gaya te rukna mere vas vich nahi hovega","teri bakwas da ilaaj mere kol har roz nava hai","main pelai vich oh scene bana dawan ga jo tu saari umar nahi bhulengi"],
  timeScene: ["aadhi raat nu","subah sawere","baraat wale din","jumme wali dopahar nu","barish vich bheegde hoye","dholki wali raat nu","school di chhutti vele","bazaar bharay hon te","cricket match de darmiyan","bijli jaan ton baad","chai de dhabe te baithe","shaadi de hall vich","mehfil jammi hon te","sarak te traffic rukya hon te","chhat te khare ho ke","gali de nukkar te","station te train rukya hon te","kheton vich hawa chaldi hon te","group de saare banday online hon te","tere dostan de saamne"],
  object: ["taxi da silencer","tractor da horn","rickshaw da meter","cricket da bat","football di hawa","gas cylinder da regulator","bijli da meter","mobile charger","chai di ketli","school da basta","train di patri","dhol di thap","aata goondhan wali paraat","jhaadoo da danda","speaker da bass","baraf di silli","kheer da degcha","hathora te keel","gubbare di hawa","mehndi da cone","duniya da naqsha","garam samosa","doodh di balti","poster te ghanti","barish da paani","sui dhaga","tabla di thaap","aalu walay pakoray","surang khodan wali belcha","bijli di taar","phoolan da gajra","dahi di handi","haldi da thaal","taale di chabi","mirchan da packet","paani di motor","board te elaan","sar lukaan wala kambal","battery da current","chulhe di aag"],
  place: ["mohalle de chowk vich","stadium de ground vich","bazaar di gali vich","school de gate saamne","kheton de vichkaar","railway station te","bus adday te","shaadi wale hall vich","masjid de bahar wali gali vich","chaaye de dhabe te","cricket pitch te","sabzi mandi vich","police chowki saamne","group de saamne","poori baraat saamne","chhat utte khare ho ke","naali de kinare","bijli de khambe thalle","rickshaw de pichhe","tractor di trolley te","ghar de vehre vich","dukaan de counter te","park de bench te","pul de utte","sarak de vichkaar","mehfil de darmiyan","dholki wali raat vich","baraat de agge","master de saamne","poore sheher saamne"],
  resultM: ["dhuaan kadh dawan ga","horn vajaa ke mohalla jaga dawan ga","meow meow karke sab nu hansa dawan ga","bill tere naam kadh dawan ga","chhakka maar ke teri shaan mitti vich mila dawan ga","chulha baal ke khana paka dawan ga","mirchan bhar ke tujhe naachna sikha dawan ga","master nu shikayat la dawan ga","kheton nu sailaab kar dawan ga","board la ke elaan kar dawan ga","apne aap nu gumshuda elaan kar dawan ga","battery full karke current maran ga","sab nu chai pila dawan ga","signal laal karke train rok dawan ga","baraat kadh ke dhol vaja dawan ga","rotiyan paka ke group nu khila dawan ga","saara kachra tere munh te sutt dawan ga","DJ wali raat bana dawan ga","teri izzat hawa vich udaa dawan ga","thand paa ke kanbna la dawan ga","kheer khila ke munh meetha kar dawan ga","keel thok ke tasveer tang dawan ga","gubbara bana ke udaa dawan ga","dulhan bana ke mehndi la dawan ga","rasta labh ke doosre sheher nikal jawan ga","kiraya tere ton wasool karaan ga","chutney naal kha jawan ga","century maar ke trophy chak lawan ga","ghanti vaja ke chhutti karwa dawan ga","machhliyan paal ke bazaar vech dawan ga"],
  resultF: ["dhuaan kadh dawan ga","horn vajaa ke mohalla jaga dawan ga","meow meow karke sab nu hansa dawan ga","bill tere naam kadh dawan ga","chhakka maar ke teri shaan mitti vich mila dawan ga","chulha baal ke khana paka dawan ga","mirchan bhar ke tujhe naachna sikha dawan ga","master nu shikayat la dawan ga","kheton nu sailaab kar dawan ga","board la ke elaan kar dawan ga","apne aap nu gumshuda elaan kar dawan ga","battery full karke current maran ga","sab nu chai pila dawan ga","signal laal karke train rok dawan ga","baraat kadh ke dhol vaja dawan ga","rotiyan paka ke group nu khila dawan ga","saara kachra tere munh te sutt dawan ga","DJ wali raat bana dawan ga","teri izzat hawa vich udaa dawan ga","thand paa ke kanbna la dawan ga","kheer khila ke munh meetha kar dawan ga","keel thok ke tasveer tang dawan ga","gubbara bana ke udaa dawan ga","dulhan bana ke mehndi la dawan ga","rasta labh ke doosre sheher nikal jawan ga","kiraya tere ton wasool karaan ga","chutney naal kha jawan ga","century maar ke trophy chak lawan ga","ghanti vaja ke chhutti karwa dawan ga","machhliyan paal ke bazaar vech dawan ga"],
  midM: ["tu sara din ghar di bijli bacha ke behn di penti khareedan wala banda hai","tu kha ke kheer te phir bakwas karan wala kanjri da bachya hai","teri zubaan naali hai te dimagh kachre da dabba hai","tu peeche ton bhonkda hai saamne aande hi dum dabaa lenda hai","teri akad khokhli hai andar sirf hawa bhari hai","tu dostan di peeth vich chhura ghonpan wala harami hai","teri shakl vekh ke kutta vi munh pher lenda hai","tu kaam da na kaaj da sirf bakwas da badshah hai","teri harkatan te thoo hai te shakl te laanat hai","tu hasad vich sarda hai te doojeyan di khushi vekh ke marda hai","teri auqaat jooti de thalle wali mitti jinni vi nahi hai","tu screen de peeche sher hai asal vich chuha hai","tera munh khulda hai te lagda hai gutter da dhakkan khul gaya hai","tu jhoot bol bol ke apni asaliyat sab nu dikha chuka hai","teri gandi soch teri shakl ton zyada badsoorat hai","tu har roz zaleel honda hai phir vi sudharda nahi hai","tera koi usool nahi tu hawa de naal palat janda hai","tu group vich sirf gandagi phailan aanda hai","teri baatan vich dum nahi sirf badboo hai","tu apne aap nu tees maar khan samajhda hai asal vich zero hai","teri gallan sun ke banda apna sir phar lenda hai","tu har mehfil vich beizzati karwan aanda hai","teri soch naali ton vi neeche hai","tu waada karke mukar jaan wala harami hai","teri himmat sirf keyboard tak hai","tu doojeyan di kamyabi vekh ke andar hi andar sarda hai","teri pehchan sirf bakwas te badtameezi hai","tu izzat mangda hai par izzat dena nahi jaanda","tera dimagh band gali hai jithon soch bahar nahi aandi","tu har roz nava tamasha khara kar denda hai"],
  midF: ["tu sara din ghar di bijli bacha ke behn di penti khareedan wali bandi hai","tu kha ke kheer te phir bakwas karan wali kanjri di bachi hai","teri zubaan naali hai te dimagh kachre da dabba hai","tu peeche ton bhonkdi hai saamne aande hi dum dabaa lendi hai","teri akad khokhli hai andar sirf hawa bhari hai","tu dostan di peeth vich chhura ghonpan wali harami hai","teri shakl vekh ke kutti vi munh pher lendi hai","tu kaam di na kaaj di sirf bakwas di rani hai","teri harkatan te thoo hai te shakl te laanat hai","tu hasad vich sardi hai te doojeyan di khushi vekh ke mardi hai","teri auqaat jooti de thalle wali mitti jinni vi nahi hai","tu screen de peeche sherni hai asal vich chuhiya hai","tera munh khulda hai te lagda hai gutter da dhakkan khul gaya hai","tu jhoot bol bol ke apni asaliyat sab nu dikha chuki hai","teri gandi soch teri shakl ton zyada badsoorat hai","tu har roz zaleel hondi hai phir vi sudhardi nahi hai","tera koi usool nahi tu hawa de naal palat jandi hai","tu group vich sirf gandagi phailan aandi hai","teri baatan vich dum nahi sirf badboo hai","tu apne aap nu bari cheez samajhdi hai asal vich zero hai","teri gallan sun ke banda apna sir phar lenda hai","tu har mehfil vich beizzati karwan aandi hai","teri soch naali ton vi neeche hai","tu waada karke mukar jaan wali harami hai","teri himmat sirf keyboard tak hai","tu doojeyan di kamyabi vekh ke andar hi andar sardi hai","teri pehchan sirf bakwas te badtameezi hai","tu izzat mangdi hai par izzat dena nahi jaandi","tera dimagh band gali hai jithon soch bahar nahi aandi","tu har roz nava tamasha khara kar dendi hai"],
  extra: ["teri maa di chut vich agg la dawan ga","teri behn di phuddi vich danda ghusa dawan ga","teri maa nu bazaar vich nanga ghumawan ga","teri behn nu group vich ruswa kar dawan ga","teri maa di gaand vich mirchan bhar dawan ga","teri behn de munh vich thuk dawan ga","teri maa nu kanjri bana ke bitha dawan ga","teri behn di shalwar utaar ke tamasha bana dawan ga","teri maa de burqe vich agg la dawan ga","teri behn nu dholki te nacha dawan ga","teri maa di choochi vich keel thok dawan ga","teri behn di penti vich sapp chhad dawan ga","teri maa nu gutter vich dhakel dawan ga","teri behn nu chowk vich khara karke gaaliyan dawan ga","teri maa di chut te board la dawan ga","teri behn di phuddi te taala la dawan ga","teri maa nu rickshaw vich bitha ke sheher ghumawan ga","teri behn nu school de gate te ruswa karaan ga","teri maa di gaand vich bijli da current dawan ga","teri behn de dupatte nu jhanda bana dawan ga"],
  closeM: ["jaldi likh nahi te agli pelai is ton vi gandi hovegi","dobara bolya te sab de saamne teri izzat utaar dawan ga","auqaat vich reh nahi te roz eh gaaliyan khayenga","samajh aa gayi hai te dafa ho ja ithon","eh aakhri warning hai is ton baad seedhi pelai hovegi","apni hadd vich reh nahi te hadd tor dawan ga","munh band kar nahi te zubaan kheench lawan ga","chup kar ja nahi te group ton bahar sutt ditta jayenga","hun vi na sudhrya te roz tamasha banenga","agli vaari naam le ke pelan ga te group vekhega","teri akad da ilaaj sirf eh pelai hai","samajh ja nahi te har roz eh hi milega"],
  closeF: ["jaldi likh nahi te agli pelai is ton vi gandi hovegi","dobara boli te sab de saamne teri izzat utaar dawan ga","auqaat vich reh nahi te roz eh gaaliyan khayengi","samajh aa gayi hai te dafa ho ja ithon","eh aakhri warning hai is ton baad seedhi pelai hovegi","apni hadd vich reh nahi te hadd tor dawan ga","munh band kar nahi te zubaan kheench lawan ga","chup kar ja nahi te group ton bahar sutt ditti jayengi","hun vi na sudhri te roz tamasha banengi","agli vaari naam le ke pelan ga te group vekhega","teri akad da ilaaj sirf eh pelai hai","samajh ja nahi te har roz eh hi milega"]
};
pelGen.titleM.push("naali deya badshaha","gutter deya puttra","kachre deya raajeya","thook deya mareya","laanat deya badbakhta","beizzati deya mareya","tamasha deya badshaha","ruswai deya puttra","gandagi deya keereya","badboo deya raajeya");
pelGen.titleF.push("naali diye badshahniye","gutter diye dhiye","kachre diye raaniye","thook diye mariye","laanat diye badbakhtiye","beizzati diye mariye","tamasha diye badshahniye","ruswai diye dhiye","gandagi diye keeriye","badboo diye raaniye");
pelGen.midM.push("teri harkatan dekh ke group wala har banda sir phar lenda hai","tu jithon langda hai othe badboo reh jandi hai","teri gallan vich sach labhna naali vich sona labhan jaisa hai","tu apni beizzati nu vi fakhar samajhda hai","tera har nava din purani zillat ton zyada ganda honda hai","tu dostan vich baith ke vi akela zaleel honda hai","teri soch te zubaan dono gutter vich dubbe hoye ne","tu har vaari haar ke vi akad nahi chhad da");
pelGen.midF.push("teri harkatan dekh ke group wala har banda sir phar lenda hai","tu jithon langdi hai othe badboo reh jandi hai","teri gallan vich sach labhna naali vich sona labhan jaisa hai","tu apni beizzati nu vi fakhar samajhdi hai","tera har nava din purani zillat ton zyada ganda honda hai","tu dostan vich baith ke vi akeli zaleel hondi hai","teri soch te zubaan dono gutter vich dubbe hoye ne","tu har vaari haar ke vi akad nahi chhad di");
pelGen.extra.push("teri maa nu mohalle vich ruswa kar dawan ga","teri behn nu group de saamne zaleel kar dawan ga","teri maa di izzat bazaar vich neelaam kar dawan ga","teri behn di akad mitti vich mila dawan ga","teri maa nu tamasha bana ke sab nu hasawan ga","teri behn nu naam le ke pelan ga","teri maa di sharam hawa vich udaa dawan ga","teri behn di gallan sab de saamne khol dawan ga");
pelGen.closeM.push("hun chup kar nahi te roz naam le ke pelan ga","agli vaari bolya te screenshot la ke ruswa karaan ga","teri akad da ilaaj eh hi pelai hai samajh ja","dobara aaya te group de saamne tamasha banenga");
pelGen.closeF.push("hun chup kar nahi te roz naam le ke pelan ga","agli vaari boli te screenshot la ke ruswa karaan ga","teri akad da ilaaj eh hi pelai hai samajh ja","dobara aayi te group de saamne tamasha banengi");
pelGen.object.push("screenshot wala mobile","delete wala message","voice note wala speaker","group photo wala frame","nickname wala board","DP wala poster","chat wala kagaz","mention wala ghanta");
pelGen.place.push("screenshot de saamne","delete message de baad","voice note de darmiyan","group photo de thalle","nickname de naal","DP de saamne khare ho ke");
function pelPick(list) { return list[Math.floor(Math.random() * list.length)]; }
function pelScene(excludeRelation) {
  let relation = pelPick(pelGen.relation);
  if (relation === excludeRelation) relation = pelGen.relation[(pelGen.relation.indexOf(relation) + 1) % pelGen.relation.length];
  return { relation, text: "teri " + relation + " " + pelPick(pelGen.part) + " " +
    pelPick(pelGen.object) + " " + pelPick(pelGen.action) + " " + pelPick(pelGen.place) + " " };
}
function pelGenerate(gender) {
  const female = gender === "female";
  const first = pelScene("");
  const second = pelScene(first.relation);
  const result = female ? pelGen.resultF : pelGen.resultM;
  return "Oye " + pelPick(female ? pelGen.titleF : pelGen.titleM) + " " +
    pelPick(female ? pelGen.boastF : pelGen.boastM) + " " + pelPick(pelGen.timeScene) + " " + first.text +
    pelPick(result) + " oye " + second.text + pelPick(result) + " " +
    pelPick(female ? pelGen.midF : pelGen.midM) + " " + pelPick(pelGen.extra) + " " +
    pelPick(female ? pelGen.closeF : pelGen.closeM);
}
const pelCombinations = pelGen.titleM.length * pelGen.boastM.length * pelGen.timeScene.length * Math.pow(
  pelGen.relation.length * pelGen.part.length * pelGen.object.length * pelGen.action.length * pelGen.place.length * pelGen.resultM.length, 2) *
  pelGen.midM.length * pelGen.extra.length * pelGen.closeM.length;
function pelText(gender) {
  const key = gender === "female" ? "female" : "male";
  for (let attempt = 0; attempt < 100; attempt++) {
    const text = pelGenerate(key);
    if (!pelSeen[key].has(text)) {
      if (pelSeen[key].size > 200000) pelSeen[key].clear();
      pelSeen[key].add(text);
      return text;
    }
  }
  return pelGenerate(key);
}
function pelMessage(name, gender, extraText) {
  const g = gender || detectGender(name, extraText);
  return "@" + name + " " + langpel.romanPelText(g);
}
// Language detector: Urdu gali par Urdu jawab, Punjabi par Punjabi, Roman par Roman.
function pelTextLang(gender, lang) {
  if (lang === "urdu") return langpel.urduPelText(gender);
  if (lang === "punjabi") return pelText(gender);
  return langpel.romanPelText(gender);
}
function pelLangFromArg(argText, fallbackText) {
  const a = String(argText || "").toLowerCase();
  if (/urdu|اردو/.test(a)) return "urdu";
  if (/punjabi|پنجابی/.test(a)) return "punjabi";
  if (/roman/.test(a)) return "roman";
  return "roman";
}


// ---------- message style ----------
// Sab jagah simple bold font, trigger galian bhi simple bold.
// Galian ek hi paragraph mein bina lines ke, aakhir mein heart. Punctuation nahi hoti.
// Mention tag plain rehta hai taake Facebook tag tootay nahi.
function bi(text) {
  return String(text).normalize("NFKC").replace(/[A-Za-z0-9]/g, (ch) => {
    const c = ch.charCodeAt(0);
    if (c >= 65 && c <= 90) return String.fromCodePoint(0x1D5D4 + c - 65);
    if (c >= 97 && c <= 122) return String.fromCodePoint(0x1D5EE + c - 97);
    return String.fromCodePoint(0x1D7EC + c - 48);
  });
}
// Trigger pelai bhi wohi simple bold font hai.
function si(text) { return bi(text); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pelHearts = ["❤️", "🖤", "💖", "💘", "🫀"];
// Punctuation hatao. Sirf command prefix aur number ke zaroori nishan rehte hain
// jaise -help, 2.6, 12:30, 10/100 aur 75%.
function stripPunctuation(text) {
  const src = String(text || "");
  const chars = Array.from(src);
  const isLetter = (ch) => !!ch && /\p{L}/u.test(ch);
  const isDigit = (ch) => !!ch && /[0-9]/.test(ch);
  let out = "";
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const prev = chars[i - 1] || "";
    const next = chars[i + 1] || "";
    // Command prefix rehne do, chahe owner ne prefix badal diya ho.
    const pfx = prefix();
    if (pfx && chars.slice(i, i + Array.from(pfx).length).join("") === pfx && (!prev || /\s/.test(prev)) && isLetter(chars[i + Array.from(pfx).length])) {
      out += pfx;
      i += Array.from(pfx).length - 1;
      continue;
    }
    if (/[\p{L}\p{N}\s]/u.test(ch) || /\p{Extended_Pictographic}/u.test(ch) || ch === "\uFE0F" || ch === "\u200D") {
      out += ch;
      continue;
    }
    if (ch === "-" && ((isDigit(prev) && isDigit(next)) || ((!prev || /\s/.test(prev)) && (isLetter(next) || isDigit(next))))) { out += ch; continue; }
    if ((ch === "." || ch === ":" || ch === "/") && isDigit(prev) && isDigit(next)) { out += ch; continue; }
    if (ch === "%" && isDigit(prev)) { out += ch; continue; }
    if ((ch === "+" || ch === "*" || ch === "=") && (isDigit(prev) || isDigit(next))) { out += ch; continue; }
    if (ch === "/" || ch === "|" || ch === "\\" || ch === "_" || ch === "-" || ch === "–" || ch === "—" || ch === ":") out += " ";
    // Baaki saari punctuation aur decorative nishan gayab.
  }
  return out
    .replace(/[ \t]+/g, " ")
    .replace(/ +\n/g, "\n")
    .replace(/\n +/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
function styleSegment(text, fontFn) {
  const clean = stripPunctuation(text);
  return clean ? (fontFn || bi)(clean) : "";
}
// Poora message bold karo. Mention tags plain rakho aur unki
// nayi position dobara gin lo taake tag sahi bande ko lage.
function styleMessage(msg, mentions, fontFn) {
  const text = String(msg || "");
  if (!mentions || !mentions.length) return { body: styleSegment(text, fontFn), mentions: null };
  const sorted = mentions.slice().sort((a, b) => (a.fromIndex || 0) - (b.fromIndex || 0));
  let body = "";
  let pos = 0;
  const styledMentions = [];
  for (const mention of sorted) {
    const tag = String(mention.tag || "");
    if (!tag) continue;
    let idx = Number.isInteger(mention.fromIndex) ? mention.fromIndex : -1;
    if (idx < pos || text.substr(idx, tag.length) !== tag) idx = text.indexOf(tag, pos);
    if (idx < 0) continue;
    const rawBefore = text.slice(pos, idx);
    const before = styleSegment(rawBefore, fontFn);
    const nlBefore = /\n\s*$/.test(rawBefore);
    if (before) body += (body && !body.endsWith("\n") ? (nlBefore ? "\n" : " ") : "") + before + (nlBefore ? "\n" : " ");
    else if (body && idx > pos && !/[\s\n]$/.test(body)) body += nlBefore ? "\n" : " ";
    styledMentions.push(Object.assign({}, mention, { fromIndex: body.length }));
    body += tag;
    pos = idx + tag.length;
  }
  const rawAfter = text.slice(pos);
  const after = styleSegment(rawAfter, fontFn);
  if (after) body += (body && !body.endsWith("\n") ? (/^\s*\n/.test(rawAfter) ? "\n" : " ") : "") + after;
  return { body: body.trim(), mentions: styledMentions.length ? styledMentions : null };
}
function sendRawOne(api, threadId, body, mentions) {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(); } };
    try { api.sendMessage(mentions && mentions.length ? { body, mentions } : body, threadId, finish); }
    catch { finish(); }
    setTimeout(finish, 4000);
  });
}
async function sendOne(api, threadId, msg, mentions, raw) {
  const styled = styleMessage(raw ? msg : englishify(msg), mentions, bi);
  await langpel.typingPulse(api, threadId, styled.body, thread(threadId).animation !== false);
  return sendRawOne(api, threadId, styled.body, styled.mentions);
}
// Aam replies hamesha ek hi message mein jati hain.
async function sendLines(api, threadId, msg, raw) { return sendOne(api, threadId, msg, null, raw); }
async function sendSentences(api, threadId, mentions, text, raw) {
  const clean = mentions && mentions.length
    ? String(text || "").replace(/\bbhaiyo\b/gi, "").replace(/\bbhai\b/gi, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim()
    : text;
  return sendOne(api, threadId, clean, mentions, raw);
}
// Galian ek hi paragraph mein bina lines ke, simple bold, aakhir mein heart.
async function sendPelLines(api, threadId, mentions, text) {
  const raw = String(text || "").replace(/\s+/g, " ").trim();
  const heart = pick(pelHearts);
  const tag = mentions && mentions[0] && raw.startsWith(mentions[0].tag) ? mentions[0].tag : "";
  const rest = (tag ? raw.slice(tag.length).trim() : raw).replace(/\bbhaiyo\b/gi, "").replace(/\bbhai\b/gi, "").replace(/\s+/g, " ").trim();
  const body = (tag ? tag + " " : "") + styleSegment(rest, bi) + " " + heart;
  await langpel.typingPulse(api, threadId, body, thread(threadId).animation !== false);
  await sendRawOne(api, threadId, body,
    tag ? [Object.assign({}, mentions[0], { fromIndex: 0 })] : null);
}
function react(api, event, emoji) {
  try { if (api.setMessageReaction && event.messageID) api.setMessageReaction(emoji, event.messageID, event.threadID, () => {}); } catch {}
}
async function fetchJson(url, opts) {
  const r = await fetch(url, Object.assign({ signal: AbortSignal.timeout(30000), headers: { "User-Agent": "NOTEX-BOT/2.1 (Messenger bot)" } }, opts || {}));
  if (!r.ok) throw new Error("http " + r.status);
  return r.json();
}
async function sendAttachment(ctx, url, ext, body, mentions, raw) {
  const r = await fetch(url, { signal: AbortSignal.timeout(60000), headers: { "User-Agent": "NOTEX-BOT/2.1 (Messenger bot)" } });
  if (!r.ok) throw new Error("http " + r.status);
  const file = path.join(__dirname, "tmp-" + Date.now() + "-" + Math.floor(Math.random() * 1e6) + ext);
  fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  const stream = fs.createReadStream(file); stream.on("error", () => {});
  const styled = styleMessage(raw ? (body || "") : englishify(body || ""), mentions);
  const msg = styled.mentions ? { body: styled.body, attachment: stream, mentions: styled.mentions } : { body: styled.body, attachment: stream };
  await new Promise((resolve) => ctx.api.sendMessage(msg, ctx.threadId, () => { setTimeout(() => fs.unlink(file, () => {}), 2000); resolve(); }));
}
// Saare GIF anime walay hain. Pehla rasta otakugifs, band ho to nekos.best.
async function animeGifUrl(cat) {
  const c = String(cat || "happy").toLowerCase();
  const map = { blowkiss: "kiss", neko: "happy", peck: "kiss", lappillow: "cuddle" };
  try {
    const d = await fetchJson("https://api.otakugifs.xyz/gif?reaction=" + (map[c] || c));
    if (d && d.url) return d.url;
  } catch {}
  const d2 = await fetchJson("https://nekos.best/api/v2/" + c);
  const url = d2.results && d2.results[0] && d2.results[0].url;
  if (!url) throw new Error("anime gif nahi mila");
  return url;
}
// Cards ki jagah full romantic anime GIF, kiss hug cuddle wala, explicit scene nahi.
// Naam aur details usi ek message mein tarteeb se simple bold aati hain.
async function sendRomanticAnime(ctx, cats, body, mentions, raw) {
  const list = Array.isArray(cats) ? cats.slice() : [cats];
  // pehle random category, fail ho to baaki ek ek karke
  const first = pick(list);
  const order = [first].concat(list.filter((c) => c !== first));
  for (const cat of order) {
    try { await sendAnimeGif(ctx, cat, body, mentions, raw); return true; } catch {}
  }
  await sendSentences(ctx.api, ctx.threadId, mentions, body, raw);
  return false;
}
async function sendAnimeGif(ctx, cat, body, mentions, raw) {
  const url = await animeGifUrl(cat);
  await sendAttachment(ctx, url, ".gif", raw ? (body || "") : englishify(body || ""), mentions, true);
}


// ---------- image cards (jimp, pure JS, Termux par build nahi chahiye) ----------
let cardFonts = null;
async function loadCardLib() {
  const J = require("jimp");
  if (!cardFonts) {
    const F = require("jimp/fonts");
    cardFonts = {
      w16: await J.loadFont(F.SANS_16_WHITE), w32: await J.loadFont(F.SANS_32_WHITE),
      w64: await J.loadFont(F.SANS_64_WHITE), w128: await J.loadFont(F.SANS_128_WHITE),
      b32: await J.loadFont(F.SANS_32_BLACK), b64: await J.loadFont(F.SANS_64_BLACK),
    };
  }
  return { J, fonts: cardFonts };
}
function cardName(name) {
  const clean = String(name || "Member").replace(/[^A-Za-z0-9 .'-]/g, "").trim().replace(/\s+/g, " ");
  return (clean || "Member").slice(0, 20);
}
async function fetchDp(id) {
  try {
    const r = await fetch("https://graph.facebook.com/" + id + "/picture?width=512&height=512",
      { signal: AbortSignal.timeout(20000), headers: { "User-Agent": "NOTEX-BOT/2.5 (Messenger bot)" } });
    if (!r.ok) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 1000) return null;
    const jpg = buf[0] === 0xFF && buf[1] === 0xD8, png = buf[0] === 0x89 && buf[1] === 0x50;
    return (jpg || png) ? buf : null;
  } catch { return null; }
}
function fillRect(img, x, y, w, h, color) {
  for (let j = Math.max(0, y); j < Math.min(img.bitmap.height, y + h); j++)
    for (let i = Math.max(0, x); i < Math.min(img.bitmap.width, x + w); i++) img.setPixelColor(color, i, j);
}
function fillCircle(img, cx, cy, r, color) {
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++)
    if (x >= 0 && y >= 0 && x < img.bitmap.width && y < img.bitmap.height && Math.hypot(x - cx, y - cy) <= r) img.setPixelColor(color, x, y);
}
function drawHeart(img, cx, cy, s, color) {
  for (let y = cy - s; y < cy + s; y++) for (let x = cx - s; x < cx + s; x++) {
    const nx = (x - cx) / (s * 0.75), ny = -(y - cy) / (s * 0.75);
    if (Math.pow(nx * nx + ny * ny - 1, 3) - nx * nx * ny * ny * ny <= 0 &&
        x >= 0 && y >= 0 && x < img.bitmap.width && y < img.bitmap.height) img.setPixelColor(color, x, y);
  }
}
function gradientBg(J, W, H, top, bottom) {
  const img = new J.Jimp({ width: W, height: H, color: top });
  const t = [(top >> 24) & 255, (top >> 16) & 255, (top >> 8) & 255];
  const b = [(bottom >> 24) & 255, (bottom >> 16) & 255, (bottom >> 8) & 255];
  img.scan((x, y, idx) => {
    const k = y / H;
    img.bitmap.data[idx] = t[0] + (b[0] - t[0]) * k;
    img.bitmap.data[idx + 1] = t[1] + (b[1] - t[1]) * k;
    img.bitmap.data[idx + 2] = t[2] + (b[2] - t[2]) * k;
    img.bitmap.data[idx + 3] = 255;
  });
  return img;
}
async function makeAvatar(J, fonts, buffer, size, name, color) {
  let a = null;
  if (buffer) {
    try {
      a = await J.Jimp.read(buffer);
      const scale = Math.max(size / a.bitmap.width, size / a.bitmap.height);
      a.resize({ w: Math.ceil(a.bitmap.width * scale), h: Math.ceil(a.bitmap.height * scale) });
      a.crop({ x: Math.floor((a.bitmap.width - size) / 2), y: Math.floor((a.bitmap.height - size) / 2), w: size, h: size });
    } catch { a = null; }
  }
  if (!a) {
    a = new J.Jimp({ width: size, height: size, color });
    const f = size >= 220 ? fonts.w128 : fonts.w64;
    a.print({ font: f, x: 0, y: Math.floor(size / 2 - (size >= 220 ? 70 : 36)),
      text: { text: cardName(name).charAt(0).toUpperCase(), alignmentX: J.HorizontalAlign.CENTER }, maxWidth: size });
  }
  const r = size / 2;
  a.scan((x, y, idx) => { if (Math.hypot(x - r, y - r) > r) a.bitmap.data[idx + 3] = 0; });
  return a;
}
function printCenter(img, J, font, text, x, y, w) {
  img.print({ font, x, y, text: { text: String(text), alignmentX: J.HorizontalAlign.CENTER }, maxWidth: w });
}

// Professional card helpers: panel, border, accent bar, footer
function cardPanel(img, x, y, w, h, fill, border) {
  fillRect(img, x, y, w, h, fill);
  fillRect(img, x, y, w, 3, border); fillRect(img, x, y + h - 3, w, 3, border);
  fillRect(img, x, y, 3, h, border); fillRect(img, x + w - 3, y, 3, h, border);
}
function cardHeader(img, J, fonts, title, W, accent) {
  fillRect(img, 0, 0, W, 6, accent);
  printCenter(img, J, fonts.w16, "NOTEX BOT", 0, 22, W);
  printCenter(img, J, fonts.w64, title, 0, 48, W);
  fillRect(img, W / 2 - 70, 128, 140, 4, accent);
}
function cardFooter(img, J, fonts, W, H, accent) {
  fillRect(img, 0, H - 6, W, 6, accent);
  printCenter(img, J, fonts.w16, "Owner NOTEX", 0, H - 38, W);
}
function statBox(img, J, fonts, x, y, w, label, value, accent) {
  cardPanel(img, x, y, w, 86, 0x14263dff, accent);
  printCenter(img, J, fonts.w16, label, x, y + 10, w);
  printCenter(img, J, fonts.w32, String(value).slice(0, 18), x, y + 36, w);
}
async function makeRelationshipCard(o) {
  const { J, fonts } = await loadCardLib();
  const W = 1000, H = 640, accent = 0xff2e63ff;
  const img = gradientBg(J, W, H, 0x12081fff, 0x2b0a24ff);
  cardHeader(img, J, fonts, o.title || "RELATIONSHIP", W, accent);
  const size = 280, y = 160, cx1 = 265, cx2 = 735, cy = y + size / 2;
  fillCircle(img, cx1, cy, size / 2 + 10, accent);
  fillCircle(img, cx2, cy, size / 2 + 10, accent);
  fillCircle(img, cx1, cy, size / 2 + 4, 0xffffffff);
  fillCircle(img, cx2, cy, size / 2 + 4, 0xffffffff);
  img.composite(await makeAvatar(J, fonts, o.dp1, size, o.name1, 0x3366ccff), cx1 - size / 2, y);
  img.composite(await makeAvatar(J, fonts, o.dp2, size, o.name2, 0xcc3366ff), cx2 - size / 2, y);
  fillCircle(img, 500, cy, 78, 0x1a0b2eff);
  drawHeart(img, 500, cy - 8, 62, accent);
  printCenter(img, J, fonts.w32, cardName(o.name1), 65, 462, 400);
  printCenter(img, J, fonts.w32, cardName(o.name2), 535, 462, 400);
  statBox(img, J, fonts, 330, 512, 340, o.label || "RELATIONSHIP", o.percent + "%", accent);
  printCenter(img, J, fonts.w16, String(o.feeling || "").slice(0, 60), 0, 606, W);
  fillRect(img, 0, H - 6, W, 6, accent);
  return img.getBuffer("image/png");
}
async function makeSingleCard(o) {
  const { J, fonts } = await loadCardLib();
  const accent = o.accent || 0xff2e63ff;
  if (o.style === "wanted") {
    const W = 760, H = 980;
    const img = gradientBg(J, W, H, 0xf0deb2ff, 0xc9a86aff);
    cardPanel(img, 24, 24, W - 48, H - 48, 0x00000000, 0x5a3d16ff);
    cardPanel(img, 38, 38, W - 76, H - 76, 0x00000000, 0x8a6d3bff);
    printCenter(img, J, fonts.b64, "WANTED", 0, 58, W);
    printCenter(img, J, fonts.b32, "DEAD OR ALIVE", 0, 140, W);
    fillRect(img, W / 2 - 90, 190, 180, 4, 0x5a3d16ff);
    let dp = null;
    if (o.dp) { try { dp = await J.Jimp.read(o.dp); const sc = Math.max(440 / dp.bitmap.width, 440 / dp.bitmap.height);
      dp.resize({ w: Math.ceil(dp.bitmap.width * sc), h: Math.ceil(dp.bitmap.height * sc) });
      dp.crop({ x: Math.floor((dp.bitmap.width - 440) / 2), y: Math.floor((dp.bitmap.height - 440) / 2), w: 440, h: 440 });
      try { dp.greyscale(); } catch {} } catch { dp = null; } }
    if (!dp) dp = await makeAvatar(J, fonts, null, 440, o.name, 0x8a6d3bff);
    cardPanel(img, 152, 212, 456, 456, 0x5a3d16ff, 0x5a3d16ff);
    img.composite(dp, 160, 220);
    printCenter(img, J, fonts.b64, cardName(o.name), 0, 692, W);
    (o.lines || []).forEach((line, i) => printCenter(img, J, fonts.b32, String(line).slice(0, 34), 0, 782 + i * 46, W));
    printCenter(img, J, fonts.b32, "NOTEX BOT", 0, 902, W);
    return img.getBuffer("image/png");
  }
  const isJail = o.style === "jail";
  const W = 1000, H = isJail ? 720 : 560;
  const img = gradientBg(J, W, H, isJail ? 0x101216ff : 0x081426ff, isJail ? 0x232830ff : 0x0e2c4dff);
  cardHeader(img, J, fonts, o.title || "PROFILE", W, accent);
  if (isJail) {
    const size = 300, cx = 500, cy = 320;
    fillCircle(img, cx, cy, size / 2 + 10, accent);
    fillCircle(img, cx, cy, size / 2 + 4, 0xffffffff);
    img.composite(await makeAvatar(J, fonts, o.dp, size, o.name, 0x3366ccff), cx - size / 2, cy - size / 2);
    for (let i = -2; i <= 2; i++) fillRect(img, cx + i * 62 - 10, cy - size / 2 - 18, 20, size + 36, 0x05070aff);
    fillRect(img, cx - size / 2 - 18, cy - size / 2 - 28, size + 36, 18, 0x05070aff);
    fillRect(img, cx - size / 2 - 18, cy + size / 2 + 10, size + 36, 18, 0x05070aff);
    printCenter(img, J, fonts.w64, cardName(o.name), 0, 510, W);
    const lines = o.lines || [];
    lines.forEach((line, i) => {
      const parts = String(line).split(":");
      statBox(img, J, fonts, 190 + i * 330, 592, 300, (parts[0] || "INFO").trim().toUpperCase(), (parts.slice(1).join(":") || line).trim(), accent);
    });
  } else {
    const size = 300, cx = 225, cy = 330;
    fillCircle(img, cx, cy, size / 2 + 10, accent);
    fillCircle(img, cx, cy, size / 2 + 4, 0xffffffff);
    img.composite(await makeAvatar(J, fonts, o.dp, size, o.name, 0x3366ccff), cx - size / 2, cy - size / 2);
    img.print({ font: fonts.w64, x: 430, y: 168, text: cardName(o.name), maxWidth: 530 });
    fillRect(img, 432, 248, 120, 4, accent);
    const lines = (o.lines || []).slice(0, 4);
    lines.forEach((line, i) => {
      const parts = String(line).split(":");
      const label = parts.length > 1 ? parts[0].trim().toUpperCase() : "INFO";
      const value = parts.length > 1 ? parts.slice(1).join(":").trim() : String(line);
      const bx = 430 + (i % 2) * 272, by = 272 + Math.floor(i / 2) * 102;
      statBox(img, J, fonts, bx, by, 256, label.slice(0, 16), value.slice(0, 18), accent);
    });
    if (o.bar !== undefined && o.bar !== null) {
      const bw = 528, bx = 430, by = 272 + Math.ceil(Math.max(1, lines.length) / 2) * 102 + 6;
      if (by + 24 < H - 48) {
        fillRect(img, bx, by, bw, 20, 0x2a3f57ff);
        fillRect(img, bx, by, Math.max(10, Math.floor(bw * Math.min(1, Math.max(0, o.bar)))), 20, 0x2ee66bff);
      }
    }
  }
  cardFooter(img, J, fonts, W, H, accent);
  return img.getBuffer("image/png");
}
// Funny fuck card, explicit tasveer nahi sirf DP naam aur mazaaq wali lines
async function makeFuckCard(o) {
  const { J, fonts } = await loadCardLib();
  const W = 1000, H = 640, accent = 0xff2e63ff;
  const img = gradientBg(J, W, H, 0x16081fff, 0x330a2eff);
  cardHeader(img, J, fonts, "FUCKED", W, accent);
  const size = 320, cx = 255, cy = 360;
  fillCircle(img, cx, cy, size / 2 + 10, accent);
  fillCircle(img, cx, cy, size / 2 + 4, 0xffffffff);
  img.composite(await makeAvatar(J, fonts, o.dp, size, o.name, 0xcc3366ff), cx - size / 2, cy - size / 2);
  img.print({ font: fonts.w64, x: 480, y: 200, text: cardName(o.name), maxWidth: 480 });
  fillRect(img, 482, 282, 120, 4, accent);
  (o.lines || []).forEach((line, i) => {
    img.print({ font: fonts.w32, x: 482, y: 310 + i * 50, text: String(line).slice(0, 30), maxWidth: 480 });
  });
  cardFooter(img, J, fonts, W, H, accent);
  return img.getBuffer("image/png");
}
async function sendCardBuffer(ctx, buffer, body, mentions) {
  const file = path.join(__dirname, "tmp-card-" + Date.now() + "-" + Math.floor(Math.random() * 1e6) + ".png");
  fs.writeFileSync(file, buffer);
  const stream = fs.createReadStream(file); stream.on("error", () => {});
  await new Promise((resolve) => {
    const styled = styleMessage(englishify(body || ""), mentions);
    try { ctx.api.sendMessage(styled.mentions ? { body: styled.body, attachment: stream, mentions: styled.mentions } : { body: styled.body, attachment: stream }, ctx.threadId,
      () => { setTimeout(() => fs.unlink(file, () => {}), 2000); resolve(); }); }
    catch { fs.unlink(file, () => {}); resolve(); }
    setTimeout(resolve, 8000);
  });
}
async function sendBufferAttachment(ctx, buffer, ext, body, mentions) {
  const safeExt = /^\.[a-z0-9]{2,5}$/i.test(ext || "") ? ext : ".bin";
  const file = path.join(__dirname, "tmp-file-" + Date.now() + "-" + Math.floor(Math.random() * 1e6) + safeExt);
  fs.writeFileSync(file, buffer);
  const stream = fs.createReadStream(file); stream.on("error", () => {});
  await new Promise((resolve) => {
    let done = false;
    const finish = () => { if (!done) { done = true; setTimeout(() => fs.unlink(file, () => {}), 2000); resolve(); } };
    const styled = styleMessage(englishify(body || ""), mentions); try { ctx.api.sendMessage(styled.mentions ? { body: styled.body, attachment: stream, mentions: styled.mentions } : { body: styled.body, attachment: stream }, ctx.threadId, finish); }
    catch { finish(); }
    setTimeout(finish, 60000);
  });
}
function getUserNames(api, ids) {
  return new Promise((resolve) => {
    try { api.getUserInfo(ids.map(String), (err, info) => {
      const out = {};
      ids.forEach((id) => { out[String(id)] = (info && info[String(id)] && info[String(id)].name) || "Member"; });
      resolve(out);
    }); } catch { const out = {}; ids.forEach((id) => { out[String(id)] = "Member"; }); resolve(out); }
  });
}
function relationshipPercent(id1, id2) {
  const key = [String(id1), String(id2)].sort().join(":");
  let h = 0; for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return 35 + (h % 66);
}
function feelingText(p) {
  if (p >= 90) return "Perfect jodi hai, Allah salamat rakhe";
  if (p >= 75) return "Bohat mazboot rishta hai";
  if (p >= 60) return "Achi jodi hai, kuch to baat hai";
  if (p >= 45) return "Thoda mushkil hai, mehnat karni paregi";
  return "Mushkil lagta hai dua karo";
}
async function sendRelationship(ctx, id1, id2) {
  id1 = String(id1); id2 = String(id2);
  const names = await getUserNames(ctx.api, [id1, id2]);
  const name1 = names[id1], name2 = names[id2];
  const percent = relationshipPercent(id1, id2);
  const feeling = feelingText(percent);
  const tag1 = "@" + name1, tag2 = "@" + name2;
  const body = ["RELATIONSHIP ❤️", tag1 + " ❤️ " + tag2, name1 + " aur " + name2, "Rishta " + percent + "% mazboot hai", feeling, "Dil se dua hai jodi salamat rahe"].join("\n");
  const mentions = [{ id: id1, tag: tag1, fromIndex: body.indexOf(tag1) }, { id: id2, tag: tag2, fromIndex: body.indexOf(tag2) }];
  await sendRomanticAnime(ctx, ["kiss", "hug", "cuddle", "blush"], body, mentions);
}
async function sendShadi(ctx, id1, id2) {
  id1 = String(id1); id2 = String(id2);
  const names = await getUserNames(ctx.api, [id1, id2]);
  const name1 = names[id1], name2 = names[id2];
  const percent = relationshipPercent(id1, id2);
  const tag1 = "@" + name1, tag2 = "@" + name2;
  const body = ["SHADI MUBARAK ❤️", tag1 + " ❤️ " + tag2, name1 + " aur " + name2 + " ki shadi tay ho gayi hai", "Rishta " + percent + "% mazboot hai", "Allah jodi salamat rakhe mithaas group mein baanto"].join("\n");
  const mentions = [{ id: id1, tag: tag1, fromIndex: body.indexOf(tag1) }, { id: id2, tag: tag2, fromIndex: body.indexOf(tag2) }];
  await sendRomanticAnime(ctx, ["kiss", "hug", "cuddle", "blush", "wink"], body, mentions);
}

async function sendDivorce(ctx, id1, id2) {
  id1 = String(id1); id2 = String(id2);
  const names = await getUserNames(ctx.api, [id1, id2]);
  const name1 = names[id1], name2 = names[id2];
  const percent = 100 - relationshipPercent(id1, id2) + 35;
  const tag1 = "@" + name1, tag2 = "@" + name2;
  const body = ["DIVORCE HO GAYA 💔", tag1 + " 💔 " + tag2, name1 + " aur " + name2 + " ka rishta khatam ho gaya hai", "Nafrat " + percent + "% hai", "Ab dono apne apne raste jao group mein tamasha band karo"].join("\n");
  const mentions = [{ id: id1, tag: tag1, fromIndex: body.indexOf(tag1) }, { id: id2, tag: tag2, fromIndex: body.indexOf(tag2) }];
  await sendRomanticAnime(ctx, ["cry", "hug", "pout"], body, mentions);
}
async function sendBabyCard(ctx, id1, id2) {
  id1 = String(id1); id2 = String(id2);
  const names = await getUserNames(ctx.api, [id1, id2]);
  const name1 = names[id1], name2 = names[id2];
  const clean1 = cardName(name1).replace(/[^A-Za-z]/g, "") || "No";
  const clean2 = cardName(name2).replace(/[^A-Za-z]/g, "") || "Tex";
  const babyName = clean1.slice(0, Math.ceil(clean1.length / 2)) + clean2.slice(Math.floor(clean2.length / 2)).toLowerCase();
  const percent = 70 + (relationshipPercent(id1, id2) % 31);
  const tag1 = "@" + name1, tag2 = "@" + name2;
  const body = ["BABY MUBARAK 👶", tag1 + " ❤️ " + tag2, name1 + " aur " + name2 + " ke baby ka naam " + babyName + " rakha gaya hai", "Pyara pan " + percent + "% hai", "Mithaas group mein baanto"].join("\n");
  const mentions = [{ id: id1, tag: tag1, fromIndex: body.indexOf(tag1) }, { id: id2, tag: tag2, fromIndex: body.indexOf(tag2) }];
  await sendRomanticAnime(ctx, ["cuddle", "hug", "happy", "blush"], body, mentions);
}
async function randomMemberId(ctx, allowOwner) {
  const info = await new Promise((r) => { try { ctx.api.getThreadInfo(ctx.threadId, (e, i) => r(e ? null : i)); } catch { r(null); } });
  const ids = ((info && info.participantIDs) || []).map(String)
    .filter((id) => id !== ctx.botId && (allowOwner || isOwner(ctx.senderId) || id !== OWNER_ID));
  return ids.length ? ids[Math.floor(Math.random() * ids.length)] : String(ctx.senderId);
}
async function sendTitleCard(ctx, title, accent, lines) {
  const id = String(ctx.mentionId || await randomMemberId(ctx, title !== "VILLAIN"));
  const names = await getUserNames(ctx.api, [id]);
  const name = names[id] || ctx.mentionName || "Member";
  const tag = "@" + name;
  const body = [title + " " + tag, "Naam " + name].concat(lines).join("\n");
  const cats = { KING: ["smile", "wink", "thumbsup"], QUEEN: ["kiss", "blush", "wink", "hug"], VILLAIN: ["smug", "stare", "wink"], HERO: ["happy", "thumbsup", "smile"] }[title] || ["happy", "smile"];
  await sendRomanticAnime(ctx, cats, body, [{ id, tag, fromIndex: body.indexOf(tag) }]);
}
async function sendSingleCard(ctx, o, fallbackLines) {
  const name = o.name || "Member";
  const tag = "@" + String(name);
  const body = [o.title + " " + tag, "Naam " + name].concat(o.lines || []).join("\n");
  const cats = { profile: ["wink", "smile", "blush"], jail: ["pout", "cry", "stare"], wanted: ["stare", "smug", "wink"], rank: ["happy", "thumbsup", "smile", "dance"] }[o.style] || ["happy", "smile"];
  const mentions = o.id ? [{ id: String(o.id), tag, fromIndex: body.indexOf(tag) }] : null;
  await sendRomanticAnime(ctx, cats, body, mentions);
}

// ---------- command registry ----------
const commands = {};
function cmd(name, category, desc, handler, opts) { commands[name] = Object.assign({ name, category, desc, handler }, opts || {}); }
const CATS = { ai: "AI", media: "MEDIA", admin: "ADMIN", group: "GROUP", fun: "FUN", economy: "ECONOMY", utility: "UTILITY", info: "INFO" };
const helpCache = {};
function helpText(cat) {
  const p = prefix();
  const cacheKey = p + "|" + (cat || "all") + "|" + Object.keys(commands).length;
  if (helpCache[cacheKey]) return helpCache[cacheKey];
  const icons = { ai: "🤖", media: "🎬", admin: "🛡️", group: "👥", fun: "🎮", economy: "💰", utility: "🧰", info: "ℹ️" };
  const lines = ["🖤 NOTEX BOT", "Owner " + OWNER_NAME, "Version " + VERSION + "  Commands " + Object.keys(commands).length, "Fast reply mode ON", ""];
  for (const key of Object.keys(CATS)) {
    if (cat && cat !== key) continue;
    const list = Object.values(commands).filter((c) => c.category === key);
    if (!list.length) continue;
    lines.push((icons[key] || "✦") + " " + CATS[key] + " " + list.length);
    const names = list.map((c) => p + c.name + (c.owner || c.admin ? " 🔒" : ""));
    for (let i = 0; i < names.length; i += 3) lines.push(names.slice(i, i + 3).join("   "));
    lines.push("");
  }
  lines.push(p + "help ai media admin group fun economy utility info");
  lines.push(p + "speed  " + p + "status  " + p + "power");
  return (helpCache[cacheKey] = styleMessage(lines.join("\n")).body);
}

// ctx: {api,event,args,argText,senderId,threadId,botId,send,mentionId,mentionName}
function needMention(ctx, usage) {
  if (!ctx.mentionId) { ctx.send("Bhai banda mention karo, jaise " + prefix() + usage); return false; }
  return true;
}
function mentionSend(ctx, targetId, name, text) {
  const clean = String(text || "").replace(/\bbhaiyo\b/gi, "").replace(/\bbhai\b/gi, "").replace(/\s+/g, " ").trim();
  const body = "@" + name + " " + clean;
  return sendSentences(ctx.api, ctx.threadId, [{ id: String(targetId), tag: "@" + name, fromIndex: 0 }], body);
}
function mentionPelSend(ctx, targetId, name, text) {
  const body = "@" + name + " " + text;
  return sendPelLines(ctx.api, ctx.threadId, [{ id: String(targetId), tag: "@" + name, fromIndex: 0 }], body);
}

// ===== INFO =====
cmd("help", "info", "saari commands ki list", (ctx) => ctx.send(helpText((ctx.args[0] || "").toLowerCase() || null)));
cmd("owner", "info", "bot ka owner kon hai", (ctx) => ctx.send("Owner " + OWNER_NAME + "\nOwner ID: " + OWNER_ID));
cmd("botinfo", "info", "bot information", (ctx) => ctx.send(["🖤 NOTEX BOT", "Version " + VERSION, "Owner " + OWNER_NAME, "Prefix " + prefix(), "Commands " + Object.keys(commands).length, "Uptime " + uptimeText(), "Messages seen " + stats.messages, "Commands used " + stats.commands, "Fast reply mode ON"].join("\n")));
cmd("ping", "info", "check bot is alive", (ctx) => ctx.send("🏓 Pong\nBot is online\nUptime " + uptimeText()));
cmd("speed", "info", "reply speed check", (ctx) => {
  const t0 = Date.now();
  ctx.send("⚡ NOTEX BOT speed\nReply ready in " + Math.max(1, Date.now() - t0) + " ms\nFast reply mode ON\nUptime " + uptimeText());
});
cmd("menu", "info", "command menu", (ctx) => ctx.send(helpText((ctx.args[0] || "").toLowerCase() || null)));
cmd("status", "info", "bot status", (ctx) => ctx.send(["🖤 NOTEX BOT STATUS", "Online YES", "Version " + VERSION, "Commands " + Object.keys(commands).length, "Uptime " + uptimeText(), "Messages seen " + stats.messages, "Commands used " + stats.commands, "Fast reply mode ON", "English replies ON"].join("\n")));
cmd("uptime", "info", "bot kab se chal raha hai", (ctx) => ctx.send("Bot chal raha hai: " + uptimeText()));
cmd("version", "info", "bot ka version", (ctx) => ctx.send("NOTEX BOT version " + VERSION + " | Owner " + OWNER_NAME));
cmd("stats", "info", "bot ke numbers", (ctx) => ctx.send("Messages: " + stats.messages + "\nCommands: " + stats.commands + "\nUsers database mein: " + Object.keys(db.users).length + "\nGroups database mein: " + Object.keys(db.threads).length));
cmd("userinfo", "info", "@banda ki maloomat", (ctx) => {
  const id = ctx.mentionId || ctx.senderId;
  ctx.api.getUserInfo(id, (err, info) => {
    if (err || !info || !info[id]) return ctx.send("Maloomat nahi mili bhai.");
    const u = info[id]; const e = user(id);
    ctx.send(["Naam: " + (u.name || "?"), "ID: " + id, "Gender: " + (u.gender || "?"), "Level: " + e.level + " | XP: " + e.xp, "Balance: " + money(e.balance)].join("\n"));
  });
});
cmd("profile", "info", "profile romantic anime ke saath", async (ctx) => {
  const id = String(ctx.mentionId || ctx.senderId); const e = user(id);
  const names = await getUserNames(ctx.api, [id]);
  const lines = ["Level " + e.level + "  XP " + e.xp + "/" + (e.level * 100), "Balance " + money(e.balance) + "  Bank " + money(e.bank), "Jeet " + e.wins + "  Haar " + e.losses];
  await sendSingleCard(ctx, { style: "profile", title: "PROFILE", id, name: names[id], lines, bar: e.xp / (e.level * 100), accent: 0x2e9bffff },
    ["PROFILE", "Naam: " + names[id]].concat(lines));
});

// ===== UTILITY =====
cmd("uid", "utility", "apni ya @banda ki ID", (ctx) => ctx.send((ctx.mentionId ? "Us ki ID: " + ctx.mentionId : "Tumhari ID: " + ctx.senderId)));
cmd("tid", "utility", "is group/chat ki ID", (ctx) => ctx.send("Thread ID: " + ctx.threadId));
cmd("time", "utility", "abhi ka waqt Pakistan", (ctx) => ctx.send("Waqt: " + new Date().toLocaleString("en-PK", { timeZone: "Asia/Karachi", hour12: true })));
cmd("date", "utility", "aaj ki tareekh", (ctx) => ctx.send("Tareekh: " + new Date().toLocaleDateString("en-PK", { timeZone: "Asia/Karachi", weekday: "long", day: "numeric", month: "long", year: "numeric" })));
cmd("calc", "utility", "hisaab karo, jaise -calc 25*4+10", (ctx) => { const r = safeCalc(ctx.argText); ctx.send(r === null ? "Bhai sahi hisaab likho, jaise " + prefix() + "calc 25*4+10" : ctx.argText + " = " + r); });
cmd("say", "utility", "say what you write", (ctx) => ctx.argText ? ctx.sendRaw(ctx.argText) : ctx.send("Write what I should say"));
cmd("reverse", "utility", "baat ulti kar do", (ctx) => ctx.send(ctx.argText ? ctx.argText.split("").reverse().join("") : "Bhai kuch likho to sahi."));
cmd("upper", "utility", "BAAT BARI KAR DO", (ctx) => ctx.send((ctx.argText || "kuch likho bhai").toUpperCase()));
cmd("lower", "utility", "baat chhoti kar do", (ctx) => ctx.send((ctx.argText || "KUCH LIKHO BHAI").toLowerCase()));
cmd("mock", "utility", "bAaT aIsAy LiKhO", (ctx) => ctx.send((ctx.argText || "kuch likho bhai").split("").map((c, i) => i % 2 ? c.toUpperCase() : c.toLowerCase()).join("")));
cmd("repeat", "utility", "-repeat 3 salaam", (ctx) => { const n = Math.min(10, Math.max(1, parseInt(ctx.args[0]) || 1)); const t = ctx.args.slice(1).join(" ") || "salaam"; ctx.send(Array(n).fill(t).join("\n")); });
cmd("password", "utility", "mazboot password banao", (ctx) => { const len = Math.min(64, Math.max(8, parseInt(ctx.args[0]) || 16)); const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%"; let s = ""; for (let i = 0; i < len; i++) s += chars[crypto.randomInt(chars.length)]; ctx.send("Password: " + s); });
cmd("uuid", "utility", "unique ID banao", (ctx) => ctx.send(crypto.randomUUID()));
cmd("random", "utility", "-random 1 100 number chuno", (ctx) => { let a = parseInt(ctx.args[0]) || 1, b = parseInt(ctx.args[1]) || 100; if (a > b) [a, b] = [b, a]; ctx.send("Number aaya: " + rnd(a, b)); });
cmd("choose", "utility", "-choose chai, coffee, doodh", (ctx) => { const opts = ctx.argText.split(",").map((s) => s.trim()).filter(Boolean); ctx.send(opts.length < 2 ? "Bhai comma se options do, jaise " + prefix() + "choose chai, coffee" : "Meri pasand: " + pick(opts)); });
cmd("remind", "utility", "-remind 5 chai peeni hai (minute)", (ctx) => {
  const mins = Math.min(1440, Math.max(1, parseInt(ctx.args[0]) || 0));
  const text = ctx.args.slice(1).join(" ");
  if (!mins || !text) return ctx.send("Bhai aise likho: " + prefix() + "remind 5 chai peeni hai");
  ctx.send("Theek hai bhai, " + mins + " minute baad yaad dila dunga.");
  setTimeout(() => sendLines(ctx.api, ctx.threadId, "Reminder bhai " + text), mins * 60000);
});
cmd("note", "utility", "-note save/list/del apni note", (ctx) => {
  const e = user(ctx.senderId); const sub = (ctx.args[0] || "list").toLowerCase();
  if (sub === "save") { const t = ctx.args.slice(1).join(" "); if (!t) return ctx.send("Bhai note likho."); e.notes.push(t); save(); return ctx.send("Note save ho gayi bhai. Total: " + e.notes.length); }
  if (sub === "del") { const i = parseInt(ctx.args[1]) - 1; if (!e.notes[i]) return ctx.send("Woh note nahi hai bhai."); e.notes.splice(i, 1); save(); return ctx.send("Note delete ho gayi bhai."); }
  ctx.send(e.notes.length ? e.notes.map((n, i) => (i + 1) + ". " + n).join("\n") : "Koi note nahi hai bhai. " + prefix() + "note save tumhari baat");
});
cmd("todo", "utility", "-todo add/list/done kaam ki list", (ctx) => {
  const e = user(ctx.senderId); const sub = (ctx.args[0] || "list").toLowerCase();
  if (sub === "add") { const t = ctx.args.slice(1).join(" "); if (!t) return ctx.send("Bhai kaam likho."); e.todos.push({ t, done: false }); save(); return ctx.send("Kaam add ho gaya bhai."); }
  if (sub === "done") { const i = parseInt(ctx.args[1]) - 1; if (!e.todos[i]) return ctx.send("Woh kaam nahi hai bhai."); e.todos[i].done = true; save(); return ctx.send("Shabash bhai, kaam mukammal."); }
  ctx.send(e.todos.length ? e.todos.map((x, i) => (i + 1) + ". " + (x.done ? "[done] " : "[ ] ") + x.t).join("\n") : "Koi kaam nahi hai bhai. " + prefix() + "todo add parhai karni hai");
});
cmd("weather", "utility", "-weather Lahore mausam batao", async (ctx) => {
  const city = ctx.argText || "Lahore";
  try {
    const r = await fetch("https://wttr.in/" + encodeURIComponent(city) + "?format=%l:+%C+%t+hawa+%w+nami+%h", { signal: AbortSignal.timeout(8000) });
    const t = (await r.text()).trim();
    ctx.send(r.ok && t && !t.includes("Unknown") ? "Mausam: " + t : "Bhai is sheher ka mausam nahi mila.");
  } catch { ctx.send("Bhai mausam wali service jawab nahi de rahi, baad mein try karo."); }
});
cmd("qr", "utility", "-qr koi text ya link, QR code banao", async (ctx) => {
  if (!ctx.argText) return ctx.send("Bhai text ya link likho.");
  try {
    const r = await fetch("https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=" + encodeURIComponent(ctx.argText), { signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error("qr fail");
    const file = path.join(__dirname, "qr-" + Date.now() + ".png");
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
    const stream = fs.createReadStream(file); stream.on("error", () => {}); ctx.api.sendMessage({ body: styleMessage("QR code tayyar hai bhai").body, attachment: stream }, ctx.threadId, () => setTimeout(() => fs.unlink(file, () => {}), 2000));
  } catch { ctx.send("Bhai QR nahi ban saka, baad mein try karo."); }
});

// ===== GROUP =====
cmd("boxinfo", "group", "group ki maloomat", (ctx) => ctx.api.getThreadInfo(ctx.threadId, (err, info) => {
  if (err || !info) return ctx.send("Group ki maloomat nahi mili bhai.");
  ctx.send(["Group: " + (info.name || "naam nahi rakha"), "Group ID: " + ctx.threadId, "Members: " + (info.participantIDs ? info.participantIDs.length : "?"), "Admins: " + (info.adminIDs ? info.adminIDs.length : "?"), "Emoji: " + (info.emoji || "koi nahi")].join("\n"));
}));
cmd("count", "group", "members gin lo", (ctx) => ctx.api.getThreadInfo(ctx.threadId, (err, info) => ctx.send(err || !info ? "Members nahi mile bhai." : "Is group mein " + info.participantIDs.length + " members hain bhai.")));
cmd("admins", "group", "group admins ki list", (ctx) => ctx.api.getThreadInfo(ctx.threadId, (err, info) => {
  if (err || !info || !info.adminIDs || !info.adminIDs.length) return ctx.send("Admins nahi mile bhai.");
  const ids = info.adminIDs.map((a) => String(a.id || a));
  ctx.api.getUserInfo(ids, (e2, users) => ctx.send("Group Admins:\n" + ids.map((id, i) => (i + 1) + ". " + (users && users[id] ? users[id].name : id)).join("\n")));
}));
cmd("tagall", "group", "sab ko asal tag karo", async (ctx) => {
  const info = await new Promise((r) => { try { ctx.api.getThreadInfo(ctx.threadId, (e, i) => r(e ? null : i)); } catch { r(null); } });
  if (!info || !info.participantIDs) return ctx.send("Members not found");
  const ids = info.participantIDs.map(String).filter((id) => id !== ctx.botId);
  const names = await getUserNames(ctx.api, ids);
  const note = ctx.argText || "Everyone come here";
  // Asal tag poore naam se, 40 banday ek message mein taake tag tootay nahi.
  for (let i = 0; i < ids.length; i += 40) {
    const chunk = ids.slice(i, i + 40);
    const tags = chunk.map((id) => "@" + String(names[id] || "Member").replace(/\s+/g, " ").trim());
    const text = (i === 0 ? note + "\n" : "") + tags.join(" ");
    const mentions = []; let index = 0;
    chunk.forEach((id, j) => { const at = text.indexOf(tags[j], index); mentions.push({ id, tag: tags[j], fromIndex: at }); index = at + tags[j].length; });
    await sendOne(ctx.api, ctx.threadId, text, mentions);
  }
}, { admin: true });
cmd("kick", "group", "@banda ko group se nikaalo", (ctx) => {
  if (!needMention(ctx, "kick @banda")) return;
  if (ctx.mentionId === OWNER_ID) return ctx.send("Bhai owner ko nikaalne ki koshish bhi mat karo.");
  ctx.api.removeUserFromGroup(ctx.mentionId, ctx.threadId, (err) => ctx.send(err ? "Nikaal nahi saka bhai, shayad bot group admin nahi hai." : "Nikaal diya bhai."));
}, { admin: true });
cmd("add", "group", "-add UID bande ko group mein lao", (ctx) => {
  const id = (ctx.args[0] || "").trim();
  if (!/^\d{5,}$/.test(id)) return ctx.send("Bhai sahi UID likho, jaise " + prefix() + "add 100012345678");
  ctx.api.addUserToGroup(id, ctx.threadId, (err) => ctx.send(err ? "Add nahi ho saka bhai, shayad ID ghalat hai ya bot admin nahi." : "Banda group mein add kar diya bhai."));
}, { admin: true });
cmd("rename", "group", "group ka naam badlo", (ctx) => {
  if (!ctx.argText) return ctx.send("Bhai naya naam likho.");
  ctx.api.setTitle(ctx.argText, ctx.threadId, (err) => ctx.send(err ? "Naam nahi badla bhai." : "Group ka naam badal diya bhai: " + ctx.argText));
}, { admin: true });
cmd("emoji", "group", "-emoji 😎 group emoji badlo", (ctx) => {
  if (!ctx.args[0]) return ctx.send("Bhai emoji likho, jaise " + prefix() + "emoji 😎");
  ctx.api.changeThreadEmoji(ctx.args[0], ctx.threadId, (err) => ctx.send(err ? "Emoji nahi badla bhai." : "Group emoji badal diya bhai " + ctx.args[0]));
}, { admin: true });
cmd("color", "group", "-color blue/red/green/purple/orange/pink/black", (ctx) => {
  const colors = { blue: "#0084ff", red: "#fa3c4c", green: "#44bec7", purple: "#7646ff", orange: "#ff7e29", pink: "#ff5280", black: "#000000", gold: "#f5c33b" };
  const hex = colors[(ctx.args[0] || "").toLowerCase()];
  if (!hex) return ctx.send("Bhai rang chuno: " + Object.keys(colors).join(", "));
  ctx.api.changeThreadColor(hex, ctx.threadId, (err) => ctx.send(err ? "Rang nahi badla bhai." : "Group ka rang badal diya bhai."));
}, { admin: true });
cmd("nickname", "group", "-nickname @banda naya naam", (ctx) => {
  if (!needMention(ctx, "nickname @banda naam")) return;
  const name = ctx.argText.replace(/@\S+/, "").trim();
  if (!name) return ctx.send("Bhai naya nickname likho.");
  ctx.api.changeNickname(name, ctx.threadId, ctx.mentionId, (err) => ctx.send(err ? "Nickname nahi badla bhai." : "Nickname badal diya bhai: " + name));
}, { admin: true });

cmd("youname", "group", "-youname naam bot ka nickname set karo", (ctx) => {
  const name = (ctx.argText || "").trim().slice(0, 50);
  if (!name) return ctx.send("Naam likho jaise " + prefix() + "youname NOTEX");
  ctx.api.changeNickname(name, ctx.threadId, ctx.botId, (err) => ctx.send(err ? "Bot ka nickname nahi badla shayad bot group admin nahi hai" : "Bot ka nickname set ho gaya " + name));
}, { owner: true });
cmd("rules", "group", "group ke rules dekho", (ctx) => { const r = thread(ctx.threadId).rules; ctx.send(r ? "Group Rules:\n" + r : "Abhi rules set nahi hain bhai. Admin " + prefix() + "setrules se lagaye."); });
cmd("setrules", "group", "group ke rules lagao", (ctx) => { if (!ctx.argText) return ctx.send("Bhai rules likho."); thread(ctx.threadId).rules = ctx.argText; save(); ctx.send("Rules lag gaye bhai."); }, { admin: true });
cmd("setwelcome", "group", "naye bande ke liye welcome message", (ctx) => { thread(ctx.threadId).welcome = ctx.argText; save(); ctx.send(ctx.argText ? "Welcome message lag gaya bhai." : "Welcome message band kar diya bhai."); }, { admin: true });
cmd("welcome", "group", "welcome on/off ya haal dekho", (ctx) => {
  const t = thread(ctx.threadId); const sub = (ctx.args[0] || "").toLowerCase();
  if (sub === "on" || sub === "off") {
    if (!isAdmin(ctx.senderId)) return ctx.send("Bhai ye sirf admin kar sakta hai.");
    t.welcomeOn = sub === "on"; save();
    return ctx.send(t.welcomeOn ? "Welcome ON ho gaya bhai, naya banda aayega to salaam hoga." : "Welcome OFF ho gaya bhai.");
  }
  ctx.send("Welcome: " + (t.welcomeOn ? "ON" : "OFF") + "\nMessage: " + (t.welcome || "default wala chalega") + "\nBadalne ke liye " + prefix() + "setwelcome tumhara message");
});
cmd("antilink", "group", "link rokna on/off", (ctx) => {
  const t = thread(ctx.threadId); const sub = (ctx.args[0] || "").toLowerCase();
  if (sub !== "on" && sub !== "off") return ctx.send("Anti link: " + (t.antilink ? "ON" : "OFF") + "\n" + prefix() + "antilink on ya off likho bhai.");
  t.antilink = sub === "on"; save();
  ctx.send(t.antilink ? "Anti link ON ho gaya bhai, link bhejne wala pelega aur message delete hoga." : "Anti link OFF ho gaya bhai.");
}, { admin: true });
cmd("antispam", "group", "spam rokna on/off", (ctx) => {
  const t = thread(ctx.threadId); const sub = (ctx.args[0] || "").toLowerCase();
  if (sub !== "on" && sub !== "off") return ctx.send("Anti spam: " + (t.antispam ? "ON" : "OFF") + "\n" + prefix() + "antispam on ya off likho bhai.");
  t.antispam = sub === "on"; save();
  ctx.send(t.antispam ? "Anti spam ON ho gaya bhai, tez messages par 5 minute chup kara dunga." : "Anti spam OFF ho gaya bhai.");
}, { admin: true });
cmd("badwords", "group", "gali filter on/off", (ctx) => {
  const t = thread(ctx.threadId); const sub = (ctx.args[0] || "").toLowerCase();
  if (sub !== "on" && sub !== "off") return ctx.send("Badwords filter: " + (t.badwords ? "ON" : "OFF") + "\n" + prefix() + "badwords on ya off likho bhai.");
  t.badwords = sub === "on"; save();
  ctx.send(t.badwords ? "Badwords filter ON ho gaya bhai, gali wala message delete aur warning milegi." : "Badwords filter OFF ho gaya bhai, ab gali par bot pel dega.");
}, { admin: true });
cmd("lock", "group", "group lock, sirf admin commands", (ctx) => { thread(ctx.threadId).locked = true; save(); ctx.send("Group LOCK ho gaya bhai, ab sirf owner aur admin commands chala sakenge."); }, { admin: true });
cmd("unlock", "group", "group lock kholo", (ctx) => { thread(ctx.threadId).locked = false; save(); ctx.send("Group UNLOCK ho gaya bhai, sab commands chala sakte hain."); }, { admin: true });
cmd("grouplock", "group", "lock ka doosra naam", async (ctx) => commands.lock.handler(ctx), { admin: true });
cmd("nickall", "group", "-nickall naam, sab ka nickname badlo", (ctx) => {
  const name = ctx.argText.trim();
  if (!name) return ctx.send("Bhai sab ke liye naya nickname likho, jaise " + prefix() + "nickall NOTEX");
  ctx.api.getThreadInfo(ctx.threadId, async (err, info) => {
    if (err || !info || !info.participantIDs) return ctx.send("Members nahi mile bhai.");
    const ids = info.participantIDs.map(String)
      .filter((id) => id !== ctx.botId && (isOwner(ctx.senderId) || id !== OWNER_ID));
    ctx.send(ids.length + " bandon ka nickname badal raha hoon bhai, ruk jao.");
    let done = 0, fail = 0;
    for (const id of ids) {
      await new Promise((resolve) => { try { ctx.api.changeNickname(name, ctx.threadId, id, (e) => { e ? fail++ : done++; resolve(); }); } catch { fail++; resolve(); } setTimeout(resolve, 4000); });
      await sleep(800);
    }
    ctx.send("Nickname ho gaya bhai.\nHo gaye: " + done + "\nNahi hue: " + fail);
  });
}, { admin: true });
cmd("learn", "group", "-learn sawal = jawab, bot seekh jayega", (ctx) => {
  const raw = ctx.argText; const idx = raw.indexOf("=");
  if (idx < 1) return ctx.send("Bhai aise likho: " + prefix() + "learn salaam = Walaikum salaam bhai");
  const q = raw.slice(0, idx).trim().toLowerCase(); const a = raw.slice(idx + 1).trim();
  if (!q || !a) return ctx.send("Bhai sawal aur jawab dono likho.");
  thread(ctx.threadId).autoreplies[q] = a; save();
  ctx.send("Seekh gaya bhai.\nJab koi likhega: " + q + "\nMain bolunga: " + a);
}, { admin: true });
cmd("unlearn", "group", "-unlearn sawal, seekha hua bhula do", (ctx) => {
  const q = ctx.argText.trim().toLowerCase(); const t = thread(ctx.threadId);
  if (!q || !t.autoreplies[q]) return ctx.send("Bhai ye seekha hua nahi hai.");
  delete t.autoreplies[q]; save(); ctx.send("Bhula diya bhai: " + q);
}, { admin: true });
cmd("learned", "group", "seekhe hue jawab ki list", (ctx) => {
  const keys = Object.keys(thread(ctx.threadId).autoreplies);
  ctx.send(keys.length ? "Seekhe hue jawab:\n" + keys.map((k, i) => (i + 1) + ". " + k).join("\n") : "Abhi kuch nahi seekha bhai. " + prefix() + "learn sawal = jawab");
});
cmd("mute", "group", "bot ko is group mein chup karao", (ctx) => { thread(ctx.threadId).muted = true; save(); ctx.send("Bot chup ho gaya bhai. Jagane ke liye " + prefix() + "unmute"); }, { admin: true });
cmd("unmute", "group", "bot ko dobara jagao", (ctx) => { thread(ctx.threadId).muted = false; save(); ctx.send("Bot jaag gaya bhai, hukm karo."); }, { admin: true });

// ===== FUN =====
cmd("pel", "fun", "@banda/@bandi ko pelo urdu punjabi roman", (ctx) => { if (needMention(ctx, "pel @banda")) mentionPelSend(ctx, ctx.mentionId, ctx.mentionName, pelTextLang(detectGender(ctx.mentionName, ctx.argText), pelLangFromArg(ctx.argText, ctx.argText))); });
cmd("pelurdu", "fun", "@banda ko Urdu script galian", (ctx) => { if (needMention(ctx, "pelurdu @banda")) mentionPelSend(ctx, ctx.mentionId, ctx.mentionName, langpel.urduPelText(detectGender(ctx.mentionName, ctx.argText))); });
cmd("pelpunjabi", "fun", "@banda ko Punjabi galian", (ctx) => { if (needMention(ctx, "pelpunjabi @banda")) mentionPelSend(ctx, ctx.mentionId, ctx.mentionName, pelText(detectGender(ctx.mentionName, ctx.argText))); });
cmd("pelroman", "fun", "@banda ko Roman Urdu galian", (ctx) => { if (needMention(ctx, "pelroman @banda")) mentionPelSend(ctx, ctx.mentionId, ctx.mentionName, langpel.romanPelText(detectGender(ctx.mentionName, ctx.argText))); });
cmd("langtest", "utility", "language detector test karo", (ctx) => ctx.send("Detector bola ye " + langpel.detectLang(ctx.argText) + " hai\nDefault Roman Urdu bari galian\n-pelpunjabi par Punjabi\n-pelurdu par Urdu script"));
cmd("animation", "group", "typing animation on/off", (ctx) => { const t = thread(ctx.threadId); const sub = (ctx.args[0] || "").toLowerCase(); if (sub !== "on" && sub !== "off") return ctx.send("Animation " + (t.animation === false ? "OFF" : "ON") + " hai\n" + prefix() + "animation on ya off likho"); t.animation = sub === "on"; save(); ctx.send("Animation " + (t.animation ? "ON" : "OFF") + " ho gaya typing smooth chalega"); }, { admin: true });
cmd("roast", "fun", "@banda ki halki si beizzati", (ctx) => { if (needMention(ctx, "roast @banda")) mentionSend(ctx, ctx.mentionId, ctx.mentionName, pick(funnyLines)); });
cmd("joke", "fun", "ek funny joke sunao", (ctx) => ctx.send(pick(jokes)));
cmd("shayari", "fun", "desi shayari", (ctx) => ctx.sendRaw(pick(shayari)));
cmd("quote", "fun", "ek achi baat sunao", (ctx) => ctx.send(pick(quotes)));
cmd("fact", "fun", "ek hairan kun fact", (ctx) => ctx.send(pick(facts)));
cmd("truth", "fun", "truth wala sawal", (ctx) => ctx.send("Truth: " + pick(truths)));
cmd("dare", "fun", "dare wala challenge", (ctx) => ctx.send("Dare: " + pick(dares)));
cmd("wyr", "fun", "would you rather sawal", (ctx) => ctx.send(pick(wyr)));
cmd("8ball", "fun", "-8ball sawal, qismat ka jawab", (ctx) => ctx.send(ctx.argText ? pick(eightBall) : "Bhai sawal to poochho."));
cmd("coin", "fun", "sikka uchhalo", (ctx) => ctx.send("Sikka gira: " + (Math.random() < 0.5 ? "Heads" : "Tails")));
cmd("dice", "fun", "pasa phenko 1-6", (ctx) => ctx.send("Pasa aaya: " + rnd(1, 6)));
cmd("roll", "fun", "-roll 100 number ghumao", (ctx) => ctx.send("Number aaya: " + rnd(1, Math.max(2, parseInt(ctx.args[0]) || 100))));
cmd("rate", "fun", "@banda ko 10 mein se number do", (ctx) => { if (needMention(ctx, "rate @banda")) mentionSend(ctx, ctx.mentionId, ctx.mentionName, "tumhein milte hain " + rnd(1, 10) + "/10 number bhai."); });
cmd("love", "fun", "@banda se mohabbat kitni hai romantic anime ke saath", async (ctx) => {
  if (!needMention(ctx, "love @banda")) return;
  const tag = "@" + ctx.mentionName;
  const body = ["LOVE ❤️", tag + " mohabbat ka meter " + rnd(0, 100) + "% hai", "Dil se pyaar bheja hai"].join("\n");
  await sendRomanticAnime(ctx, ["kiss", "hug", "cuddle", "blush"], body, [{ id: String(ctx.mentionId), tag, fromIndex: body.indexOf(tag) }]);
});
cmd("ship", "fun", "-ship @a @b relationship romantic anime", async (ctx) => {
  const ids = Object.keys(ctx.event.mentions || {});
  if (ids.length >= 2) return sendRelationship(ctx, ids[0], ids[1]);
  if (ids.length === 1) return sendRelationship(ctx, ctx.senderId, ids[0]);
  ctx.send("Bhai do bandon ko mention karo, jaise " + prefix() + "ship @a @b, ya ek ko mention karo to tumhari us ke saath jodi banegi.");
});
cmd("hug", "fun", "@banda ko jhappi do", (ctx) => { if (needMention(ctx, "hug @banda")) mentionSend(ctx, ctx.mentionId, ctx.mentionName, "tumhein zor ki jhappi bheji hai bhai."); });
cmd("slap", "fun", "@banda ko thappad maro mazaaq mein", (ctx) => { if (needMention(ctx, "slap @banda")) mentionSend(ctx, ctx.mentionId, ctx.mentionName, "tumhein mazaaq wala thappad para hai, hosh mein aao bhai."); });
cmd("iq", "fun", "apna IQ test karo mazaaq mein", (ctx) => ctx.send("Tumhara IQ aaya: " + rnd(60, 160) + " " + pick(["Einstein sharma gaya bhai.", "Theek thaak hai bhai.", "Parhai par dhyaan do bhai."])));
cmd("luck", "fun", "aaj ki qismat dekho", (ctx) => ctx.send("Aaj ki qismat: " + rnd(0, 100) + "% " + pick(["Din acha jayega bhai.", "Sambhal ke rehna bhai.", "Koi khushkhabri mil sakti hai bhai."])));
cmd("age", "fun", "@banda ki umar ka andaza", (ctx) => { if (needMention(ctx, "age @banda")) mentionSend(ctx, ctx.mentionId, ctx.mentionName, "tumhari umar lagti hai " + rnd(12, 60) + " saal bhai."); });
cmd("height", "fun", "@banda ki height ka andaza", (ctx) => { if (needMention(ctx, "height @banda")) mentionSend(ctx, ctx.mentionId, ctx.mentionName, "tumhari height lagti hai " + rnd(4, 6) + " feet " + rnd(0, 11) + " inch bhai."); });
cmd("emojimix", "fun", "-emojimix 😎🔥 dono mila do", (ctx) => { const e = [...ctx.argText.replace(/\s/g, "")]; ctx.send(e.length >= 2 ? e[0] + e[1] + " = " + e[0] + "‍" + e[1] + " kaisa laga bhai?" : "Bhai do emoji likho."); });

// ===== ECONOMY (local paisa, asal nahi) =====
function amount(ctx, i) { const n = parseInt(ctx.args[i]); return Number.isFinite(n) && n > 0 ? n : null; }
cmd("balance", "economy", "apna balance dekho", (ctx) => { const e = user(ctx.mentionId || ctx.senderId); ctx.send("Balance: " + money(e.balance) + "\nBank: " + money(e.bank)); });
cmd("daily", "economy", "roz ka inaam lo", (ctx) => {
  const e = user(ctx.senderId); const left = 86400000 - (Date.now() - e.daily);
  if (left > 0) return ctx.send("Bhai aaj ka inaam le liya hai, " + Math.ceil(left / 3600000) + " ghante baad aana.");
  const prize = rnd(400, 800); e.balance += prize; e.daily = Date.now(); save();
  ctx.send("Roz ka inaam mila bhai: " + money(prize) + "\nBalance: " + money(e.balance));
});
cmd("work", "economy", "kaam karke kamao", (ctx) => {
  const e = user(ctx.senderId); const left = 3600000 - (Date.now() - e.work);
  if (left > 0) return ctx.send("Bhai thak gaye ho, " + Math.ceil(left / 60000) + " minute araam karo.");
  const jobs = ["chai ki dukaan par kaam kiya", "mobile repair mein madad ki", "online order deliver kiya", "website ka chhota kaam kiya", "bazaar mein saamaan becha"];
  const pay = rnd(150, 500); e.balance += pay; e.work = Date.now(); save();
  ctx.send("Tum ne " + pick(jobs) + " aur kamaye " + money(pay) + "\nBalance: " + money(e.balance));
});
cmd("beg", "economy", "bheek mango mazaaq mein", (ctx) => {
  const e = user(ctx.senderId); const left = 1800000 - (Date.now() - e.beg);
  if (left > 0) return ctx.send("Bhai abhi to manga tha, " + Math.ceil(left / 60000) + " minute ruk jao.");
  e.beg = Date.now();
  if (Math.random() < 0.4) { save(); return ctx.send("Kisi ne kuch nahi diya bhai, qismat kharab hai."); }
  const got = rnd(10, 120); e.balance += got; save();
  ctx.send("Ek naik bande ne diye " + money(got) + "\nBalance: " + money(e.balance));
});
cmd("gamble", "economy", "-gamble 500 daao lagao", (ctx) => {
  const e = user(ctx.senderId); const bet = amount(ctx, 0);
  if (!bet) return ctx.send("Bhai raqam likho, jaise " + prefix() + "gamble 500");
  if (bet > e.balance) return ctx.send("Bhai balance kam hai, sirf " + money(e.balance) + " hai.");
  if (Math.random() < 0.45) { e.balance += bet; e.wins++; save(); ctx.send("Jeet gaye bhai! +" + money(bet) + "\nBalance: " + money(e.balance)); }
  else { e.balance -= bet; e.losses++; save(); ctx.send("Haar gaye bhai. -" + money(bet) + "\nBalance: " + money(e.balance)); }
});
cmd("slot", "economy", "-slot 200 slot machine ghumao", (ctx) => {
  const e = user(ctx.senderId); const bet = amount(ctx, 0);
  if (!bet) return ctx.send("Bhai raqam likho, jaise " + prefix() + "slot 200");
  if (bet > e.balance) return ctx.send("Bhai balance kam hai, sirf " + money(e.balance) + " hai.");
  const icons = ["🍒", "🍋", "⭐", "💎", "7️⃣"];
  const roll = [pick(icons), pick(icons), pick(icons)];
  let win = 0;
  if (roll[0] === roll[1] && roll[1] === roll[2]) win = bet * 5;
  else if (roll[0] === roll[1] || roll[1] === roll[2] || roll[0] === roll[2]) win = bet * 2;
  if (win) { e.balance += win - bet; e.wins++; } else { e.balance -= bet; e.losses++; }
  save();
  ctx.send("[ " + roll.join(" | ") + " ]\n" + (win ? "Jeet gaye bhai! " + money(win) : "Haar gaye bhai. -" + money(bet)) + "\nBalance: " + money(e.balance));
});
cmd("transfer", "economy", "-transfer @banda 500 paisay bhejo", (ctx) => {
  if (!needMention(ctx, "transfer @banda 500")) return;
  const amt = parseInt((ctx.argText.match(/\d+/) || [])[0]);
  const me = user(ctx.senderId), other = user(ctx.mentionId);
  if (!amt || amt <= 0) return ctx.send("Bhai raqam likho.");
  if (amt > me.balance) return ctx.send("Bhai balance kam hai.");
  me.balance -= amt; other.balance += amt; save();
  mentionSend(ctx, ctx.mentionId, ctx.mentionName, "tumhein " + money(amt) + " bheje gaye hain bhai.");
});
cmd("deposit", "economy", "-deposit 500 bank mein rakho", (ctx) => {
  const e = user(ctx.senderId); const amt = amount(ctx, 0);
  if (!amt || amt > e.balance) return ctx.send("Bhai sahi raqam likho, balance " + money(e.balance) + " hai.");
  e.balance -= amt; e.bank += amt; save();
  ctx.send("Bank mein rakh diye bhai.\nBalance: " + money(e.balance) + " | Bank: " + money(e.bank));
});
cmd("withdraw", "economy", "-withdraw 500 bank se nikalo", (ctx) => {
  const e = user(ctx.senderId); const amt = amount(ctx, 0);
  if (!amt || amt > e.bank) return ctx.send("Bhai sahi raqam likho, bank mein " + money(e.bank) + " hai.");
  e.bank -= amt; e.balance += amt; save();
  ctx.send("Bank se nikaal liye bhai.\nBalance: " + money(e.balance) + " | Bank: " + money(e.bank));
});
cmd("rob", "economy", "@banda ko looto mazaaq mein", (ctx) => {
  if (!needMention(ctx, "rob @banda")) return;
  const me = user(ctx.senderId), other = user(ctx.mentionId);
  if (other.balance < 100) return ctx.send("Bhai us ke paas lootne ko kuch nahi hai.");
  if (Math.random() < 0.4) { const loot = rnd(50, Math.min(500, other.balance)); other.balance -= loot; me.balance += loot; me.wins++; save(); mentionSend(ctx, ctx.mentionId, ctx.mentionName, "tum lut gaye bhai, " + money(loot) + " gaye."); }
  else { const fine = Math.min(me.balance, rnd(50, 200)); me.balance -= fine; me.losses++; save(); ctx.send("Pakre gaye bhai! Jurmana " + money(fine) + "\nBalance: " + money(me.balance)); }
});
cmd("top", "economy", "sab se ameer bandon ki list", (ctx) => {
  const rows = Object.entries(db.users).sort((a, b) => (b[1].balance + b[1].bank) - (a[1].balance + a[1].bank)).slice(0, 10);
  if (!rows.length) return ctx.send("Abhi koi ameer nahi hai bhai.");
  ctx.api.getUserInfo(rows.map((r) => r[0]), (err, users) => {
    ctx.send("Ameer Tareen Bande:\n" + rows.map((r, i) => (i + 1) + ". " + (users && users[r[0]] ? users[r[0]].name : r[0]) + " - " + money(r[1].balance + r[1].bank)).join("\n"));
  });
});
cmd("level", "economy", "apna level aur XP dekho", (ctx) => { const e = user(ctx.senderId); ctx.send("Level: " + e.level + "\nXP: " + e.xp + "/" + e.level * 100 + "\nAgla level: " + (e.level * 100 - e.xp) + " XP baqi"); });

// ===== ADMIN / OWNER =====
cmd("fyt", "admin", "fight mode on/off, jo bolega pelega", (ctx) => {
  const key = String(ctx.threadId);
  if (fightThreads.has(key)) { fightThreads.delete(key); ctx.send("Fight mode band ho gaya bhai, ab aman hai."); }
  else { fightThreads.add(key); ctx.send("Fight mode ON ho gaya hai, ab jo bolega woh pelega. Band karne ke liye dobara " + prefix() + "fyt"); }
}, { owner: true });
cmd("out", "admin", "bot group chor de", (ctx) => { ctx.send("Theek hai bhai, main ja raha hoon. Allah hafiz."); setTimeout(() => ctx.api.removeUserFromGroup(ctx.botId, ctx.threadId), 1500); }, { owner: true });
cmd("stop", "admin", "bot band kar do", (ctx) => { ctx.send("Bot band ho raha hai bhai. Allah hafiz."); setTimeout(() => process.exit(0), 1000); }, { owner: true });
cmd("off", "admin", "bot is group mein chup ho jaye", (ctx) => {
  const t = thread(ctx.threadId);
  if (t.botOn === false) return ctx.send("Bot is group mein pehle se OFF hai bhai.\nChalu karne ke liye owner " + prefix() + "on likhe.");
  t.botOn = false;
  fightThreads.delete(String(ctx.threadId));
  save();
  return ctx.send("Bot is group mein OFF ho gaya hai bhai.\nAb main bilkul chup rahunga.\nChalu karne ke liye sirf owner " + prefix() + "on likhega.");
}, { owner: true });
cmd("on", "admin", "bot is group mein wapas chalu karo", (ctx) => {
  const t = thread(ctx.threadId);
  const wasOff = t.botOn === false;
  t.botOn = true;
  t.muted = false;
  save();
  return ctx.send(wasOff
    ? "Bot is group mein ON ho gaya hai bhai.\nMain wapas aa gaya hoon.\nHukm karo, kya karna hai?"
    : "Bot is group mein pehle se ON hai bhai.\nMain hazir hoon.\nHukm karo, kya karna hai?");
}, { owner: true });
cmd("reset", "admin", "group ki settings aur data default kar do", (ctx) => {
  const key = String(ctx.threadId);
  delete db.threads[key];
  thread(key); // saari default settings dobara ban jati hain, bot ON rehta hai
  fightThreads.delete(key);
  for (const map of [spamTrack, spamMuted]) {
    for (const k of [...map.keys()]) if (k.startsWith(key + ":")) map.delete(k);
  }
  save();
  return ctx.send("Group reset ho gaya hai bhai.\nSaari settings default ho gayi hain.\nRules, welcome, seekhe hue jawab aur strikes saaf ho gaye hain.\nBot ON hai, nayi shuruaat mubarak ho.");
}, { owner: true });
cmd("restart", "admin", "bot restart ka tareeqa", (ctx) => ctx.send("Bhai restart ke liye Termux mein Ctrl+C dabao phir npm start chalao. Bot waisa hi chal raha hai."), { owner: true });
cmd("addadmin", "admin", "@banda ko bot admin banao", (ctx) => {
  if (!needMention(ctx, "addadmin @banda")) return;
  if (!db.admins.includes(ctx.mentionId)) db.admins.push(ctx.mentionId);
  save(); mentionSend(ctx, ctx.mentionId, ctx.mentionName, "tum bot admin ban gaye ho bhai.");
}, { owner: true });
cmd("removeadmin", "admin", "@banda se admin wapas lo", (ctx) => {
  if (!needMention(ctx, "removeadmin @banda")) return;
  db.admins = db.admins.filter((id) => id !== ctx.mentionId); save();
  mentionSend(ctx, ctx.mentionId, ctx.mentionName, "tumhari admin wapas le li gayi hai bhai.");
}, { owner: true });
cmd("botadmins", "admin", "bot admins ki list", (ctx) => {
  const ids = [...new Set([OWNER_ID, ...(config.adminIds || []).map(String), ...db.admins])];
  ctx.api.getUserInfo(ids, (err, users) => ctx.send("Bot Admins:\n" + ids.map((id, i) => (i + 1) + ". " + (users && users[id] ? users[id].name : id) + (id === OWNER_ID ? " (Owner)" : "")).join("\n")));
});
cmd("ban", "admin", "@banda bot use na kar sake", (ctx) => {
  if (!needMention(ctx, "ban @banda")) return;
  if (ctx.mentionId === OWNER_ID) return ctx.send("Bhai owner ko ban nahi kar sakte.");
  if (!db.banned.includes(ctx.mentionId)) db.banned.push(ctx.mentionId);
  save(); mentionSend(ctx, ctx.mentionId, ctx.mentionName, "tum bot se ban ho gaye ho bhai.");
}, { admin: true });
cmd("unban", "admin", "@banda ka ban khatam karo", (ctx) => {
  if (!needMention(ctx, "unban @banda")) return;
  db.banned = db.banned.filter((id) => id !== ctx.mentionId); save();
  mentionSend(ctx, ctx.mentionId, ctx.mentionName, "tumhara ban khatam ho gaya bhai.");
}, { admin: true });
cmd("setprefix", "admin", "-setprefix ! prefix badlo", (ctx) => {
  const p = (ctx.args[0] || "").slice(0, 3);
  if (!p) return ctx.send("Bhai naya prefix likho, jaise " + prefix() + "setprefix !");
  db.prefix = p; save(); ctx.send("Prefix badal gaya bhai, ab hai: " + p);
}, { owner: true });
cmd("broadcast", "admin", "saare groups mein message bhejo", (ctx) => {
  if (!ctx.argText) return ctx.send("Bhai message likho.");
  ctx.api.getThreadList(50, null, ["INBOX"], (err, list) => {
    if (err || !list) return ctx.send("Groups ki list nahi mili bhai.");
    const groups = list.filter((t) => t.isGroup).slice(0, 20);
    groups.forEach((t, i) => setTimeout(() => sendLines(ctx.api, t.threadID, "NOTEX BOT elaan\n" + ctx.argText), i * 1500));
    ctx.send(groups.length + " groups mein message bheja ja raha hai bhai.");
  });
}, { owner: true });
cmd("addmoney", "admin", "-addmoney @banda 1000 paisay do", (ctx) => {
  if (!needMention(ctx, "addmoney @banda 1000")) return;
  const amt = parseInt((ctx.argText.match(/\d+/) || [])[0]);
  if (!amt) return ctx.send("Bhai raqam likho.");
  user(ctx.mentionId).balance += amt; save();
  mentionSend(ctx, ctx.mentionId, ctx.mentionName, "tumhein " + money(amt) + " diye gaye hain bhai.");
}, { owner: true });


// ===== AI + MEDIA (free, bina key, verify kiye hue endpoints) =====
cmd("ai", "ai", "AI se baat karo", async (ctx) => {
  if (!ctx.argText) return ctx.send("Bhai sawal likho, jaise " + prefix() + "ai salaam bhai kese ho");
  try {
    const data = await fetchJson("https://api.kilo.ai/api/gateway/v1/chat/completions", {
      method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "NOTEX-BOT/2.1 (Messenger bot)" },
      body: JSON.stringify({ model: "kilo-auto/free", messages: [
        { role: "system", content: "You are NOTEX BOT, owner is NOTEX. Always reply in short friendly English, even if the user writes Roman Urdu or Hindi. Keep each line simple." },
        { role: "user", content: ctx.argText.slice(0, 1000) }] }),
    });
    const reply = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!reply) throw new Error("khaali jawab");
    await sendSentences(ctx.api, ctx.threadId, null, reply.slice(0, 1500));
  } catch { ctx.send("Bhai AI abhi jawab nahi de raha, thodi dair baad try karo."); }
});
cmd("imagine", "ai", "AI tasveer banao", async (ctx) => {
  if (!ctx.argText) return ctx.send("Bhai tasveer ki baat likho, jaise " + prefix() + "imagine white honda civic car");
  ctx.send("Tasveer ban rahi hai bhai, ruk jao.");
  try { await sendAttachment(ctx, "https://image.pollinations.ai/prompt/" + encodeURIComponent(ctx.argText.slice(0, 300)) + "?width=768&height=768&nologo=true&seed=" + rnd(1, 99999), ".jpg", "Tasveer tayyar hai bhai"); }
  catch { ctx.send("Bhai tasveer nahi ban saki, dobara try karo."); }
});
cmd("voice", "ai", "baat ko awaaz mein badlo", async (ctx) => {
  if (!ctx.argText) return ctx.send("Bhai bolne wali baat likho.");
  try { await sendAttachment(ctx, "https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=ur&q=" + encodeURIComponent(ctx.argText.slice(0, 180)), ".mp3", "Awaaz tayyar hai bhai"); }
  catch { ctx.send("Bhai awaaz nahi ban saki, dobara try karo."); }
});
cmd("translate", "ai", "-translate hello bhai", async (ctx) => {
  let args = ctx.args.slice(); let tl = "ur";
  if (/^[a-z]{2}$/i.test(args[0] || "") && args.length > 1) tl = args.shift().toLowerCase();
  const text = args.join(" ");
  if (!text) return ctx.send("Bhai baat likho, jaise " + prefix() + "translate hello bhai ya " + prefix() + "translate en salaam bhai");
  try {
    const data = await fetchJson("https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=" + tl + "&dt=t&q=" + encodeURIComponent(text.slice(0, 500)));
    const out = (data[0] || []).map((x) => x[0]).join("");
    ctx.send(out || "Bhai tarjuma nahi mila.");
  } catch { ctx.send("Bhai tarjuma nahi ho saka, dobara try karo."); }
});
cmd("tr", "ai", "translate ka short naam", async (ctx) => commands.translate.handler(ctx));

function gifCmd(name, endpoint, verb) {
  cmd(name, "media", verb, async (ctx) => {
    try {
      const who = ctx.mentionName ? "@" + ctx.mentionName + " " : "";
      const mentions = ctx.mentionId ? [{ id: String(ctx.mentionId), tag: "@" + ctx.mentionName, fromIndex: 0 }] : null;
      await sendAnimeGif(ctx, endpoint, who + verb, mentions);
    } catch { ctx.send("Bhai GIF nahi aa saka, dobara try karo."); }
  });
}
gifCmd("slap", "slap", "tumhein thappad para hai bhai");
gifCmd("hug", "hug", "tumhein zor ki jhappi bheji hai bhai");
gifCmd("kiss", "kiss", "tumhein pyaar bheja hai");
gifCmd("pat", "pat", "sar par pyaar se haath phera hai bhai");
gifCmd("punch", "punch", "tumhein mukka para hai bhai");
async function sendMeme(ctx, sub) {
  const subs = sub ? [sub] : ["memes", "dankmemes", "wholesomememes", "me_irl"];
  for (let i = 0; i < 3; i++) {
    try {
      const data = await fetchJson("https://meme-api.com/gimme/" + pick(subs));
      if (data.nsfw || data.spoiler || !data.url) continue;
      await sendAttachment(ctx, data.url, path.extname(new URL(data.url).pathname) || ".jpg", data.title || "Meme hazir hai bhai");
      return;
    } catch {}
  }
  ctx.send("Bhai meme nahi aa saka, dobara try karo.");
}
cmd("meme", "media", "funny meme bhejo", async (ctx) => sendMeme(ctx, null));
cmd("memes", "media", "meme bhejo", async (ctx) => sendMeme(ctx, "memes"));
cmd("dankmeme", "media", "dank meme bhejo", async (ctx) => sendMeme(ctx, "dankmemes"));
cmd("wholesome", "media", "acha sa meme bhejo", async (ctx) => sendMeme(ctx, "wholesomememes"));
cmd("cat", "media", "billi ki tasveer", async (ctx) => {
  try { const d = await fetchJson("https://api.thecatapi.com/v1/images/search"); await sendAttachment(ctx, d[0].url, ".jpg", "Billi hazir hai bhai"); }
  catch { ctx.send("Bhai billi nahi aa saki, dobara try karo."); }
});
cmd("dog", "media", "kuttay ki tasveer", async (ctx) => {
  try { const d = await fetchJson("https://dog.ceo/api/breeds/image/random"); await sendAttachment(ctx, d.message, ".jpg", "Kutta hazir hai bhai"); }
  catch { ctx.send("Bhai kutta nahi aa saka, dobara try karo."); }
});
cmd("anime", "media", "anime tasveer", async (ctx) => {
  try { await sendAnimeGif(ctx, "happy", "Anime tasveer hazir hai bhai"); }
  catch { ctx.send("Bhai anime tasveer nahi aa saki, dobara try karo."); }
});
cmd("song", "media", "-song atif aslam gaana dhoondo", async (ctx) => {
  if (!ctx.argText) return ctx.send("Bhai gaanay ka naam likho.");
  try {
    const d = await fetchJson("https://itunes.apple.com/search?term=" + encodeURIComponent(ctx.argText) + "&media=music&limit=3");
    if (!d.results || !d.results.length) return ctx.send("Bhai gaana nahi mila.");
    const lines = d.results.map((r, i) => (i + 1) + ". " + r.trackName + " - " + r.artistName);
    await ctx.send(lines.join("\n"));
    if (d.results[0].previewUrl) await sendAttachment(ctx, d.results[0].previewUrl, ".m4a", "Gaane ki jhalak suno bhai");
  } catch { ctx.send("Bhai gaana nahi mil saka, dobara try karo."); }
});
cmd("video", "media", "-video youtube ya tiktok link, maloomat lo", async (ctx) => {
  const url = (ctx.argText.match(/https?:\/\/\S+/) || [])[0];
  if (!url) return ctx.send("Bhai YouTube ya TikTok ka link do.");
  try {
    const isYt = /youtube\.com|youtu\.be/.test(url);
    const data = await fetchJson((isYt ? "https://www.youtube.com/oembed?format=json&url=" : "https://www.tiktok.com/oembed?url=") + encodeURIComponent(url));
    await ctx.send(["Title: " + (data.title || "?"), "Banane wala: " + (data.author_name || "?"), "Link: " + url].join("\n"));
    if (data.thumbnail_url) await sendAttachment(ctx, data.thumbnail_url, ".jpg", "Video ki tasveer hazir hai bhai");
  } catch { ctx.send("Bhai is video ki maloomat nahi mili, link check karo."); }
});



// ===== v2.3 EXTRA SYSTEM =====
const hadeesList=[
"Rasool Allah ﷺ ne farmaya: Tum mein sab se behtar woh hai jo Quran seekhe aur sikhaye. (Bukhari)",
"Rasool Allah ﷺ ne farmaya: Pakizgi iman ka hissa hai. (Muslim)",
"Rasool Allah ﷺ ne farmaya: Jo Allah aur aakhri din par iman rakhta hai woh achi baat kahe ya khamosh rahe. (Bukhari, Muslim)",
"Rasool Allah ﷺ ne farmaya: Musalman woh hai jis ki zubaan aur haath se doosre Musalman mehfooz rahein. (Bukhari)",
"Rasool Allah ﷺ ne farmaya: Sabr roshni hai. (Muslim)",
"Rasool Allah ﷺ ne farmaya: Allah naram hai aur narmi ko pasand farmata hai. (Bukhari, Muslim)",
"Rasool Allah ﷺ ne farmaya: Dene wala haath lene wale haath se behtar hai. (Bukhari)",
"Rasool Allah ﷺ ne farmaya: Sachai neki ki taraf le jati hai aur neki jannat ki taraf. (Bukhari, Muslim)"];
const duaList=[
"Ya Allah, humein duniya aur aakhirat ki bhalai ata farma aur aag ke azaab se bacha. Aameen.",
"Ya Allah, mere walidain par reham farma jaise unhon ne bachpan mein mujhe pala. Aameen.",
"Ya Allah, humein halal rizq, sehat aur sukoon wali zindagi ata farma. Aameen.",
"Ya Allah, hamare dilon ko iman par mazboot kar de aur gunahon se bacha. Aameen.",
"Ya Allah, beemaron ko shifa, pareshanon ko sukoon aur qarz daron ko aasani ata farma. Aameen.",
"Ya Allah, humein namaz ka paband bana aur apni yaad se ghafil na kar. Aameen."];
const nameMeanings={salman:"salamat rehne wala, mehfooz",muhammad:"tareef kiya gaya",ahmed:"sab se zyada tareef karne wala",ali:"buland, aala",hassan:"khoobsurat, acha",hussain:"khoobsurat, nek",usman:"sher ke bachay jaisa bahadur",umar:"zindagi, aabaad karne wala",bilal:"tari, nami",hamza:"sher, mazboot",fatima:"bachne wali, paak",aisha:"zinda, khush haal",maryam:"paak, ibadat guzaar",zainab:"khushboo dar phool",noor:"roshni",hira:"heera",sana:"tareef, roshni",iqra:"parho",mahnoor:"chand ki roshni",abdullah:"Allah ka banda",ibrahim:"baap, buzurg",yusuf:"Allah barhaye",ismail:"Allah sunta hai",khalid:"hamesha rehne wala",tariq:"subah ka tara",farhan:"khush",adnan:"hamesha rehne wala",arslan:"sher",danish:"samajhdaari",zeeshan:"shaan wala",shahid:"gawah",imran:"aabaadi, taraqqi",noman:"khoon, laal phool",waseem:"khoobsurat",asim:"bachane wala",kashif:"kholne wala, zahir karne wala",sajid:"sajda karne wala",rashid:"hidayat yafta",nadeem:"dost, saathi",junaid:"chhota lashkar",talha:"keekar ka darakht",saad:"khushi, qismat",anas:"mohabbat, lagao",musa:"pani se nikala gaya",isa:"Allah ki najaat",nora:"roshni wali",dev:"bara, azeem",notex:"NOTEX bhai ka apna naam, shaan hi alag hai"};
const shopItems={chai:{price:50,label:"Chai"},burger:{price:300,label:"Burger"},pizza:{price:800,label:"Pizza"},mobile:{price:15000,label:"Mobile"},bike:{price:50000,label:"Bike"},car:{price:500000,label:"Car"},civic:{price:2500000,label:"Honda Civic Reborn"},sona:{price:100000,label:"Sona"},heera:{price:250000,label:"Heera"},crown:{price:1000000,label:"Crown"}};
function inv(e){ if(!e.inventory)e.inventory={}; return e.inventory; }
cmd("dp","media","profile pic",async(ctx)=>{const id=ctx.mentionId||ctx.senderId;try{await sendAttachment(ctx,"https://graph.facebook.com/"+id+"/picture?type=large",".jpg","Profile pic hazir hai bhai");}catch{ctx.send("Bhai profile pic nahi mili.");}});
cmd("cover","media","cover photo",async(ctx)=>{const id=ctx.mentionId||ctx.senderId;ctx.api.getUserInfo(id,async(err,info)=>{const u=info&&info[id];const url=u&&(u.cover||u.coverPhoto);if(!url)return ctx.send("Bhai cover photo nahi mili, profile band ho sakti hai.");try{await sendAttachment(ctx,String(url),".jpg","Cover hazir hai bhai");}catch{ctx.send("Bhai cover nahi aa saka.");}});});
cmd("threads","admin","thread list",ctx=>{ctx.api.getThreadList(20,null,["INBOX"],(err,list)=>{if(err||!list)return ctx.send("Bhai list nahi mili.");ctx.send(list.slice(0,15).map((t,i)=>(i+1)+". "+(t.name||t.threadID)+(t.isGroup?" [group]":"")).join("\n"));});},{owner:true});
cmd("pending","admin","pending requests",ctx=>{ctx.api.getThreadList(20,null,["PENDING"],(err,list)=>{if(err||!list||!list.length)return ctx.send("Bhai koi pending request nahi hai.");ctx.send(list.map((t,i)=>(i+1)+". "+(t.name||t.threadID)+" | "+t.threadID).join("\n")+"\nAccept ke liye "+prefix()+"accept threadID");});},{owner:true});
cmd("accept","admin","request accept",ctx=>{const id=(ctx.args[0]||ctx.threadId);if(!ctx.api.handleMessageRequest)return ctx.send("Bhai ye feature is version mein nahi hai.");ctx.api.handleMessageRequest(id,true,err=>ctx.send(err?"Bhai accept nahi hua.":"Request accept ho gayi bhai."));},{owner:true});
cmd("reject","admin","request reject",ctx=>{const id=(ctx.args[0]||ctx.threadId);if(!ctx.api.handleMessageRequest)return ctx.send("Bhai ye feature is version mein nahi hai.");ctx.api.handleMessageRequest(id,false,err=>ctx.send(err?"Bhai reject nahi hua.":"Request reject ho gayi bhai."));},{owner:true});
cmd("setname","group","apna nickname",ctx=>{const name=ctx.argText.trim();if(!name)return ctx.send("Bhai naam likho.");ctx.api.changeNickname(name,ctx.threadId,ctx.senderId,err=>ctx.send(err?"Bhai nickname nahi badla.":"Nickname badal gaya bhai: "+name));});
cmd("setemoji","group","emoji alias",async ctx=>commands.emoji.handler(ctx),{admin:true});
cmd("setcolor","group","color alias",async ctx=>commands.color.handler(ctx),{admin:true});
cmd("gadmin","group","group admin add/remove",ctx=>{if(!needMention(ctx,"gadmin @banda add"))return;const sub=(ctx.args.find(a=>/add|remove/i.test(a))||"add").toLowerCase();if(!ctx.api.changeAdminStatus)return ctx.send("Bhai ye feature is version mein nahi hai.");ctx.api.changeAdminStatus(ctx.threadId,[ctx.mentionId],sub==="add",err=>ctx.send(err?"Bhai nahi ho saka, bot group admin hona chahiye.":sub==="add"?"Group admin bana diya bhai.":"Group admin hata diya bhai."));},{admin:true});
cmd("unsend","group","bot ka message delete",ctx=>{const reply=ctx.event.messageReply;const id=reply&&(reply.messageID||reply.messageId);if(!id)return ctx.send("Bhai bot ke message par reply karke "+prefix()+"unsend likho.");ctx.api.unsendMessage(id,err=>ctx.send(err?"Bhai delete nahi hua, sirf bot ka message delete hota hai.":"Message delete ho gaya bhai."));},{admin:true});
cmd("react","utility","react karo",ctx=>{const reply=ctx.event.messageReply;const id=(reply&&(reply.messageID||reply.messageId))||ctx.event.messageID;const emoji=ctx.args[0]||"❤️";try{ctx.api.setMessageReaction(emoji,id,ctx.threadId,()=>{});}catch{}ctx.send("React kar diya bhai "+emoji);});
cmd("sticker","media","sticker gif",async ctx=>{try{await sendAnimeGif(ctx,"happy","Sticker hazir hai bhai");}catch{ctx.send("Bhai sticker nahi aa saka.");}});
cmd("gif","media","gif search",async ctx=>{const cats=["hug","kiss","pat","slap","punch","happy","sad","angry","laugh","cry","dance","wave","wink","poke","bite","blush","sleep","thumbsup"];const q=(ctx.args[0]||"happy").toLowerCase();const cat=cats.includes(q)?q:"happy";try{await sendAnimeGif(ctx,cat,"GIF hazir hai bhai");}catch{ctx.send("Bhai GIF nahi aa saka. Categories: "+cats.join(", "));}});
cmd("wiki","utility","wikipedia",async ctx=>{if(!ctx.argText)return ctx.send("Bhai topic likho.");try{const d=await fetchJson("https://en.wikipedia.org/api/rest_v1/page/summary/"+encodeURIComponent(ctx.argText.replace(/ /g,"_")));ctx.send((d.title||ctx.argText)+"\n"+String(d.extract||"Maloomat nahi mili.").slice(0,900));}catch{ctx.send("Bhai wiki par ye nahi mila.");}});
cmd("define","utility","lafz ka matlab",async ctx=>{const w=(ctx.args[0]||"").toLowerCase();if(!w)return ctx.send("Bhai lafz likho.");try{const d=await fetchJson("https://api.dictionaryapi.dev/api/v2/entries/en/"+encodeURIComponent(w));const m=d[0].meanings[0];ctx.send(w+" ("+m.partOfSpeech+")\n"+m.definitions[0].definition);}catch{ctx.send("Bhai is lafz ka matlab nahi mila.");}});
cmd("math","utility","math alias",async ctx=>commands.calc.handler(ctx));
cmd("convert","utility","unit badlo",ctx=>{const n=parseFloat(ctx.args[0]);const from=(ctx.args[1]||"").toLowerCase();const to=(ctx.args[2]||"").toLowerCase();const table={km_mi:0.621371,mi_km:1.60934,kg_lb:2.20462,lb_kg:0.453592,m_ft:3.28084,ft_m:0.3048,cm_in:0.393701,in_cm:2.54,l_gal:0.264172,gal_l:3.78541};if(!isFinite(n)||!from||!to)return ctx.send("Bhai aise likho: "+prefix()+"convert 10 km mi");if(from==="c"&&to==="f")return ctx.send(n+" C = "+(n*9/5+32).toFixed(2)+" F");if(from==="f"&&to==="c")return ctx.send(n+" F = "+((n-32)*5/9).toFixed(2)+" C");const f=table[from+"_"+to];ctx.send(f?n+" "+from+" = "+(n*f).toFixed(4)+" "+to:"Bhai ye conversion nahi hai. km mi, kg lb, m ft, cm in, l gal, c f");});
cmd("currency","utility","currency rate",async ctx=>{const amt=parseFloat(ctx.args[0])||1;const from=(ctx.args[1]||"USD").toUpperCase();const to=(ctx.args[2]||"PKR").toUpperCase();try{const d=await fetchJson("https://open.er-api.com/v6/latest/"+from);const rate=d.rates&&d.rates[to];if(!rate)throw new Error("rate");ctx.send(amt+" "+from+" = "+(amt*rate).toLocaleString("en-PK",{maximumFractionDigits:2})+" "+to);}catch{ctx.send("Bhai rate nahi mila, currency code check karo.");}});
cmd("prayer","utility","namaz waqt",async ctx=>{const city=ctx.argText||"Lahore";try{const d=await fetchJson("https://api.aladhan.com/v1/timingsByCity?city="+encodeURIComponent(city)+"&country=Pakistan&method=1");const t=d.data.timings;ctx.send(["Namaz waqt "+city,"Fajr: "+t.Fajr,"Dhuhr: "+t.Dhuhr,"Asr: "+t.Asr,"Maghrib: "+t.Maghrib,"Isha: "+t.Isha].join("\n"));}catch{ctx.send("Bhai namaz waqt nahi mila, sheher check karo.");}});
cmd("hadees","utility","hadees",ctx=>ctx.sendRaw(pick(hadeesList)));
cmd("dua","utility","dua",ctx=>ctx.sendRaw(pick(duaList)));
cmd("islamic","utility","islamic quote",ctx=>ctx.sendRaw(pick([...hadeesList,...duaList])));
cmd("namemeaning","utility","naam ka matlab",ctx=>{const n=(ctx.args[0]||"").toLowerCase().replace(/[^a-z]/g,"");if(!n)return ctx.send("Bhai naam likho.");ctx.send(nameMeanings[n]?n+" ka matlab: "+nameMeanings[n]:"Bhai is naam ka matlab meri list mein nahi hai.");});
cmd("lovepct","fun","love percent",async ctx=>commands.love.handler(ctx));
cmd("friendship","fun","dosti percent",ctx=>{if(needMention(ctx,"friendship @banda"))mentionSend(ctx,ctx.mentionId,ctx.mentionName,"dosti ka meter: "+rnd(0,100)+"% bhai, dosti salamat rahe.");});
cmd("couple","fun","random 2 members ki relationship romantic anime",async ctx=>{
  const info=await new Promise(r=>{try{ctx.api.getThreadInfo(ctx.threadId,(e,i)=>r(e?null:i));}catch{r(null);}});
  const ids=((info&&info.participantIDs)||[]).map(String).filter(id=>id!==ctx.botId);
  if(ids.length<2)return ctx.send("Bhai ye command group mein chalao, kam az kam 2 members chahiye.");
  const a=ids[Math.floor(Math.random()*ids.length)];
  let b=a; while(b===a)b=ids[Math.floor(Math.random()*ids.length)];
  await sendRelationship(ctx,a,b);
});
cmd("shadi","fun","shadi romantic anime dono naam ke saath",async ctx=>{
  const ids=Object.keys(ctx.event.mentions||{});
  if(ids.length>=2)return sendShadi(ctx,ids[0],ids[1]);
  if(ids.length===1)return sendShadi(ctx,ctx.senderId,ids[0]);
  ctx.send("Bhai aise likho "+prefix()+"shadi @a @b");
});
cmd("marry","fun","shadi romantic anime dono naam ke saath",async ctx=>commands.shadi.handler(ctx));

cmd("divorce","fun","divorce anime dono naam ke saath",async ctx=>{
  const ids=Object.keys(ctx.event.mentions||{});
  if(ids.length>=2)return sendDivorce(ctx,ids[0],ids[1]);
  if(ids.length===1)return sendDivorce(ctx,ctx.senderId,ids[0]);
  ctx.send("Bhai aise likho "+prefix()+"divorce @a @b");
});
cmd("king","fun","random ya mention banda king anime",async ctx=>sendTitleCard(ctx,"KING",0xffc42eff,["Taaj: Sona wala","Hukm: Group mein chalega","Power: "+rnd(70,100)+"%","Owner: NOTEX"]));
cmd("queen","fun","random ya mention bandi queen romantic anime",async ctx=>sendTitleCard(ctx,"QUEEN",0xff2e63ff,["Taaj: Heere wala","Hukm: Group mein chalega","Power: "+rnd(70,100)+"%","Owner: NOTEX"]));
cmd("villain","fun","random ya mention banda villain anime",async ctx=>sendTitleCard(ctx,"VILLAIN",0x8a2be2ff,["Jurum: Group mein fasaad","Power: "+rnd(70,100)+"%","Khatra: Bohat zyada","Owner: NOTEX"]));
cmd("hero","fun","random ya mention banda hero anime",async ctx=>sendTitleCard(ctx,"HERO",0x2e9bffff,["Kaam: Sab ki madad","Power: "+rnd(70,100)+"%","Dil: Bohat bara","Owner: NOTEX"]));
cmd("raid","fun","raid @banda galian anime GIF ke saath",async ctx=>{
  if(!needMention(ctx,"raid @banda"))return;
  const name=ctx.mentionName;
  const body="@"+name+" "+pelTextLang(detectGender(name,ctx.argText),pelLangFromArg(ctx.argText,ctx.argText))+" "+pick(pelHearts);
  const mentions=[{id:String(ctx.mentionId),tag:"@"+name,fromIndex:0}];
  try{await sendAnimeGif(ctx,pick(["slap","punch","angry"]),body,mentions);}
  catch{await sendPelLines(ctx.api,ctx.threadId,mentions,body);}
});
cmd("jail","fun","jail anime naam ke saath",async ctx=>{
  const id=String(ctx.mentionId||ctx.senderId); const names=await getUserNames(ctx.api,[id]);
  const crime=pick(["zyada bakwas","group mein shor","admin ko tang karna","bina wajah hansna"]);
  const days=rnd(1,30);
  await sendSingleCard(ctx,{style:"jail",title:"JAIL",id,name:names[id],lines:["Jurm: "+crime,"Saza: "+days+" din"],accent:0xff2e63ff},
    ["JAIL","Naam: "+names[id],"Jurm: "+crime,"Saza: "+days+" din"]);
});
cmd("wanted","fun","wanted anime naam ke saath",async ctx=>{
  const id=String(ctx.mentionId||ctx.senderId); const names=await getUserNames(ctx.api,[id]);
  const crime=pick(["group mein zyada bakwas","sab ko tang karna","bina wajah hansna","admin ko tang karna"]);
  const reward=money(rnd(10000,1000000));
  await sendSingleCard(ctx,{style:"wanted",title:"WANTED",id,name:names[id],lines:["Jurm: "+crime,"Inaam: "+reward]},
    ["WANTED","Naam: "+names[id],"Jurm: "+crime,"Inaam: "+reward,"Pakro aur owner ko batao"]);
});
cmd("fuck","fun","@banda funny fuck romantic anime ke saath",async ctx=>{
  if(!needMention(ctx,"fuck @banda"))return;
  const id=String(ctx.mentionId);
  const names=await getUserNames(ctx.api,[id]);
  const name=names[id]||ctx.mentionName||"Member";
  const ownerPlain=cardName(String(OWNER_NAME).normalize("NFKC"))||"NOTEX";
  const tag="@"+name;
  const body=["FUCKED ❤️",tag+" owner "+ownerPlain+" se fucked ho raha hai","Mazaaq wala scene hai","Dil par mat lo"].join("\n");
  await sendRomanticAnime(ctx,["kiss","hug","cuddle","blush"],body,[{id,tag,fromIndex:body.indexOf(tag)}]);
});
cmd("rankcard","economy","rank romantic anime naam ke saath",async ctx=>{
  const id=String(ctx.mentionId||ctx.senderId); const e=user(id);
  const rows=Object.entries(db.users).sort((a,b)=>b[1].level-a[1].level||b[1].xp-a[1].xp);
  const rank=rows.findIndex(r=>r[0]===id)+1;
  const names=await getUserNames(ctx.api,[id]);
  const lines=["Rank #"+rank+"  Level "+e.level,"XP "+e.xp+"/"+(e.level*100),"Balance "+money(e.balance+e.bank),"Jeet "+e.wins+"  Haar "+e.losses];
  await sendSingleCard(ctx,{style:"rank",title:"RANK",id,name:names[id],lines,bar:e.xp/(e.level*100),accent:0xffc42eff},
    ["RANK","Naam: "+names[id]].concat(lines));
});
cmd("reward","economy","hafta inaam",ctx=>{const e=user(ctx.senderId);const left=604800000-(Date.now()-(e.reward||0));if(left>0)return ctx.send("Bhai hafta inaam le liya hai, "+Math.ceil(left/86400000)+" din baad aana.");const prize=rnd(2000,5000);e.balance+=prize;e.reward=Date.now();save();ctx.send("Hafta inaam mila bhai: "+money(prize)+"\nBalance: "+money(e.balance));});
cmd("shop","economy","dukaan",ctx=>ctx.send("NOTEX SHOP\n"+Object.entries(shopItems).map(([k,v])=>k+" - "+money(v.price)).join("\n")+"\nKharidne ke liye "+prefix()+"buy naam"));
cmd("buy","economy","cheez kharido",ctx=>{const key=(ctx.args[0]||"").toLowerCase();const item=shopItems[key];if(!item)return ctx.send("Bhai ye cheez dukaan mein nahi hai. "+prefix()+"shop dekho.");const e=user(ctx.senderId);if(e.balance<item.price)return ctx.send("Bhai paisay kam hain, chahiye "+money(item.price));e.balance-=item.price;inv(e)[key]=(inv(e)[key]||0)+1;save();ctx.send(item.label+" kharid liya bhai.\nBalance: "+money(e.balance));});
cmd("inventory","economy","apna saamaan",ctx=>{const e=user(ctx.mentionId||ctx.senderId);const items=Object.entries(inv(e));ctx.send(items.length?"Tumhara saamaan:\n"+items.map(([k,v])=>(shopItems[k]?shopItems[k].label:k)+" x"+v).join("\n"):"Bhai saamaan khaali hai. "+prefix()+"shop se kharido.");});
cmd("pet","economy","paalto janwar",ctx=>{const e=user(ctx.senderId);if(!e.pet){const pets=["billi","kutta","tota","khargosh","ghoda"];e.pet={name:ctx.argText||pick(pets),level:1,hunger:50};save();return ctx.send("Tumhein naya pet mila bhai: "+e.pet.name);}ctx.send("Pet: "+e.pet.name+"\nLevel: "+e.pet.level+"\nBhook: "+e.pet.hunger+"%\nKhilane ke liye "+prefix()+"feedpet");});
cmd("feedpet","economy","pet ko khilao",ctx=>{const e=user(ctx.senderId);if(!e.pet)return ctx.send("Bhai pehle "+prefix()+"pet lo.");if(e.balance<50)return ctx.send("Bhai khana kharidne ke paisay nahi hain.");e.balance-=50;e.pet.hunger=Math.max(0,e.pet.hunger-40);if(Math.random()<0.3)e.pet.level++;save();ctx.send(e.pet.name+" ne khana kha liya bhai.\nBhook: "+e.pet.hunger+"% | Level: "+e.pet.level);});
cmd("fishing","economy","machli pakro",ctx=>{const e=user(ctx.senderId);const left=1800000-(Date.now()-(e.fishing||0));if(left>0)return ctx.send("Bhai machliyan thak gayi hain, "+Math.ceil(left/60000)+" minute ruk jao.");e.fishing=Date.now();if(Math.random()<0.35){save();return ctx.send("Bhai jaal khaali aaya, kuch nahi mila.");}const fish=pick(["rohu","catla","singhara","jheenga","sona machli"]);const price=fish==="sona machli"?rnd(1000,3000):rnd(80,450);e.balance+=price;save();ctx.send(fish+" pakri bhai, bech kar mile "+money(price)+"\nBalance: "+money(e.balance));});
cmd("mining","economy","khan khodo",ctx=>{const e=user(ctx.senderId);const left=1800000-(Date.now()-(e.mining||0));if(left>0)return ctx.send("Bhai khaan band hai, "+Math.ceil(left/60000)+" minute ruk jao.");e.mining=Date.now();if(Math.random()<0.3){save();return ctx.send("Bhai sirf pathar mila, kuch haath nahi aaya.");}const ore=pick(["koyla","loha","chandi","sona","heera"]);const price={koyla:rnd(50,150),loha:rnd(150,350),chandi:rnd(400,900),sona:rnd(1000,2500),heera:rnd(3000,7000)}[ore];e.balance+=price;save();ctx.send(ore+" mila bhai, bech kar mile "+money(price)+"\nBalance: "+money(e.balance));});



cmd("setdp","group","group DP badlo, image par reply karo",async ctx=>{
  const atts=(ctx.event.messageReply&&ctx.event.messageReply.attachments)||ctx.event.attachments||[];
  const url=(atts[0]&&(atts[0].url||atts[0].largePreviewUrl||atts[0].previewUrl))||(ctx.argText.match(/https?:\/\/\S+/)||[])[0];
  if(!url)return ctx.send("Bhai kisi image par reply karke "+prefix()+"setdp likho, ya image ka link do.");
  if(!ctx.api.changeGroupImage)return ctx.send("Bhai group DP badalne wala method is version mein nahi hai.");
  try{
    const r=await fetch(url,{signal:AbortSignal.timeout(30000),headers:{"User-Agent":"NOTEX-BOT/2.3"}});
    if(!r.ok)throw new Error("http "+r.status);
    const file=path.join(__dirname,"dp-"+Date.now()+".jpg");
    fs.writeFileSync(file,Buffer.from(await r.arrayBuffer()));
    await new Promise((resolve,reject)=>{const done=(e)=>{setTimeout(()=>fs.unlink(file,()=>{}),2000);e?reject(e):resolve();};try{const stream=fs.createReadStream(file);stream.on("error",()=>{});const pr=ctx.api.changeGroupImage(stream,String(ctx.threadId),done);if(pr&&pr.catch)pr.catch(()=>{});}catch(e){done(e);}});
    ctx.send("Group ki DP badal gayi bhai.");
  }catch{ctx.send("Bhai DP nahi badli, bot group admin hona chahiye aur image sahi honi chahiye.");}
},{admin:true});


// ---------- welcome / leave ----------
async function sendGifUrl(api, threadId, url, body) {
  const ctx = { api, threadId };
  await sendAttachment(ctx, url, ".gif", body || "");
}
async function handleWelcome(api, event, botId) {
  const t = thread(event.threadID);
  if (t.welcomeOn === false) return;
  const added = (event.logMessageData && event.logMessageData.addedParticipants) || [];
  const info = await new Promise((resolve) => { try { api.getThreadInfo(event.threadID, (e, i) => resolve(e ? null : i)); } catch { resolve(null); } });
  const members = info && info.participantIDs ? info.participantIDs.length : "?";
  const admins = info && info.adminIDs ? info.adminIDs.length : "?";
  const groupName = (info && info.name) || "is group";
  for (const part of added) {
    if (String(part.userFbId) === String(botId)) {
      if (OWNER_ID) await sendLines(api, OWNER_ID, "NOTEX BOT ALERT\nBot naye group mein add ho gaya hai\nGroup " + groupName + "\nGroup ID " + event.threadID + "\nMembers " + members);
      continue;
    }
    const name = String(part.fullName || "Member").replace(/\s+/g, " ").trim();
    // Har welcome par naya rule, pichla wala dobara nahi aata.
    const welcomeRules = [
      "Respect everyone and keep the vibe clean",
      "No spam links the bot is watching",
      "Abuse gets an instant roast reply",
      "Say hello first then join the fun",
      "No fighting with admins they run this place",
      "Keep it funny keep it friendly",
      "Deleted messages get caught here",
      "Voice notes and photos are welcome",
      "One message at a time no flooding",
      "Help new members like family",
      "No fake news no drama only bakchodi",
      "Owner word is final in this group",
    ];
    let ruleIdx = Math.floor(Math.random() * welcomeRules.length);
    if (welcomeRules.length > 1 && ruleIdx === t.lastWelcomeRule) ruleIdx = (ruleIdx + 1) % welcomeRules.length;
    t.lastWelcomeRule = ruleIdx; save();
    const greetings = [
      "You just entered the loudest group on Messenger",
      "The group was waiting for a new hero",
      "Fresh face fresh bakchodi lets go",
      "Welcome to the family make some noise",
      "Your seat is ready the show starts now",
    ];
    const closings = [
      "Introduce yourself and start the ronak",
      "Drop a hello and claim your place",
      "The floor is yours do not stay silent",
      "Bring your best bakchodi we are ready",
    ];
    const msg = t.welcome || pick(greetings);
    // Professional English design, asal tag pehli line mein poore naam ke saath.
    const body = [
      "@" + name + " ❤️",
      "🖤🖤🖤 WELCOME 🖤🖤🖤",
      msg,
      "⭐ Group " + groupName,
      "👥 Members " + members + " Admins " + admins,
      "👑 Owner " + OWNER_NAME,
      "📜 Rule of the moment",
      welcomeRules[ruleIdx],
      ...(t.rules ? ["📌 Group rule " + t.rules] : []),
      "🤖 Type " + prefix() + "help for all commands",
      pick(closings) + " 🔥",
    ].join("\n");
    const mentions = [{ id: String(part.userFbId), tag: "@" + name, fromIndex: body.indexOf("@" + name) }];
    if (t.welcomeCard === false) {
      await sendSentences(api, event.threadID, mentions, body);
    } else {
      try { await sendAnimeGif({ api, threadId: event.threadID }, pick(["wave", "happy", "wink", "blowkiss"]), body, mentions); }
      catch { await sendSentences(api, event.threadID, mentions, body); }
    }
  }
}
async function handleLeave(api, event, botId) {
  const leftId = event.logMessageData && event.logMessageData.leftParticipantFbId;
  if (!leftId) return;
  if (String(leftId) === String(botId)) {
    // Admin remove kare to bot khud wapis nahi aa sakta, ye Facebook ka rule hai.
    // Lekin owner ko foran DM alert chala jayega taake wo dobara add kar sake.
    const remover = event.author || (event.logMessageData && (event.logMessageData.actorFbId || event.logMessageData.removedByFbId)) || "";
    if (OWNER_ID) await sendLines(api, OWNER_ID, "NOTEX BOT ALERT\nBot group se remove kar diya gaya hai\nGroup ID " + event.threadID + (remover ? "\nRemove karne wala ID " + remover : "") + "\nBot khud wapis nahi aa sakta owner dobara add karega");
    return;
  }
  if (String(leftId) === OWNER_ID) { await sendOwnerGuard(api, event.threadID); return; }
  const info = await new Promise((resolve) => { try { api.getUserInfo(String(leftId), (e, i) => resolve(e ? null : i)); } catch { resolve(null); } });
  const fullName = (info && info[leftId] && info[leftId].name) || "banda";
  const name = fullName.split(" ")[0];
  const gender = detectGender(name, "");
  const gone = gender === "female" ? "chali gayi madarchod bandi" : "chala gaya madarchod";
  const customLeave = threadDefaultsExtra(thread(event.threadID)).leaveMsg;
  const body = [
    name + " " + gone,
    ...(customLeave ? [customLeave] : []),
    "Group chor kar bhaag " + (gender === "female" ? "gayi" : "gaya") + " himmat jawab de gayi",
    "Koi baat nahi group apni ronak se chalega",
    "Owner " + OWNER_NAME + " ka group hai jo gaya woh gaya",
    "Hanso sab ek aur gaya 😂"
  ].join("\n");
  try { await sendAnimeGif({ api, threadId: event.threadID }, "laugh", body); }
  catch { await sendSentences(api, event.threadID, null, body); }
}

// ---------- main ----------


// ===== v2.6 GOATBOT INTERESTING COMMANDS (safe, real) =====
// Risky cheezein nahi hain: koi eval nahi, koi shell nahi, koi code chalana nahi.
function threadDefaultsExtra(t) {
  if (t.autoseen === undefined) t.autoseen = false;
  if (t.autolink === undefined) t.autolink = false;
  if (t.autoreplyOn === undefined) t.autoreplyOn = true;
  if (t.protect === undefined) t.protect = false;
  if (t.leaveMsg === undefined) t.leaveMsg = "";
  if (t.lang === undefined) t.lang = "ur";
  if (t.antidelete === undefined) t.antidelete = true;
  if (t.voiceGali === undefined) t.voiceGali = true;
  if (t.groupAlert === undefined) t.groupAlert = true;
  if (t.dpWatch === undefined) t.dpWatch = false;
  if (!t.aliases || typeof t.aliases !== "object") t.aliases = {};
  if (!t.shortcuts || typeof t.shortcuts !== "object") t.shortcuts = {};
  if (!t.roles || typeof t.roles !== "object") t.roles = {};
  if (!t.warns || typeof t.warns !== "object") t.warns = {};
  if (!t.suspended || typeof t.suspended !== "object") t.suspended = {};
  if (!t.busy || typeof t.busy !== "object") t.busy = {};
  return t;
}
function toggleCmd(name, key, label) {
  cmd(name, "group", label + " on/off", (ctx) => {
    const t = threadDefaultsExtra(thread(ctx.threadId));
    const sub = (ctx.args[0] || "").toLowerCase();
    if (sub !== "on" && sub !== "off") return ctx.send(label + ": " + (t[key] ? "ON" : "OFF") + "\n" + prefix() + name + " on ya off likho bhai.");
    t[key] = sub === "on"; save();
    ctx.send(label + " " + (t[key] ? "ON" : "OFF") + " ho gaya bhai.");
  }, { admin: true });
}
function aliasCmd(name, target, category, opts) {
  cmd(name, category || "utility", target + " ka doosra naam", async (ctx) => commands[target].handler(ctx), opts || {});
}
function replyImageUrl(ctx) {
  const atts = (ctx.event.messageReply && ctx.event.messageReply.attachments) || ctx.event.attachments || [];
  return (atts[0] && (atts[0].url || atts[0].largePreviewUrl || atts[0].previewUrl)) ||
    (ctx.argText.match(/https?:\/\/\S+/) || [])[0] || null;
}
async function imageEffect(ctx, mode) {
  const url = replyImageUrl(ctx);
  if (!url) return ctx.send("Bhai kisi image par reply karke " + prefix() + mode + " likho, ya image ka link do.");
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { "User-Agent": "NOTEX-BOT/2.6" } });
    if (!r.ok) throw new Error("http " + r.status);
    const buf = Buffer.from(await r.arrayBuffer());
    const { J } = await loadCardLib();
    let img = await J.Jimp.read(buf);
    if (mode === "blur") img.blur(12);
    else if (mode === "rbg") {
      // safed background ko transparent karne ki koshish, kinare naram
      img.scan((x, y, idx) => {
        const rr = img.bitmap.data[idx], gg = img.bitmap.data[idx + 1], bb = img.bitmap.data[idx + 2];
        if (rr > 235 && gg > 235 && bb > 235) img.bitmap.data[idx + 3] = 0;
      });
    } else if (mode === "4k" || mode === "remini") {
      const scale = Math.min(3, Math.max(1.5, 1600 / Math.max(img.bitmap.width, img.bitmap.height)));
      img.resize({ w: Math.round(img.bitmap.width * scale), h: Math.round(img.bitmap.height * scale) });
      try { img.contrast(0.08); img.brightness(0.03); } catch {}
    } else if (mode === "edit") {
      const sub = (ctx.args.find((a) => /grey|gray|sepia|invert|bright|dark|contrast/i.test(a)) || "contrast").toLowerCase();
      if (sub === "grey" || sub === "gray") img.greyscale();
      else if (sub === "sepia") img.sepia();
      else if (sub === "invert") img.invert();
      else if (sub === "bright") img.brightness(0.25);
      else if (sub === "dark") img.brightness(-0.25);
      else img.contrast(0.25);
    }
    const out = await img.getBuffer(mode === "rbg" ? "image/png" : "image/jpeg");
    await sendCardBuffer(ctx, out, mode.toUpperCase() + " tayyar hai bhai");
  } catch { ctx.send("Bhai image par kaam nahi ho saka, saaf image par reply karke try karo."); }
}
async function wikiSearch(ctx, topic, label) {
  if (!topic) return ctx.send("Bhai naam likho, jaise " + prefix() + label + " naruto");
  try {
    const d = await fetchJson("https://en.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(topic.replace(/ /g, "_")));
    if (!d.extract) throw new Error("khaali");
    ctx.send((d.title || topic) + "\n" + String(d.extract).slice(0, 900));
  } catch {
    try {
      const s = await fetchJson("https://en.wikipedia.org/w/api.php?action=query&format=json&list=search&srlimit=3&srsearch=" + encodeURIComponent(topic));
      const hits = (s.query && s.query.search) || [];
      if (!hits.length) return ctx.send("Bhai kuch nahi mila, naam check karo.");
      ctx.send("Ye mile bhai:\n" + hits.map((h, i) => (i + 1) + ". " + h.title).join("\n") + "\nPoori maloomat ke liye " + prefix() + "wiki " + hits[0].title);
    } catch { ctx.send("Bhai maloomat nahi mili, dobara try karo."); }
  }
}
function imagineUrl(prompt, model) {
  return "https://image.pollinations.ai/prompt/" + encodeURIComponent(String(prompt).slice(0, 300)) +
    "?width=768&height=768&nologo=true&seed=" + rnd(1, 99999) + (model ? "&model=" + model : "");
}
async function imagineCmd(ctx, model, label) {
  if (!ctx.argText) return ctx.send("Bhai tasveer ki baat likho, jaise " + prefix() + label + " white honda civic");
  ctx.send("Tasveer ban rahi hai bhai, ruk jao.");
  try { await sendAttachment(ctx, imagineUrl(ctx.argText, model), ".jpg", "Tasveer tayyar hai bhai"); }
  catch { ctx.send("Bhai tasveer nahi ban saki, dobara try karo."); }
}

// --- group / admin ---
aliasCmd("activemember", "topmembers", "group");
aliasCmd("adduser", "add", "group", { admin: true });
cmd("adminonly", "group", "sirf admin commands on/off", (ctx) => {
  const t = threadDefaultsExtra(thread(ctx.threadId));
  const sub = (ctx.args[0] || "").toLowerCase();
  if (sub === "on" || sub === "off") { t.locked = sub === "on"; save(); return ctx.send("Admin only " + (t.locked ? "ON" : "OFF") + " ho gaya bhai."); }
  ctx.send("Admin only: " + (t.locked ? "ON" : "OFF") + "\n" + prefix() + "adminonly on ya off likho bhai.");
}, { admin: true });
aliasCmd("allbox", "broadcast", "admin", { owner: true });
toggleCmd("autoseen", "autoseen", "Auto seen");
toggleCmd("autolink", "autolink", "Auto link maloomat");
toggleCmd("protect", "protect", "Group protect");
cmd("autoreply", "group", "auto reply on/off ya list", (ctx) => {
  const t = threadDefaultsExtra(thread(ctx.threadId));
  const sub = (ctx.args[0] || "").toLowerCase();
  if (sub === "on" || sub === "off") {
    if (!isAdmin(ctx.senderId)) return ctx.send("Bhai ye sirf admin kar sakta hai.");
    t.autoreplyOn = sub === "on"; save();
    return ctx.send("Auto reply " + (t.autoreplyOn ? "ON" : "OFF") + " ho gaya bhai.");
  }
  const keys = Object.keys(t.autoreplies);
  ctx.send("Auto reply: " + (t.autoreplyOn ? "ON" : "OFF") + "\nSeekhe hue: " + (keys.length ? keys.join(", ") : "koi nahi") +
    "\nSeekhane ke liye " + prefix() + "learn sawal = jawab");
});
cmd("callad", "utility", "owner ko message bhejo", (ctx) => {
  if (!ctx.argText) return ctx.send("Bhai owner ke liye message likho.");
  try {
    sendLines(ctx.api, OWNER_ID, "NOTEX BOT callad\nGroup " + ctx.threadId + "\nBanda " + ctx.senderId + "\nMessage " + ctx.argText.slice(0, 800));
    ctx.send("Owner ko message bhej diya bhai.");
  } catch { ctx.send("Bhai owner ko message nahi gaya."); }
});
cmd("clear", "group", "group ki seekhi cheezein saaf karo", (ctx) => {
  const t = threadDefaultsExtra(thread(ctx.threadId));
  t.autoreplies = {}; t.strikes = {}; t.warns = {}; save();
  ctx.send("Saaf kar diya bhai.\nSeekhe hue jawab, strikes aur warnings khatam ho gaye.");
}, { admin: true });
aliasCmd("delete", "unsend", "group", { admin: true });
aliasCmd("groupname", "rename", "group", { admin: true });
aliasCmd("groupimage", "setdp", "group", { admin: true });
aliasCmd("gcimg", "setdp", "group", { admin: true });
cmd("join", "group", "bot ko doosre group mein lao", (ctx) => {
  const id = (ctx.args[0] || "").trim();
  if (!/^\d{5,}$/.test(id)) return ctx.send("Bhai group ki ID likho, jaise " + prefix() + "join 123456789");
  ctx.api.addUserToGroup(ctx.botId, id, (err) => ctx.send(err ? "Bhai bot us group mein nahi ja saka, pehle bot ko add karo." : "Bot us group mein chala gaya bhai."));
}, { owner: true });
cmd("kickall", "admin", "sab ghair admin nikaalo, confirm lazmi", (ctx) => {
  if ((ctx.args[0] || "").toLowerCase() !== "confirm")
    return ctx.send("Bhai ye khatarnak hai, sab ghair admin nikal jayenge.\nPakka hai to likho: " + prefix() + "kickall confirm");
  ctx.api.getThreadInfo(ctx.threadId, async (err, info) => {
    if (err || !info || !info.participantIDs) return ctx.send("Members nahi mile bhai.");
    const admins = new Set((info.adminIDs || []).map((a) => String(a.id || a)));
    const ids = info.participantIDs.map(String).filter((id) => id !== ctx.botId && id !== OWNER_ID && !admins.has(id));
    ctx.send(ids.length + " banday nikaal raha hoon bhai, ruk jao.");
    let done = 0, fail = 0;
    for (const id of ids) {
      await new Promise((resolve) => { try { ctx.api.removeUserFromGroup(id, ctx.threadId, (e) => { e ? fail++ : done++; resolve(); }); } catch { fail++; resolve(); } setTimeout(resolve, 4000); });
      await sleep(900);
    }
    ctx.send("Ho gaya bhai.\nNikal gaye: " + done + "\nNahi nikle: " + fail);
  });
}, { owner: true });
cmd("refresh", "group", "group maloomat taaza karo", (ctx) => ctx.api.getThreadInfo(ctx.threadId, (err, info) => {
  if (err || !info) return ctx.send("Bhai maloomat taaza nahi hui.");
  ctx.send("Taaza maloomat aa gayi bhai.\nGroup: " + (info.name || "naam nahi") + "\nMembers: " + (info.participantIDs || []).length + "\nAdmins: " + (info.adminIDs || []).length);
}));
cmd("setalias", "group", "command ka apna naam rakho", (ctx) => {
  const a = (ctx.args[0] || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const target = (ctx.args[1] || "").toLowerCase();
  if (!a || !commands[target]) return ctx.send("Bhai aise likho: " + prefix() + "setalias maza joke");
  threadDefaultsExtra(thread(ctx.threadId)).aliases[a] = target; save();
  ctx.send("Alias lag gaya bhai.\nAb " + prefix() + a + " likhne se " + prefix() + target + " chalega.");
}, { admin: true });
cmd("shortcut", "group", "shortcut lagao ya dekho", (ctx) => {
  const t = threadDefaultsExtra(thread(ctx.threadId));
  const raw = ctx.argText; const idx = raw.indexOf("=");
  if (idx > 0) {
    if (!isAdmin(ctx.senderId)) return ctx.send("Bhai shortcut sirf admin laga sakta hai.");
    const k = raw.slice(0, idx).trim().toLowerCase(); const v = raw.slice(idx + 1).trim();
    if (!k || !v) return ctx.send("Bhai aise likho: " + prefix() + "shortcut salaam = Walaikum salaam bhai");
    t.shortcuts[k] = v; save();
    return ctx.send("Shortcut lag gaya bhai.\n" + k + " likhne par bot bolega: " + v);
  }
  const keys = Object.keys(t.shortcuts);
  ctx.send(keys.length ? "Shortcuts:\n" + keys.map((k, i) => (i + 1) + ". " + k).join("\n") : "Abhi koi shortcut nahi hai bhai.\n" + prefix() + "shortcut salaam = Walaikum salaam");
});
cmd("setavt", "admin", "bot ki DP badlo, image par reply karo", async (ctx) => {
  const url = replyImageUrl(ctx);
  if (!url) return ctx.send("Bhai image par reply karke " + prefix() + "setavt likho.");
  if (!ctx.api.changeAvatar) return ctx.send("Bhai DP badalne wala method is version mein nahi hai.");
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { "User-Agent": "NOTEX-BOT/2.6" } });
    if (!r.ok) throw new Error("http");
    const file = path.join(__dirname, "avt-" + Date.now() + ".jpg");
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
    await new Promise((resolve, reject) => {
      const stream = fs.createReadStream(file); stream.on("error", () => {});
      try { ctx.api.changeAvatar(stream, (e) => { setTimeout(() => fs.unlink(file, () => {}), 2000); e ? reject(e) : resolve(); }); }
      catch (e) { fs.unlink(file, () => {}); reject(e); }
    });
    ctx.send("Bot ki DP badal gayi bhai.");
  } catch { ctx.send("Bhai DP nahi badli, saaf image par reply karke try karo."); }
}, { owner: true });
cmd("setlang", "group", "bot ki zubaan ur ya en", (ctx) => {
  const lang = (ctx.args[0] || "").toLowerCase();
  if (lang !== "ur" && lang !== "en") return ctx.send("Bhai ur ya en likho, jaise " + prefix() + "setlang ur");
  threadDefaultsExtra(thread(ctx.threadId)).lang = lang; save();
  ctx.send("Language is English. Command replies and AI chat will stay in English. Galian, bakchodi and shayari stay desi.");
}, { admin: true });
cmd("setleave", "group", "jaane wale ka message lagao", (ctx) => {
  threadDefaultsExtra(thread(ctx.threadId)).leaveMsg = ctx.argText; save();
  ctx.send(ctx.argText ? "Leave message lag gaya bhai." : "Leave message default ho gaya bhai.");
}, { admin: true });
cmd("setrole", "group", "bande ka role lagao", (ctx) => {
  if (!needMention(ctx, "setrole @banda VIP")) return;
  const role = ctx.argText.replace(/@\S+/, "").trim();
  if (!role) return ctx.send("Bhai role likho, jaise VIP ya Moderator.");
  threadDefaultsExtra(thread(ctx.threadId)).roles[ctx.mentionId] = role.slice(0, 30); save();
  mentionSend(ctx, ctx.mentionId, ctx.mentionName, "tumhara role lag gaya bhai: " + role.slice(0, 30));
}, { admin: true });
cmd("supportgc", "info", "support ki maloomat", (ctx) => ctx.send("NOTEX BOT Support\nOwner: " + OWNER_NAME + "\nOwner ID: " + OWNER_ID +
  "\nMasla ho to likho: " + prefix() + "callad tumhara message\nCommands ke liye " + prefix() + "help"));
cmd("suspend", "admin", "banda kuch dair bot na use kare", (ctx) => {
  if (!needMention(ctx, "suspend @banda 10")) return;
  if (ctx.mentionId === OWNER_ID) return ctx.send("Bhai owner ko suspend nahi kar sakte.");
  const mins = Math.min(1440, Math.max(1, parseInt((ctx.argText.match(/\d+/) || [])[0]) || 10));
  threadDefaultsExtra(thread(ctx.threadId)).suspended[ctx.mentionId] = Date.now() + mins * 60000; save();
  mentionSend(ctx, ctx.mentionId, ctx.mentionName, "tum " + mins + " minute ke liye suspend ho bhai, bot tumhari nahi sunega.");
}, { admin: true });
cmd("warn", "group", "bande ko warning do, 3 par ban", (ctx) => {
  if (!needMention(ctx, "warn @banda")) return;
  if (ctx.mentionId === OWNER_ID) return ctx.send("Bhai owner ko warning nahi milti.");
  const t = threadDefaultsExtra(thread(ctx.threadId));
  t.warns[ctx.mentionId] = (t.warns[ctx.mentionId] || 0) + 1; save();
  const n = t.warns[ctx.mentionId];
  if (n >= 3) {
    if (!db.banned.includes(ctx.mentionId)) db.banned.push(ctx.mentionId);
    t.warns[ctx.mentionId] = 0; save();
    return mentionSend(ctx, ctx.mentionId, ctx.mentionName, "3 warnings poori ho gayi hain, tum bot se ban ho gaye ho bhai.");
  }
  mentionSend(ctx, ctx.mentionId, ctx.mentionName, "warning " + n + "/3 hai bhai, sudhar jao warna ban ho jao ge.");
}, { admin: true });
cmd("tag", "group", "bande ko tag karke baat kaho", (ctx) => {
  if (!needMention(ctx, "tag @banda salaam")) return;
  const text = ctx.argText.replace(/@\S+/, "").trim() || "idhar dekho bhai, tumhein bulaya gaya hai.";
  mentionSend(ctx, ctx.mentionId, ctx.mentionName, text);
});
cmd("busy", "utility", "busy haal lagao ya dekho", (ctx) => {
  const t = threadDefaultsExtra(thread(ctx.threadId));
  if (ctx.mentionId) return ctx.send(t.busy[ctx.mentionId] ? "Woh busy hai bhai: " + t.busy[ctx.mentionId] : "Woh busy nahi hai bhai, baat kar lo.");
  if ((ctx.args[0] || "").toLowerCase() === "off") { delete t.busy[ctx.senderId]; save(); return ctx.send("Busy haal khatam ho gaya bhai, ab free ho."); }
  t.busy[ctx.senderId] = ctx.argText || "kaam mein masroof hoon"; save();
  ctx.send("Busy haal lag gaya bhai: " + t.busy[ctx.senderId] + "\nKhatam karne ke liye " + prefix() + "busy off");
});

// --- fun / economy ---
cmd("baby", "fun", "baby romantic anime @a @b ya baby se baat karo", async (ctx) => {
  const ids = Object.keys(ctx.event.mentions || {});
  if (ids.length >= 2) return sendBabyCard(ctx, ids[0], ids[1]);
  if (ids.length === 1) return sendBabyCard(ctx, ctx.senderId, ids[0]);
  return ctx.send(pick([
    "Baby bola: bhai, doodh piyo aur so jao, bakwas band karo.",
    "Baby bola: tum bohat achay ho, mithaas khilao.",
    "Baby bola: neend aa rahi hai, kal baat karenge.",
    "Baby bola: " + (ctx.argText ? "tum ne kaha " + ctx.argText.slice(0, 80) + ", samajh gaya." : "kuch bolo to sahi bhai."),
  ]));
});
cmd("bet", "economy", "daao lagao, heads ya tails", (ctx) => {
  const amt = parseInt((ctx.argText.match(/\d+/) || [])[0]);
  const side = /tails/i.test(ctx.argText) ? "tails" : "heads";
  const e = user(ctx.senderId);
  if (!amt || amt < 10) return ctx.send("Bhai aise likho: " + prefix() + "bet 500 heads");
  if (e.balance < amt) return ctx.send("Bhai paisay kam hain, balance hai " + money(e.balance));
  const coin = Math.random() < 0.5 ? "heads" : "tails";
  if (coin === side) { e.balance += amt; e.wins++; save(); return ctx.send("Sikka gira " + coin + ", tum jeet gaye bhai.\nMile: " + money(amt) + "\nBalance: " + money(e.balance)); }
  e.balance -= amt; e.losses++; save();
  ctx.send("Sikka gira " + coin + ", tum haar gaye bhai.\nGaye: " + money(amt) + "\nBalance: " + money(e.balance));
});
cmd("butslap", "fun", "mazaaq wala thappad", async (ctx) => {
  try {
    await sendAnimeGif(ctx, "slap", (ctx.mentionName ? "@" + ctx.mentionName + " " : "") + "mazaaq wala thappad para hai bhai",
      ctx.mentionId ? [{ id: String(ctx.mentionId), tag: "@" + ctx.mentionName, fromIndex: 0 }] : null);
  } catch { ctx.send("Bhai GIF nahi aaya, lekin thappad tasavvur kar lo."); }
});
cmd("flirt", "fun", "romantic flirt anime ke saath", async (ctx) => {
  const lines = ["Tumhari muskurahat dekh ke din ban jata hai", "Tum group ki ronak ho tum na ho to sannata hota hai",
    "Tumhari baatein dil ko lagti hain aise hi bola karo", "Chand bhi sharma jaye tumhein dekh kar"];
  const tag = ctx.mentionName ? "@" + ctx.mentionName : "";
  const body = ["FLIRT ❤️", (tag ? tag + " " : "") + pick(lines)].join("\n");
  await sendRomanticAnime(ctx, ["kiss", "wink", "blush", "hug"], body,
    ctx.mentionId ? [{ id: String(ctx.mentionId), tag, fromIndex: body.indexOf(tag) }] : null);
});
cmd("guessnumber", "fun", "number guess karo 1 se 100", (ctx) => {
  const t = threadDefaultsExtra(thread(ctx.threadId));
  const guess = parseInt(ctx.args[0]);
  if (!t.guess || (ctx.args[0] || "").toLowerCase() === "new") {
    t.guess = { n: rnd(1, 100), tries: 0 }; save();
    return ctx.send("Number soch liya hai bhai, 1 se 100 ke darmiyan.\nGuess karo: " + prefix() + "guessnumber 50");
  }
  if (!guess) return ctx.send("Bhai number likho, jaise " + prefix() + "guessnumber 50\nNaya game: " + prefix() + "guessnumber new");
  t.guess.tries++; save();
  if (guess === t.guess.n) {
    const prize = Math.max(100, 1000 - t.guess.tries * 50);
    user(ctx.senderId).balance += prize; const tries = t.guess.tries; t.guess = null; save();
    return ctx.send("Sahi guess bhai, number tha " + guess + ".\nTries: " + tries + "\nInaam: " + money(prize));
  }
  ctx.send(guess < t.guess.n ? "Bara number socho bhai, ye chhota hai." : "Chhota number socho bhai, ye bara hai.");
});
aliasCmd("leaderboard", "top", "economy");
cmd("ludo", "fun", "ludo ka pasa aur chaal", (ctx) => {
  const e = user(ctx.senderId);
  e.ludo = e.ludo || 0;
  const dice = rnd(1, 6);
  if (e.ludo === 0 && dice !== 6) return ctx.send("Pasa aaya " + dice + " bhai, ghar se nikalne ke liye 6 chahiye.");
  e.ludo += dice; save();
  if (e.ludo >= 57) { e.ludo = 0; e.balance += 1000; save(); return ctx.send("Pasa aaya " + dice + ", tum jeet gaye bhai.\nInaam: " + money(1000)); }
  ctx.send("Pasa aaya " + dice + " bhai.\nTumhari goti ab " + e.ludo + "/57 par hai." + (dice === 6 ? "\n6 aaya hai, ek aur chaal chalao." : ""));
});
cmd("mygirl", "fun", "mazaaq wali baat", (ctx) => ctx.send(pick([
  "Bhai pehle apni zindagi set karo, larki khud aa jayegi.",
  "Mohabbat izzat se milti hai bhai, peeche parne se nahi.",
  "Tum achay bande ho, sahi waqt par sahi banda milega.",
])));
cmd("needgf", "fun", "mazaaq wali salah", (ctx) => ctx.send(pick([
  "Bhai GF se pehle job aur izzat kamao, phir sab hoga.",
  "Group mein achay dost banao bhai, mohabbat apne waqt par aati hai.",
  "Apne aap ko behtar banao bhai, yehi asal raaz hai.",
])));
aliasCmd("pair", "couple", "fun");
aliasCmd("relation", "ship", "fun");
cmd("toilet", "fun", "mazaaq wala card", (ctx) => {
  const who = ctx.mentionName || "bhai";
  ctx.send(who + " ko toilet ki sakht zaroorat hai bhai.\nLine mein lag jao, sabar karo.\nPani zyada piya karo, sehat ka khayal rakho.");
});
cmd("trash", "fun", "kachra mazaaq", (ctx) => {
  if (ctx.mentionId) return mentionSend(ctx, ctx.mentionId, ctx.mentionName, pick(funnyLines));
  ctx.send(pick(funnyLines));
});
cmd("tv", "fun", "tv par kya chal raha hai", (ctx) => ctx.send(pick([
  "TV par aaj NOTEX BOT ka show chal raha hai bhai, sab dekh rahe hain.",
  "TV par khabrein hain bhai, group mein ronak zyada hai.",
  "TV band karo bhai, group mein baatein karo.",
])));
cmd("wish", "fun", "kisi ko mubarak do", (ctx) => {
  const text = ctx.argText.replace(/@\S+/, "").trim();
  const msg = text || "Allah tumhein khush rakhe, sehat aur kamyabi de. Aameen.";
  if (ctx.mentionId) return mentionSend(ctx, ctx.mentionId, ctx.mentionName, msg);
  ctx.send(msg);
});
cmd("xray", "fun", "mazaaq wali xray report", (ctx) => {
  const who = ctx.mentionName || "tumhari";
  ctx.send("Xray report " + who + " ki bhai.\nDil: bohat bara hai.\nDimagh: kabhi kabhi kaam karta hai.\nHaddiyan: mazboot hain.\nSalah: pani piyo, neend poori karo.");
});
cmd("nokia", "fun", "nokia wala mazaaq", (ctx) => ctx.send(pick([
  "Nokia gir jaye to zameen toot-ti hai bhai, phone nahi.",
  "Nokia ki battery ek hafta chalti thi, ab charger saath rakho.",
  "Snake game khelna hai to purana Nokia nikalo bhai.",
])));

// --- media / ai ---
cmd("aniinfo", "media", "anime ki maloomat", async (ctx) => wikiSearch(ctx, ctx.argText, "aniinfo"));
cmd("anisearch", "media", "anime dhoondo", async (ctx) => wikiSearch(ctx, ctx.argText, "anisearch"));
cmd("manga", "media", "manga ki maloomat", async (ctx) => wikiSearch(ctx, ctx.argText ? ctx.argText + " manga" : "", "manga"));
cmd("appstore", "utility", "app dhoondo", async (ctx) => {
  if (!ctx.argText) return ctx.send("Bhai app ka naam likho.");
  try {
    const d = await fetchJson("https://itunes.apple.com/search?term=" + encodeURIComponent(ctx.argText) + "&entity=software&limit=3");
    if (!d.results || !d.results.length) return ctx.send("Bhai app nahi mili.");
    ctx.send(d.results.map((r, i) => (i + 1) + ". " + r.trackName + "\nBanane wala: " + r.artistName + "\nRating: " + (r.averageUserRating ? r.averageUserRating.toFixed(1) : "?")).join("\n"));
  } catch { ctx.send("Bhai app nahi mil saki, dobara try karo."); }
});
cmd("blur", "media", "image blur karo", async (ctx) => imageEffect(ctx, "blur"));
cmd("rbg", "media", "safed background hatao", async (ctx) => imageEffect(ctx, "rbg"));
cmd("edit", "media", "image edit grey sepia invert bright dark", async (ctx) => imageEffect(ctx, "edit"));
cmd("4k", "media", "image bari aur saaf karo", async (ctx) => imageEffect(ctx, "4k"));
cmd("remini", "media", "image saaf karo", async (ctx) => imageEffect(ctx, "remini"));
cmd("creart", "ai", "AI art banao", async (ctx) => imagineCmd(ctx, null, "creart"));
cmd("flux", "ai", "flux model se tasveer", async (ctx) => imagineCmd(ctx, "flux", "flux"));
cmd("texttoimage", "ai", "baat se tasveer", async (ctx) => imagineCmd(ctx, null, "texttoimage"));
cmd("fbcover", "ai", "facebook cover banao", async (ctx) => imagineCmd(ctx, "flux", "fbcover"));
cmd("prompt", "ai", "tasveer ke liye behtar prompt", (ctx) => {
  if (!ctx.argText) return ctx.send("Bhai apna khayal likho, main prompt bana dunga.");
  ctx.send("Prompt tayyar hai bhai:\n" + ctx.argText + ", ultra detailed, cinematic lighting, sharp focus, high quality, 8k\nTasveer ke liye " + prefix() + "imagine ke saath ye likho.");
});
cmd("fakechat", "media", "fake chat card banao", async (ctx) => {
  const text = ctx.argText || "Salaam bhai, kya haal hai";
  try {
    const { J, fonts } = await loadCardLib();
    const img = gradientBg(J, 800, 420, 0x0b141aff, 0x111b21ff);
    printCenter(img, J, fonts.w32, "NOTEX CHAT", 0, 26, 800);
    fillRect(img, 60, 110, 560, 120, 0x005c4bff);
    img.print({ font: fonts.w32, x: 86, y: 138, text: cardName(text).slice(0, 42) || text.slice(0, 42), maxWidth: 520 });
    fillRect(img, 180, 260, 560, 100, 0x202c33ff);
    img.print({ font: fonts.w32, x: 206, y: 288, text: "Walaikum salaam bhai", maxWidth: 520 });
    printCenter(img, J, fonts.w16, "Mazaaq wala card hai, asal chat nahi", 0, 382, 800);
    await sendCardBuffer(ctx, await img.getBuffer("image/png"), "Fake chat card hazir hai bhai");
  } catch { ctx.send("Bhai card nahi ban saka.\nChat ye hai: " + text); }
});
cmd("fonts", "utility", "baat alag font mein likho", (ctx) => {
  const text = ctx.argText || "NOTEX BOT";
  const circled = text.replace(/[A-Za-z]/g, (c) => String.fromCodePoint((c <= "Z" ? 0x24B6 : 0x24D0) + c.toUpperCase().charCodeAt(0) - 65));
  const full = text.replace(/[!-~]/g, (c) => String.fromCodePoint(c.charCodeAt(0) + 0xFEE0));
  ctx.send([bi(text), circled, full, text.split("").join(" ")].join("\n"));
});
cmd("pastebin", "utility", "baat paste karke link lo", async (ctx) => {
  if (!ctx.argText) return ctx.send("Bhai paste karne wali baat likho.");
  try {
    const form = new FormData();
    form.append("content", ctx.argText.slice(0, 5000));
    form.append("syntax", "text");
    form.append("expiry_days", "7");
    const r = await fetch("https://dpaste.org/api/", { method: "POST", body: form, signal: AbortSignal.timeout(30000), headers: { "User-Agent": "NOTEX-BOT/2.6" } });
    if (!r.ok) throw new Error("http");
    const link = (await r.text()).replace(/"/g, "").trim();
    ctx.send("Paste ho gaya bhai, 7 din rahega.\n" + link);
  } catch { ctx.send("Bhai paste nahi ho saka, dobara try karo."); }
});
cmd("post", "media", "post card banao", async (ctx) => {
  const text = ctx.argText || "NOTEX BOT zindabad";
  try {
    const { J, fonts } = await loadCardLib();
    const img = gradientBg(J, 900, 600, 0x0f2027ff, 0x203a43ff);
    printCenter(img, J, fonts.w64, "NOTEX POST", 0, 60, 900);
    img.print({ font: fonts.w32, x: 70, y: 220, text: text.slice(0, 160), maxWidth: 760 });
    printCenter(img, J, fonts.w32, "Owner " + "NOTEX", 0, 500, 900);
    await sendCardBuffer(ctx, await img.getBuffer("image/png"), "Post card hazir hai bhai");
  } catch { ctx.send(text); }
});
aliasCmd("pp", "dp", "media");
aliasCmd("qrgen", "qr", "utility");
aliasCmd("sing", "song", "media");
cmd("download", "media", "link ki maloomat ya seedhi media file", async (ctx) => {
  const url = (ctx.argText.match(/https?:\/\/\S+/) || [])[0];
  if (!url) return ctx.send("Bhai link do, YouTube TikTok ya seedhi image video file ka.");
  if (/youtube\.com|youtu\.be|tiktok\.com/.test(url)) return commands.video.handler(ctx);
  if (/\.(jpg|jpeg|png|gif|mp4|mp3|m4a)(\?|$)/i.test(url)) {
    try { return await sendAttachment(ctx, url, path.extname(new URL(url).pathname) || ".jpg", "File hazir hai bhai"); }
    catch { return ctx.send("Bhai file nahi aa saki, link check karo."); }
  }
  ctx.send("Bhai ye seedhi media file ka link nahi hai.\nYouTube ya TikTok link do to maloomat aur tasveer dunga.");
});
cmd("tiktok", "media", "tiktok link ki maloomat", async (ctx) => {
  if (!/tiktok\.com/.test(ctx.argText)) return ctx.send("Bhai TikTok ka link do.");
  return commands.video.handler(ctx);
});
cmd("youtube", "media", "youtube link ki maloomat", async (ctx) => {
  if (!/youtube\.com|youtu\.be/.test(ctx.argText)) return ctx.send("Bhai YouTube ka link do.");
  return commands.video.handler(ctx);
});
cmd("webinfo", "utility", "website ki maloomat", async (ctx) => {
  const url = (ctx.argText.match(/https?:\/\/\S+/) || [])[0] || (ctx.args[0] ? "https://" + ctx.args[0] : null);
  if (!url) return ctx.send("Bhai website ka link do.");
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { "User-Agent": "NOTEX-BOT/2.6" } });
    const html = (await r.text()).slice(0, 60000);
    const title = (html.match(/<title[^>]*>([^<]+)<\/title>/i) || [])[1] || "title nahi mila";
    const desc = (html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)/i) || [])[1] || "";
    ctx.send("Website: " + url + "\nHaal: " + r.status + "\nTitle: " + title.trim().slice(0, 160) + (desc ? "\n" + desc.slice(0, 300) : ""));
  } catch { ctx.send("Bhai website nahi khuli, link check karo."); }
});
cmd("webss", "utility", "website ki tasveer lo", async (ctx) => {
  const url = (ctx.argText.match(/https?:\/\/\S+/) || [])[0] || (ctx.args[0] ? "https://" + ctx.args[0] : null);
  if (!url) return ctx.send("Bhai website ka link do.");
  ctx.send("Tasveer aa rahi hai bhai, ruk jao.");
  try { await sendAttachment(ctx, "https://image.thum.io/get/width/900/" + url, ".png", "Website ki tasveer hazir hai bhai"); }
  catch { ctx.send("Bhai tasveer nahi aa saki, link check karo."); }
});

// --- economy / info extra ---
cmd("trading", "economy", "mazaaq wali trading", (ctx) => {
  const amt = parseInt((ctx.argText.match(/\d+/) || [])[0]);
  const e = user(ctx.senderId);
  if (!amt || amt < 100) return ctx.send("Bhai aise likho: " + prefix() + "trading 1000");
  if (e.balance < amt) return ctx.send("Bhai paisay kam hain, balance hai " + money(e.balance));
  const change = rnd(-40, 60);
  const result = Math.round(amt * change / 100);
  e.balance += result; if (result >= 0) e.wins++; else e.losses++; save();
  ctx.send("Market " + (change >= 0 ? "upar" : "neeche") + " gaya " + Math.abs(change) + "% bhai.\n" +
    (result >= 0 ? "Munafa: " + money(result) : "Nuqsan: " + money(-result)) + "\nBalance: " + money(e.balance));
});
cmd("rank", "economy", "apna rank dekho", (ctx) => {
  const rows = Object.entries(db.users).sort((a, b) => (b[1].level * 100 + b[1].xp) - (a[1].level * 100 + a[1].xp));
  const pos = rows.findIndex((r) => r[0] === ctx.senderId) + 1;
  const e = user(ctx.senderId);
  ctx.send("Tumhara rank: " + (pos || "?") + " / " + rows.length + "\nLevel: " + e.level + "\nXP: " + e.xp + "/" + e.level * 100);
});
cmd("rankup", "economy", "agla level kab hoga", (ctx) => {
  const e = user(ctx.senderId);
  ctx.send("Level: " + e.level + "\nXP: " + e.xp + "/" + e.level * 100 + "\nAgla level: " + (e.level * 100 - e.xp) + " XP baqi hai bhai.\nGroup mein baatein karo, XP barhta rahega.");
});
cmd("prefix", "info", "prefix dekho ya badlo", async (ctx) => {
  if (ctx.args[0] && isOwner(ctx.senderId)) return commands.setprefix.handler(ctx);
  ctx.send("Prefix hai: " + prefix() + "\nCommands ke liye " + prefix() + "help likho bhai.");
});
cmd("states", "info", "apni haalat dekho", (ctx) => {
  const e = user(ctx.senderId);
  const t = threadDefaultsExtra(thread(ctx.threadId));
  ctx.send(["Level: " + e.level, "XP: " + e.xp, "Balance: " + money(e.balance), "Bank: " + money(e.bank),
    "Jeet: " + e.wins + " | Haar: " + e.losses, "Role: " + (t.roles[ctx.senderId] || "member"),
    "Warnings: " + (t.warns[ctx.senderId] || 0) + "/3", "Busy: " + (t.busy[ctx.senderId] || "nahi")].join("\n"));
});
aliasCmd("up", "uptime", "info");
cmd("update", "info", "bot ka version aur haal", (ctx) => ctx.send("NOTEX BOT v" + VERSION + "\nOwner: " + OWNER_NAME +
  "\nCommands: " + Object.keys(commands).length + "\nUptime: " + uptimeText() +
  "\nNaya version aaye to owner zip bhejega, index.js badal kar npm start chalana hai."));
aliasCmd("user", "userinfo", "info");

// ===== GROUP TOP MEMBERS + DAILY QUIZ COMPETITION =====
cmd("topmembers", "group", "group ke top members", async (ctx) => {
  const info = await new Promise((r) => { try { ctx.api.getThreadInfo(ctx.threadId, (e, i) => r(e ? null : i)); } catch { r(null); } });
  const ids = ((info && info.participantIDs) || []).map(String).filter((id) => id !== ctx.botId);
  if (!ids.length) return ctx.send("Bhai ye command group mein chalao.");
  const counts = thread(ctx.threadId).msgCounts || {};
  const rows = ids.map((id) => ({ id, msgs: counts[id] || 0, xp: (db.users[id] ? db.users[id].xp + db.users[id].level * 100 : 0), level: db.users[id] ? db.users[id].level : 1 }))
    .sort((a, b) => b.msgs - a.msgs || b.xp - a.xp).slice(0, 10);
  const names = await getUserNames(ctx.api, rows.map((r) => r.id));
  const medals = ["🥇", "🥈", "🥉"];
  const lines = ["GROUP TOP MEMBERS"].concat(rows.map((r, i) =>
    (medals[i] || (i + 1) + ".") + " " + names[r.id] + " - " + r.msgs + " msgs, Level " + r.level));
  if (!rows.some((r) => r.msgs > 0)) lines.push("Abhi counting shuru hui hai bhai, baatein karo phir list bane gi.");
  ctx.send(lines.join("\n"));
});
cmd("gtop", "group", "group top members short naam", async (ctx) => commands.topmembers.handler(ctx));

const quizQuestions = [
  { q: "Pakistan ka darul hukumat konsa sheher hai?", o: ["Karachi", "Islamabad", "Lahore", "Peshawar"], a: 1 },
  { q: "2 + 2 x 3 kitna hota hai?", o: ["12", "8", "6", "10"], a: 1 },
  { q: "Duniya ka sab se bara samandar konsa hai?", o: ["Atlantic", "Indian", "Pacific", "Arctic"], a: 2 },
  { q: "Paani ka chemical formula kya hai?", o: ["CO2", "H2O", "O2", "NaCl"], a: 1 },
  { q: "Pakistan kab azaad hua?", o: ["1945", "1946", "1947", "1948"], a: 2 },
  { q: "Insaan ke jism mein kitni haddiyan hoti hain?", o: ["186", "206", "226", "256"], a: 1 },
  { q: "Suraj kis simt se nikalta hai?", o: ["Maghrib", "Shumal", "Mashriq", "Junoob"], a: 2 },
  { q: "Ek ghante mein kitne second hote hain?", o: ["600", "3600", "6000", "360"], a: 1 },
  { q: "Cricket mein ek over mein kitni gendein hoti hain?", o: ["4", "5", "6", "8"], a: 2 },
  { q: "Zameen ke sab se qareeb sitara konsa hai?", o: ["Chaand", "Suraj", "Mars", "Venus"], a: 1 },
  { q: "Pakistan ki qomi zubaan konsi hai?", o: ["Punjabi", "Sindhi", "Urdu", "Pashto"], a: 2 },
  { q: "15 ka dugna aur 5 jama kitna?", o: ["30", "35", "40", "25"], a: 1 },
  { q: "Computer ka dimagh kisay kehte hain?", o: ["RAM", "CPU", "Monitor", "Keyboard"], a: 1 },
  { q: "Duniya ki sab se unchi choti konsi hai?", o: ["K2", "Mount Everest", "Nanga Parbat", "Kilimanjaro"], a: 1 },
  { q: "Ek saal mein kitne haftay hote hain takreeban?", o: ["48", "50", "52", "54"], a: 2 },
  { q: "Baraf kis temperature par pighalti hai?", o: ["0 degree", "10 degree", "50 degree", "100 degree"], a: 0 },
  { q: "Pakistan ka qomi khel konsa hai?", o: ["Cricket", "Hockey", "Football", "Squash"], a: 1 },
  { q: "9 x 9 kitna hota hai?", o: ["72", "81", "99", "18"], a: 1 },
  { q: "Chaand par pehla qadam kis ne rakha?", o: ["Yuri Gagarin", "Neil Armstrong", "Buzz Aldrin", "Michael Collins"], a: 1 },
  { q: "Insaan ko saans lene ke liye konsi gas chahiye?", o: ["Carbon dioxide", "Nitrogen", "Oxygen", "Hydrogen"], a: 2 },
  { q: "Dera Ghazi Khan kis soobay mein hai?", o: ["Sindh", "Punjab", "KPK", "Balochistan"], a: 1 },
  { q: "Ek kilometer mein kitne meter hote hain?", o: ["100", "500", "1000", "10000"], a: 2 },
  { q: "Facebook kab bani?", o: ["2000", "2004", "2008", "2012"], a: 1 },
  { q: "Sab se tez daurne wala janwar konsa hai?", o: ["Sher", "Ghoda", "Cheetah", "Hiran"], a: 2 },
];
function pktDate() { return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" }); }
function dailyQuizState(threadId) {
  const t = thread(threadId); const today = pktDate();
  if (!t.quiz || t.quiz.date !== today) {
    let h = 0; const key = today + ":" + threadId;
    for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
    t.quiz = { date: today, qi: h % quizQuestions.length, winner: null, attempts: {} };
    save();
  }
  return t.quiz;
}
function quizText(state) {
  const item = quizQuestions[state.qi];
  return ["DAILY QUIZ COMPETITION", item.q]
    .concat(item.o.map((o, i) => "ABCD"[i] + ". " + o))
    .concat(["Jawab do: " + prefix() + "answer A", "Pehla sahi jawab jeetega 500 coins aur 10 points. Har banda ek try."]);
}
async function quizHandler(ctx) {
  const arg = (ctx.args[0] || "").toUpperCase();
  if (/^[A-D]$/.test(arg)) return answerHandler(ctx, arg);
  const state = dailyQuizState(ctx.threadId);
  if (state.winner) {
    const names = await getUserNames(ctx.api, [state.winner]);
    const item = quizQuestions[state.qi];
    return ctx.send(["Aaj ka quiz khatam ho gaya bhai.", "Jeetne wala: " + names[state.winner],
      "Sahi jawab tha: " + "ABCD"[item.a] + ". " + item.o[item.a], "Kal naya sawal aayega. Points dekhne ke liye " + prefix() + "quiztop"].join("\n"));
  }
  ctx.send(quizText(state).join("\n"));
}
async function answerHandler(ctx, letter) {
  const state = dailyQuizState(ctx.threadId);
  const item = quizQuestions[state.qi];
  if (state.winner) return ctx.send("Bhai aaj ka quiz khatam ho gaya hai, kal try karo.");
  if (state.attempts[ctx.senderId]) return ctx.send("Bhai tum apni ek try kar chuke ho, kal naya sawal aayega.");
  state.attempts[ctx.senderId] = letter; save();
  const e = user(ctx.senderId);
  if ("ABCD".indexOf(letter) === item.a) {
    state.winner = ctx.senderId;
    e.balance += 500; e.quizPoints = (e.quizPoints || 0) + 10; e.quizWins = (e.quizWins || 0) + 1; save();
    const names = await getUserNames(ctx.api, [ctx.senderId]);
    return ctx.send(["Mubarak ho " + names[ctx.senderId] + "!", "Sahi jawab: " + letter + ". " + item.o[item.a],
      "Inaam: 500 coins aur 10 quiz points.", "Tumhare total quiz points: " + e.quizPoints].join("\n"));
  }
  ctx.send("Ghalat jawab bhai, tumhari try khatam. Sahi jawab quiz khatam honay par pata chalega.");
}
cmd("dailyquiz", "fun", "aaj ka quiz competition", quizHandler);
cmd("quiz", "fun", "daily quiz, -quiz B jawab bhi", quizHandler);
cmd("answer", "fun", "-answer B quiz ka jawab", async (ctx) => {
  const letter = (ctx.args[0] || "").toUpperCase();
  if (!/^[A-D]$/.test(letter)) return ctx.send("Bhai jawab aise do: " + prefix() + "answer B");
  return answerHandler(ctx, letter);
});
cmd("quiztop", "fun", "quiz points ki list", async (ctx) => {
  const rows = Object.entries(db.users).filter((r) => (r[1].quizPoints || 0) > 0)
    .sort((a, b) => (b[1].quizPoints || 0) - (a[1].quizPoints || 0)).slice(0, 10);
  if (!rows.length) return ctx.send("Abhi kisi ke quiz points nahi hain bhai. " + prefix() + "dailyquiz khelo.");
  const names = await getUserNames(ctx.api, rows.map((r) => r[0]));
  const medals = ["🥇", "🥈", "🥉"];
  ctx.send(["QUIZ TOP PLAYERS"].concat(rows.map((r, i) =>
    (medals[i] || (i + 1) + ".") + " " + names[r[0]] + " - " + r[1].quizPoints + " points, " + (r[1].quizWins || 0) + " jeet")).join("\n"));
});

const heavy = require("./heavy").registerHeavy({ cmd, prefix, replyImageUrl, loadCardLib, sendBufferAttachment });
const games = require("./games").registerGames({ cmd, prefix, thread, user, save, getUserNames,
  sendRelationship, sendSentences, sendBufferAttachment, truths, dares, quizQuestions,
  pick, rnd, money, fetchJson, sendMeme, commands, ownerId: OWNER_ID });
const advanced = require("./advanced").registerAdvanced({ cmd, prefix, thread, user, save,
  getUserNames, fetchJson, replyImageUrl, isAdmin, OWNER_NAME, money, pick, rnd });
const funpack = require("./funpack").registerFunpack({ cmd, prefix, thread, user, save,
  getUserNames, fetchJson, replyImageUrl, sendBufferAttachment, loadCardLib,
  pick, rnd, money, pelTextLang, detectGender, mentionPelSend, commands,
  ownerId: OWNER_ID, ownerGuardText: OWNER_GUARD_TEXT });
const bakchodi = require("./bakchodi").registerBakchodi({ cmd, pick, sendRomanticAnime });
const watchpack = require("./watchpack").registerWatch({ cmd, prefix, thread, save,
  getUserNames, sendLines, sendSentences, sendPelLines, pelTextLang, detectGender,
  langpel, fetchJson, sendBufferAttachment, replyImageUrl, db, ownerId: OWNER_ID,
  loadCardLib, makeSingleCard,
  isTriggerText: (text) => { const low = " " + String(text || "").toLowerCase() + " ";
    return triggerWords.some((w) => low.includes(w)) || langpel.isAbuseText(text); } });

if (require.main === module) login({ appState: loadAppState() }, { listenEvents: true, selfListen: false, autoReconnect: true }, (error, api) => {
  if (error) { console.error("Login fail ho gaya:", error && error.message ? error.message : error); return; }
  const botId = String(api.getCurrentUserID());
  const seenEvents = new Map();
  console.log("NOTEX BOT v" + VERSION + " online hai. Bot ID:", botId, "| Commands:", Object.keys(commands).length);
  watchpack.startDpWatch(api);

  api.listenMqtt(async (listenError, event) => {
    if (listenError) { console.error("Sunne mein masla:", listenError.message || listenError); return; }
    if (!event) return;

    if (event.type === "message_unsend") {
      try { await watchpack.handleUnsend(api, event, botId); }
      catch (e) { console.error("Anti delete mein masla:", e.message || e); }
      return;
    }
    if (event.type === "message_edit" || event.type === "message_edited" || event.type === "edit_message") {
      try { await watchpack.handleEdit(api, event, botId); }
      catch (e) { console.error("Edit detect mein masla:", e.message || e); }
      return;
    }
    // welcome / leave events
    if (event.type === "event" && event.logMessageType) {
      if (!["log:subscribe", "log:unsubscribe"].includes(event.logMessageType)) {
        try { if (await watchpack.handleLogAlert(api, event, botId)) return; }
        catch (e) { console.error("Group alert mein masla:", e.message || e); }
      }
      if (thread(event.threadID).botOn === false) return; // OFF group mein welcome/leave bhi nahi
      try {
        if (event.logMessageType === "log:subscribe") {
          const addedCount = ((event.logMessageData && event.logMessageData.addedParticipants) || []).length || 1;
          if (advanced.noteJoin(event.threadID, addedCount)) {
            thread(event.threadID).locked = true; save();
            await sendLines(api, event.threadID, "ANTI RAID lag gaya bhai ek minute mein bohat naye banday aaye hain group lock kar diya hai admin unlock karega");
          }
          await handleWelcome(api, event, botId);
        }
        else if (event.logMessageType === "log:unsubscribe") await handleLeave(api, event, botId);
      } catch (e) { console.error("Welcome/leave mein masla:", e.message || e); }
      return;
    }
    if (event.type !== "message" && event.type !== "message_reply") return;
    watchpack.cacheMessage(event);
    if (!event.body) {
      try { await watchpack.handleVoice(api, event, botId,
        { fight: fightThreads.has(String(event.threadID)) }); }
      catch (e) { console.error("Voice gali mein masla:", e.message || e); }
      return;
    }
    // Duplicate event guard: wohi message dobara aaye to reply dobara nahi
    // jayega. Yehi 1 message ki jagah 3 messages wala bug tha.
    const nowMs = Date.now();
    for (const [k, ts] of seenEvents) if (nowMs - ts > 60000) seenEvents.delete(k);
    const dupKey = event.messageID ? "id:" + event.messageID
      : "body:" + event.threadID + ":" + event.senderID + ":" + event.body.trim();
    if (seenEvents.has(dupKey)) return;
    seenEvents.set(dupKey, nowMs);
    const body = event.body.trim();
    const senderId = String(event.senderID);
    const threadId = event.threadID;
    if (senderId === botId) return;
    // OFF gate: bot chup hai, sirf owner ka -on chalega, baaki sab ignore
    const earlyParts = body.startsWith(prefix()) ? body.slice(prefix().length).trim().split(/\s+/) : [];
    const earlyName = (earlyParts[0] || "").toLowerCase();
    if (thread(threadId).botOn === false && !(isOwner(senderId) && earlyName === "on")) return;
    stats.messages++;
    try { await watchpack.noteWarMessage(api, event, body,
      triggerWords.some((w) => (" " + body.toLowerCase() + " ").includes(w)) || langpel.isAbuseText(body)); } catch {}
    const tGate = threadDefaultsExtra(thread(threadId));
    if (tGate.autoseen && api.markAsRead) { try { api.markAsRead(threadId, () => {}); } catch {} }
    if (!isOwner(senderId) && tGate.suspended[senderId] && Date.now() < tGate.suspended[senderId]) return;
    const lowBody = body.toLowerCase();
    const isTrigger = triggerWords.some((w) => (" " + lowBody + " ").includes(w)) || langpel.isAbuseText(body);
    // Owner protection: koi owner ko mention/reply/naam se gali de to
    // pelai nahi, sirf he's the Owner. Owner khud gali de to bot chup,
    // apne owner ko kabhi nahi pelega. Command owner khud chala sakta hai.
    if (!isOwner(senderId) && isTrigger &&
        (ownerMentioned(event) || ownerReplied(event) || ownerNameInText(body))) {
      return sendOwnerGuard(api, threadId);
    }
    if (isOwner(senderId) && isTrigger && !body.startsWith(prefix())) return;
    if (senderId === OWNER_ID) react(api, event, "🖤");
    else if (isTrigger) react(api, event, pick(["😡", "🤬"]));
    else if (body.startsWith(prefix())) react(api, event, "👍");
    else if (/(salaam|shukriya|love|dost|wah|zabardast|haha|😂|❤️|🔥|mubarak|shabash)/.test(lowBody)) react(api, event, pick(["❤️", "🔥", "😂"]));

    // XP system
    const me = user(senderId);
    me.xp += rnd(3, 8);
    const ttCount = thread(threadId); ttCount.msgCounts = ttCount.msgCounts || {}; ttCount.msgCounts[senderId] = (ttCount.msgCounts[senderId] || 0) + 1;
    if (me.xp >= me.level * 100) { me.xp = 0; me.level++; me.balance += me.level * 100; sendLines(api, threadId, "Mubarak bhai tum level " + me.level + " par pohanch gaye\nInaam " + money(me.level * 100)); }
    save();

    const send = (msg) => sendLines(api, threadId, msg);
    const sendRaw = (msg) => sendLines(api, threadId, msg, true);
    let senderName = watchpack.fullName(event.senderName);
    if (senderName === "Member" || !senderName.includes(" ")) {
      if (!nameCache.has(senderId)) {
        const names = await getUserNames(api, [senderId]);
        nameCache.set(senderId, watchpack.fullName(names[senderId]));
      }
      if (nameCache.get(senderId) !== "Member") senderName = nameCache.get(senderId);
    }
    advanced.record(threadId, senderName, body);
    advanced.tick({ api, threadId, senderId, send });
    const slowWait = advanced.checkSlowmode(threadId, senderId, isAdmin(senderId));
    if (slowWait > 0) return sendSentences(api, threadId,
      [{ id: senderId, tag: "@" + senderName, fromIndex: 0 }],
      "@" + senderName + " slowmode laga hai bhai " + slowWait + " second ruk kar message karo");
    const tNow = thread(threadId);
    const pelSender = () => sendPelLines(api, threadId, [{ id: senderId, tag: "@" + senderName, fromIndex: 0 }], "@" + senderName + " " + pelTextLang(detectGender(senderName, body), /[\u0600-\u06FF]/.test(body) ? "urdu" : "roman"));
    const warnStrike = async (reason) => {
      tNow.strikes[senderId] = (tNow.strikes[senderId] || 0) + 1; save();
      try { if (api.unsendMessage && event.messageID) api.unsendMessage(event.messageID, () => {}); } catch {}
      await sendSentences(api, threadId, [{ id: senderId, tag: "@" + senderName, fromIndex: 0 }],
        "@" + senderName + " " + reason + " Warning " + tNow.strikes[senderId] + "/3 hai bhai. Dobara kiya to pelai pakki hai.");
    };

    if (!isAdmin(senderId)) {
      const spamKey = String(threadId) + ":" + senderId;
      if (spamMuted.get(spamKey) && Date.now() < spamMuted.get(spamKey)) return;
      if (tNow.antispam) {
        const now = Date.now();
        const arr = (spamTrack.get(spamKey) || []).filter((x) => now - x < 10000);
        arr.push(now); spamTrack.set(spamKey, arr);
        if (arr.length > 5) {
          spamMuted.set(spamKey, now + 5 * 60000); spamTrack.set(spamKey, []);
          return sendSentences(api, threadId, [{ id: senderId, tag: "@" + senderName, fromIndex: 0 }],
            "@" + senderName + " spam band kar bhai. Tum 5 minute ke liye chup kara diye gaye ho.");
        }
      }
      if (tNow.antilink && /(https?:\/\/|www\.|\.com\b|\.net\b|\.org\b|t\.me\/|wa\.me\/|bit\.ly)/i.test(body)) {
        return warnStrike("group mein link bhejna mana hai.");
      }
      if (tNow.badwords && isTrigger) {
        return warnStrike("group mein gali dena mana hai.");
      }
      if (tNow.locked && body.startsWith(prefix())) {
        return send("Bhai group lock hai, sirf owner aur admin commands chala sakte hain.");
      }
    }

    if (!body.startsWith(prefix())) {
      const selectionNumber = heavy.parseSelectionNumber(body);
      if (selectionNumber) {
        const selCtx = { api, event, botId, senderId, threadId, send, sendRaw, args: [], argText: body, mentionId: null, mentionName: null };
        if (await heavy.handleSelection(selCtx, body)) return;
      }
      {
        const gameCtx = { api, event, botId, senderId, threadId, send, sendRaw, args: [], argText: body, mentionId: null, mentionName: null };
        if (await games.handlePlain(gameCtx, body)) return;
      }
      if (fightThreads.has(String(threadId)) && senderId !== OWNER_ID) return pelSender();
      const low = " " + body.toLowerCase() + " ";
      if (triggerWords.some((w) => low.includes(w)) || langpel.isAbuseText(body)) return pelSender();
      const tExtra = threadDefaultsExtra(tNow);
      const shortcutHit = tExtra.shortcuts[body.toLowerCase()];
      if (shortcutHit) return sendSentences(api, threadId, null, shortcutHit, true);
      if (tExtra.autolink && /https?:\/\//.test(body) && /(youtube\.com|youtu\.be|tiktok\.com)/.test(body)) {
        const link = (body.match(/https?:\/\/\S+/) || [])[0];
        try {
          const isYt = /youtube\.com|youtu\.be/.test(link);
          const data = await fetchJson((isYt ? "https://www.youtube.com/oembed?format=json&url=" : "https://www.tiktok.com/oembed?url=") + encodeURIComponent(link));
          await sendLines(api, threadId, "Title: " + (data.title || "?") + "\nBanane wala: " + (data.author_name || "?"));
        } catch {}
      }
      if (tExtra.autoreplyOn === false) {
        const mentionsOff = event.mentions || {};
        if (!Object.keys(mentionsOff).map(String).includes(botId)) return;
      }
      const learned = tNow.autoreplies[body.toLowerCase()] ||
        Object.entries(tNow.autoreplies).find(([q]) => low.includes(" " + q + " ") || low.trim() === q)?.[1];
      if (learned) return sendSentences(api, threadId, null, learned, true);
      const greeting = heavy.greetingReply(body, threadId);
      if (greeting) return sendSentences(api, threadId,
        [{ id: senderId, tag: "@" + senderName, fromIndex: 0 }],
        "@" + senderName + " " + greeting);
      const mentions = event.mentions || {};
      const botMentioned = Object.keys(mentions).map(String).includes(botId);
      const repliedToBot = !!(event.messageReply && String(event.messageReply.senderID || "") === botId);
      const confused = /(samajh nahi|samjh nahi|smj ni|samajh ni|kia matlab|kya matlab|matlab kya|explain|samjha do|samjhao|ye kya hai|yeh kya hai|kaise kar|kese kar|kyun|kiun|help karo|madad karo|bot bata|notex bata)/i.test(body);
      const asksBot = /(^|\s)(bot|notex)(\s|$)/i.test(body) && /(\?|bata|samjha|kaise|kese|kyun|kiun|kia|kya|kar do|chalao)/i.test(body);
      if (botMentioned || repliedToBot || confused || asksBot) {
        const cleanAsk = body.replace(/@\S+/g, "").trim() || "mujhe ye baat samjha do";
        const reply = await advanced.chatReply(senderId, senderName, cleanAsk, threadId);
        return sendSentences(api, threadId,
          [{ id: senderId, tag: "@" + senderName, fromIndex: 0 }],
          "@" + senderName + " " + reply);
      }
      return;
    }

    const parts = body.slice(prefix().length).trim().split(/\s+/);
    let name = (parts[0] || "").toLowerCase();
    const aliasTarget = threadDefaultsExtra(thread(threadId)).aliases[name];
    if (!commands[name] && aliasTarget && commands[aliasTarget]) name = aliasTarget;
    const command = commands[name];
    if (!command) return;
    if (thread(threadId).muted && !["unmute", "on", "off", "reset", "restart"].includes(name)) return;
    // Gandi command owner par block, achi command owner par sab de sakte hain.
    if (!isOwner(senderId) && ownerDirtyCommand(name, event, parts.slice(1).join(" "))) {
      return sendOwnerGuard(api, threadId);
    }
    if (db.banned.includes(senderId) && !isOwner(senderId)) return send("Bhai tum bot se ban ho, owner se baat karo.");
    if (command.owner && !isOwner(senderId)) return send("Bhai ye command sirf owner " + OWNER_NAME + " chala sakta hai.");
    if (command.admin && !isAdmin(senderId)) return send("Bhai ye command sirf admin ke liye hai.");

    const mentions = event.mentions || {};
    const mentionId = Object.keys(mentions)[0] ? String(Object.keys(mentions)[0]) : null;
    const ctx = {
      api, event, botId, senderId, threadId, send, sendRaw,
      args: parts.slice(1), argText: parts.slice(1).join(" "),
      mentionId, mentionName: mentionId ? String(mentions[mentionId]).replace(/^@/, "").trim() : null,
    };
    stats.commands++;
    try { await command.handler(ctx); }
    catch (e) { console.error("Command " + name + " mein masla:", e.message || e); send("Bhai command mein masla aa gaya, dobara try karo."); }
  });
});

module.exports = { commands, db, user, thread, helpText, detectGender, pelText, VERSION, OWNER_ID, OWNER_GUARD_TEXT, OWNER_DIRTY_COMMANDS, ownerMentioned, ownerReplied, ownerTargeted, ownerDirtyCommand, isAbuseText, sendOwnerGuard, handleWelcome, handleLeave, sendShadi, sendDivorce, sendBabyCard, sendTitleCard, sendRomanticAnime, animeGifUrl, fightThreads, spamTrack, spamMuted, makeRelationshipCard, makeSingleCard, makeFuckCard, relationshipPercent, quizQuestions, dailyQuizState, safeCalc, threadDefaultsExtra, sendLines, sendSentences, sendPelLines, bi, si, stripPunctuation, styleMessage, heavy, games, advanced, funpack, bakchodi, pelMale, pelFemale, pelCombinations, pelMessage, pelGenerate, sendBufferAttachment, langpel, pelTextLang, pelLangFromArg, watchpack };
