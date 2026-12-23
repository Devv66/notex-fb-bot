// NOTEX BOT bakchodi pack v3.9 - desi funny commands anime GIF ke saath
// Har jawab index ke style system se simple bold aur bina punctuation jata hai
// Mention ho to sirf naam tag hota hai, bhai nahi likha jata
"use strict";

function registerBakchodi(deps) {
  const { cmd, pick, sendRomanticAnime } = deps;
  const lastPick = new Map(); // threadId:command -> aakhri line number, repeat rokne ke liye

  function freshLine(ctx, key, lines) {
    const mapKey = String(ctx.threadId) + ":" + key;
    let idx = Math.floor(Math.random() * lines.length);
    if (lines.length > 1 && lastPick.get(mapKey) === idx) idx = (idx + 1) % lines.length;
    lastPick.set(mapKey, idx);
    return lines[idx];
  }

  // Har command: title, anime GIF categories, funny lines. {name} ki jagah banda ka naam.
  const PACK = {
    bakchodi: ["BAKCHODI TIME", ["laugh", "happy", "wink"], [
      "{name} ki bakchodi sun kar group ke saare banday chai thandi kar baithe hain",
      "{name} bolna shuru kare to bijli walay bhi load shedding bhool jate hain",
      "{name} ki baatein sun kar samajhdar banda bhi hans hans ke pagal ho jata hai",
      "{name} ke paas har maslay ka hal hai bas masla kabhi hal nahi hota",
      "{name} itni bakchodi karta hai ke mobile ki battery bhi sharma jati hai",
      "{name} chup ho jaye to group walay samajhte hain net band ho gaya hai",
    ]],
    jugaad: ["DESI JUGAAD", ["wink", "happy", "laugh"], [
      "{name} ka jugaad dekh kar engineer bhi apni degree chhupa leta hai",
      "{name} ne taar jod kar pankha chala diya aur poora mohalla hairan reh gaya",
      "{name} ke jugaad se band ghari bhi chal pari bas waqt ghalat batati hai",
      "{name} ek keel se poora darwaza theek kar deta hai aur chai bhi muft peeta hai",
      "{name} ka jugaad itna pakka hai ke cheez toot ti hai jugaad nahi toot ta",
      "{name} purani chappal se naya plan bana leta hai yehi asal hunar hai",
    ]],
    desi: ["PURE DESI", ["happy", "laugh", "dance"], [
      "{name} pure desi hai chai ke baghair is ka dimagh start hi nahi hota",
      "{name} ke ghar mehmaan aaye to pehle chai phir sawal jawab hota hai",
      "{name} desi ghreeb nahi hai bas paisa jeb mein chhupa kar rakhta hai",
      "{name} ki ammi ki chappal hi is ki sab se bari university hai",
      "{name} desi hai is liye har kaam aakhri minute mein karta hai aur kar bhi leta hai",
      "{name} ke liye biryani sirf khana nahi poori mohabbat hai",
    ]],
    punjabi: ["PUNJABI TADKA", ["dance", "happy", "laugh"], [
      "{name} punjabi hai khana peena aur hansna is ki pehchan hai",
      "{name} bole to lagta hai dhol baj gaya hai poora group jhoom uthta hai",
      "{name} ke liye lassi sirf peene ki cheez nahi izzat ka sawal hai",
      "{name} punjabi andaaz mein gussa bhi kare to sab hans parte hain",
      "{name} ki gallan sun kar banda bhool jata hai ke udaas kyun tha",
      "{name} jithe khara ho jaye othe mehfil jam jandi hai",
    ]],
    saraiki: ["SARAIKI MITHAAS", ["happy", "blush", "laugh"], [
      "{name} saraiki hai is ki boli mein mithaas aur dil mein mohabbat hai",
      "{name} bole to lagta hai meethi chai mein cheeni zyada par gayi hai",
      "{name} saraiki mehman nawazi mein sab se aage hai khana khilaye baghair nahi chhorta",
      "{name} ki muskurahat dekh kar gussa khud hi thanda ho jata hai",
      "{name} saraiki hai is liye dost ko dost nahi bhai kehta hai",
      "{name} ki baatein sun kar dil karta hai bas sunte hi raho",
    ]],
    pathan: ["PATHAN BHAI", ["happy", "wink", "laugh"], [
      "{name} pathan hai dosti nibhaye to jaan tak de deta hai",
      "{name} ki chai itni karak hai ke neend khud bhaag jati hai",
      "{name} pathan andaaz mein seedhi baat karta hai gol mol isay pasand nahi",
      "{name} ke saath khana khao to pata chalta hai mehmaan nawazi kya hoti hai",
      "{name} gussa kare to pahar hil jaye aur hans de to mehfil roshan ho jaye",
      "{name} pathan hai wada kar le to pathar par lakeer samjho",
    ]],
    memer: ["MEMER KING", ["laugh", "happy", "wink"], [
      "{name} memer hai har baat par meme tayyar rakhta hai",
      "{name} ka meme dekh kar udaas banda bhi hans parta hai",
      "{name} ke phone mein tasveeron se zyada meme bhare hue hain",
      "{name} group mein aaye to meme ki barish shuru ho jati hai",
      "{name} itna tez memer hai ke khabar se pehle meme bana deta hai",
      "{name} ka ek meme poori behes khatam kar deta hai",
    ]],
    troll: ["TROLL MASTER", ["wink", "laugh", "smug"], [
      "{name} troll hai is ki baat samajhne mein do din lag jate hain",
      "{name} ne ek line boli aur poora group soch mein par gaya",
      "{name} ka troll itna saaf hai ke banda gussa bhi nahi kar sakta",
      "{name} chup chaap aata hai ek jumla bolta hai aur sab ko hansa jata hai",
      "{name} se behes karna matlab apni hi beizzati ka intezam karna",
      "{name} troll master hai is ke saamne bare bare haar maan lete hain",
    ]],
    beizzati: ["BEIZZATI SPECIAL", ["laugh", "smug", "wink"], [
      "{name} ki izzat group mein itni hai ke sab mazak mein lete hain",
      "{name} ne selfie lagayi aur group walon ne zoom kar ke beizzati kar di",
      "{name} ki aqal par shak nahi hai bas kabhi nazar nahi aati",
      "{name} itna mashhoor hai ke log isay dekh kar raasta badal lete hain mazak mein",
      "{name} ki baat sun kar sab ne kaha bhai tu rehne de",
      "{name} ki beizzati bhi itni pyari hai ke khud bhi hans parta hai",
    ]],
    izzat: ["IZZAT WALA BANDA", ["happy", "blush", "hug"], [
      "{name} izzat wala banda hai jahan jaye log kharay ho jate hain",
      "{name} ki baat ka wazan hai group mein sab sunte hain",
      "{name} ne izzat kamayi hai paisa to sab kama lete hain",
      "{name} ka naam lete hi mehfil mein khamoshi aur izzat aa jati hai",
      "{name} izzat dena janta hai is liye izzat pata bhi hai",
      "{name} jaisa banda group ki shaan hota hai",
    ]],
    dosti: ["DOSTI ZINDABAD", ["hug", "happy", "cuddle"], [
      "{name} dost ho to aisa mushkil mein sab se pehle khara hota hai",
      "{name} ki dosti mein matlab nahi hai sirf mohabbat hai",
      "{name} dost ke liye chai bhi pilata hai aur waqt bhi deta hai",
      "{name} jaisa dost mil jaye to zindagi aasan ho jati hai",
      "{name} dosti nibhana janta hai yehi is ki sab se bari khoobi hai",
      "{name} ke saath hansna bhi asaan hai aur rona bhi",
    ]],
    dushmani: ["DUSHMANI MODE", ["pout", "smug", "wink"], [
      "{name} se dushmani karne wala khud apna nuqsan karta hai",
      "{name} dushman ko bhi chai pila deta hai ye is ka style hai",
      "{name} ki dushmani bhi mazak wali hai dil mein kuch nahi rakhta",
      "{name} se panga lene se pehle banda do dafa sochta hai",
      "{name} dushman ban jaye to group mein sannata chha jata hai",
      "{name} dushmani mein bhi hadd paar nahi karta yehi bari baat hai",
    ]],
    pyaar: ["PYAAR BHARA DIL", ["kiss", "blush", "cuddle", "hug"], [
      "{name} ka dil pyaar se bhara hai jisay dekhe muskurahat de deta hai",
      "{name} pyaar mein par jaye to shayari khud bakhud nikalti hai",
      "{name} ki mohabbat mein dikhawa nahi hai sirf sachai hai",
      "{name} pyaar kare to poori duniya ko bhool jata hai",
      "{name} ke dil ki baat aankhon se parhi jati hai",
      "{name} pyaar wala banda hai is liye sab isay chahte hain",
    ]],
    breakup: ["BREAKUP SAD SCENE", ["cry", "pout", "hug"], [
      "{name} ka breakup ho gaya hai ab ye sad gaane sunta hai",
      "{name} ne kaha tha mohabbat andhi hoti hai ab aankhein khul gayi hain",
      "{name} breakup ke baad gym gaya hai ab badla body se lega",
      "{name} ki kahani khatam ho gayi bas yaadein reh gayi hain",
      "{name} ab kehta hai single zindagi hi asal zindagi hai",
      "{name} ka dil toota hai lekin chai ab bhi do cup peeta hai",
    ]],
    rishta: ["RISHTA PAKKA", ["blush", "kiss", "happy"], [
      "{name} ka rishta pakka ho gaya hai mithai kab khila raha hai",
      "{name} rishta dekhne gaya tha chai pee kar haan kar aaya",
      "{name} ke rishte ki khabar sun kar poora group khush ho gaya",
      "{name} ab kunwara nahi raha zimmedari wala banda ban gaya hai",
      "{name} ka rishta itna acha hai ke sab hairan reh gaye",
      "{name} ne rishta pakka kiya hai ab shaadi ki tareekh batao",
    ]],
    shaadiwala: ["SHAADI WALA SCENE", ["dance", "happy", "kiss"], [
      "{name} shaadi wala hai ab is ki marzi kam aur biwi ki zyada chalti hai",
      "{name} shaadi ke baad waqt par ghar aata hai yehi sab se bari tabdeeli hai",
      "{name} shaadi wala ho gaya hai ab doston ko waqt mushkil se deta hai",
      "{name} ki shaadi mein dhol baja tha aur group walon ne khoob nacha tha",
      "{name} shaadi ke baad samajhdar ho gaya hai pehle bhi tha bas chhupa raha tha",
      "{name} shaadi wala hai is liye har baat soch kar bolta hai",
    ]],
    barbaadi: ["BARBAADI SPECIAL", ["cry", "laugh", "pout"], [
      "{name} ki barbaadi ka scene hai paisa gaya aur plan bhi gaya",
      "{name} ne itna kharcha kiya ke jeb bhi rone lagi hai",
      "{name} barbaad ho kar bhi hans raha hai yehi asal himmat hai",
      "{name} ka mahina khatam honay se pehle paisa khatam ho jata hai",
      "{name} barbaadi mein bhi style nahi chhorta",
      "{name} ne kaha tha ye aakhri kharcha hai ye baat sau dafa keh chuka hai",
    ]],
    ameer: ["AMEER BANDA", ["smug", "wink", "happy"], [
      "{name} ameer hai chai bhi mangwaye to poore group ki mangwata hai",
      "{name} ke paas paisa itna hai ke ginne mein waqt lag jata hai",
      "{name} ameer ho kar bhi dil ka saaf hai yehi bari baat hai",
      "{name} ki jeb garam hai aur dil naram hai",
      "{name} ameer hai lekin dikhawa bilkul nahi karta",
      "{name} paisa kamana bhi janta hai aur doston par lagana bhi",
    ]],
    gareeb: ["GAREEB MAGAR DIL WALA", ["cry", "hug", "happy"], [
      "{name} gareeb hai lekin dil ka ameer hai",
      "{name} ki jeb khaali hai magar muskurahat full hai",
      "{name} gareeb ho kar bhi dost ko chai pila deta hai",
      "{name} ke paas paisa kam hai lekin izzat bohat hai",
      "{name} gareeb hai is liye har cheez ki qadar janta hai",
      "{name} ka waqt bhi aayega bas sabar rakho",
    ]],
    chor: ["CHOR PAKRA GAYA", ["laugh", "wink", "smug"], [
      "{name} chor hai dil chura kar bhaag jata hai",
      "{name} ne group ki chai chura li aur sab dekhte reh gaye",
      "{name} chor itna tez hai ke pakra jaye to bhi hans deta hai",
      "{name} ki chori bhi mazak wali hai nuqsan kisi ka nahi hota",
      "{name} chor hai lekin doston ka khayal rakhta hai",
      "{name} pakra gaya hai ab saza mein sab ko chai pilayega",
    ]],
    policewala: ["POLICEWALA AAYA", ["smug", "wink", "happy"], [
      "{name} policewala ban gaya hai ab group mein qanoon chalega",
      "{name} ki seeti bajte hi saare shararti chup ho jate hain",
      "{name} policewala hai chor isay dekh kar raasta badal leta hai",
      "{name} ka rob itna hai ke banda begunah ho kar bhi dar jata hai",
      "{name} policewala ho kar bhi doston ka dost hai",
      "{name} ne kaha qanoon sab ke liye barabar hai chai bhi sab ke liye",
    ]],
    master: ["MASTER JI", ["happy", "wink", "laugh"], [
      "{name} master ji hai is ki class mein neend bhi discipline se aati hai",
      "{name} master ji ka danda dekh kar shararti seedha ho jata hai",
      "{name} master ji parhaye to mushkil sawal bhi aasan lagta hai",
      "{name} master ji ki daant mein bhi mohabbat chhupi hoti hai",
      "{name} master ji hai is liye har baat samjha kar kehta hai",
      "{name} master ji ke shagird aaj bhi isay izzat se yaad karte hain",
    ]],
    student: ["STUDENT LIFE", ["cry", "laugh", "pout"], [
      "{name} student hai imtihan se ek raat pehle poori kitaab parhta hai",
      "{name} student life mein chai aur neend dono se larta hai",
      "{name} ka homework hamesha dost ki copy se hota hai",
      "{name} student hai paisa kam aur khwab bare hain",
      "{name} class mein so jaye to khwab mein bhi lecture sunta hai",
      "{name} student hai mehnat kar raha hai ek din naam banayega",
    ]],
    doctor: ["DOCTOR SAHAB", ["happy", "wink", "hug"], [
      "{name} doctor sahab hai mareez isay dekh kar aadha theek ho jata hai",
      "{name} doctor hai dawa ke saath tasalli bhi deta hai",
      "{name} ki likhai sirf dawai wala parh sakta hai",
      "{name} doctor sahab ka mashwara hai chai piyo aur tension chhoro",
      "{name} doctor hai raat ko bhi mareez ke liye jaag jata hai",
      "{name} doctor sahab ki muskurahat hi asal dawa hai",
    ]],
    mareez: ["MAREEZ KA HAAL", ["cry", "pout", "hug"], [
      "{name} mareez hai isay dawa se zyada aaram aur chai chahiye",
      "{name} bimar ho kar bhi group mein mazak kar raha hai",
      "{name} mareez ka haal poochho to kehta hai bas dua karo",
      "{name} ko bukhar hai lekin mobile haath se nahi chhoot raha",
      "{name} mareez hai jald theek ho jayega sab dua karo",
      "{name} bimar hai is liye aaj pelai se chhutti hai",
    ]],
  };

  for (const [name, [title, cats, lines]] of Object.entries(PACK)) {
    cmd(name, "fun", "bakchodi desi funny anime GIF ke saath", async (ctx) => {
      const target = ctx.mentionName || (ctx.argText || "").trim().split(/\s+/)[0] || "Dost";
      const line = freshLine(ctx, name, lines).replace(/\{name\}/g, target);
      let body, mentions = null;
      if (ctx.mentionId && ctx.mentionName) {
        const tag = "@" + ctx.mentionName;
        body = title + "\n" + tag + " " + line.replace(new RegExp("^" + target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*"), "");
        mentions = [{ id: String(ctx.mentionId), tag, fromIndex: body.indexOf(tag) }];
      } else {
        body = title + "\n" + line;
      }
      await sendRomanticAnime(ctx, cats, body, mentions, true);
    });
  }

  return { packNames: Object.keys(PACK) };
}

module.exports = { registerBakchodi };
