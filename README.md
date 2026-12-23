# NOTEX FB Bot

A feature-rich Facebook Messenger group bot built with Node.js. It runs on your own phone with Termux or on any small computer, and works in standard (non-encrypted) Messenger groups.

## Features

- 390+ commands with the `-` prefix (v4.0.0)
- Anti-delete: when someone deletes a message the bot names them and shows what it said (`-antidelete on/off`, last one with `-deleted`), plus edit detection
- Voice replies: abusive voice notes get a Hindi voice reply (`-voicegali on/off`), `-voiceroast @user` roasts by voice
- Screenshot roast (`-ssroast`), photo meme (`-photomeme`), name poster (`-poster @user`)
- Group war mode (`-groupwar`, `-groupwar score`, `-groupwar stop`) with points for messages, photos and voice notes
- DP change watch (`-dpwatch on`), nickname and group photo change alerts (`-groupalert on/off`)
- Mentions use the person's name only
- Group tools: welcome, rules, anti-link, anti-spam, lock, nickname, tag all
- AI chat with memory, image generation, voice replies, translation
- Media: song, video, reels, pictures, stickers and anime GIFs sent as direct attachments
- Fun and games: roast, truth or dare, quiz, tournament, poll, giveaway, couple and shadi cards
- Economy: balance, daily reward, work, shop, pet, fishing and mining
- Urdu, Punjabi and Roman Urdu language detection with matching replies
- Owner-only commands for leaving a group, setting the bot nickname and broadcasts

## Requirements

- Node.js 20 or newer
- A separate Facebook account for the bot. Never use your main account.
- ffmpeg for videos with sound

## Setup

```bash
git clone https://github.com/Devv66/notex-fb-bot.git
cd notex-fb-bot
npm install
```

1. Edit `config.json` and replace `YOUR_FACEBOOK_ID` with your own Facebook ID, and set your name as the owner.
2. Log in to the bot Facebook account in a browser, export its cookies with a cookie editor extension, and save the file as `account.txt` in this folder. Cookie editor JSON format is accepted.
3. Start the bot:

```bash
npm start
```

## Running on Termux (Android phone)

1. Install Termux, then update packages and install Node.js, git and ffmpeg:

```bash
pkg update -y
pkg install nodejs-lts git ffmpeg -y
termux-setup-storage
```

2. Clone this repository and install dependencies:

```bash
git clone https://github.com/Devv66/notex-fb-bot.git
cd notex-fb-bot
npm install
```

3. Edit `config.json`: replace both `YOUR_FACEBOOK_ID` values with your own
   Facebook ID (the owner account) and set your name as `owner`. The bot
   account itself must be a separate Facebook account.
4. Add the bot account to your Messenger group, then log in to that bot
   account in a mobile browser (for example Kiwi Browser), export its cookies
   with a cookie editor extension, and copy the exported file into this folder
   as `account.txt`:

```bash
cp ~/storage/downloads/your-cookie-file.json ~/notex-fb-bot/account.txt
```

5. Start the bot:

```bash
npm start
```

6. In the group, send `-help` to check that the bot is online. Keep Termux
   open while the bot runs; closing Termux stops the bot. Press Ctrl+C in
   Termux to stop it manually.
7. If login fails with an expired session message, log in to the bot account
   again, export fresh cookies, replace `account.txt`, and run `npm start`
   again. Never share `account.txt` with anyone.

## Important notes

- `account.txt` contains login cookies. Never share it, never commit it to GitHub.
- `data.json` is created automatically and stores group settings and economy data.
- The bot works in standard Messenger groups only. End-to-end encrypted chats are not supported.
- Using an unofficial bot can get the bot account restricted. Use a separate account and accept that risk.

## Commands

Send `-help` in a group to see every command, grouped by category. Send `-help fun` to see one category.

## License

MIT
