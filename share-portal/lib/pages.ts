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
<form id="ask" class="ask-form"><label>Question<textarea name="message" rows="3" required placeholder="e.g. Best IPOs to apply in the upcoming week?"></textarea></label>
<button type="submit">Ask</button></form>
<div id="out" class="report" hidden></div>
<p class="foot"><a href="/">Redeem / resume invite</a> · Research only · Not advice</p></main>
<script>
const who=document.getElementById("who");
const form=document.getElementById("ask");
const out=document.getElementById("out");

function esc(s){
  return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}
function inline(s){
  const held=[];
  let t=esc(s).replace(/\\[([^\\]]+)\\]\\((https?:[^)\\s]+)\\)/g,(_,label,url)=>{
    held.push('<a href="'+url+'" target="_blank" rel="noopener">'+label+"</a>");
    return "\\0L"+(held.length-1)+"\\0";
  });
  t=t.replace(/(https?:\\/\\/[^\\s<"']+)/g,(url)=>{
    held.push('<a href="'+url+'" target="_blank" rel="noopener">'+url+"</a>");
    return "\\0L"+(held.length-1)+"\\0";
  });
  t=t.replace(/\\*\\*([^*]+)\\*\\*/g,"<strong>$1</strong>").replace(/\\*([^*]+)\\*/g,"<em>$1</em>");
  return t.replace(/\\0L(\\d+)\\0/g,(_,i)=>held[Number(i)]);
}
function renderReply(text){
  const lines=String(text||"").split(/\\n/);
  let html=""; let list=[]; let inCard=false;
  const flushList=()=>{ if(!list.length) return; html+="<ul>"+list.map(i=>"<li>"+inline(i)+"</li>").join("")+"</ul>"; list=[]; };
  const closeCard=()=>{ if(!inCard) return; flushList(); html+="</article>"; inCard=false; };
  for(const raw of lines){
    const line=raw.replace(/\\s+$/,"");
    if(!line.trim()){ flushList(); continue; }
    if(/^###\\s+/.test(line)){
      closeCard();
      html+='<article class="ipo-card"><h3>'+inline(line.replace(/^###\\s+/,""))+'</h3>';
      inCard=true; continue;
    }
    if(/^##\\s+/.test(line)){
      closeCard();
      html+="<h2>"+inline(line.replace(/^##\\s+/,""))+"</h2>"; continue;
    }
    if(/^#\\s+/.test(line)){
      closeCard();
      html+="<h2 class='report-title'>"+inline(line.replace(/^#\\s+/,""))+"</h2>"; continue;
    }
    if(/^[•\\-]\\s+/.test(line) || /^\\d+\\.\\s+/.test(line)){
      list.push(line.replace(/^[•\\-]\\s+/,"").replace(/^\\d+\\.\\s+/,"")); continue;
    }
    flushList();
    if(/^Asked:|^Nifty |^Open now:|^Sources:|^Note:/.test(line)){
      html+='<p class="meta-line">'+inline(line)+"</p>"; continue;
    }
    if(/^Ultron_MS/.test(line)){
      html+='<p class="report-kicker">'+inline(line)+"</p>"; continue;
    }
    html+="<p>"+inline(line)+"</p>";
  }
  closeCard();
  flushList();
  return html || "<p>No reply.</p>";
}

(async()=>{
  const res=await fetch("/api/me"); const body=await res.json();
  if(!body.authenticated){who.textContent="No active invite session. Redeem a one-time code first.";form.hidden=true;return;}
  who.textContent=body.ultronWired?\`Signed in as \${body.email}. Ultron Ask is live\${body.localAsk&&!body.remoteAsk?" (local decision pack)":""}.\`:\`Signed in as \${body.email}. Invite gate is live; Ultron Ask still needs wiring by the owner.\`;
})();

form.addEventListener("submit",async(e)=>{
  e.preventDefault();
  out.hidden=false;
  out.className="report loading";
  out.innerHTML='<p class="thinking">Researching markets…</p>';
  const data=Object.fromEntries(new FormData(form).entries());
  const res=await fetch("/api/ask",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)});
  const body=await res.json();
  out.className="report";
  if(!res.ok && !body.reply){ out.innerHTML='<p class="status">'+(esc(body.error||"Ask failed"))+"</p>"; return; }
  out.innerHTML=renderReply(body.reply||body.error||JSON.stringify(body));
});
</script></body></html>
`;

export const adminHtml = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>Ultron invite admin</title><link rel="stylesheet" href="/styles.css"/></head>
<body><main class="shell wide"><p class="brand">Ultron_MS · owner</p><h1>Mint one-time invites</h1>
<p class="lede">Codes are shown once. Share one code per person. When they redeem, you see their email in the list — reshared codes fail.</p>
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
  --bg0: #0c1210;
  --bg1: #162019;
  --ink: #eef4ef;
  --muted: #9aaf9f;
  --accent: #d0b36a;
  --accent-dim: rgba(208,179,106,0.14);
  --line: #2a3a31;
  --card: rgba(18, 28, 23, 0.92);
  --danger: #e08a7a;
  --ok: #7dcea0;
  --font-display: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif;
  --font-body: "Segoe UI", "Helvetica Neue", sans-serif;
}
* { box-sizing: border-box; }
body {
  margin: 0; min-height: 100vh; color: var(--ink); font-family: var(--font-body);
  background:
    radial-gradient(1100px 520px at 8% -8%, #24382c 0%, transparent 55%),
    radial-gradient(900px 480px at 100% 0%, #3a3018 0%, transparent 42%),
    linear-gradient(165deg, var(--bg0), var(--bg1));
}
.shell { width: min(520px, calc(100% - 2rem)); margin: 0 auto; padding: 3.5rem 0 3rem; }
.shell.wide { width: min(840px, calc(100% - 2rem)); }
.brand { letter-spacing: 0.2em; text-transform: uppercase; font-size: 0.72rem; color: var(--accent); margin: 0 0 0.85rem; }
h1 { font-family: var(--font-display); font-weight: 500; font-size: clamp(1.85rem, 4vw, 2.55rem); line-height: 1.12; margin: 0 0 0.7rem; }
.lede, .foot, .status { color: var(--muted); line-height: 1.55; }
label { display: grid; gap: 0.4rem; margin: 1rem 0; font-size: 0.9rem; }
input, textarea, button { font: inherit; }
input, textarea {
  width: 100%; border: 1px solid var(--line); background: rgba(0,0,0,0.28);
  color: var(--ink); border-radius: 12px; padding: 0.8rem 0.95rem;
}
textarea { resize: vertical; min-height: 5.5rem; }
button {
  margin-top: 0.35rem; border: 0; border-radius: 999px; padding: 0.8rem 1.35rem;
  background: var(--accent); color: #1a1408; font-weight: 650; cursor: pointer;
}
button.secondary { background: transparent; color: var(--ink); border: 1px solid var(--line); margin-top: 1rem; }
.ask-form { margin-bottom: 0.5rem; }
.out {
  margin-top: 1.25rem; padding: 1rem; border: 1px solid var(--line); border-radius: 12px;
  background: rgba(0,0,0,0.3); white-space: pre-wrap; overflow-wrap: anywhere; font-size: 0.85rem;
}
.report {
  margin-top: 1.4rem; padding: 1.15rem 1.2rem 1.35rem; border: 1px solid var(--line);
  border-radius: 18px; background: linear-gradient(180deg, rgba(22,32,27,0.95), rgba(12,18,15,0.88));
  box-shadow: 0 18px 50px rgba(0,0,0,0.28);
}
.report.loading { opacity: 0.85; }
.report .thinking { color: var(--accent); margin: 0.4rem 0; }
.report-kicker {
  margin: 0 0 0.85rem; font-size: 0.72rem; letter-spacing: 0.14em; text-transform: uppercase; color: var(--accent);
}
.report h2 {
  font-family: var(--font-display); font-weight: 500; font-size: 1.2rem; margin: 1.35rem 0 0.65rem;
  padding-top: 0.85rem; border-top: 1px solid var(--line); color: #f3ead2;
}
.report h2:first-of-type { border-top: 0; padding-top: 0; margin-top: 0.4rem; }
.report h2.report-title { font-size: 1.35rem; border-top: 0; }
.report p { margin: 0.45rem 0; line-height: 1.55; color: #d7e3da; font-size: 0.95rem; }
.report .meta-line { color: var(--muted); font-size: 0.88rem; margin: 0.25rem 0; }
.report ul { margin: 0.35rem 0 0.7rem; padding-left: 1.05rem; color: #d7e3da; list-style: none; }
.report li {
  margin: 0.34rem 0; line-height: 1.5; position: relative; padding-left: 0.85rem;
}
.report li::before {
  content: ""; position: absolute; left: 0; top: 0.62em; width: 5px; height: 5px;
  border-radius: 50%; background: var(--accent); opacity: 0.75;
}
.report li strong { color: #f0e6c8; font-weight: 650; }
.report a { color: var(--accent); text-decoration: none; border-bottom: 1px solid rgba(208,179,106,0.35); }
.report a:hover { border-bottom-color: var(--accent); }
.ipo-card {
  margin: 0.95rem 0 1.1rem; padding: 1.05rem 1.1rem 1.1rem; border-radius: 14px;
  border: 1px solid var(--line); background: var(--card);
  background-image: linear-gradient(135deg, var(--accent-dim), transparent 42%);
  transition: border-color 160ms ease, transform 160ms ease;
}
.ipo-card:hover { border-color: rgba(208,179,106,0.45); transform: translateY(-1px); }
.ipo-card h3 {
  font-family: var(--font-display); font-weight: 500; font-size: 1.18rem; margin: 0 0 0.7rem; color: #f7efd8;
  letter-spacing: 0.01em;
}
.ipo-card ul { margin: 0.15rem 0 0; }
.ipo-card li { color: #dbe7df; font-size: 0.92rem; }
.foot { margin-top: 2rem; font-size: 0.85rem; }
.foot a { color: var(--accent); }
.status { color: var(--danger); }
@media (max-width: 640px) {
  .shell.wide { width: min(100% - 1.25rem, 840px); }
  .report, .ipo-card { border-radius: 14px; }
}
`;
