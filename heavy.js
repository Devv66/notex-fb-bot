// NOTEX BOT heavy media system v3.1.0
// Video song audio asal file attachment mein jata hai link nahi
// Alag video aur audio stream ffmpeg se jod kar ek awaaz wali mp4 banti hai
// Koi eval nahi aur koi shell command nahi ffmpeg sirf fixed arguments se chalta hai
"use strict";
const path = require("path");
const fs = require("fs");
const os = require("os");
const childProcess = require("child_process");

const UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36";
const MB = 1024 * 1024;
const MAX_VIDEO = 25 * MB;
const MAX_AUDIO = 25 * MB;
const MAX_IMAGE = 12 * MB;
const MAX_FILE = 30 * MB;
const INVIDIOUS_HOSTS = ["yt.chocolatemoo53.com"];
const sessions = new Map(); // threadId:userId -> {items, expires, kind}
const threadSessions = new Map(); // threadId -> latest session, reply fallback ke liye
const lastGreeting = new Map();

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
function firstUrl(text) { return (String(text || "").match(/https?:\/\/[^\s]+/) || [])[0] || null; }
function cleanTitle(t) { return String(t || "").replace(/\s+/g, " ").trim().slice(0, 120); }
function fmtDuration(sec) {
  sec = Math.round(Number(sec) || 0);
  if (!sec) return "";
  const m = Math.floor(sec / 60), s = sec % 60;
  return m + " minute " + s + " second";
}
function fmtSize(bytes) {
  bytes = Number(bytes) || 0;
  if (bytes >= MB) return (bytes / MB).toFixed(1) + " MB";
  if (bytes >= 1024) return Math.round(bytes / 1024) + " KB";
  return bytes + " bytes";
}

// User ko http code ya technical error kabhi na dikhao, saaf bold message jaye
function cleanErr(e, fallback) {
  const m = String((e && e.message) || e || "");
  if (/bohat bari|bohat bara|bohat lambi/i.test(m)) return "file bohat bari hai chhoti wali try karo";
  if (/nahi mili|nahi mila|nahi khula/i.test(m) && !/http/i.test(m)) return m.replace(/\s+/g, " ").trim();
  return fallback || "dobara try karo";
}
const CLIENT_UAS = [
  UA,
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  "com.google.android.youtube/19.47.53 (Linux; U; Android 13; Pixel 7) gzip",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
];

// Badi file tukron mein sequential range se utaaro
// Googlevideo seedhi stream ko slow kar deta hai range tukre tez aate hain
async function fetchBuffer(url, maxBytes, opts) {
  opts = opts || {};
  const timeout = opts.timeout || 45000;
  const headers = Object.assign({ "User-Agent": UA }, opts.headers || {});
  const chunkSize = MB;
  let first = null, firstErr = null;
  // Pehla tukra mukhtalif client headers aur range ke saath try karo
  // Googlevideo kabhi ek client ko rok deta hai doosra chal jata hai
  const attempts = [
    Object.assign({}, headers, { Range: "bytes=0-" + (chunkSize - 1) }),
    Object.assign({}, headers, { "User-Agent": CLIENT_UAS[1], Referer: "https://www.youtube.com/", Range: "bytes=0-" + (chunkSize - 1) }),
    Object.assign({}, headers, { "User-Agent": CLIENT_UAS[2], Range: "bytes=0-" + (chunkSize - 1) }),
    Object.assign({}, headers, { "User-Agent": CLIENT_UAS[3] }),
    headers,
  ];
  for (const h of attempts) {
    try {
      const r = await fetch(url, { headers: h, signal: AbortSignal.timeout(timeout), redirect: "follow" });
      if (r.status === 206 || r.ok) { first = r; break; }
      firstErr = new Error("http " + r.status);
      try { await r.arrayBuffer(); } catch {}
      if (![401, 403, 404, 410, 416, 429, 500, 502, 503].includes(r.status)) break;
      await sleep(500);
    } catch (e) { firstErr = e; await sleep(500); }
  }
  if (!first) throw firstErr || new Error("download nahi hua");
  if (first.status === 206) {
    const range = first.headers.get("content-range") || "";
    const total = parseInt((range.match(/\/(\d+)\s*$/) || [])[1], 10);
    const firstBuf = Buffer.from(await first.arrayBuffer());
    if (!total || total <= firstBuf.length) return firstBuf;
    if (total > maxBytes) throw new Error("file bohat bari hai " + fmtSize(total));
    const parts = [firstBuf];
    let done = firstBuf.length;
    // baaki tukre ek saath parallel utaaro taake file jaldi aaye
    const jobs = [];
    while (done < total) {
      const start = done;
      const end = Math.min(total - 1, done + chunkSize * 2 - 1);
      jobs.push({ start, end });
      done = end + 1;
    }
    const chunks = new Array(jobs.length);
    let nextJob = 0;
    async function worker() {
      while (nextJob < jobs.length) {
        const i = nextJob++;
        const job = jobs[i];
        let buf = null, lastErr = null;
        for (let attempt = 0; attempt < 3 && !buf; attempt++) {
          try {
            const r = await fetch(url, { headers: Object.assign({}, headers, { Range: "bytes=" + job.start + "-" + job.end }), signal: AbortSignal.timeout(timeout), redirect: "follow" });
            if (r.status !== 206) throw new Error("http " + r.status);
            buf = Buffer.from(await r.arrayBuffer());
            if (!buf.length) throw new Error("khaali tukra");
          } catch (e) { lastErr = e; buf = null; await sleep(600); }
        }
        if (!buf) throw lastErr || new Error("download ruk gaya");
        chunks[i] = buf;
      }
    }
    await Promise.all(Array.from({ length: Math.min(6, jobs.length) }, () => worker()));
    return Buffer.concat(parts.concat(chunks));
  }
  if (!first.ok) throw new Error("http " + first.status);
  return readCapped(first, maxBytes);
}
async function readCapped(r, maxBytes) {
  const len = parseInt(r.headers.get("content-length") || "0", 10);
  if (len && len > maxBytes) throw new Error("file bohat bari hai " + fmtSize(len));
  if (!r.body || !r.body.getReader) {
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > maxBytes) throw new Error("file bohat bari hai " + fmtSize(buf.length));
    return buf;
  }
  const reader = r.body.getReader();
  const parts = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxBytes) { try { await reader.cancel(); } catch {} throw new Error("file bohat bari hai"); }
    parts.push(Buffer.from(value));
  }
  return Buffer.concat(parts);
}
async function fetchJsonFree(url, opts) {
  const r = await fetch(url, Object.assign({ headers: { "User-Agent": UA }, signal: AbortSignal.timeout(30000) }, opts || {}));
  if (!r.ok) throw new Error("http " + r.status);
  return r.json();
}


// ---------- YouTube seedha rasta (youtubei.js) ----------
// Invidious server kabhi band kabhi rate limit ho jata hai is liye pehla
// rasta seedha YouTube hai aur Invidious backup hai. Package na ho to
// bot phir bhi chalta hai sirf backup rasta use hota hai.
let innertubePromise = null;
async function getInnertube() {
  if (!innertubePromise) {
    innertubePromise = (async () => {
      const mod = require("youtubei.js");
      const Innertube = mod.Innertube || (mod.default && mod.default.Innertube);
      if (!Innertube) throw new Error("youtubei nahi mila");
      return Innertube.create({ lang: "en", location: "US", retrieve_player: false });
    })();
    innertubePromise.catch(() => { innertubePromise = null; });
  }
  return innertubePromise;
}
function ytDurationSeconds(v) {
  const d = v && v.duration;
  if (!d) return 0;
  if (typeof d.seconds === "number") return d.seconds;
  const t = String(d.text || d || "");
  const parts = t.split(":").map((x) => parseInt(x, 10));
  if (parts.some((x) => isNaN(x))) return 0;
  return parts.reduce((a, b) => a * 60 + b, 0);
}
async function youtubeSearchInnertube(query) {
  const yt = await getInnertube();
  const res = await yt.search(query, { type: "video" });
  const rows = [];
  const seen = new Set();
  const walk = (node, depth) => {
    if (!node || depth > 6 || rows.length >= 20) return;
    if (Array.isArray(node)) { for (const x of node) walk(x, depth + 1); return; }
    if (typeof node === "object") {
      const id = node.id || node.video_id;
      const title = node.title && (node.title.text || node.title);
      if (id && /^[A-Za-z0-9_-]{11}$/.test(id) && title && !seen.has(id)) {
        seen.add(id);
        rows.push({ type: "video", videoId: id, title: String(title), lengthSeconds: ytDurationSeconds(node) });
      }
      for (const k of ["videos", "results", "contents", "items"]) if (node[k]) walk(node[k], depth + 1);
    }
  };
  walk(res, 0);
  return rows;
}
function innertubeFormat(f) {
  return {
    url: f.url || null,
    type: f.mime_type || "",
    qualityLabel: f.quality_label || (f.height ? f.height + "p" : ""),
    bitrate: f.bitrate || f.average_bitrate || 0,
    clen: f.content_length ? String(f.content_length) : null,
    itag: f.itag ? String(f.itag) : null,
  };
}
async function youtubeInfoInnertube(videoId) {
  const yt = await getInnertube();
  let lastErr = null;
  for (const client of ["IOS", "ANDROID_VR", "ANDROID", "MWEB"]) {
    try {
      const info = await yt.getBasicInfo(videoId, { client });
      const sd = info.streaming_data || {};
      const adaptive = (sd.adaptive_formats || []).map(innertubeFormat).filter((f) => f.url);
      const muxed = (sd.formats || []).map(innertubeFormat).filter((f) => f.url);
      if (info.basic_info && info.basic_info.title && (adaptive.length || muxed.length)) {
        return {
          title: info.basic_info.title,
          lengthSeconds: info.basic_info.duration || 0,
          formatStreams: muxed,
          adaptiveFormats: adaptive,
          _host: null,
          _videoId: videoId,
        };
      }
      lastErr = new Error("formats nahi mile");
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error("youtube maloomat nahi mili");
}

// ---------- web se tasveer uthana (chrome wala rasta) ----------
async function picSearchUrls(query) {
  const urls = [];
  const add = (u) => { if (u && /^https?:\/\//.test(u) && !urls.includes(u)) urls.push(u); };
  // DuckDuckGo images
  try {
    const page = await (await fetch("https://duckduckgo.com/?q=" + encodeURIComponent(query) + "&iax=images&ia=images",
      { headers: { "User-Agent": CLIENT_UAS[1] }, signal: AbortSignal.timeout(20000) })).text();
    const vqd = (page.match(/vqd=["']?([\d-]+)/) || [])[1];
    if (vqd) {
      const d = await fetchJsonFree("https://duckduckgo.com/i.js?l=us-en&o=json&q=" +
        encodeURIComponent(query) + "&vqd=" + vqd + "&f=,,,&p=1",
        { headers: { "User-Agent": CLIENT_UAS[1], Referer: "https://duckduckgo.com/" } });
      for (const r of (d.results || [])) add(r.image);
    }
  } catch {}
  // Bing images backup
  if (urls.length < 3) {
    try {
      const html = await (await fetch("https://www.bing.com/images/search?q=" + encodeURIComponent(query) + "&form=HDRSC2",
        { headers: { "User-Agent": CLIENT_UAS[1] }, signal: AbortSignal.timeout(20000) })).text();
      for (const m of html.matchAll(/murl&quot;:&quot;(https:[^&]+?)&quot;/g)) add(m[1].replace(/&amp;/g, "&"));
      for (const m of html.matchAll(/"murl":"(https:[^"]+?)"/g)) add(m[1]);
    } catch {}
  }
  return urls.slice(0, 12);
}
async function fetchPicBuffer(query) {
  const urls = await picSearchUrls(query);
  let lastErr = null;
  for (const u of urls) {
    try {
      const buf = await fetchBuffer(u, MAX_IMAGE, { timeout: 20000, headers: { Referer: "https://duckduckgo.com/" } });
      if (buf && buf.length > 8000) {
        const ext = /\.png(\?|$)/i.test(u) ? ".png" : /\.webp(\?|$)/i.test(u) ? ".webp" : ".jpg";
        return { buf, ext };
      }
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error("tasveer nahi mili");
}

// ---------- TikTok ----------
async function tiktokInfo(url) {
  const d = await fetchJsonFree("https://www.tikwm.com/api/?url=" + encodeURIComponent(url));
  if (!d || d.code !== 0 || !d.data) throw new Error("tiktok maloomat nahi mili");
  const fix = (u) => (u ? (u.startsWith("http") ? u : "https://www.tikwm.com" + u) : null);
  return {
    title: cleanTitle(d.data.title) || "TikTok video",
    author: (d.data.author && (d.data.author.nickname || d.data.author.unique_id)) || "",
    duration: d.data.duration || 0,
    videoUrl: fix(d.data.play || d.data.wmplay),
    musicUrl: fix(d.data.music),
    size: d.data.size || 0,
  };
}

// ---------- YouTube Invidious ----------
function youtubeId(url) {
  const m = String(url || "").match(/(?:youtube\.com\/(?:watch\?[^#]*v=|shorts\/|live\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}
async function invidiousHosts() {
  const hosts = INVIDIOUS_HOSTS.slice();
  try {
    const list = await fetchJsonFree("https://api.invidious.io/instances.json?sort_by=type,users");
    for (const item of list || []) {
      if (item[1] && item[1].api && item[1].type === "https" && !hosts.includes(item[0])) hosts.push(item[0]);
    }
  } catch {}
  return hosts.slice(0, 4);
}
async function youtubeInfo(videoId) {
  try { return await youtubeInfoInnertube(videoId); } catch {}
  let lastErr = null;
  for (let round = 0; round < 2; round++) {
  for (const host of await invidiousHosts()) {
    try {
      const d = await fetchJsonFree("https://" + host + "/api/v1/videos/" + videoId);
      if (d && d.title && ((d.adaptiveFormats || []).length || (d.formatStreams || []).length)) {
        d._host = host; d._videoId = videoId; return d;
      }
      lastErr = new Error("formats nahi mile");
    } catch (e) { lastErr = e; }
  }
  await sleep(1200);
  }
  throw lastErr || new Error("youtube maloomat nahi mili");
}
async function youtubeSearch(query, opts) {
  try {
    const rows = await youtubeSearchInnertube(query);
    if (rows.length) return rows;
  } catch {}
  let lastErr = null;
  for (let round = 0; round < 2; round++) {
  for (const host of await invidiousHosts()) {
    try {
      const d = await fetchJsonFree("https://" + host + "/api/v1/search?q=" + encodeURIComponent(query) + "&type=video" + (opts && opts.duration ? "&duration=" + opts.duration : ""));
      const rows = (Array.isArray(d) ? d : []).filter((x) => x.type === "video" && x.videoId && x.title);
      if (rows.length) return rows;
      lastErr = new Error("search khaali");
    } catch (e) { lastErr = e; }
  }
  await sleep(1200);
  }
  throw lastErr || new Error("search nahi hui");
}
function pickYoutubeAudio(info) {
  const rows = (info.adaptiveFormats || []).filter((f) => String(f.type || "").startsWith("audio/mp4") && f.url);
  rows.sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
  return rows[0] || null;
}
function pickYoutubeVideo(info) {
  const muxed = (info.formatStreams || []).filter((f) => f.url && String(f.type || "").includes("mp4"));
  muxed.sort((a, b) => (parseInt(b.qualityLabel) || 0) - (parseInt(a.qualityLabel) || 0));
  const mux = muxed.find((f) => (parseInt(f.qualityLabel) || 0) <= 480) || muxed[muxed.length - 1];
  if (mux) return { format: mux, muxed: true };
  const rows = (info.adaptiveFormats || []).filter((f) =>
    String(f.type || "").startsWith("video/mp4") && String(f.type || "").includes("avc1") && f.url);
  rows.sort((a, b) => (parseInt(a.qualityLabel) || 0) - (parseInt(b.qualityLabel) || 0));
  const ok = rows.filter((f) => (parseInt(f.qualityLabel) || 0) <= 480 && (!f.clen || parseInt(f.clen) <= MAX_VIDEO));
  return { format: ok[ok.length - 1] || rows[0] || null, muxed: false };
}

function itagOf(f) {
  if (!f) return null;
  if (f.itag) return String(f.itag);
  const m = String(f.url || "").match(/[?&]itag=(\d+)/);
  return m ? m[1] : null;
}
function youtubeVideoCandidates(info, preferMuxed) {
  const muxed = (info.formatStreams || []).filter((f) => f.url && String(f.type || "").includes("mp4"));
  const adaptive = (info.adaptiveFormats || []).filter((f) =>
    String(f.type || "").startsWith("video/mp4") && String(f.type || "").includes("avc1") && f.url);
  const byQuality = (rows) => rows.slice().sort((a, b) =>
    (parseInt(b.qualityLabel) || 0) - (parseInt(a.qualityLabel) || 0));
  const out = [];
  // Reels mein awaaz wali muxed file pehle taake ek hi video mein sab aaye
  if (preferMuxed) {
    for (const f of byQuality(muxed)) {
      const q = parseInt(f.qualityLabel) || 0;
      if (q <= 480 && (!f.clen || parseInt(f.clen) <= MAX_VIDEO)) out.push({ format: f, muxed: true });
    }
  }
  // Pehle darmiyani quality jo size mein aa jaye phir chhoti phir muxed
  for (const f of byQuality(adaptive)) {
    const q = parseInt(f.qualityLabel) || 0;
    if (q <= 480 && (!f.clen || parseInt(f.clen) <= MAX_VIDEO)) out.push({ format: f, muxed: false });
  }
  for (const f of byQuality(muxed)) {
    const q = parseInt(f.qualityLabel) || 0;
    if (q <= 480 && (!f.clen || parseInt(f.clen) <= MAX_VIDEO) && !out.some((x) => x.format === f)) out.push({ format: f, muxed: true });
  }
  for (const f of byQuality(adaptive)) {
    if (!out.some((x) => x.format === f) && (!f.clen || parseInt(f.clen) <= MAX_VIDEO)) out.push({ format: f, muxed: false });
  }
  return out;
}
function youtubeAudioCandidates(info) {
  const rows = (info.adaptiveFormats || []).filter((f) => String(f.type || "").startsWith("audio/mp4") && f.url);
  rows.sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
  return rows.filter((f) => !f.clen || parseInt(f.clen) <= MAX_AUDIO);
}
// Asal fix: googlevideo link usi server ke IP par bandha hota hai jis ne
// maloomat di thi, phone se seedha kholo to rok lag jati hai. Is liye pehle
// usi instance ke proxy raste se file uthao, phir seedha link try karo.
async function fetchYoutubeFormat(info, format, maxBytes) {
  const urls = [];
  const itag = itagOf(format);
  const hosts = [];
  if (info._host) hosts.push(info._host);
  for (const h of INVIDIOUS_HOSTS) if (!hosts.includes(h)) hosts.push(h);
  if (itag && info._videoId) {
    for (const host of hosts) {
      urls.push("https://" + host + "/latest_version?id=" + info._videoId + "&itag=" + itag + "&local=true");
    }
  }
  if (format.url) urls.push(format.url);
  let lastErr = null;
  for (const u of urls) {
    try {
      const buf = await fetchBuffer(u, maxBytes, { timeout: 25000 });
      if (buf && buf.length > 1024) return buf;
      lastErr = new Error("khaali file");
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error("file nahi mili");
}

// ---------- ffmpeg se mute video aur alag audio jodna ----------
let ffmpegAvailableCache = null;
function ffmpegBin() {
  return process.env.FFMPEG_PATH || "ffmpeg";
}
function ffmpegAvailable() {
  if (ffmpegAvailableCache !== null) return ffmpegAvailableCache;
  try {
    const r = childProcess.spawnSync(ffmpegBin(), ["-version"], {
      encoding: "utf8",
      timeout: 5000,
      windowsHide: true,
    });
    ffmpegAvailableCache = !r.error && r.status === 0;
  } catch {
    ffmpegAvailableCache = false;
  }
  return ffmpegAvailableCache;
}
function runFfmpeg(args, timeoutMs) {
  return new Promise((resolve, reject) => {
    const child = childProcess.spawn(ffmpegBin(), args, {
      stdio: ["ignore", "ignore", "pipe"],
      windowsHide: true,
    });
    let stderr = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { child.kill("SIGKILL"); } catch {}
      reject(new Error("ffmpeg waqt par khatam nahi hua"));
    }, timeoutMs || 180000);
    if (child.stderr) {
      child.stderr.on("data", (chunk) => {
        if (stderr.length < 8000) stderr += chunk.toString();
      });
    }
    child.on("error", (e) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(e);
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error("ffmpeg video audio nahi jod saka " + stderr.slice(-500)));
    });
  });
}
async function mergeVideoAudio(videoBuffer, audioBuffer, maxBytes) {
  if (!Buffer.isBuffer(videoBuffer) || videoBuffer.length < 1024) throw new Error("video file khaali hai");
  if (!Buffer.isBuffer(audioBuffer) || audioBuffer.length < 1024) throw new Error("audio file khaali hai");
  if (!ffmpegAvailable()) throw new Error("ffmpeg nahi mila");
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "notex-merge-"));
  const videoPath = path.join(dir, "video.mp4");
  const audioPath = path.join(dir, "audio.m4a");
  const outputPath = path.join(dir, "output.mp4");
  try {
    await fs.promises.writeFile(videoPath, videoBuffer);
    await fs.promises.writeFile(audioPath, audioBuffer);
    await runFfmpeg([
      "-hide_banner", "-loglevel", "error", "-y",
      "-i", videoPath,
      "-i", audioPath,
      "-map", "0:v:0",
      "-map", "1:a:0",
      "-c:v", "copy",
      "-c:a", "aac",
      "-b:a", "160k",
      "-shortest",
      "-movflags", "+faststart",
      outputPath,
    ], 180000);
    const stat = await fs.promises.stat(outputPath);
    const limit = maxBytes || MAX_VIDEO;
    if (!stat.size || stat.size < 1024) throw new Error("merged video khaali hai");
    if (stat.size > limit) throw new Error("file bohat bari hai " + fmtSize(stat.size));
    return await fs.promises.readFile(outputPath);
  } finally {
    try { await fs.promises.rm(dir, { recursive: true, force: true }); } catch {}
  }
}

// ---------- generic public page se video uthana ----------
function extractMediaUrls(html, baseUrl) {
  const out = [];
  const add = (u) => {
    if (!u) return;
    try {
      const abs = new URL(String(u).replace(/&amp;/g, "&").replace(/\\\//g, "/").replace(/\\u0026/g, "&"), baseUrl).href;
      if (/^https?:\/\//.test(abs) && !out.includes(abs)) out.push(abs);
    } catch {}
  };
  const patterns = [
    /<meta[^>]+property=["']og:video(?::secure_url|:url)?["'][^>]+content=["']([^"']+)["']/gi,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:video(?::secure_url|:url)?["']/gi,
    /<meta[^>]+name=["']twitter:player:stream["'][^>]+content=["']([^"']+)["']/gi,
    /<(?:video|source)[^>]+src=["']([^"']+)["']/gi,
    /["'](https?:\/\/[^"'\s]+\.(?:mp4|webm|m3u8)(?:\?[^"'\s]*)?)["']/gi,
    /"contentUrl"\s*:\s*"(https?:[^"]+)"/gi,
    /<meta[^>]+property=["']og:image(?::secure_url|:url)?["'][^>]+content=["']([^"']+)["']/gi,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::secure_url|:url)?["']/gi,
    /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/gi,
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(html)) !== null) add(m[1]);
  }
  // video pehle phir m3u8 phir tasveer aakhir mein
  const rank = (u) => /\.(jpg|jpeg|png|gif|webp)(\?|$)/i.test(u) ? 2 : /\.m3u8/i.test(u) ? 1 : 0;
  return out.sort((a, b) => rank(a) - rank(b));
}
async function downloadHls(url, maxBytes) {
  const text = await (await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(30000) })).text();
  if (!text.includes("#EXTM3U")) throw new Error("hls playlist nahi hai");
  if (text.includes("#EXT-X-STREAM-INF")) {
    const lines = text.split(/\r?\n/);
    const variants = [];
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].startsWith("#EXT-X-STREAM-INF")) {
        const bw = parseInt((lines[i].match(/BANDWIDTH=(\d+)/) || [])[1] || "0", 10);
        const uri = (lines.slice(i + 1).find((l) => l.trim() && !l.startsWith("#")) || "").trim();
        if (uri) variants.push({ bw, uri: new URL(uri, url).href });
      }
    }
    variants.sort((a, b) => a.bw - b.bw);
    const pickV = variants.filter((v) => v.bw <= 1500000).pop() || variants[0];
    if (!pickV) throw new Error("hls variant nahi mila");
    return downloadHls(pickV.uri, maxBytes);
  }
  const segments = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"))
    .map((l) => new URL(l, url).href);
  if (!segments.length) throw new Error("hls hisse nahi mile");
  if (segments.length > 400) throw new Error("video bohat lambi hai");
  const parts = [];
  let total = 0;
  for (const seg of segments) {
    const buf = await fetchBuffer(seg, maxBytes - total);
    total += buf.length;
    if (total > maxBytes) throw new Error("file bohat bari hai");
    parts.push(buf);
  }
  return Buffer.concat(parts);
}

// ---------- greeting auto reply ----------
const greetingRules = [
  { key: "assalam", re: /^(assalamualaikum|assalamu alaikum|asalamualaikum|aoa|salam|assalam|salaam)\b/i, lines: [
    "Walaikum assalam bhai kya haal hai",
    "Walaikum assalam bhai Allah khush rakhe batao kya scene hai",
    "Walaikum assalam bhai main hazir hoon hukm karo",
    "Walaikum assalam bhai group mein ronak lag gayi hai",
  ] },
  { key: "goodmorning", re: /\b(good morning|subah bakhair|subha bakhair)\b/i, lines: [
    "Good morning bhai din acha guzre",
    "Subah bakhair bhai chai pi li hai ya abhi neend mein ho",
    "Good morning bhai aaj ka din tumhara hai",
  ] },
  { key: "goodnight", re: /\b(good night|shab bakhair|shab bakher)\b/i, lines: [
    "Good night bhai araam se so jao kal phir baat hogi",
    "Shab bakhair bhai Allah hafiz khayal rakhna",
    "Good night bhai main group ki rakhwali kar raha hoon",
  ] },
  { key: "morning", re: /^morning\b/i, lines: [
    "Morning bhai uth gaye ho shabash",
    "Morning bhai subah subah group mein aa gaye ronak lag gayi",
    "Morning bhai batao aaj kya plan hai",
  ] },
  { key: "night", re: /^night\b/i, lines: [
    "Night bhai so jao subah jaldi uthna hai",
    "Night bhai Allah hafiz kal milte hain",
    "Night bhai main jaag raha hoon tum so jao",
  ] },
  { key: "bye", re: /^(bye|allah hafiz|khuda hafiz|chalta hoon|chalti hoon|ja raha hoon|ja rahi hoon)\b/i, lines: [
    "Allah hafiz bhai phir aana group suna ho jayega",
    "Bye bhai khayal rakhna jaldi wapas aana",
    "Allah hafiz bhai tumhari kami mehsoos hogi",
  ] },
  { key: "hello", re: /^(hi+|hello+|hey+|helo|hii+|hy)\b/i, lines: [
    "Hi bhai kya haal hai batao",
    "Hello bhai main hazir hoon kya hukm hai",
    "Hi bhai group mein khush aamdeed kya scene hai",
    "Hello bhai bolo kya karna hai aaj",
    "Hi bhai tum aa gaye ronak lag gayi",
  ] },
  { key: "owner", re: /\b(owner|notex bhai|salman bhai)\b/i, lines: [
    "Owner NOTEX bhai hain un ka hukm chalega yahan",
    "NOTEX bhai ka group hai izzat se raho sab",
    "Owner ki baat ho rahi hai to suno sab dhyaan se",
  ] },
  { key: "bot", re: /^(bot|notex)\b/i, lines: [
    "Ji bhai main NOTEX BOT hazir hoon bolo kya hukm hai",
    "Bhai main sun raha hoon dil ki baat kaho",
    "Hazir bhai hukm karo aaj group mein ronak lagate hain",
    "Ji bhai bolo main tumhare saath hoon",
    "Bhai bot hazir hai chai piyo aur baat karo",
    "Ji bhai main jaag raha hoon group ki rakhwali kar raha hoon",
    "Bhai bolo kya chahiye gaana video ya game",
    "Hazir bhai tum bolo main sun raha hoon",
  ] },
  { key: "khana", re: /\b(khana kha|khana khaya|khana kha liya|bhook lagi)\b/i, lines: [
    "Bhai khana kha liya hai to ab chai ho jaye",
    "Khana kha kar araam karo bhai sehat pehle hai",
    "Bhai bhook lagi hai to pehle khana phir baatein",
  ] },
  { key: "chai", re: /\b(chai pi|chai piyo|chai ho jaye|chai chahiye)\b/i, lines: [
    "Chai hazir hai bhai garma garam piyo",
    "Bhai chai ka mood hai to group mein ronak pakki hai",
    "Chai piyo bhai thakan utar jayegi",
  ] },
  { key: "sogaya", re: /\b(so gaya|so gayi|so raha|so rahi|neend aa rahi)\b/i, lines: [
    "So jao bhai araam karo main group dekh raha hoon",
    "Neend aa rahi hai to so jao bhai subah baat hogi",
    "Araam karo bhai kal fresh uthna hai",
  ] },
  { key: "jaaggaya", re: /\b(jaag gaya|jaag gayi|uth gaya|uth gayi|jaag raha)\b/i, lines: [
    "Jaag gaye bhai shabash ab group mein ronak lagao",
    "Uth gaye ho bhai batao neend kaisi rahi",
    "Jaag gaye bhai chai piyo phir baatein karte hain",
  ] },
];
function greetingReply(body, threadId) {
  const text = String(body || "").trim();
  if (!text || text.split(/\s+/).length > 8) return null;
  for (const rule of greetingRules) {
    if (!rule.re.test(text)) continue;
    const mapKey = String(threadId || "") + ":" + rule.key;
    let idx = Math.floor(Math.random() * rule.lines.length);
    if (rule.lines.length > 1 && lastGreeting.get(mapKey) === idx) idx = (idx + 1) % rule.lines.length;
    lastGreeting.set(mapKey, idx);
    return rule.lines[idx];
  }
  return null;
}

// ---------- reply selection session ----------
function setSession(ctx, kind, items) {
  const session = { kind, items, expires: Date.now() + 30 * 60 * 1000,
    threadId: String(ctx.threadId), senderId: String(ctx.senderId) };
  sessions.set(String(ctx.threadId) + ":" + String(ctx.senderId), session);
  threadSessions.set(String(ctx.threadId), session);
}
function getSession(threadId, senderId) {
  const key = String(threadId) + ":" + String(senderId);
  let s = sessions.get(key);
  // Reply kisi aur member ne kiya ho ya sender id ka format alag aaya ho
  // to isi thread ki sab se nayi list use karo, loop mein dobara number mat maango
  if (!s) s = threadSessions.get(String(threadId));
  if (!s) return null;
  if (Date.now() > s.expires) {
    sessions.delete(key);
    if (threadSessions.get(String(threadId)) === s) threadSessions.delete(String(threadId));
    return null;
  }
  return s;
}
function clearSession(session) {
  if (!session) return;
  sessions.delete(String(session.threadId) + ":" + String(session.senderId));
  if (threadSessions.get(String(session.threadId)) === session) {
    threadSessions.delete(String(session.threadId));
  }
}
function parseSelectionNumber(text) {
  let t = String(text || "").normalize("NFKC").trim();
  t = t.replace(/[\u06F0-\u06F9]/g, (c) => String(c.charCodeAt(0) - 0x06F0));
  t = t.replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660));
  t = t.replace(/[\uFE0F\u20E3]/g, "").trim().toLowerCase();
  const m = t.match(/^(?:number\s*|no\s*)?([1-9])(?:\s*[.)\]]|\s+wala|\s+wali)?$/);
  return m ? parseInt(m[1], 10) : null;
}
// Bot restart ho gaya ho aur session kho gaya ho to quoted list se
// title utha kar wohi item dobara dhoond lo, number dobara mat maango
function sessionFromQuotedList(ctx) {
  const reply = ctx.event && ctx.event.messageReply;
  const quoted = reply && (reply.body || reply.message || "");
  if (!quoted) return null;
  const lines = String(quoted).normalize("NFKC").split(/\n+/).map((x) => x.trim()).filter(Boolean);
  const items = [];
  for (const line of lines) {
    const m = line.match(/^([1-9])\s+(.+)$/);
    if (!m) continue;
    const title = m[2].replace(/\s+\d+ minute \d+ second$/i, "").trim();
    items[parseInt(m[1], 10) - 1] = { type: "quoted-title", title };
  }
  const clean = items.filter(Boolean);
  if (!clean.length) return null;
  const head = lines[0] || "";
  const kind = /gaane|audio|preview/i.test(head) ? "song" : "video";
  return { kind, items, threadId: String(ctx.threadId), senderId: String(ctx.senderId),
    expires: Date.now() + 60000 };
}

// ---------- PDF banana pure JavaScript ----------
function pdfEscape(s) { return String(s).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)"); }
function buildPdf(objects) {
  // objects: array of Buffer strings, pehla object number 1 se shuru
  const parts = [Buffer.from("%PDF-1.4\n")];
  const offsets = [];
  let pos = parts[0].length;
  objects.forEach((obj, i) => {
    offsets.push(pos);
    const head = Buffer.from((i + 1) + " 0 obj\n");
    const tail = Buffer.from("\nendobj\n");
    parts.push(head, Buffer.isBuffer(obj) ? obj : Buffer.from(obj), tail);
    pos += head.length + (Buffer.isBuffer(obj) ? obj.length : Buffer.byteLength(obj)) + tail.length;
  });
  const xrefPos = pos;
  let xref = "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  for (const off of offsets) xref += String(off).padStart(10, "0") + " 00000 n \n";
  xref += "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xrefPos + "\n%%EOF";
  parts.push(Buffer.from(xref));
  return Buffer.concat(parts);
}
function makeTextPdf(text) {
  const rawLines = String(text || "NOTEX BOT").replace(/[^\x20-\x7E\n]/g, " ").split("\n");
  const lines = [];
  for (const raw of rawLines) {
    let line = raw.trim();
    if (!line) { lines.push(""); continue; }
    while (line.length > 88) { lines.push(line.slice(0, 88)); line = line.slice(88); }
    lines.push(line);
  }
  const pages = [];
  for (let i = 0; i < lines.length; i += 42) pages.push(lines.slice(i, i + 42));
  if (!pages.length) pages.push(["NOTEX BOT"]);
  const objects = [];
  const pageIds = pages.map((_, i) => 3 + i * 2);
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  objects.push("<< /Type /Pages /Kids [" + pageIds.map((id) => id + " 0 R").join(" ") + "] /Count " + pages.length + " >>");
  pages.forEach((pageLines, i) => {
    const contentId = 4 + i * 2;
    objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents " + contentId + " 0 R /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> >>");
    const stream = "BT /F1 13 Tf 48 790 Td 17 TL " +
      pageLines.map((l) => "(" + pdfEscape(l) + ") Tj T*").join(" ") + " ET";
    objects.push("<< /Length " + Buffer.byteLength(stream) + " >>\nstream\n" + stream + "\nendstream");
  });
  return buildPdf(objects);
}
function makeImagePdf(jpegBuffer, width, height) {
  const scale = Math.min(523 / width, 770 / height, 1);
  const w = Math.round(width * scale), h = Math.round(height * scale);
  const x = Math.round((595 - w) / 2), y = Math.round((842 - h) / 2);
  const stream = "q " + w + " 0 0 " + h + " " + x + " " + y + " cm /Im1 Do Q";
  const imageObj = Buffer.concat([
    Buffer.from("<< /Type /XObject /Subtype /Image /Width " + width + " /Height " + height +
      " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + jpegBuffer.length + " >>\nstream\n"),
    jpegBuffer,
    Buffer.from("\nendstream"),
  ]);
  return buildPdf([
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /XObject << /Im1 5 0 R >> >> >>",
    "<< /Length " + Buffer.byteLength(stream) + " >>\nstream\n" + stream + "\nendstream",
    imageObj,
  ]);
}

// ---------- ZIP maloomat ----------
function parseZipInfo(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 22) throw new Error("zip file nahi hai");
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65536); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("zip file nahi hai");
  const count = buf.readUInt16LE(eocd + 10);
  let offset = buf.readUInt32LE(eocd + 16);
  const files = [];
  for (let n = 0; n < count && offset + 46 <= buf.length; n++) {
    if (buf.readUInt32LE(offset) !== 0x02014b50) break;
    const compSize = buf.readUInt32LE(offset + 20);
    const size = buf.readUInt32LE(offset + 24);
    const nameLen = buf.readUInt16LE(offset + 28);
    const extraLen = buf.readUInt16LE(offset + 30);
    const commentLen = buf.readUInt16LE(offset + 32);
    const name = buf.slice(offset + 46, offset + 46 + nameLen).toString("utf8");
    files.push({ name, size, compSize });
    offset += 46 + nameLen + extraLen + commentLen;
  }
  if (!files.length) throw new Error("zip khaali hai");
  return files;
}

// ---------- background hatana kinaron se flood fill ----------
function removeBackgroundPixels(img, tolerance) {
  const tol = tolerance || 42;
  const w = img.bitmap.width, h = img.bitmap.height, data = img.bitmap.data;
  const visited = new Uint8Array(w * h);
  const queue = [];
  const corners = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]];
  const seeds = corners.map(([x, y]) => {
    const idx = (y * w + x) * 4;
    return [data[idx], data[idx + 1], data[idx + 2]];
  });
  const similar = (idx) => seeds.some(([r, g, b]) =>
    Math.abs(data[idx] - r) <= tol && Math.abs(data[idx + 1] - g) <= tol && Math.abs(data[idx + 2] - b) <= tol);
  for (const [x, y] of corners) { const p = y * w + x; if (!visited[p]) { visited[p] = 1; queue.push(p); } }
  let removed = 0;
  while (queue.length) {
    const p = queue.pop();
    const x = p % w, y = Math.floor(p / w);
    const idx = p * 4;
    if (!similar(idx)) continue;
    data[idx + 3] = 0;
    removed++;
    const neighbors = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
    for (const [nx, ny] of neighbors) {
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const np = ny * w + nx;
      if (!visited[np]) { visited[np] = 1; queue.push(np); }
    }
  }
  return removed;
}

function registerHeavy(deps) {
  const { cmd, prefix, replyImageUrl, loadCardLib, sendBufferAttachment } = deps;

  async function sendFile(ctx, buffer, ext, body) {
    return sendBufferAttachment(ctx, buffer, ext, body);
  }
  function replyAttachmentUrl(ctx) {
    const atts = (ctx.event && ctx.event.messageReply && ctx.event.messageReply.attachments) ||
      (ctx.event && ctx.event.attachments) || [];
    const a = atts[0] || {};
    return a.url || a.largePreviewUrl || a.previewUrl || firstUrl(ctx.argText);
  }

  // ----- asal file bhejne walay kaam -----
  async function sendTiktok(ctx, url, audioOnly) {
    const info = await tiktokInfo(url);
    if (audioOnly) {
      if (!info.musicUrl) throw new Error("is video ki awaaz nahi mili");
      const buf = await fetchBuffer(info.musicUrl, MAX_AUDIO);
      await sendFile(ctx, buf, ".mp3", "Pura audio hazir hai bhai\n" + info.title);
      return;
    }
    if (!info.videoUrl) throw new Error("video file nahi mili");
    if (info.size && info.size > MAX_VIDEO) throw new Error("video bohat bari hai " + fmtSize(info.size));
    const buf = await fetchBuffer(info.videoUrl, MAX_VIDEO);
    await sendFile(ctx, buf, ".mp4",
      "Video hazir hai bhai\n" + info.title + (info.author ? "\nBanane wala " + info.author : "") +
      (info.duration ? "\nWaqt " + fmtDuration(info.duration) : ""));
  }
  async function sendYoutube(ctx, videoId, mode) {
    const info = await youtubeInfo(videoId);
    const title = cleanTitle(info.title);
    let audioBuffer = null;
    let audioError = null;
    async function getAudioBuffer() {
      if (audioBuffer) return audioBuffer;
      const audios = youtubeAudioCandidates(info);
      let lastErr = null;
      for (const aud of audios) {
        try {
          audioBuffer = await fetchYoutubeFormat(info, aud, MAX_AUDIO);
          return audioBuffer;
        } catch (e) { lastErr = e; }
      }
      audioError = lastErr;
      return null;
    }
    async function tryAudio(note) {
      const buf = await getAudioBuffer();
      if (!buf) {
        if (audioError) throw audioError;
        return false;
      }
      await sendFile(ctx, buf, ".m4a", (note || "Pura audio hazir hai bhai") + "\n" + title +
        (info.lengthSeconds ? "\nWaqt " + fmtDuration(info.lengthSeconds) : ""));
      return true;
    }
    if (mode === "audio") {
      if (await tryAudio()) return;
      throw new Error("audio file nahi mili");
    }
    // Video: bari se chhoti quality tak khud try karo
    // Adaptive video akeli mute hoti hai is liye audio ke saath merge lazmi hai
    // ffmpeg na ho to awaaz wali muxed file pehle rakho taake mute video na jaye
    const candidates = youtubeVideoCandidates(info, mode === "reel");
    if (!ffmpegAvailable()) {
      candidates.sort((a, b) => Number(b.muxed) - Number(a.muxed));
    }
    let lastErr = null;
    for (const picked of candidates.slice(0, 4)) {
      try {
        let buf = await fetchYoutubeFormat(info, picked.format, MAX_VIDEO);
        if (!picked.muxed) {
          const audio = await getAudioBuffer();
          if (!audio) throw audioError || new Error("video ki awaaz nahi mili");
          buf = await mergeVideoAudio(buf, audio, MAX_VIDEO);
        }
        await sendFile(ctx, buf, ".mp4", (mode === "reel" ? "Reel hazir hai bhai" : "Video hazir hai bhai") + "\n" + title +
          "\nQuality " + (picked.format.qualityLabel || "normal") +
          (info.lengthSeconds ? "\nWaqt " + fmtDuration(info.lengthSeconds) : ""));
        return;
      } catch (e) { lastErr = e; }
    }
    // Video har quality par ruk jaye to kam az kam pura audio bhej do
    try {
      if (await tryAudio("Bhai video nahi aa saki is liye pura audio bhej raha hoon")) return;
    } catch {}
    throw lastErr || new Error("video file nahi mili");
  }
  async function sendGeneric(ctx, url) {
    if (/\.(mp4|webm|mov)(\?|$)/i.test(url)) {
      const buf = await fetchBuffer(url, MAX_VIDEO);
      return sendFile(ctx, buf, path.extname(new URL(url).pathname) || ".mp4", "Video hazir hai bhai");
    }
    if (/\.(mp3|m4a|ogg|wav)(\?|$)/i.test(url)) {
      const buf = await fetchBuffer(url, MAX_AUDIO);
      return sendFile(ctx, buf, path.extname(new URL(url).pathname) || ".mp3", "Audio hazir hai bhai");
    }
    if (/\.m3u8(\?|$)/i.test(url)) {
      const buf = await downloadHls(url, MAX_VIDEO);
      return sendFile(ctx, buf, ".ts", "Video hazir hai bhai");
    }
    if (/\.(jpg|jpeg|png|gif|webp)(\?|$)/i.test(url)) {
      const buf = await fetchBuffer(url, MAX_IMAGE);
      return sendFile(ctx, buf, path.extname(new URL(url).pathname) || ".jpg", "Tasveer hazir hai bhai");
    }
    // public page khol kar andar ki asal video ya tasveer dhoondo
    // chrome wala rasta pehle mobile phir desktop pehchan se try karo
    let html = "", finalUrl = url, lastErr = null;
    for (const ua of [UA, CLIENT_UAS[1]]) {
      try {
        const r = await fetch(url, { headers: { "User-Agent": ua, "Accept-Language": "en-US,en;q=0.9" }, signal: AbortSignal.timeout(30000), redirect: "follow" });
        const type = r.headers.get("content-type") || "";
        if (r.ok && /video|audio|image/.test(type)) {
          const buf = await readCapped(r, MAX_VIDEO);
          const ext = type.includes("audio") ? ".mp3" : type.includes("image") ? ".jpg" : ".mp4";
          return sendFile(ctx, buf, ext, "File hazir hai bhai");
        }
        if (!r.ok) { lastErr = new Error("page nahi khula"); continue; }
        html = (await r.text()).slice(0, 1200000);
        finalUrl = r.url || url;
        if (html) break;
      } catch (e) { lastErr = e; }
    }
    if (!html) throw lastErr || new Error("page nahi khula");
    const media = extractMediaUrls(html, finalUrl);
    if (!media.length) {
      // video na mile to page ki tasveer hi bhej do khaali haath nahi
      const shot = await fetchBuffer("https://image.thum.io/get/width/900/" + finalUrl, MAX_IMAGE, { timeout: 45000 });
      if (shot && shot.length > 3000) return sendFile(ctx, shot, ".png", "Bhai is page mein video nahi mili page ki tasveer bhej raha hoon");
      throw new Error("is page mein seedhi video file nahi mili");
    }
    // ek ek karke saari koshish karo jo pehle chal jaye wohi bhej do
    for (const target of media.slice(0, 6)) {
      try {
        if (/\.m3u8/i.test(target)) {
          const buf = await downloadHls(target, MAX_VIDEO);
          return await sendFile(ctx, buf, ".mp4", "Video hazir hai bhai");
        }
        const isPic = /\.(jpg|jpeg|png|gif|webp)(\?|$)/i.test(target);
        const buf = await fetchBuffer(target, isPic ? MAX_IMAGE : MAX_VIDEO,
          { headers: { Referer: finalUrl } });
        if (!buf || buf.length < 2000) continue;
        const ext = isPic ? (path.extname(new URL(target).pathname) || ".jpg")
          : /\.webm(\?|$)/i.test(target) ? ".webm" : ".mp4";
        return await sendFile(ctx, buf, ext, isPic ? "Tasveer hazir hai bhai" : "Video hazir hai bhai");
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error("file nahi mili");
  }
  async function downloadAny(ctx, url, audioOnly) {
    const yt = youtubeId(url);
    if (yt) return sendYoutube(ctx, yt, audioOnly ? "audio" : "video");
    if (/tiktok\.com|vt\.tiktok|vm\.tiktok/i.test(url)) return sendTiktok(ctx, url, audioOnly);
    return sendGeneric(ctx, url);
  }

  // ----- search list aur number selection -----
  async function songSearch(ctx, query) {
    // Pehle YouTube search pura audio ke liye
    try {
      const rows = (await youtubeSearch(query + " song"))
        .filter((x) => !x.lengthSeconds || (x.lengthSeconds >= 45 && x.lengthSeconds <= 900))
        .slice(0, 5);
      if (rows.length) {
        setSession(ctx, "song", rows.map((x) => ({ type: "youtube-audio", videoId: x.videoId, title: cleanTitle(x.title) })));
        const lines = ["Gaane mil gaye bhai number likho ya list par reply karke number likho pura audio bhej dunga"];
        rows.forEach((x, i) => lines.push((i + 1) + " " + cleanTitle(x.title) +
          (x.lengthSeconds ? " " + fmtDuration(x.lengthSeconds) : "")));
        return ctx.send(lines.join("\n"));
      }
    } catch {}
    // YouTube na chale to iTunes preview sach bata kar
    const d = await fetchJsonFree("https://itunes.apple.com/search?term=" + encodeURIComponent(query) + "&media=music&limit=5");
    const rows = (d.results || []).filter((x) => x.previewUrl);
    if (!rows.length) return ctx.send("Bhai gaana nahi mila naam check karo");
    setSession(ctx, "song", rows.map((x) => ({ type: "preview", url: x.previewUrl, title: x.trackName + " " + x.artistName })));
    const lines = ["Bhai pura audio nahi mila ye sirf 30 second preview hai number likho preview bhej dunga"];
    rows.forEach((x, i) => lines.push((i + 1) + " " + x.trackName + " " + x.artistName));
    return ctx.send(lines.join("\n"));
  }
  async function videoSearch(ctx, query) {
    const rows = (await youtubeSearch(query)).slice(0, 5);
    if (!rows.length) return ctx.send("Bhai video nahi mili naam check karo");
    setSession(ctx, "video", rows.map((x) => ({ type: "youtube-video", videoId: x.videoId, title: cleanTitle(x.title) })));
    const lines = ["Videos mil gayi bhai number likho ya list par reply karke number likho video file bhej dunga"];
    rows.forEach((x, i) => lines.push((i + 1) + " " + cleanTitle(x.title) +
      (x.lengthSeconds ? " " + fmtDuration(x.lengthSeconds) : "")));
    return ctx.send(lines.join("\n"));
  }

  // ----- reels: aage jo likho waisi chhoti vertical video direct file -----
  async function dailymotionSearch(query) {
    const d = await fetchJsonFree("https://api.dailymotion.com/videos?search=" +
      encodeURIComponent(query) + "&fields=id,title,duration&limit=10&sort=relevance");
    return (d.list || []).filter((x) => x.id && x.title && x.duration && x.duration <= 240);
  }
  async function sendDailymotion(ctx, id, title) {
    const meta = await fetchJsonFree("https://www.dailymotion.com/player/metadata/video/" + id);
    const auto = meta && meta.qualities && meta.qualities.auto && meta.qualities.auto[0];
    if (!auto || !auto.url) throw new Error("reel file nahi mili");
    const buf = await downloadHls(auto.url, MAX_VIDEO);
    await sendFile(ctx, buf, ".mp4", "Reel hazir hai bhai\n" + cleanTitle(title || meta.title));
  }
  async function reelsSearch(ctx, query) {
    let rows = [];
    for (const q of [query + " shorts", query + " reel", query + " dance", query + " song", query + " interview", query]) {
      try {
        rows = (await youtubeSearch(q, { duration: "short" }))
          .filter((x) => !x.lengthSeconds || x.lengthSeconds <= 240);
        if (rows.length) break;
      } catch {}
    }
    if (rows.length) {
      // Reel jaisi sab se chhoti pehle, baaki relevance waisi hi
      rows = rows.map((x, i) => ({ x, i }))
        .sort((a, b) => ((a.x.lengthSeconds > 90) - (b.x.lengthSeconds > 90)) || (a.i - b.i))
        .map((r) => r.x).slice(0, 5);
      setSession(ctx, "reels", rows.map((x) => ({ type: "youtube-video", videoId: x.videoId, title: cleanTitle(x.title) })));
      const lines = ["Reels mil gayi bhai number likho ya list par reply karke number likho reel video file bhej dunga"];
      rows.forEach((x, i) => lines.push((i + 1) + " " + cleanTitle(x.title) + " " + fmtDuration(x.lengthSeconds)));
      return ctx.send(lines.join("\n"));
    }
    // YouTube na chale to Dailymotion ki chhoti videos
    const dm = (await dailymotionSearch(query)).slice(0, 5);
    if (!dm.length) return ctx.send("Bhai is naam ki reels nahi mili doosra naam likho");
    setSession(ctx, "reels", dm.map((x) => ({ type: "dailymotion", id: x.id, title: cleanTitle(x.title) })));
    const lines = ["Reels mil gayi bhai number likho ya list par reply karke number likho reel video file bhej dunga"];
    dm.forEach((x, i) => lines.push((i + 1) + " " + cleanTitle(x.title) + " " + fmtDuration(x.duration)));
    return ctx.send(lines.join("\n"));
  }
  async function handleSelection(ctx, numberText) {
    const n = parseSelectionNumber(numberText);
    if (!n) return false;
    const session = getSession(ctx.threadId, ctx.senderId) || sessionFromQuotedList(ctx);
    if (!session) return false;
    const item = session.items[n - 1];
    if (!item) {
      const total = session.items.filter(Boolean).length;
      await ctx.send("Bhai is list mein sirf " + total + " hain is liye " + n + " wala nahi hai");
      return true;
    }
    // Pehle session saaf karo taake wohi number dobara loop na banaye
    clearSession(session);
    try {
      if (item.type === "quoted-title") {
        const rows = await youtubeSearch(item.title);
        if (!rows.length) throw new Error("wohi wala dobara nahi mila command dobara chalao");
        if (session.kind === "song") {
          await ctx.send("Pura audio aa raha hai bhai ruk jao\n" + item.title);
          await sendYoutube(ctx, rows[0].videoId, "audio");
        } else {
          await ctx.send("Video aa rahi hai bhai ruk jao\n" + item.title);
          await sendYoutube(ctx, rows[0].videoId, session.kind === "reels" ? "reel" : "video");
        }
      } else if (item.type === "youtube-audio") {
        await ctx.send("Pura audio aa raha hai bhai ruk jao\n" + item.title);
        await sendYoutube(ctx, item.videoId, "audio");
      } else if (item.type === "youtube-video") {
        await ctx.send((session.kind === "reels" ? "Reel aa rahi hai bhai ruk jao" : "Video aa rahi hai bhai ruk jao") + "\n" + item.title);
        await sendYoutube(ctx, item.videoId, session.kind === "reels" ? "reel" : "video");
      } else if (item.type === "dailymotion") {
        await ctx.send("Reel aa rahi hai bhai ruk jao\n" + item.title);
        await sendDailymotion(ctx, item.id, item.title);
      } else if (item.type === "preview") {
        const buf = await fetchBuffer(item.url, MAX_AUDIO);
        await sendFile(ctx, buf, ".m4a", "Ye sirf 30 second preview hai bhai pura gaana nahi\n" + item.title);
      }
    } catch (e) {
      // Chuni hui reel/video band ho ya file ruk jaye to list ki
      // doosri wali khud try karo, phir Dailymotion wala rasta.
      // User ko sirf fail keh kar khaali haath mat choro.
      let recovered = false;
      // doosri wali khud try karo gaana ho ya video ya reel
      const others = session.items.filter((x, i) => x && i !== n - 1).slice(0, 3);
      for (const other of others) {
        try {
          if (other.type === "youtube-video") await sendYoutube(ctx, other.videoId, session.kind === "reels" ? "reel" : "video");
          else if (other.type === "youtube-audio") await sendYoutube(ctx, other.videoId, "audio");
          else if (other.type === "dailymotion") await sendDailymotion(ctx, other.id, other.title);
          else if (other.type === "preview") {
            const buf = await fetchBuffer(other.url, MAX_AUDIO);
            await sendFile(ctx, buf, ".m4a", "Ye sirf 30 second preview hai bhai\n" + other.title);
          } else continue;
          recovered = true;
          break;
        } catch {}
      }
      if (!recovered && (session.kind === "reels" || session.kind === "video")) {
        // naam se dobara dhoond kar pehli chalti hui video bhej do
        try {
          let rows = [];
          for (const q of [(item.title || "viral funny") + " shorts", (item.title || "") + " song", (item.title || "") + " dance", item.title || "viral funny"]) {
            try { rows = (await youtubeSearch(q)).filter((x) => !x.lengthSeconds || x.lengthSeconds <= 600).slice(0, 3); } catch {}
            if (rows.length) break;
          }
          for (const row of rows) {
            try { await sendYoutube(ctx, row.videoId, "reel"); recovered = true; break; } catch {}
          }
        } catch {}
      }
      if (!recovered) {
        try {
          const dm = (await dailymotionSearch(item.title || "viral funny")).slice(0, 2);
          for (const row of dm) {
            try { await sendDailymotion(ctx, row.id, row.title); recovered = true; break; } catch {}
          }
        } catch {}
      }
      if (!recovered && session.kind === "song") {
        try {
          const d = await fetchJsonFree("https://itunes.apple.com/search?term=" +
            encodeURIComponent(item.title || "song") + "&media=music&limit=3");
          const row = (d.results || []).find((x) => x.previewUrl);
          if (row) {
            const buf = await fetchBuffer(row.previewUrl, MAX_AUDIO);
            await sendFile(ctx, buf, ".m4a", "Bhai pura audio nahi mila ye 30 second preview hai\n" + row.trackName + " " + row.artistName);
            recovered = true;
          }
        } catch {}
      }
      if (!recovered) {
        // aakhir mein bhi khaali haath nahi tasveer bhej do
        try {
          const pic = await fetchPicBuffer(item.title || "viral funny");
          await sendFile(ctx, pic.buf, pic.ext, "Bhai file ruk gayi hai is liye tasveer bhej raha hoon\n" + (item.title || ""));
          recovered = true;
        } catch {}
      }
      if (!recovered) await ctx.send("Bhai file nahi aa saki " + cleanErr(e, "dobara try karo"));
    }
    return true;
  }

  // ----- media commands asal file attachment -----
  cmd("video", "media", "video link ya naam asal mp4 file", async (ctx) => {
    const url = firstUrl(ctx.argText);
    if (!url && !ctx.argText) return ctx.send("Bhai video ka link ya naam likho");
    try {
      if (!url) return await videoSearch(ctx, ctx.argText);
      await ctx.send("Video aa rahi hai bhai ruk jao");
      await downloadAny(ctx, url, false);
    } catch (e) { ctx.send("Bhai video nahi aa saki " + cleanErr(e, "link check karke dobara try karo")); }
  });
  cmd("youtube", "media", "youtube link ya naam asal video file", async (ctx) => {
    const url = firstUrl(ctx.argText);
    if (!url && !ctx.argText) return ctx.send("Bhai YouTube ka link ya video ka naam likho");
    try {
      if (!url) return await videoSearch(ctx, ctx.argText);
      const id = youtubeId(url);
      if (!id) return ctx.send("Bhai sahi YouTube link do");
      await ctx.send("Video aa rahi hai bhai ruk jao");
      await sendYoutube(ctx, id, "video");
    } catch (e) { ctx.send("Bhai video nahi aa saki " + cleanErr(e, "link check karke dobara try karo")); }
  });
  cmd("tiktok", "media", "tiktok link asal mp4 file", async (ctx) => {
    const url = firstUrl(ctx.argText);
    if (!url || !/tiktok/i.test(url)) return ctx.send("Bhai TikTok ka link do");
    try {
      await ctx.send("Video aa rahi hai bhai ruk jao");
      await sendTiktok(ctx, url, false);
    } catch (e) { ctx.send("Bhai video nahi aa saki " + cleanErr(e, "link check karke dobara try karo")); }
  });

  async function reelsHandler(ctx) {
    const url = firstUrl(ctx.argText);
    try {
      if (url) {
        await ctx.send("Reel aa rahi hai bhai ruk jao");
        return await downloadAny(ctx, url, false);
      }
      return await reelsSearch(ctx, ctx.argText.trim() || "viral funny");
    } catch (e) { ctx.send("Bhai reels nahi aa saki " + cleanErr(e, "doosra naam likh kar try karo")); }
  }
  cmd("reels", "media", "naam likho waisi reels direct video file", reelsHandler);
  cmd("reel", "media", "naam likho waisi reels direct video file", reelsHandler);
  async function songHandler(ctx) {
    const url = firstUrl(ctx.argText);
    if (!url && !ctx.argText) return ctx.send("Bhai gaanay ka naam ya link likho");
    try {
      if (url) {
        await ctx.send("Pura audio aa raha hai bhai ruk jao");
        return await downloadAny(ctx, url, true);
      }
      return await songSearch(ctx, ctx.argText);
    } catch (e) { ctx.send("Bhai gaana nahi aa saka " + cleanErr(e, "dobara try karo")); }
  }
  cmd("song", "media", "pura gaana audio file", songHandler);
  cmd("sing", "media", "pura gaana audio file", songHandler);
  cmd("download", "media", "link se asal file download", async (ctx) => {
    const url = firstUrl(ctx.argText) || replyAttachmentUrl(ctx);
    if (!url) return ctx.send("Bhai link do YouTube TikTok ya kisi public video page ka");
    const audioOnly = /\baudio\b|\bmp3\b/i.test(ctx.argText);
    try {
      await ctx.send("File aa rahi hai bhai ruk jao");
      await downloadAny(ctx, url, audioOnly);
    } catch (e) { ctx.send("Bhai file nahi aa saki " + cleanErr(e, "link check karke dobara try karo")); }
  });

  // ----- chrome se tasveer aur AI imagine backup ke saath -----
  async function picHandler(ctx) {
    if (!ctx.argText) return ctx.send("Bhai tasveer ka naam likho jaise white honda civic");
    try {
      await ctx.send("Tasveer aa rahi hai bhai ruk jao");
      const pic = await fetchPicBuffer(ctx.argText);
      await sendFile(ctx, pic.buf, pic.ext, "Tasveer hazir hai bhai\n" + ctx.argText);
    } catch (e) { ctx.send("Bhai tasveer nahi aa saki " + cleanErr(e, "doosra naam likh kar try karo")); }
  }
  cmd("pic", "media", "naam likho chrome se tasveer direct file", picHandler);
  cmd("photo", "media", "naam likho chrome se tasveer direct file", picHandler);
  cmd("image", "media", "naam likho chrome se tasveer direct file", picHandler);
  cmd("wallpaper", "media", "naam likho wallpaper tasveer direct file", picHandler);
  async function imagineHandler(ctx) {
    if (!ctx.argText) return ctx.send("Bhai tasveer ki baat likho jaise white honda civic car");
    await ctx.send("Tasveer ban rahi hai bhai ruk jao");
    const prompt = ctx.argText.slice(0, 300);
    const tries = [
      "https://image.pollinations.ai/prompt/" + encodeURIComponent(prompt) + "?width=768&height=768&nologo=true&seed=" + Math.floor(Math.random() * 99999),
      "https://image.pollinations.ai/prompt/" + encodeURIComponent(prompt) + "?model=turbo&width=768&height=768&nologo=true",
    ];
    for (const u of tries) {
      try {
        const buf = await fetchBuffer(u, MAX_IMAGE, { timeout: 60000 });
        if (buf && buf.length > 8000) return await sendFile(ctx, buf, ".jpg", "Tasveer tayyar hai bhai");
      } catch {}
    }
    // AI server band ho to chrome se waisi tasveer dhoond kar bhej do
    try {
      const pic = await fetchPicBuffer(prompt);
      return await sendFile(ctx, pic.buf, pic.ext, "Bhai AI server band hai is liye chrome se tasveer dhoond kar bhej raha hoon\n" + prompt);
    } catch (e) { ctx.send("Bhai tasveer nahi aa saki " + cleanErr(e, "dobara try karo")); }
  }
  cmd("imagine", "ai", "AI tasveer banao backup chrome tasveer", imagineHandler);
  cmd("flux", "ai", "AI tasveer banao backup chrome tasveer", imagineHandler);
  cmd("texttoimage", "ai", "AI tasveer banao backup chrome tasveer", imagineHandler);
  cmd("creart", "ai", "AI tasveer banao backup chrome tasveer", imagineHandler);

  // ----- image tools -----
  async function loadReplyImage(ctx, commandName) {
    const url = replyImageUrl(ctx) || replyAttachmentUrl(ctx);
    if (!url) {
      await ctx.send("Bhai kisi image par reply karke " + prefix() + commandName + " likho ya image ka link do");
      return null;
    }
    const buf = await fetchBuffer(url, MAX_IMAGE);
    const { J } = await loadCardLib();
    const img = await J.Jimp.read(buf);
    return { J, img, buf };
  }
  cmd("editimage", "media", "image edit grey sepia invert bright dark contrast blur", async (ctx) => {
    try {
      const loaded = await loadReplyImage(ctx, "editimage");
      if (!loaded) return;
      const { img } = loaded;
      const sub = (ctx.args.find((a) => /grey|gray|sepia|invert|bright|dark|contrast|blur/i.test(a)) || "contrast").toLowerCase();
      if (sub === "grey" || sub === "gray") img.greyscale();
      else if (sub === "sepia") img.sepia();
      else if (sub === "invert") img.invert();
      else if (sub === "bright") img.brightness(0.25);
      else if (sub === "dark") img.brightness(-0.25);
      else if (sub === "blur") img.blur(10);
      else img.contrast(0.25);
      await sendFile(ctx, await img.getBuffer("image/jpeg"), ".jpg", "Edit ki hui tasveer hazir hai bhai");
    } catch { ctx.send("Bhai image edit nahi ho saki saaf image par reply karke try karo"); }
  });
  cmd("upscale", "media", "image bari aur saaf karo", async (ctx) => {
    try {
      const loaded = await loadReplyImage(ctx, "upscale");
      if (!loaded) return;
      const { img } = loaded;
      const before = img.bitmap.width + "x" + img.bitmap.height;
      const scale = Math.min(3, Math.max(1.5, 2048 / Math.max(img.bitmap.width, img.bitmap.height)));
      img.resize({ w: Math.round(img.bitmap.width * scale), h: Math.round(img.bitmap.height * scale) });
      try { img.contrast(0.08); img.brightness(0.03); } catch {}
      await sendFile(ctx, await img.getBuffer("image/jpeg"), ".jpg",
        "Bari tasveer hazir hai bhai\nPehle " + before + " ab " + img.bitmap.width + "x" + img.bitmap.height);
    } catch { ctx.send("Bhai image bari nahi ho saki saaf image par reply karke try karo"); }
  });
  cmd("bgremove", "media", "image ka background hatao", async (ctx) => {
    try {
      const loaded = await loadReplyImage(ctx, "bgremove");
      if (!loaded) return;
      const { img } = loaded;
      const maxSide = Math.max(img.bitmap.width, img.bitmap.height);
      if (maxSide > 1400) {
        const s = 1400 / maxSide;
        img.resize({ w: Math.round(img.bitmap.width * s), h: Math.round(img.bitmap.height * s) });
      }
      const removed = removeBackgroundPixels(img, 42);
      if (!removed) return ctx.send("Bhai background saaf rang ka nahi hai is liye nahi hata saka");
      await sendFile(ctx, await img.getBuffer("image/png"), ".png", "Background hata diya hai bhai");
    } catch { ctx.send("Bhai background nahi hat saka saaf image par reply karke try karo"); }
  });
  cmd("stickerimage", "media", "image ko sticker banao", async (ctx) => {
    try {
      const loaded = await loadReplyImage(ctx, "stickerimage");
      if (!loaded) return;
      const { J, img } = loaded;
      const size = 512, margin = 24, inner = size - margin * 2;
      const scale = Math.min(inner / img.bitmap.width, inner / img.bitmap.height);
      img.resize({ w: Math.max(1, Math.round(img.bitmap.width * scale)), h: Math.max(1, Math.round(img.bitmap.height * scale)) });
      const canvas = new J.Jimp({ width: size, height: size, color: 0x00000000 });
      const x = Math.round((size - img.bitmap.width) / 2), y = Math.round((size - img.bitmap.height) / 2);
      // safed kinara sticker jaisa lage
      for (let j = Math.max(0, y - 8); j < Math.min(size, y + img.bitmap.height + 8); j++)
        for (let i = Math.max(0, x - 8); i < Math.min(size, x + img.bitmap.width + 8); i++)
          canvas.setPixelColor(0xffffffff, i, j);
      canvas.composite(img, x, y);
      await sendFile(ctx, await canvas.getBuffer("image/png"), ".png", "Sticker hazir hai bhai");
    } catch { ctx.send("Bhai sticker nahi ban saka saaf image par reply karke try karo"); }
  });
  cmd("qrscan", "utility", "qr code wali image parho", async (ctx) => {
    try {
      const url = replyImageUrl(ctx) || replyAttachmentUrl(ctx);
      if (!url) return ctx.send("Bhai QR wali image par reply karke " + prefix() + "qrscan likho");
      const buf = await fetchBuffer(url, MAX_IMAGE);
      const form = new FormData();
      form.append("file", new Blob([buf], { type: "image/png" }), "qr.png");
      const r = await fetch("https://api.qrserver.com/v1/read-qr-code/", {
        method: "POST", body: form, signal: AbortSignal.timeout(30000), headers: { "User-Agent": UA },
      });
      const d = await r.json();
      const data = d && d[0] && d[0].symbol && d[0].symbol[0] && d[0].symbol[0].data;
      if (!data) return ctx.send("Bhai is image mein QR code nahi parha gaya saaf tasveer do");
      ctx.send("QR mein ye likha hai bhai\n" + String(data).slice(0, 900));
    } catch { ctx.send("Bhai QR nahi parha gaya dobara try karo"); }
  });
  cmd("ocr", "utility", "image se text nikalo", async (ctx) => {
    try {
      const url = replyImageUrl(ctx) || replyAttachmentUrl(ctx);
      if (!url) return ctx.send("Bhai text wali image par reply karke " + prefix() + "ocr likho");
      const buf = await fetchBuffer(url, MAX_IMAGE);
      const form = new FormData();
      form.append("apikey", "helloworld");
      form.append("file", new Blob([buf], { type: "image/png" }), "image.png");
      form.append("OCREngine", "2");
      form.append("scale", "true");
      const r = await fetch("https://api.ocr.space/parse/image", {
        method: "POST", body: form, signal: AbortSignal.timeout(60000), headers: { "User-Agent": UA },
      });
      const d = await r.json();
      const text = d && d.ParsedResults && d.ParsedResults[0] && d.ParsedResults[0].ParsedText;
      if (!text || !String(text).trim()) return ctx.send("Bhai image se text nahi nikla saaf tasveer do");
      ctx.send("Image ka text hazir hai bhai\n" + String(text).trim().slice(0, 1500));
    } catch { ctx.send("Bhai text nahi nikla service slow hai dobara try karo"); }
  });
  cmd("pdf", "utility", "baat ya image ki pdf banao", async (ctx) => {
    try {
      const url = replyImageUrl(ctx);
      if (url && !ctx.argText.replace(url, "").trim()) {
        const loaded = await loadReplyImage(ctx, "pdf");
        if (!loaded) return;
        const { img } = loaded;
        const jpeg = await img.getBuffer("image/jpeg");
        const pdf = makeImagePdf(jpeg, img.bitmap.width, img.bitmap.height);
        return await sendFile(ctx, pdf, ".pdf", "PDF hazir hai bhai");
      }
      const text = ctx.argText.trim();
      if (!text) return ctx.send("Bhai pdf ke liye baat likho ya image par reply karo");
      await sendFile(ctx, makeTextPdf(text), ".pdf", "PDF hazir hai bhai");
    } catch { ctx.send("Bhai PDF nahi ban saki dobara try karo"); }
  });
  cmd("zipinfo", "utility", "zip file ke andar kya hai", async (ctx) => {
    try {
      const url = replyAttachmentUrl(ctx);
      if (!url) return ctx.send("Bhai zip file par reply karke " + prefix() + "zipinfo likho ya zip ka link do");
      const buf = await fetchBuffer(url, MAX_FILE);
      const files = parseZipInfo(buf);
      const total = files.reduce((s, f) => s + f.size, 0);
      const lines = ["Zip mein " + files.length + " files hain bhai", "Kul size " + fmtSize(total)];
      files.slice(0, 20).forEach((f, i) => lines.push((i + 1) + " " + f.name + " " + fmtSize(f.size)));
      if (files.length > 20) lines.push("Aur " + (files.length - 20) + " files bhi hain");
      ctx.send(lines.join("\n"));
    } catch (e) { ctx.send("Bhai zip nahi parhi gayi " + cleanErr(e, "sahi zip file do")); }
  });

  return { handleSelection, greetingReply, parseSelectionNumber, setSession };
}

module.exports = {
  registerHeavy, greetingReply, fetchBuffer, extractMediaUrls, downloadHls,
  makeTextPdf, makeImagePdf, parseZipInfo, removeBackgroundPixels,
  youtubeId, tiktokInfo, youtubeInfo, youtubeSearch, sessions, threadSessions,
  youtubeVideoCandidates, youtubeAudioCandidates, fetchYoutubeFormat, cleanErr, itagOf,
  mergeVideoAudio, ffmpegAvailable,
  parseSelectionNumber, setSession, getSession, clearSession, sessionFromQuotedList,
  picSearchUrls, fetchPicBuffer, youtubeSearchInnertube, youtubeInfoInnertube,
};
