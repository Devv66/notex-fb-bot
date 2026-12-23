# NOTEX BOT v4.5.0

Advanced professional design, fastest reply mode (no typing wait), compact help menu, -speed -menu -status commands. No filler commands added.

Professional Messenger bot. Owner: 𝙉𝙊𝙏𝙀𝙓 🖤
Roman Urdu + English commands, koi faltu kachra nahi. Prefix: `-`
Total 398 commands. English command replies, English AI chat, proper full-name mentions, professional English welcome with a new rule every time, anti-delete card. Sab jagah simple bold font, galian ek paragraph mein, punctuation nahi.

## Advanced features v3
- `-chat` AI baat yaad ke saath, `-aimemory`, `-aiforget`
- `-dekho` image par reply karo AI batayega kya hai, `-sunno` voice par reply karo AI sun kar jawab dega
- `-summary` group ki aakhri baaton ka khulasa, `-member` member profile
- `-welcomecard on/off` naya banda aaye to romantic anime welcome GIF details ke saath
- `-antiraid on/off`, `-slowmode 10` ya `-slowmode off`
- `-poll sawal | option | option`, `-vote number`, `-pollresult`, `-pollend`
- `-giveaway 5 1000`, `-join`, `-remindall 10 baat`
- `-birthday 15-08`, `-birthdays`, `-confess baat` anonymous
- `-darewheel`, `-spin`, `-tournament 2000`, `-tjoin`, `-tstart`, `-twin @banda`, `-tstop`
- Galian library 200 male aur 200 female lambi desi Punjabi mix, naam ke baad Oye se shuru, ek paragraph simple bold, aakhir heart emoji, har jagah nayi
- Cards ki jagah full romantic anime GIF kiss hug cuddle wala, explicit scene nahi: `-couple`, `-ship`, `-shadi`, `-marry`, `-divorce`, `-baby`, `-king`, `-queen`, `-villain`, `-hero`, `-profile`, `-rankcard`, `-wanted`, `-jail`, `-fuck`, `-love`, `-flirt` sab mein naam aur details tarteeb se simple bold text mein aati hain, mention na ho to king queen villain hero random member chunta hai
- Bot bot kehne par achi lines, fyt pel raid trigger par sakht galian
- Reel ya video fail ho to bot khamoshi se doosri try karta hai, baar baar message nahi bhejta

## Commands (155 real commands, sab offline test pass)
- **ADMIN (11):** fyt, out, stop, addadmin, removeadmin, botadmins, ban, unban, setprefix, broadcast, addmoney
- **GROUP (15):** boxinfo, count, admins, tagall, kick, add, rename, emoji, color, nickname, rules, setrules, setwelcome, mute, unmute
- **FUN (23):** pel, roast, joke, shayari, quote, fact, truth, dare, wyr, 8ball, coin, dice, roll, rate, love, ship, hug, slap, iq, luck, age, height, emojimix
- **ECONOMY (12):** balance, daily, work, beg, gamble, slot, transfer, deposit, withdraw, rob, top, level
- **UTILITY (20):** uid, tid, time, date, calc, say, reverse, upper, lower, mock, repeat, password, uuid, random, choose, remind, note, todo, weather, qr
- **INFO (9):** help, owner, botinfo, ping, uptime, version, stats, userinfo, profile

Group mein `-help` likho, saari list categories mein aayegi. `-help fun` se sirf fun category.

## Khaas features
- `-fyt` sirf owner chala sakta hai: fight mode on, jo bolega bot usay mention karke paragraph mein pelega. Dobara `-fyt` se band.
- Trigger galian: koi gali wala lafz bole to bot khud usay mention karke pel deta hai.
- `-pel @banda` kisi ko bhi paragraph mein pelo.
- Economy local hai (`data.json`), asal paisa nahi. Level/XP har message par barhta hai.
- Welcome message: admin `-setwelcome Salaam bhai, group mein khush aamdeed` lagaye, naya banda aaye to bot welcome karega.
- Bot ko mention karo to funny / owner / achi baat mein jawab deta hai.
- E2EE (encrypted) groups mein bot nahi ja sakta, sirf standard groups mein chalega.

## Termux par chalana
```bash
pkg update -y && pkg install nodejs-lts git unzip -y
cd ~/storage/downloads && unzip "NOTEX bot zip.zip" -d ~/ && cd ~/notex-bot
npm install
cp ~/OmegA-Goatbot/account.txt ~/notex-bot/account.txt
npm start
```
Cookies wali file `account.txt` naam se bot folder mein honi chahiye. Cookie editor wali JSON file bhi chal jati hai, bot format khud badal leta hai.

## Config (config.json)
- `owner` / `ownerId`: owner ka naam aur Facebook UID
- `adminIds`: bot admins ki UID list
- `prefix`: command prefix, default `-` (owner `-setprefix !` se badal sakta hai)

## Note
- `account.txt` aur `data.json` kisi ko mat bhejo, account.txt mein login cookies hain.
- Bot personal account par chalta hai, Facebook ID lock ka risk rehta hai. Hamesha alag bot ID use karo, main account nahi.
- Termux band kiya to bot band ho jayega.


## v2.1 AI + Media
- Commands: -ai -imagine -voice -translate -tr -slap -hug -kiss -pat -punch -meme -cat -dog -anime -song -video
- Lines bold style mein ek ek karke aati hain.
- Auto react: achi baat ❤️🔥😂, gali 😡🤬, command 👍, owner 🖤
- Sab free bina key endpoints hain, internet chahiye.


## v2.3 naye commands
-dp -cover -threads -pending -accept -reject -setname -setemoji -setcolor -gadmin -unsend -react -sticker -gif -wiki -define -math -convert -currency -prayer -hadees -dua -islamic -namemeaning -lovepct -friendship -couple -marry -jail -wanted -rankcard -reward -shop -buy -inventory -pet -feedpet -fishing -mining


## Group DP aur welcome/leave
- `-setdp` image par reply karke group DP badlo (admin)
- `-rename`, `-setemoji`, `-setcolor`, `-nickname`, `-nickall` sab asal API se chalte hain
- Group DP remove karne ka API method is library mein nahi hai, is liye woh command nahi rakhi
- Naya banda aaye to welcome detail, members count aur heart GIF jata hai
- Banda leave/remove ho to bold lines aur hasne wala meme jata hai


## v2.4 on/off/reset/restart (total 159 commands)
- `-off` (admin) bot is group mein bilkul chup ho jata hai, welcome/leave/trigger/react sab band
- `-on` (sirf owner) bot wapas chalu, mute bhi khul jata hai
- `-reset` (admin) group ki settings/data default: rules, welcome, seekhe hue jawab, strikes, lock, fight sab saaf, bot ON rehta hai
- `-restart` (sirf owner) bot process restart, naya process start karke purana band hota hai


## v2.5 relationship + cards + quiz (total commands help mein gin-ti ke saath)
- `-couple` group ke random 2 members ki DP wali relationship card, beech mein heart, neeche naam, percent aur feeling
- `-ship @a @b` unhi dono ki card, `-ship @a` tumhari us ke saath card
- `-rankcard`, `-profile`, `-wanted`, `-jail` sab DP wali image card hain, DP na mile to naam ke pehle harf wala circle ban jata hai
- `-meme -memes -dankmeme -wholesome` memes (NSFW/spoiler filter ke saath)
- `-topmembers` / `-gtop` group ke top 10 members messages aur level ke hisaab se
- `-dailyquiz` / `-quiz` roz ka ek sawal, `-answer B` jawab, pehla sahi jawab 500 coins + 10 points, har banda ek try, `-quiztop` points list
- Card ke liye `jimp` package chahiye, ye pure JavaScript hai, Termux par build nahi chahiye. Update ke baad ek dafa chalao: `cd ~/notex-bot && npm install` (ya sirf `npm install jimp`). Agar jimp na ho to bot band nahi hoga, card ki jagah text jawab aa jayega.


## v2.8 heavy media + auto reply
- `-reels` aage jo likho waisi reels, jaise `-reels funny cat`, list aayegi number reply karo ya sirf number likho reel direct video file bhej dunga, link do to wohi reel file aayegi
- `-video` `-youtube` link ya naam, asal mp4 file attachment aati hai link nahi. Naam likho to list aayegi, number reply karo ya sirf number likho wohi video bhej dunga
- `-tiktok` link se asal mp4 file bina watermark koshish ke saath
- `-song` `-sing` naam likho to list aayegi, number chuno to pura audio file aayega. Pura na mile to saaf likha aayega ye sirf 30 second preview hai
- `-download` link se asal file, public page ke andar ki video bhi dhoondta hai, `-download audio link` se audio
- Naye commands `-editimage` `-upscale` `-bgremove` `-stickerimage` `-qrscan` `-ocr` `-pdf` `-zipinfo` image par reply karke chalao
- Hi hello salam bye good morning good night bot owner khana chai so gaya jaag gaya par bot khud mention karke jawab deta hai har dafa naya andaaz
- Song video list ke baad number wala selection 10 minute tak yaad rehta hai har bande ka alag har group mein alag
- Update ke liye zip ki saari files badlo sirf index.js nahi, heavy.js bhi chahiye, account.txt aur data.json waisay hi rakho, phir npm install aur npm start

## v2.9 number reply fix + group games
- Number reply loop fix ho gaya hai list par reply karke 1 likho ya sirf 1 likho wohi video ya gaana bhej dunga dobara number nahi maangunga
- Bot restart ho gaya ho tab bhi quoted list se wohi wala dhoond kar bhej dunga
- Naye games `-groupgame` `-games` `-roastbattle` `-memebattle` `-vote` `-battleend`
- Chain games `-truthdare` `-tdchain` `-quizchain` jawab sirf A B C D likho
- Roz walay `-coupledaily` `-topchatter` top chatter ko roz inaam milta hai
- `-luckydraw` start phir join likho ek minute baad jeetne wala niklega
- `-guesssong` dhun suno naam guess karo `-emojistory` emoji bhej kar kahani barhao `-storyend`
- Update ke liye zip ki saari files badlo index.js heavy.js games.js teeno chahiye account.txt aur data.json waisay hi rakho phir npm install aur npm start

## v2.9.6 pelai library 60 male 60 female

- Trigger galian ek hi message mein saari lines ek saath jati hain, 3 alag messages nahi jate
- Library 60 male aur 60 female sakht desi paragraphs hai, har dafa naya andaaz, male female ka fark rehta hai
- Font 𝘏𝘪𝘪 wala sans italic hai aur har line ke aakhir mein alag heart emoji hai

- Trigger aur pel galian ab 3 alag messages mein nahi jati, saari lines ek hi message mein ek saath jati hain
- Pelai font 𝘏𝘪𝘪 wala sans italic hai aur har line ke aakhir mein alag heart emoji hai
- Commands wala font 𝐇𝐢𝐢 bold hi rehta hai
- YouTube ki alag video aur audio stream ab ffmpeg se jod kar ek hi awaaz wali mp4 file bhejti hai mute video aur alag audio nahi jayegi
- Termux par ek dafa ffmpeg install karo `pkg install ffmpeg -y`
- Update command `cd ~/storage/downloads && unzip -o "NOTEX bot zip (11).zip" -d ~/ && cd ~/notex-bot && pkg install ffmpeg -y && npm install && npm start`
- Agar ffmpeg na ho to bot awaaz wali muxed quality pehle try karega aur woh bhi na mile to mute video ke bajaye pura audio bhejega


## v3.1.0
- Simple bold font sab jagah, galian ek paragraph mein bina lines ke
- Reel video song seedha YouTube rasta youtubei.js se, backup Invidious aur Dailymotion
- Naye commands pic photo image wallpaper chrome se tasveer direct file
- Imagine AI server band ho to chrome se tasveer backup
- Phone par update ke baad npm install lazmi hai youtubei.js ke liye


## Abuse generator v3.6.0

Pelai naam ke baad Oye se shuru hoti hai, lamba sakht desi Punjabi paragraph ek hi message mein simple bold font mein jata hai aur aakhir mein heart lagta hai. Generator har dafa naye hisay jodta hai, male female ka fark rakhta hai aur repeat rokta hai.


## v3.7.0 Language detector aur animation
- Galian generator aur bara: Punjabi, Urdu script aur Roman Urdu teeno generators, har ek karoron se zyada combinations, ek paragraph simple bold heart aakhir mein.
- Detector: Urdu gali par Urdu jawab, Punjabi gali par Punjabi jawab, Roman gali par Roman jawab. Fyt, pel, raid aur trigger sab par lagta hai.
- Naye commands: -pelurdu @banda, -pelpunjabi @banda, -pelroman @banda, -langtest, -animation on/off.
- Smooth animation: har reply se pehle typing indicator aur chhota natural delay, reaction bhi lagta hai.
- Bot remove alert: admin bot ko group se remove kare to bot khud wapis nahi aa sakta, ye Facebook ka rule hai. Lekin owner ko foran DM alert jayega group ID aur remove karne walay ke saath, taake owner dobara add kar sake. Bot naye group mein add ho to bhi owner ko alert jayega.
- Nayi file langpel.js zaroori hai, saari files badlo, account.txt aur data.json waisay hi rakho.

## v3.8.0 Funpack aur loop
- `-loop @banda` har 10 second nayi galian paragraph usi structure wali, dobara `-loop` likho to band, ek paragraph simple bold heart ke saath
- `-story mozua`, `-storyagay 1/2/3`, `-storykhatam` group kahani AI se
- `-memecaption baat` tasveer par reply karke meme caption, `-caption` short naam
- `-voicegalian @banda` awaaz mein galian voice note
- `-songquiz`, `-songjawab A`, `-movieguess`, `-moviejawab A` inaam Rs 300
- `-cricket` cricket taaza khabrein, `-news` ya `-khabar` BBC Urdu khabrein
- `-horoscope asad`, `-sitara`, `-tarot`, `-dream saanp`, `-khwab`, `-naammatlab naam`
- `-shayarimuqabla @banda`, `-shayarivote 1`, `-shayariresult`, `-roastauto @banda`
- `-confessreply baat` anonymous confession ka jawab, `-secretsanta` gift jodiyan
- `-grouppet khilao/khelo/naam`, `-groupghar`, `-groupghar banao`
- `-jailbreak`, `-chorpolice`, `-chorpakro @banda`, `-ludorace`, `-carrace`, `-penalty @banda`, `-dicewar @banda`

## v3.9.0 Bakchodi pack
- Bakchodi commands desi funny lines anime GIF ke saath simple bold: `-bakchodi`, `-jugaad`, `-desi`, `-punjabi`, `-saraiki`, `-pathan`, `-memer`, `-troll`, `-beizzati`, `-izzat`, `-dosti`, `-dushmani`, `-pyaar`, `-breakup`, `-rishta`, `-shaadiwala`, `-barbaadi`, `-ameer`, `-gareeb`, `-chor`, `-policewala`, `-master`, `-student`, `-doctor`, `-mareez`
- Banda mention karo to sirf naam tag hota hai, naam likho to usi naam par line aati hai, kuch na likho to Dost par aati hai
- Har command ki 6 alag funny lines hain aur wohi line lagataar repeat nahi hoti
- Nayi file bakchodi.js zaroori hai, saari files badlo, account.txt aur data.json waisay hi rakho

## v4.0.0 naye features
- Anti delete: koi message delete kare to bot naam lekar bata dega kis ne delete kiya aur message kya tha. `-antidelete on/off`, aakhri delete `-deleted`
- Edit detect: message edit ho to bot pakar lega
- Mention mein sirf naam aayega, bhai nahi likha jayega
- Voice note mein gali ho to bot Hindi voice mein jawab dega. `-voicegali on/off`
- Galian aur bhar di hain, Urdu Punjabi Roman teeno mein naye hisay
- Screenshot roast: screenshot par reply karke `-screenshotroast` ya `-ssroast`
- DP change alert: `-dpwatch on` karne par member DP badle to bot bata dega
- Nickname change alert aur group photo change alert khud aayega. `-groupalert on/off`
- Photo meme: photo par reply karke `-photomeme`
- Naam poster: `-poster @banda`
- Group war mode: `-groupwar` start, `-groupwar score`, `-groupwar stop`
- Voice roast: `-voiceroast @banda` Hindi voice mein roast sunayega


## v4.4.0
Roman Urdu bari galian default hain: -pel, -fyt, trigger, -loop, -raid aur voice galian Roman Urdu paragraph dein ge. Punjabi sirf -pelpunjabi par, Urdu script sirf -pelurdu par.

## v4.5.0 owner protection
Owner Salman Baloch par gandi cheezon mein koi command run nahi hogi: -pel, -loop, -raid, -voicegalian, -voiceroast, roast, kick, ban, warn waghera mein owner mention/reply/naam aaye to bot sirf "he's the Owner" likhega. Plain gali ya voice gali mein owner ka naam/mention aaye to bhi yehi jawab. Achi cheezon mein owner ko mention karke har koi command de sakta hai, jaise -love, -hug, -ship, -shadi, -king, -izzat, -dosti. Owner khud apne upar jo chahe chala sakta hai. Owner ka deleted/edited message anti-delete mein expose nahi hota, aur random roast battle, truth dare, villain aur chor police mein owner nahi aayega.
