// Hindi TTS: Cloudflare Worker (website + Edge TTS proxy), single file
const TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const VER = "2-143.0.3650.75";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0";
const VOICES = ["hi-IN-MadhurNeural", "hi-IN-SwaraNeural"];

// ---- Sec-MS-GEC v2 token (port of rany2/edge-tts 7.3.1 drm.py, BigInt) ----
const M = 0xffffffffn;
const SHA256_INITIAL = [0x6a09e667n, 0xbb67ae85n, 0x3c6ef372n, 0xa54ff53an, 0x510e527fn, 0x9b05688cn, 0x1f83d9abn, 0x5be0cd19n];
const SHA256_STATE = [0xfd9fbea2n, 0x91243ce7n, 0xbe499094n, 0xcd2e1e0an, 0x6c006f49n, 0x04bd35abn, 0xfeb0a7e4n, 0x03effbd2n];
const SHA256_SCHEDULE = [0xeb24bf9en, 0x1558691fn, 0xa0c09ee2n, 0x0cfa32ban, 0xa622ee8cn, 0xd1dd9491n, 0xc0dd25a0n, 0xf9e70ab6n, 0xf0c31573n, 0x7058ce4en, 0x7188e606n, 0x00e5ab33n, 0xd258b060n, 0x72766564n];
const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
].map(BigInt);
const SHA256_ADJUSTMENT = 0xc9dc06a7n;
const K_BLOCK = [...K.slice(0, 14), SHA256_ADJUSTMENT, ...K.slice(15)];
const SIGMA0_ADJUSTMENT = 0x059c0b80n;
const SIGMA1_ADJUSTMENT = 0x000b92c0n;
const CS64_COEFFICIENTS = [
  [0xe82e91b1n, 0xb32700d0n], [0x44de24c6n, 0x88dff51dn], [0x3beb65bcn, 0x29514038n], [0xc89c5933n, 0xb328cbdfn],
  [0x8d1ec211n, 0xd405b4d5n], [0x314ef5d5n, 0x26e55f3cn], [0xe92491b1n, 0x607801c6n], [0xf0a5b9d5n, 0x82b2c1fbn],
  [0x06064cf3n, 0xfa51a3dan], [0xda79fa60n, 0x207cc464n], [0xbed20560n, 0x3c3c74f3n], [0x89f9c9f8n, 0xd2d14b61n],
  [0x35fa38c6n, 0xbb04a2c1n], [0xcb49e3c6n, 0xc5626167n],
];
const CS64_FACTOR = 0x82893933n;
const CS64_ADJUSTMENT0 = 0xf2f90b1an;
const CS64_ADJUSTMENT1 = 0x0b1a0000n;

const rol16 = (v) => { v &= M; return ((v << 16n) | (v >> 16n)) & M; };
const rotr = (v, n) => ((v >> n) | (v << (32n - n))) & M;
const sigma0 = (v) => ((v >> 7n) ^ (v << 25n) ^ (v >> 18n) ^ (v << 14n) ^ (v >> 3n)) & M;
const sigma1 = (v) => ((v >> 17n) ^ (v << 15n) ^ (v >> 19n) ^ (v << 13n) ^ (v >> 10n)) & M;
const beWord = (b, o) => (BigInt(b[o]) << 24n) | (BigInt(b[o + 1]) << 16n) | (BigInt(b[o + 2]) << 8n) | BigInt(b[o + 3]);
const beInt = (b) => b.reduce((acc, x) => (acc << 8n) | BigInt(x), 0n);

function rounds(state, words, firstRound = 0) {
  let [a, b, c, d, e, f, g, h] = state;
  const k = firstRound === 14 ? K_BLOCK : K;
  for (let i = firstRound; i < 64; i++) {
    const t1 = h + (rotr(e, 6n) ^ rotr(e, 11n) ^ rotr(e, 25n)) + (g ^ (e & (f ^ g))) + k[i] + words[i];
    const t2 = (rotr(a, 2n) ^ rotr(a, 13n) ^ rotr(a, 22n)) + ((a & b) | (c & (a | b)));
    [a, b, c, d, e, f, g, h] = [(t1 + t2) & M, a, b, c, (d + t1) & M, e, f, g];
  }
  return [a, b, c, d, e, f, g, h];
}

function expand(words, first = 16) {
  for (let i = first; i < 64; i++) {
    words.push((sigma1(words[i - 2]) + words[i - 7] + sigma0(words[i - 15]) + words[i - 16]) & M);
  }
}

function sha256Init(head) {
  const w = [...Array(14).fill(0n), beInt(head.subarray(0, 3)), beInt(head.subarray(3, 7))];
  for (let i = 16; i < 30; i++) {
    let v = SHA256_SCHEDULE[i - 16];
    if (i - 2 >= 14) v += i === 16 ? sigma1(w[i - 2]) ^ SIGMA1_ADJUSTMENT : sigma1(w[i - 2]);
    if (i - 7 >= 14) v += w[i - 7];
    if (i - 15 >= 14) v += i === 29 ? sigma0(w[i - 15]) ^ SIGMA0_ADJUSTMENT : sigma0(w[i - 15]);
    w.push(v & M);
  }
  w.push((sigma1(w[28]) + w[23] + sigma0(w[15]) + w[14] + SHA256_ADJUSTMENT - K[14]) & M);
  expand(w, 31);
  const working = rounds(SHA256_STATE, w, 14);
  return SHA256_INITIAL.map((x, i) => (x + working[i]) & M);
}

function sha256Digest(data) {
  const length = 57 + data.length;
  const padLen = (((55 - length) % 64) + 64) % 64;
  const rest = data.subarray(7);
  const padded = new Uint8Array(rest.length + 1 + padLen + 8);
  padded.set(rest);
  padded[rest.length] = 0x80;
  new DataView(padded.buffer).setBigUint64(padded.length - 8, BigInt(length * 8));
  let state = sha256Init(data.subarray(0, 7));
  for (let o = 0; o < padded.length; o += 64) {
    const w = [];
    for (let j = 0; j < 16; j++) w.push(beWord(padded, o + j * 4));
    expand(w);
    const working = rounds(state, w);
    state = state.map((x, i) => (x + working[i]) & M);
  }
  return state;
}

function wordsLe4Even(data) {
  const padded = new Uint8Array(data.length + ((4 - (data.length % 4)) % 4));
  padded.set(data);
  const view = new DataView(padded.buffer);
  const words = [];
  for (let o = 0; o < padded.length; o += 4) words.push(BigInt(view.getUint32(o, true)));
  if (words.length % 2) words.push(0n);
  return words;
}

const bswap = (v) => ((v & 0xffn) << 24n) | ((v & 0xff00n) << 8n) | ((v >> 8n) & 0xff00n) | (v >> 24n);

function cs64Digest(data, state) {
  const keyA = bswap(state[0]) | 1n;
  const keyB = bswap(state[1]) | 1n;
  const factors = [(keyA * CS64_FACTOR) & M, (keyB * CS64_FACTOR) & M];
  const terms = CS64_COEFFICIENTS.map(([c], i) => (c * factors[i % 2]) & M);
  const offsets = CS64_COEFFICIENTS.map(([, o]) => o);
  const prefixed = new Uint8Array(data.length + 1);
  prefixed.set(data, 1);
  wordsLe4Even(prefixed).forEach((word, i) => {
    let term = word * (i % 2 === 0 ? keyA : keyB);
    let offset = rol16(word) * (i % 2 === 0 ? 0xef0569fbn : 0xc31713dbn);
    if (i === 0) {
      term += CS64_ADJUSTMENT0 * factors[0];
      offset += CS64_ADJUSTMENT1;
    }
    terms.push(term & M);
    offsets.push(offset & M);
  });
  let swapAcc = 0n, swapLast = 0n, st = 0n, acc = 0n;
  for (let i = 0; i < terms.length; i += 2) {
    const x = terms[i], y = terms[i + 1];
    let t = rol16((offsets[i] + x) & M);
    let q = (t * 0x76f50f34n) & M;
    swapAcc += (rol16(q) * 0xc3efea97n + q) & M;
    t = rol16((offsets[i + 1] + y) & M);
    q = (t * 0x1881ce3cn) & M;
    swapLast = (rol16(q) * 0x35bd1ec9n + q) & M;
    swapAcc = (swapAcc + swapLast) & M;
    st = (st * keyA + x) & M;
    st = (rol16(st) * 0xcf98b111n) & M;
    st = (rol16(st) * 0x87085b9fn) & M;
    st = (rol16(st) * 0x12ceb96dn) & M;
    st = (rol16(st) * 0x257e1d83n) & M;
    acc += st;
    t = (st * keyB + y) & M;
    t = (rol16(t) * 0xa27416f5n) & M;
    t = (rol16(t) * 0xd38396ffn) & M;
    st = (rol16((rol16(t) * 0x7c932b89n) & M) * 0xbfa49f69n) & M;
    acc = (acc + st) & M;
  }
  return [swapLast ^ st, swapAcc ^ acc];
}

const hex8 = (v) => v.toString(16).padStart(8, "0").toUpperCase();

function generateSecMsGecV2(trustedClientToken, unixSeconds) {
  let ticks = Math.floor(unixSeconds) + 11644473600;
  ticks -= ticks % 300;
  const data = new TextEncoder().encode(String(BigInt(ticks) * 10000000n) + trustedClientToken);
  const state = sha256Digest(data);
  const [c0, c1] = cs64Digest(data, state);
  return hex8(bswap(c0)) + hex8(bswap(c1)) + "-" + state.map(hex8).join("");
}
// ---- end v2 token ----

async function gec() {
  return generateSecMsGecV2(TOKEN, Date.now() / 1000);
}

const rid = () => crypto.randomUUID().replaceAll("-", "");
const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

async function synthOnce(text, voice, pitch) {
  const url = "https://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=" + TOKEN +
    "&Sec-MS-GEC=" + (await gec()) + "&Sec-MS-GEC-Version=" + VER + "&ConnectionId=" + rid();
  const resp = await fetch(url, {
    headers: {
      Upgrade: "websocket",
      "User-Agent": UA,
      Origin: "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold",
      Pragma: "no-cache",
      "Cache-Control": "no-cache",
      "Accept-Language": "en-US,en;q=0.9",
      Cookie: "muid=" + rid().toUpperCase() + ";"
    }
  });
  const ws = resp.webSocket;
  if (!ws) throw new Error("Microsoft ne WebSocket nahi diya (status " + resp.status + ")");
  ws.accept();

  return new Promise((resolve, reject) => {
    const parts = [];
    let finished = false;
    const timer = setTimeout(() => { try { ws.close(); } catch (e) {} done(new Error("Timeout")); }, 25000);
    const done = (err, data) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      err ? reject(err) : resolve(data);
    };

    ws.addEventListener("message", ev => {
      if (typeof ev.data === "string") {
        if (ev.data.includes("Path:turn.end")) {
          try { ws.close(); } catch (e) {}
          if (!parts.length) return done(new Error("Audio nahi aaya"));
          let n = 0; for (const p of parts) n += p.length;
          const out = new Uint8Array(n); let o = 0;
          for (const p of parts) { out.set(p, o); o += p.length; }
          done(null, out);
        }
      } else {
        const buf = ev.data;
        const hl = new DataView(buf).getUint16(0);
        const head = new TextDecoder().decode(buf.slice(2, 2 + hl));
        if (head.includes("Path:audio")) parts.push(new Uint8Array(buf.slice(2 + hl)));
      }
    });
    ws.addEventListener("error", () => done(new Error("WebSocket error")));
    ws.addEventListener("close", () => { if (!parts.length) done(new Error("Connection band ho gaya")); });

    const ts = () => new Date().toString();
    const p = (pitch >= 0 ? "+" : "") + pitch + "Hz";
    ws.send("X-Timestamp:" + ts() + "\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n" +
      '{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}\r\n');
    ws.send("X-RequestId:" + rid() + "\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:" + ts() + "Z\r\nPath:ssml\r\n\r\n" +
      "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='hi-IN'><voice name='" + voice +
      "'><prosody pitch='" + p + "' rate='+0%' volume='+0%'>" + esc(text) + "</prosody></voice></speak>");
  });
}

async function synth(text, voice, pitch) {
  try { return await synthOnce(text, voice, pitch); }
  catch (e) { return await synthOnce(text, voice, pitch); }
}

export default {
  async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname === "/tts") {
      if (req.method !== "POST") return new Response("POST only", { status: 405 });
      let body;
      try { body = await req.json(); } catch (e) { return new Response("Bad JSON", { status: 400 }); }
      const text = String(body.text || "").trim().slice(0, 1000);
      const voice = VOICES.includes(body.voice) ? body.voice : VOICES[0];
      let pitch = Math.round(Number(body.pitch) || 0);
      pitch = Math.max(-50, Math.min(50, pitch));
      if (!text) return new Response("Text khali hai", { status: 400 });
      try {
        const audio = await synth(text, voice, pitch);
        return new Response(audio, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
      } catch (e) {
        return new Response(String(e && e.message || e), { status: 502 });
      }
    }
    return new Response(HTML, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
};

const HTML = String.raw`<!DOCTYPE html>
<html lang="hi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#000000">
<title>Hindi TTS</title>
<style>
:root{--bg:#000;--card:#0c0c0e;--line:#1f1f24;--fg:#f2f2f4;--mut:#7d7d87;--a1:#6ea8ff;--a2:#9b7bff;--hl:rgba(110,168,255,.16)}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;background:var(--bg);color:var(--fg)}
body{font-family:system-ui,-apple-system,"Segoe UI","Noto Sans Devanagari",sans-serif;padding:18px 16px 40px;max-width:720px;margin:0 auto}
svg{display:block}
header{display:flex;align-items:center;gap:12px;margin:6px 0 18px}
.logo{width:36px;height:36px;border-radius:11px;background:linear-gradient(135deg,var(--a1),var(--a2));display:grid;place-items:center}
h1{font-size:19px;margin:0;font-weight:650;letter-spacing:.2px}
h1 small{display:block;font-size:12px;color:var(--mut);font-weight:400;margin-top:2px}
.card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:14px;margin-bottom:14px}
textarea{width:100%;height:160px;background:transparent;color:var(--fg);border:0;outline:0;resize:vertical;font-size:19px;line-height:1.7;font-family:inherit}
textarea::placeholder{color:#4a4a52}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
select{background:#141417;color:var(--fg);border:1px solid var(--line);border-radius:12px;padding:11px 14px;font-size:15px;font-family:inherit;outline:0}
.btn{border:0;border-radius:12px;padding:12px 20px;font-size:15px;font-weight:600;cursor:pointer;font-family:inherit;display:inline-flex;align-items:center;gap:8px}
.primary{background:linear-gradient(135deg,var(--a1),var(--a2));color:#000}
.ghost{background:#141417;color:var(--fg);border:1px solid var(--line)}
.btn:disabled{opacity:.35;cursor:default}
.btn.stop{background:#1b1b20;color:var(--fg);border:1px solid var(--line)}
.spin{width:14px;height:14px;border:2px solid currentColor;border-top-color:transparent;border-radius:50%;animation:sp .7s linear infinite}
@keyframes sp{to{transform:rotate(360deg)}}
.grow{flex:1}
.pitch{margin-top:12px;gap:12px;flex-wrap:nowrap}
.pitch label{color:var(--mut);font-size:13px;min-width:38px}
.pitch input{flex:1}
.pitch span{color:var(--fg);font-size:13px;min-width:48px;text-align:right;font-variant-numeric:tabular-nums}
#status{color:var(--mut);font-size:13px;margin-top:10px;min-height:17px;white-space:pre-wrap}
#status.err{color:#ff7b7b}
#prog{height:3px;background:#141417;border-radius:3px;margin-top:12px;overflow:hidden}
#prog i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--a1),var(--a2));transition:width .3s}
input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:5px;border-radius:5px;background:#1b1b20;outline:0;margin:6px 0}
input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;border-radius:50%;background:#fff;border:0}
input[type=range]::-moz-range-thumb{width:18px;height:18px;border-radius:50%;background:#fff;border:0}
.time{display:flex;justify-content:space-between;color:var(--mut);font-size:12px;font-variant-numeric:tabular-nums}
.ctl{display:flex;justify-content:center;align-items:center;gap:22px;margin:14px 0 6px}
.sk{width:56px;height:56px;border-radius:50%;background:#141417;border:1px solid var(--line);color:var(--fg);cursor:pointer;display:grid;place-items:center;padding:0}
.sk:disabled{opacity:.35}
.sk svg{width:30px;height:30px}
.pl{width:76px;height:76px;border-radius:50%;border:0;background:#fff;color:#000;cursor:pointer;display:grid;place-items:center;padding:0;box-shadow:0 0 30px rgba(130,140,255,.25)}
.pl:disabled{opacity:.35}
.pl svg{width:32px;height:32px}
.spd{display:flex;justify-content:center;gap:8px;margin-top:12px;flex-wrap:wrap}
.spd button{background:#141417;color:var(--mut);border:1px solid var(--line);border-radius:999px;padding:7px 14px;font-size:13px;cursor:pointer}
.spd button.on{color:#000;background:#fff;border-color:#fff}
#view{position:relative;font-size:22px;line-height:2;max-height:42vh;overflow:auto;color:#b9b9c2}
#view span{padding:3px 4px;border-radius:8px;cursor:pointer;transition:background .2s,color .2s}
#view span.on{background:var(--hl);color:#fff}
#view:empty::before{content:"टेक्स्ट यहाँ दिखेगा";color:#3a3a42;font-size:16px}
</style>
</head>
<body>
<header>
  <div class="logo">
    <svg viewBox="0 0 24 24" width="20" height="20" fill="#000"><rect x="2" y="9.5" width="2.4" height="5" rx="1.2"/><rect x="6.5" y="5.5" width="2.4" height="13" rx="1.2"/><rect x="11" y="2.5" width="2.4" height="19" rx="1.2"/><rect x="15.5" y="6.5" width="2.4" height="11" rx="1.2"/><rect x="20" y="9.5" width="2.4" height="5" rx="1.2"/></svg>
  </div>
  <h1>Hindi TTS<small>Microsoft Neural आवाज़</small></h1>
</header>

<div class="card">
  <textarea id="txt" placeholder="यहाँ देवनागरी टेक्स्ट पेस्ट करें..."></textarea>
  <div class="row" style="margin-top:6px">
    <select id="voice">
      <option value="hi-IN-MadhurNeural">Madhur · लड़का</option>
      <option value="hi-IN-SwaraNeural">Swara · लड़की</option>
    </select>
    <span class="grow"></span>
    <button class="btn primary" id="gen">Generate</button>
  </div>
  <div class="row pitch">
    <label for="pitch">Pitch</label>
    <input type="range" id="pitch" min="-50" max="50" step="5" value="0">
    <span id="pv">0 Hz</span>
  </div>
  <div id="prog"><i></i></div>
  <div id="status"></div>
</div>

<div class="card">
  <input type="range" id="bar" min="0" max="1000" value="0" disabled>
  <div class="time"><span id="cur">0:00</span><span id="tot">0:00</span></div>
  <div class="ctl">
    <button class="sk" id="b10" disabled aria-label="10 sec peeche">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13a8 8 0 1 0 8-8"/><polyline points="12 1.6 8.4 5 12 8.4"/><text x="12" y="16" text-anchor="middle" font-size="7.5" font-weight="700" fill="currentColor" stroke="none" font-family="system-ui,sans-serif">10</text></svg>
    </button>
    <button class="pl" id="pp" disabled aria-label="Play / Pause"></button>
    <button class="sk" id="f10" disabled aria-label="10 sec aage">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><g transform="translate(24,0) scale(-1,1)"><path d="M4 13a8 8 0 1 0 8-8"/><polyline points="12 1.6 8.4 5 12 8.4"/></g><text x="12" y="16" text-anchor="middle" font-size="7.5" font-weight="700" fill="currentColor" stroke="none" font-family="system-ui,sans-serif">10</text></svg>
    </button>
  </div>
  <div class="spd" id="spd">
    <button data-s="0.75">0.75x</button>
    <button data-s="1" class="on">1x</button>
    <button data-s="1.25">1.25x</button>
    <button data-s="1.5">1.5x</button>
    <button data-s="2">2x</button>
  </div>
  <div class="row" style="justify-content:center;margin-top:14px">
    <button class="btn ghost" id="dl" disabled>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11"/><polyline points="7.5 11 12 15.5 16.5 11"/><path d="M5 20h14"/></svg>
      MP3 download
    </button>
  </div>
</div>

<div class="card"><div id="view"></div></div>

<script>
const $ = id => document.getElementById(id);
const PARALLEL = 2;   // ek saath kitni requests (2 ya 3 kar sakte ho)
const ICON = {
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.2v13.6a1 1 0 0 0 1.52.85l10.9-6.8a1 1 0 0 0 0-1.7L9.52 4.35A1 1 0 0 0 8 5.2z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4.2" height="14" rx="1.3"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.3"/></svg>'
};
$("pp").innerHTML = ICON.play;

const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
const oc = new OC(1, 1, 24000);   // sirf decode ke liye, speaker ko nahi chhuta
const els = [new Audio(), new Audio()];   // double buffer: agla tukda pehle se ready rehta hai
let audio = els[0], preIdx = -1;
let chunks = [], texts = [], cur = 0, generating = false, waiting = false, runId = 0, scrubbing = false, speed = 1;

function other() { return audio === els[0] ? els[1] : els[0]; }
function setStatus(m, e) { $("status").textContent = m; $("status").className = e ? "err" : ""; }
function fmt(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
function progress(p) { document.querySelector("#prog i").style.width = (p * 100) + "%"; }

function splitLong(p, max) {
  if (p.length <= max) return [p];
  const out = []; let buf = "";
  for (const w of p.split(/\s+/)) {
    if ((buf + " " + w).length > max && buf) { out.push(buf); buf = w; }
    else buf = buf ? buf + " " + w : w;
  }
  if (buf) out.push(buf);
  return out;
}

function split(text) {
  const parts = text.replace(/\r/g, "").split(/(?<=[।\.\?\!\n])\s*/)
    .map(s => s.trim()).filter(Boolean)
    .flatMap(s => splitLong(s, 200));
  const out = []; let buf = "";
  for (const p of parts) {
    if ((buf + " " + p).length > (out.length ? 220 : 90) && buf) { out.push(buf); buf = p; }
    else buf = buf ? buf + " " + p : p;
  }
  if (buf) out.push(buf);
  return out;
}

async function synthReq(text, voice, pitch) {
  const r = await fetch("/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: text, voice: voice, pitch: pitch })
  });
  if (!r.ok) throw new Error(await r.text());
  return await r.blob();
}
async function synth(text, voice, pitch) {
  try { return await synthReq(text, voice, pitch); }
  catch (e) { return await synthReq(text, voice, pitch); }
}

// MP3 mein seek karne par awaaz phat-ti hai (bit reservoir). Isliye har tukde ko
// PCM WAV bana ke bajate hain: seek bilkul saaf, duration exact, tukdon ke kinare ki chuppi trim.
function trimRange(ch, sr) {
  const th = 0.012;
  let s = 0, e = ch.length;
  while (s < e && Math.abs(ch[s]) < th) s++;
  while (e > s && Math.abs(ch[e - 1]) < th) e--;
  s = Math.max(0, s - Math.floor(0.04 * sr));
  e = Math.min(ch.length, e + Math.floor(0.22 * sr));
  if (e - s < sr * 0.1) { s = 0; e = ch.length; }
  return [s, e];
}

function encodeWav(ch, sr) {
  const n = ch.length;
  const ab = new ArrayBuffer(44 + n * 2);
  const v = new DataView(ab);
  const w = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const x = Math.max(-1, Math.min(1, ch[i]));
    v.setInt16(44 + i * 2, x < 0 ? x * 32768 : x * 32767, true);
  }
  return ab;
}

async function processChunk(blob) {
  const buf = await oc.decodeAudioData(await blob.arrayBuffer());
  const ch = buf.getChannelData(0), sr = buf.sampleRate;
  const r = trimRange(ch, sr);
  const part = ch.subarray(r[0], r[1]);
  const wav = new Blob([encodeWav(part, sr)], { type: "audio/wav" });
  return { url: URL.createObjectURL(wav), dur: part.length / sr };
}

function render() {
  const v = $("view"); v.innerHTML = "";
  texts.forEach((t, i) => {
    const s = document.createElement("span");
    s.textContent = t + " ";
    s.id = "c" + i;
    s.onclick = () => { if (chunks[i]) { waiting = false; playChunk(i, 0, true); } };
    v.appendChild(s);
  });
}

// sirf andar ka box scroll hota hai, poora page nahi uchhalta
function mark(i) {
  document.querySelectorAll("#view span.on").forEach(e => e.classList.remove("on"));
  const el = $("c" + i); if (!el) return;
  el.classList.add("on");
  const v = $("view");
  v.scrollTo({ top: Math.max(0, el.offsetTop - v.clientHeight / 3), behavior: "smooth" });
}

function totalKnown() { return chunks.reduce((a, c) => a + c.dur, 0); }
function before(i) { let s = 0; for (let k = 0; k < i; k++) s += chunks[k].dur; return s; }
function pos() { return before(cur) + (audio.currentTime || 0); }

let swTimer = null;
const LEAD = 0.10;   // agla tukda itna pehle shuru: beech ka atak khatam

// agla element pehle se muted chala ke decode/pipeline garam rakhte hain
function prime(o) {
  const t = o._pt = (o._pt || 0) + 1;
  o.muted = true;
  const fin = () => {
    if (o._pt !== t) return;
    o._pt = -1;
    if (o !== audio) { o.pause(); if (o.currentTime > 0.001) { try { o.currentTime = 0; } catch (e) {} } }
    o.muted = false;
  };
  const p = o.play();
  if (p && p.then) p.then(fin, fin); else fin();
}

function preload(i) {
  if (i >= chunks.length || preIdx === i) return;
  const o = other();
  o.pause();
  o.src = chunks[i].url;
  o.load();
  preIdx = i;
  prime(o);
}

function advance() {
  clearTimeout(swTimer);
  if (cur + 1 >= chunks.length) return false;
  if (preIdx !== cur + 1) { playChunk(cur + 1, 0, true); return true; }
  const o = other();
  o._pt = -1; o.muted = false;
  o.defaultPlaybackRate = speed; o.playbackRate = speed;
  if (o.currentTime > 0.001) { try { o.currentTime = 0; } catch (e) {} }
  audio = o; cur++; preIdx = -1;
  o.play().catch(() => {});
  mark(cur);
  preload(cur + 1);
  return true;
}

// tukde ke khatam hone se LEAD pehle agla shuru (ended event ka intezaar nahi)
function arm() {
  clearTimeout(swTimer);
  if (audio.paused || !chunks[cur] || preIdx !== cur + 1) return;
  const rem = (chunks[cur].dur - audio.currentTime - LEAD) / (audio.playbackRate || 1);
  swTimer = setTimeout(() => {
    if (audio.paused || audio.ended) return;
    if (chunks[cur].dur - audio.currentTime > 0.4) { arm(); return; }
    advance();
  }, Math.max(0, rem * 1000));
}

function playChunk(i, t, play) {
  clearTimeout(swTimer);
  cur = i;
  other()._pt = -1; other().muted = false;
  other().pause();
  audio.src = chunks[i].url;
  audio.defaultPlaybackRate = speed;
  audio.playbackRate = speed;
  if (t > 0) {
    audio.onloadedmetadata = () => { audio.onloadedmetadata = null; audio.currentTime = t; };
  } else {
    audio.onloadedmetadata = null;   // start par currentTime chhedna = glitch, isliye nahi
  }
  mark(i);
  if (play) audio.play().catch(() => {});
  if (preIdx !== i + 1) preIdx = -1;
  preload(i + 1);
}

function seekTo(g) {
  const tot = totalKnown();
  g = Math.min(Math.max(0, g), Math.max(0, tot - 0.05));
  const wasPlaying = !audio.paused || waiting;
  waiting = false;
  let acc = 0;
  for (let i = 0; i < chunks.length; i++) {
    if (g < acc + chunks[i].dur || i === chunks.length - 1) {
      if (i === cur && audio.src && audio.readyState >= 1) {
        audio.currentTime = g - acc;               // reload nahi: koi atak nahi
        if (wasPlaying && audio.paused) audio.play().catch(() => {});
      } else {
        playChunk(i, g - acc, wasPlaying);
      }
      return;
    }
    acc += chunks[i].dur;
  }
}

function onEnded() {
  if (this !== audio) return;
  if (cur + 1 < chunks.length) {
    advance();
  } else if (generating) {
    waiting = true;                      // agla tukda abhi ban raha hai
  } else {
    $("pp").innerHTML = ICON.play;
  }
}
function onPlay() { if (this === audio) { $("pp").innerHTML = ICON.pause; arm(); } }
function onPause() { if (this === audio && !this.ended && !waiting) { $("pp").innerHTML = ICON.play; clearTimeout(swTimer); } }
els.forEach(el => {
  el.preload = "auto";
  el.onended = onEnded; el.onplay = onPlay; el.onpause = onPause;
  el.ontimeupdate = function () { if (this === audio) { tick(); arm(); } };
});

function tick() {
  const tot = totalKnown();
  $("cur").textContent = fmt(pos());
  $("tot").textContent = fmt(tot) + (generating ? "+" : "");
  if (!scrubbing && tot) $("bar").value = Math.round(pos() / tot * 1000);
}

$("pp").onclick = () => {
  if (!chunks.length) return;
  if (waiting) { waiting = false; $("pp").innerHTML = ICON.play; return; }
  if (!audio.src) { playChunk(0, 0, true); return; }
  if (!audio.paused) { audio.pause(); return; }
  if (audio.ended) {
    if (cur + 1 < chunks.length) playChunk(cur + 1, 0, true);
    else if (!generating) playChunk(0, 0, true);
    else { waiting = true; $("pp").innerHTML = ICON.pause; }
  } else audio.play();
};
$("b10").onclick = () => seekTo(pos() - 10);
$("f10").onclick = () => seekTo(pos() + 10);
$("spd").onclick = e => {
  const b = e.target.closest("button"); if (!b) return;
  speed = parseFloat(b.dataset.s);
  els.forEach(el => { el.defaultPlaybackRate = speed; el.playbackRate = speed; });
  document.querySelectorAll("#spd button").forEach(x => x.classList.toggle("on", x === b));
};
$("bar").oninput = () => { scrubbing = true; $("cur").textContent = fmt($("bar").value / 1000 * totalKnown()); };
$("bar").onchange = () => { seekTo($("bar").value / 1000 * totalKnown()); scrubbing = false; };
$("pitch").oninput = () => { const v = parseInt($("pitch").value, 10); $("pv").textContent = (v > 0 ? "+" : "") + v + " Hz"; };

$("dl").onclick = () => {
  const blob = new Blob(chunks.map(c => c.blob), { type: "audio/mpeg" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "hindi-tts.mp3"; a.click();
};

async function generate(my, voice, pitch) {
  const n = texts.length;
  const res = new Array(n);
  let next = 0, pushed = 0, failed = null;

  function drain() {                       // tukde hamesha sahi order mein jodte hain
    while (pushed < n && res[pushed]) {
      chunks.push(res[pushed]);
      if (pushed === 0) playChunk(0, 0, true);
      if (waiting) { waiting = false; playChunk(chunks.length - 1, 0, true); }
      pushed++;
    }
    progress(pushed / n);
    setStatus("Ban raha hai " + pushed + "/" + n + " (" + PARALLEL + " saath)");
    preload(cur + 1);
    arm();
    tick();
  }

  async function lane() {
    while (!failed) {
      if (my !== runId) return;
      const i = next++;
      if (i >= n) return;
      try {
        const blob = await synth(texts[i], voice, pitch);
        const p = await processChunk(blob);
        if (my !== runId) { URL.revokeObjectURL(p.url); return; }
        res[i] = { blob: blob, url: p.url, dur: p.dur };
        drain();
      } catch (e) { failed = e; }
    }
  }

  await Promise.all(Array.from({ length: Math.min(PARALLEL, n) }, lane));
  if (failed) throw failed;
}

function setBusy(b) {
  const g = $("gen");
  g.classList.toggle("stop", b);
  g.innerHTML = b ? '<span class="spin"></span>Stop' : (chunks.length ? "Dobara Generate" : "Generate");
}

function stopGen() {
  runId++;                                   // chal rahe kaam ruk jaayenge
  generating = false;
  setBusy(false);
  setStatus("Roka gaya · " + chunks.length + " tukde ban chuke the");
  if (chunks.length) $("dl").disabled = false;
  if (waiting) { waiting = false; $("pp").innerHTML = ICON.play; }
  tick();
}

async function startGen() {
  const text = $("txt").value.trim();
  if (!text) return setStatus("Pehle text daalo", true);
  const my = ++runId;
  setBusy(true);
  setStatus("Shuru ho raha hai...");
  clearTimeout(swTimer);
  els.forEach(el => { el._pt = -1; el.muted = false; el.pause(); el.removeAttribute("src"); el.load(); });
  audio = els[0]; preIdx = -1;
  chunks.forEach(c => URL.revokeObjectURL(c.url));
  chunks = []; cur = 0; waiting = false;
  texts = split(text); render(); progress(0.04); tick();
  ["pp", "b10", "f10", "bar"].forEach(id => $(id).disabled = false);
  $("pp").innerHTML = ICON.play;
  $("bar").value = 0;
  $("dl").disabled = true;
  generating = true;
  setStatus("Pehla tukda ban raha hai (" + texts.length + " tukde)...");
  try {
    await generate(my, $("voice").value, parseInt($("pitch").value, 10) || 0);
    if (my !== runId) return;
    setStatus("Ho gaya · " + texts.length + " tukde · " + fmt(totalKnown()));
    $("dl").disabled = false;
  } catch (e) {
    if (my === runId) setStatus("Error: " + e.message, true);
  } finally {
    if (my === runId) {
      generating = false;
      setBusy(false);                        // button wapas: dobara generate kar sakte ho
      tick();
      if (waiting && audio.ended && cur + 1 >= chunks.length) { waiting = false; $("pp").innerHTML = ICON.play; }
    }
  }
}

$("gen").onclick = () => { generating ? stopGen() : startGen(); };
</script>
</body>
</html>
`;
