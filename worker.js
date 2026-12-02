// Hindi TTS: Cloudflare Worker (website + Edge TTS proxy), single file
const TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const VER = "1-130.0.2849.68";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0";
const VOICES = ["hi-IN-MadhurNeural", "hi-IN-SwaraNeural"];

async function gec() {
  let t = Math.floor(Date.now() / 1000) + 11644473600;
  t -= t % 300;
  t *= 1e7;
  const buf = new TextEncoder().encode(t.toFixed(0) + TOKEN);
  const h = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

const rid = () => crypto.randomUUID().replaceAll("-", "");
const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

async function synthOnce(text, voice) {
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
    const timer = setTimeout(() => { try { ws.close(); } catch (e) {} reject(new Error("Timeout")); }, 25000);
    const done = (err, data) => { clearTimeout(timer); err ? reject(err) : resolve(data); };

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
    ws.send("X-Timestamp:" + ts() + "\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n" +
      '{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}\r\n');
    ws.send("X-RequestId:" + rid() + "\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:" + ts() + "Z\r\nPath:ssml\r\n\r\n" +
      "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='hi-IN'><voice name='" + voice +
      "'><prosody pitch='+0Hz' rate='+0%' volume='+0%'>" + esc(text) + "</prosody></voice></speak>");
  });
}

async function synth(text, voice) {
  try { return await synthOnce(text, voice); }
  catch (e) { return await synthOnce(text, voice); }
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
      if (!text) return new Response("Text khali hai", { status: 400 });
      try {
        const audio = await synth(text, voice);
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
header{display:flex;align-items:center;gap:10px;margin:6px 0 18px}
.logo{width:34px;height:34px;border-radius:10px;background:linear-gradient(135deg,var(--a1),var(--a2));display:grid;place-items:center;font-size:18px}
h1{font-size:19px;margin:0;font-weight:650;letter-spacing:.2px}
h1 small{display:block;font-size:12px;color:var(--mut);font-weight:400;margin-top:2px}
.card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:14px;margin-bottom:14px}
textarea{width:100%;height:160px;background:transparent;color:var(--fg);border:0;outline:0;resize:vertical;font-size:19px;line-height:1.7;font-family:inherit}
textarea::placeholder{color:#4a4a52}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
select{background:#141417;color:var(--fg);border:1px solid var(--line);border-radius:12px;padding:11px 14px;font-size:15px;font-family:inherit;outline:0}
.btn{border:0;border-radius:12px;padding:12px 20px;font-size:15px;font-weight:600;cursor:pointer;font-family:inherit}
.primary{background:linear-gradient(135deg,var(--a1),var(--a2));color:#000}
.ghost{background:#141417;color:var(--fg);border:1px solid var(--line)}
.btn:disabled{opacity:.35;cursor:default}
.grow{flex:1}
#status{color:var(--mut);font-size:13px;margin-top:10px;min-height:17px;white-space:pre-wrap}
#status.err{color:#ff7b7b}
#prog{height:3px;background:#141417;border-radius:3px;margin-top:8px;overflow:hidden}
#prog i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--a1),var(--a2));transition:width .3s}
input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:5px;border-radius:5px;background:#1b1b20;outline:0;margin:6px 0}
input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;border-radius:50%;background:#fff;border:0}
input[type=range]::-moz-range-thumb{width:18px;height:18px;border-radius:50%;background:#fff;border:0}
.time{display:flex;justify-content:space-between;color:var(--mut);font-size:12px;font-variant-numeric:tabular-nums}
.ctl{display:flex;justify-content:center;align-items:center;gap:22px;margin:14px 0 6px}
.sk{width:56px;height:56px;border-radius:50%;background:#141417;border:1px solid var(--line);color:var(--fg);font-size:14px;font-weight:600;cursor:pointer}
.sk:disabled{opacity:.35}
.pl{width:76px;height:76px;border-radius:50%;border:0;background:#fff;color:#000;font-size:28px;cursor:pointer;box-shadow:0 0 30px rgba(130,140,255,.25)}
.pl:disabled{opacity:.35}
.spd{display:flex;justify-content:center;gap:8px;margin-top:12px;flex-wrap:wrap}
.spd button{background:#141417;color:var(--mut);border:1px solid var(--line);border-radius:999px;padding:7px 14px;font-size:13px;cursor:pointer}
.spd button.on{color:#000;background:#fff;border-color:#fff}
#view{font-size:22px;line-height:2;max-height:42vh;overflow:auto;color:#b9b9c2}
#view span{padding:3px 4px;border-radius:8px;cursor:pointer;transition:background .2s,color .2s}
#view span.on{background:var(--hl);color:#fff}
#view:empty::before{content:"टेक्स्ट यहाँ दिखेगा";color:#3a3a42;font-size:16px}
</style>
</head>
<body>
<header>
  <div class="logo">🎙️</div>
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
  <div id="prog"><i></i></div>
  <div id="status"></div>
</div>

<div class="card">
  <input type="range" id="bar" min="0" max="1000" value="0" disabled>
  <div class="time"><span id="cur">0:00</span><span id="tot">0:00</span></div>
  <div class="ctl">
    <button class="sk" id="b10" disabled>⟲ 10</button>
    <button class="pl" id="pp" disabled>▶</button>
    <button class="sk" id="f10" disabled>10 ⟳</button>
  </div>
  <div class="spd" id="spd">
    <button data-s="0.75">0.75x</button>
    <button data-s="1" class="on">1x</button>
    <button data-s="1.25">1.25x</button>
    <button data-s="1.5">1.5x</button>
    <button data-s="2">2x</button>
  </div>
  <div class="row" style="justify-content:center;margin-top:14px">
    <button class="btn ghost" id="dl" disabled>⬇ MP3 download</button>
  </div>
</div>

<div class="card"><div id="view"></div></div>

<script>
const $ = id => document.getElementById(id);
const audio = new Audio();
const ac = new (window.AudioContext || window.webkitAudioContext)();
let chunks = [], texts = [], cur = 0, generating = false, waiting = false, runId = 0, scrubbing = false, speed = 1;

function setStatus(m, e) { $("status").textContent = m; $("status").className = e ? "err" : ""; }
function fmt(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
function progress(p) { document.querySelector("#prog i").style.width = (p * 100) + "%"; }

function split(text) {
  const parts = text.replace(/\r/g, "").split(/(?<=[।\.\?\!\n])\s*/).map(s => s.trim()).filter(Boolean);
  const out = []; let buf = "";
  for (const p of parts) {
    if ((buf + " " + p).length > 220 && buf) { out.push(buf); buf = p; }
    else buf = buf ? buf + " " + p : p;
  }
  if (buf) out.push(buf);
  return out;
}

async function synth(text, voice) {
  const r = await fetch("/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: text, voice: voice })
  });
  if (!r.ok) throw new Error(await r.text());
  return await r.blob();
}

async function duration(blob) {
  const d = await ac.decodeAudioData(await blob.arrayBuffer());
  return d.duration;
}

function render() {
  const v = $("view"); v.innerHTML = "";
  texts.forEach((t, i) => {
    const s = document.createElement("span");
    s.textContent = t + " ";
    s.id = "c" + i;
    s.onclick = () => { if (chunks[i]) playChunk(i, 0, true); };
    v.appendChild(s);
  });
}

function totalKnown() { return chunks.reduce((a, c) => a + c.dur, 0); }
function before(i) { let s = 0; for (let k = 0; k < i; k++) s += chunks[k].dur; return s; }
function pos() { return before(cur) + (audio.currentTime || 0); }

function playChunk(i, t, play) {
  cur = i;
  audio.src = chunks[i].url;
  audio.playbackRate = speed;
  audio.onloadedmetadata = () => { audio.currentTime = t || 0; audio.playbackRate = speed; };
  document.querySelectorAll("#view span.on").forEach(e => e.classList.remove("on"));
  const el = $("c" + i); el.classList.add("on");
  el.scrollIntoView({ block: "nearest", behavior: "smooth" });
  if (play) audio.play().catch(() => {});
}

function seekTo(g) {
  const tot = totalKnown();
  g = Math.min(Math.max(0, g), Math.max(0, tot - 0.05));
  let acc = 0;
  for (let i = 0; i < chunks.length; i++) {
    if (g < acc + chunks[i].dur || i === chunks.length - 1) {
      playChunk(i, g - acc, !audio.paused);
      return;
    }
    acc += chunks[i].dur;
  }
}

audio.onended = () => {
  if (cur + 1 < chunks.length) playChunk(cur + 1, 0, true);
  else if (generating) { waiting = true; }
  else $("pp").textContent = "▶";
};
audio.onplay = () => { $("pp").textContent = "⏸"; };
audio.onpause = () => { if (!waiting) $("pp").textContent = "▶"; };
audio.ontimeupdate = tick;
function tick() {
  const tot = totalKnown();
  $("cur").textContent = fmt(pos());
  $("tot").textContent = fmt(tot) + (generating ? "+" : "");
  if (!scrubbing && tot) $("bar").value = Math.round(pos() / tot * 1000);
}

$("pp").onclick = () => {
  if (!chunks.length) return;
  if (!audio.src) playChunk(0, 0, true);
  else if (audio.paused) {
    if (audio.ended && cur === chunks.length - 1 && !generating) playChunk(0, 0, true);
    else audio.play();
  } else audio.pause();
};
$("b10").onclick = () => seekTo(pos() - 10);
$("f10").onclick = () => seekTo(pos() + 10);
$("spd").onclick = e => {
  const b = e.target.closest("button"); if (!b) return;
  speed = parseFloat(b.dataset.s);
  audio.playbackRate = speed;
  document.querySelectorAll("#spd button").forEach(x => x.classList.toggle("on", x === b));
};
$("bar").oninput = () => { scrubbing = true; $("cur").textContent = fmt($("bar").value / 1000 * totalKnown()); };
$("bar").onchange = () => { seekTo($("bar").value / 1000 * totalKnown()); scrubbing = false; };

$("dl").onclick = () => {
  const blob = new Blob(chunks.map(c => c.blob), { type: "audio/mpeg" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "hindi-tts.mp3"; a.click();
};

$("gen").onclick = async () => {
  const text = $("txt").value.trim();
  if (!text) return setStatus("Pehle text daalo", true);
  const my = ++runId;
  audio.pause(); audio.removeAttribute("src");
  chunks.forEach(c => URL.revokeObjectURL(c.url));
  chunks = []; cur = 0; waiting = false;
  texts = split(text); render(); progress(0);
  ["pp", "b10", "f10", "bar"].forEach(id => $(id).disabled = false);
  $("dl").disabled = true;
  generating = true;
  const voice = $("voice").value;
  try {
    await ac.resume();
    for (let i = 0; i < texts.length; i++) {
      if (my !== runId) return;
      setStatus("Ban raha hai " + (i + 1) + "/" + texts.length + "...");
      const blob = await synth(texts[i], voice);
      const dur = await duration(blob);
      if (my !== runId) return;
      chunks.push({ blob: blob, url: URL.createObjectURL(blob), dur: dur });
      progress((i + 1) / texts.length);
      if (i === 0) playChunk(0, 0, false);
      if (waiting) { waiting = false; playChunk(chunks.length - 1, 0, true); }
      tick();
    }
    setStatus("Ho gaya · " + texts.length + " tukde · " + fmt(totalKnown()));
    $("dl").disabled = false;
  } catch (e) {
    setStatus("Error: " + e.message, true);
  } finally {
    if (my === runId) { generating = false; tick(); }
  }
};
</script>
</body>
</html>`;
