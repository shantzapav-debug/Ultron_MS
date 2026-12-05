/** Bundled static pages — kept in-module for serverless hosts. */

export const indexHtml = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>Ultron invite</title><link rel="stylesheet" href="/styles.css"/></head>
<body><main class="shell"><p class="brand">Ultron_MS</p><h1>Redeem your one-time invite</h1>
<p class="lede">Each invite code binds to the first email that redeems it. Others cannot reuse it. If you already redeemed, enter the same email + code again to resume — no new code needed.</p>
<form id="redeem"><label>Invite code<input name="code" autocomplete="off" required placeholder="Paste code"/></label>
<label>Your email<input name="email" type="email" required placeholder="you@example.com"/></label>
<button type="submit">Redeem &amp; continue</button></form>
<p id="status" class="status" hidden></p>
<p class="foot">Not a financial adviser · Research framing only</p></main>
<script>
const form=document.getElementById("redeem"); const status=document.getElementById("status");
form.addEventListener("submit",async(e)=>{e.preventDefault();status.hidden=false;status.textContent="Redeeming…";
const data=Object.fromEntries(new FormData(form).entries());
const res=await fetch("/api/redeem",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)});
const body=await res.json(); if(!res.ok){status.textContent=body.hint||body.error||"Could not redeem this code.";return;}
status.textContent=body.message; location.href="/chat";});
</script></body></html>
`;

export const chatHtml = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>Ask Ultron</title><link rel="stylesheet" href="/styles.css"/></head>
<body><main class="shell wide"><p class="brand">Ultron_MS</p><h1>Ask Ultron</h1><p id="who" class="lede">Checking invite session…</p>
<form id="ask"><label>Question<textarea name="message" rows="4" required placeholder="e.g. What is your opinion on Matangi Rubber IPO?"></textarea></label>
<button type="submit">Ask</button></form><pre id="out" class="out" hidden></pre>
<p class="foot"><a href="/">Redeem another invite</a> · Research only</p></main>
<script>
const who=document.getElementById("who"); const form=document.getElementById("ask"); const out=document.getElementById("out");
(async()=>{const res=await fetch("/api/me"); const body=await res.json();
if(!body.authenticated){who.textContent="No active invite session. Redeem a one-time code first."; form.hidden=true;return;}
who.textContent=body.ultronWired?\`Signed in as \${body.email}. Ultron Ask is live\${body.localAsk&&!body.remoteAsk?" (local decision pack)":""}.\`:\`Signed in as \${body.email}. Invite gate is live; Ultron Ask still needs wiring by the owner.\`;})();
form.addEventListener("submit",async(e)=>{e.preventDefault();out.hidden=false;out.textContent="Thinking…";
const data=Object.fromEntries(new FormData(form).entries());
const res=await fetch("/api/ask",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)});
const body=await res.json(); out.textContent=body.reply||body.error||JSON.stringify(body);});
</script></body></html>
`;

export const adminHtml = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>Ultron invite admin</title><link rel="stylesheet" href="/styles.css"/></head>
<body><main class="shell wide"><p class="brand">Ultron_MS · owner</p><h1>Mint one-time invites</h1>
<p class="lede">Codes are shown once. Share one code per friend. When they redeem, you see their email in the list — reshared codes fail.</p>
<form id="mint"><label>Admin secret<input name="adminSecret" type="password" required/></label>
<label>How many<input name="count" type="number" min="1" max="20" value="3"/></label>
<label>Label (optional)<input name="label" placeholder="friends-dec-2026"/></label>
<button type="submit">Mint codes</button></form>
<pre id="codes" class="out" hidden></pre>
<button id="listBtn" type="button" class="secondary">Refresh redemption list</button>
<pre id="list" class="out" hidden></pre></main>
<script>
let lastSecret=""; const codes=document.getElementById("codes"); const list=document.getElementById("list");
document.getElementById("mint").addEventListener("submit",async(e)=>{e.preventDefault();
const data=Object.fromEntries(new FormData(e.target).entries()); lastSecret=data.adminSecret; data.count=Number(data.count||1);
codes.hidden=false; codes.textContent="Minting…";
const res=await fetch("/api/admin/mint",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)});
codes.textContent=JSON.stringify(await res.json(),null,2);});
document.getElementById("listBtn").addEventListener("click",async()=>{
if(!lastSecret) lastSecret=prompt("Admin secret")||""; list.hidden=false; list.textContent="Loading…";
const res=await fetch("/api/admin/list",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({adminSecret:lastSecret})});
list.textContent=JSON.stringify(await res.json(),null,2);});
</script></body></html>
`;

export const stylesCss = `:root {
  --bg0: #0f1412;
  --bg1: #1a2420;
  --ink: #e8f0ea;
  --muted: #9bb0a3;
  --accent: #c4a35a;
  --line: #2c3b34;
  --danger: #d9796b;
  --font-display: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif;
  --font-body: "Segoe UI", "Helvetica Neue", sans-serif;
}
* { box-sizing: border-box; }
body {
  margin: 0; min-height: 100vh; color: var(--ink); font-family: var(--font-body);
  background:
    radial-gradient(1200px 600px at 10% -10%, #24352c 0%, transparent 55%),
    radial-gradient(900px 500px at 100% 0%, #3a2f18 0%, transparent 45%),
    linear-gradient(160deg, var(--bg0), var(--bg1));
}
.shell { width: min(520px, calc(100% - 2rem)); margin: 0 auto; padding: 4rem 0 3rem; }
.shell.wide { width: min(720px, calc(100% - 2rem)); }
.brand { letter-spacing: 0.18em; text-transform: uppercase; font-size: 0.75rem; color: var(--accent); margin: 0 0 1rem; }
h1 { font-family: var(--font-display); font-weight: 500; font-size: clamp(1.8rem, 4vw, 2.4rem); line-height: 1.15; margin: 0 0 0.75rem; }
.lede, .foot, .status { color: var(--muted); line-height: 1.5; }
label { display: grid; gap: 0.4rem; margin: 1rem 0; font-size: 0.9rem; }
input, textarea, button { font: inherit; }
input, textarea { width: 100%; border: 1px solid var(--line); background: rgba(0,0,0,0.25); color: var(--ink); border-radius: 10px; padding: 0.75rem 0.9rem; }
button { margin-top: 0.5rem; border: 0; border-radius: 999px; padding: 0.75rem 1.2rem; background: var(--accent); color: #1a1408; font-weight: 600; cursor: pointer; }
button.secondary { background: transparent; color: var(--ink); border: 1px solid var(--line); margin-top: 1rem; }
.out { margin-top: 1.25rem; padding: 1rem; border: 1px solid var(--line); border-radius: 12px; background: rgba(0,0,0,0.3); white-space: pre-wrap; overflow-wrap: anywhere; font-size: 0.85rem; }
.foot { margin-top: 2rem; font-size: 0.85rem; }
.foot a { color: var(--accent); }
.status { color: var(--danger); }
`;
