/* The search: every page, subject, resource and question, from the menu bar, with ⌘K or with /. */
(() => {
const D = window.MSTO || {}, U = window.MSTOUI || {}, root = document.documentElement;
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (s, c = document) => c.querySelector(s), $$ = (s, c = document) => [...c.querySelectorAll(s)];
const esc = U.esc || (s => String(s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c])));
const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const IDS = Object.keys(D.pages || {});
const pname = id => { if (id === "home") return "Home"; const h = $("#" + id + " h1"); return h ? (h.getAttribute("aria-label") || h.textContent).trim() : id; };

const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");
const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>';
// the button itself is in index.html, so the menu bar is its full width from the start
const kbtn = $("#kbtn"); if (!kbtn) return;
kbtn.setAttribute("aria-keyshortcuts", isMac ? "Meta+K" : "Control+K");
const pal = mk("div", "kpal", `<div class="kback" data-close></div><div class="kbox win" role="dialog" aria-modal="true" aria-labelledby="ktitle"><h2 class="sr" id="ktitle">Search</h2>
<div class="kin">${ICON}<input id="kq" type="text" role="combobox" aria-expanded="true" aria-controls="klist" aria-autocomplete="list" autocomplete="off" spellcheck="false"><button type="button" class="kx" data-close>Close</button></div>
<ul class="klist" id="klist" role="listbox" aria-label="Results"></ul></div>`);
pal.id = "kpal"; pal.hidden = true; document.body.appendChild(pal);
const input = $("#kq", pal), list = $("#klist", pal);
// a phone or a slim window has no room for the long hint
const wide = matchMedia("(min-width:600px)"), hint = () => { input.placeholder = wide.matches ? "Search pages, subjects, resources and questions" : "Search ISO"; };
hint(); wide.addEventListener("change", hint);
// accents, dashes and the invisible joiner in "K–12" don't count when searching
const norm = s => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f\u2060]/g, "").replace(/–/g, "-");
const KIND = {Pages: "page", Subjects: "subject", Resources: "resource", Questions: "question"};
let IDX = null, res = [], act = 0, opener = null;
const openFaq = i => {
  const go = () => { const it = $$("#faqlist .faq-item")[i]; if (!it) return; if (!it.classList.contains("open")) $(".q", it).click();
    setTimeout(() => U.glide(it, Math.max(24, (innerHeight - 90 - it.offsetHeight) / 2)), 80); };
  if ((($(".page.active") || {}).id) === "faq") return go();
  document.addEventListener("msto:page", function once(e) { if (e.detail !== "faq") return; document.removeEventListener("msto:page", once); setTimeout(go, 200); });
  U.go("#faq");
};
const index = () => {
  const out = [];
  // what each page has, in a few words
  const HAS = {home: "Start here", mission: "Why we exist, and every subject we tutor", team: "Our officers", tutors: "Find a tutor", resources: "Free study sites we like", book: "Pick a day and time", map: "Madison in 3D, with the places we serve",
    faq: "Quick answers to common questions", safety: "What to expect from a session", news: "What’s coming up", terms: "The rules for using ISO", privacy: "How we use your information", contact: "Write to us"};
  IDS.forEach(id => out.push({k: "Pages", t: pname(id), d: HAS[id] || "", go: () => U.go("#" + id)}));
  [["Student Sign-In", "Your sessions, and the tutors near you", "account/?as=student"], ["Tutor Sign-In", "Your card, your sessions and your service hours", "account/?as=tutor"],
    ["Officer Sign-In", "For ISO officers", "officers/"]].forEach(([t, d, to]) => out.push({k: "Pages", t, d, go: () => { location.href = to; }}));
  (D.subjects || []).forEach(s => out.push({k: "Subjects", t: s.n, d: s.g + " · " + s.t,
    go: () => { document.dispatchEvent(new CustomEvent("msto:prefill", {detail: {type: "Tutoring Session", subject: s.n}})); U.go("#book"); }}));
  (D.resources || []).forEach(r => out.push({k: "Resources", t: r.t, d: r.s + " · " + r.d, go: () => window.open(r.u, "_blank", "noopener")}));
  (D.faq || []).forEach(([q, a], i) => out.push({k: "Questions", t: q, d: String(a).replace(/<[^>]+>/g, ""), go: () => openFaq(i)}));
  return out;
};
const search = q => {
  const toks = norm(q).split(/\s+/).filter(Boolean);
  if (!toks.length) return IDX.filter(x => x.k === "Pages");
  return IDX.map(x => {
    const T = norm(x.t), Dd = norm(x.d), words = T.split(/[\s/–.-]+/); let sc = 0;
    for (const k of toks) { if (T.startsWith(k)) sc += 4; else if (words.some(w => w.startsWith(k))) sc += 3; else if (T.includes(k)) sc += 2; else if (Dd.includes(k)) sc += .6; else return null; }
    return {x, sc};
  }).filter(Boolean).sort((a, b) => b.sc - a.sc).map(r => r.x);
};
const setAct = i => {
  const opts = $$(".kopt", list);
  if (!opts.length) { input.removeAttribute("aria-activedescendant"); return; }
  act = (i + opts.length) % opts.length;
  opts.forEach((o, j) => o.setAttribute("aria-selected", j === act ? "true" : "false"));
  input.setAttribute("aria-activedescendant", opts[act].id); opts[act].scrollIntoView({block: "nearest"});
};
const render = () => {
  const q = input.value.trim(), r = search(q); let html = ""; res = [];
  ["Pages", "Subjects", "Resources", "Questions"].forEach(k => {
    const g = r.filter(x => x.k === k).slice(0, q ? 5 : 16); if (!g.length) return;
    html += `<li class="kgrp" role="presentation" aria-hidden="true">${k}</li>`;
    g.forEach(x => { const i = res.length; res.push(x);
      html += `<li class="kopt" role="option" id="ko${i}" data-i="${i}" aria-selected="false" aria-label="${esc(x.t)}, ${KIND[k]}"><b>${esc(x.t)}</b><small>${esc(x.d)}</small></li>`; });
  });
  list.innerHTML = html || `<li class="knone" role="presentation">No matches. Try a subject like “algebra” or a page like “map”.</li>`;
  setAct(0);
};
const open = () => {
  if (!pal.hidden) return; if (!IDX) IDX = index();
  opener = document.activeElement; pal.hidden = false; root.style.overflow = "hidden"; kbtn.setAttribute("aria-expanded", "true");
  input.value = ""; render(); requestAnimationFrame(() => input.focus());
};
const close = stay => {
  if (pal.hidden) return; pal.hidden = true; root.style.overflow = ""; kbtn.setAttribute("aria-expanded", "false");
  if (stay !== true && opener && opener.focus && document.contains(opener)) opener.focus({preventScroll: true});
};
const choose = i => { const x = res[i]; if (!x) return; close(); x.go(); };
kbtn.addEventListener("click", open);
pal.addEventListener("click", e => { if (e.target.closest("[data-close]")) return close(); const o = e.target.closest(".kopt"); if (o) choose(+o.dataset.i); });
list.addEventListener("pointermove", e => { const o = e.target.closest(".kopt"); if (o && +o.dataset.i !== act) setAct(+o.dataset.i); });
pal.addEventListener("mousedown", e => { if (e.target !== input) e.preventDefault(); }); // a click in the box leaves you typing
document.addEventListener("msto:page", () => close(true)); // Back, while it's open
input.addEventListener("input", render);
input.addEventListener("keydown", e => {
  if (e.key === "ArrowDown") { e.preventDefault(); setAct(act + 1); }
  else if (e.key === "ArrowUp") { e.preventDefault(); setAct(act - 1); }
  else if (e.key === "Enter") { e.preventDefault(); choose(act); }
  else if (e.key === "Escape") { e.preventDefault(); close(); }
  else if (e.key === "Tab") e.preventDefault();
});
document.addEventListener("keydown", e => {
  if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") { e.preventDefault(); pal.hidden ? open() : close(); return; }
  if (e.key === "/" && pal.hidden && !e.metaKey && !e.ctrlKey && !e.altKey) {
    const t = e.target; if (t.closest && t.closest("input,textarea,select,[contenteditable],.modal")) return;
    e.preventDefault(); open();
  }
});
})();
