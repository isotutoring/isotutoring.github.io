/* ISO page tools: subject finder, subject grid, team, resources, FAQ, news, terms, booking, contact, map. */
{
const D = window.MSTO || {}, U = window.MSTOUI;
const {$, $$, esc} = U, touch = matchMedia("(pointer:coarse)"), soft = (change, turn) => U.melt("swap", change, false, turn), answered = change => U.melt("swap", change, true); // a click's change melts in, and so does what comes back (press.js)
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const ic = id => `<svg class="ic" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const SUBJ = D.subjects || [];
const SYM = {"Reading":"Rd","Writing":"Wr","U.S. History":"Uh","World History":"Wh","Economics":"Ec","Spanish":"Sp","French":"Fr","Biology":"Bi","Chemistry":"Ch","Physics":"Ph","Environmental Science":"Es","Pre-Algebra":"Pa","Algebra":"Al","Geometry":"Ge","Trigonometry":"Tr","Precalculus":"Pc","Calculus":"Ca"};
const sym = s => SYM[s.n] || s.n.slice(0, 2);
// Families, colour-coded the way a periodic table groups elements.
const FK = {"English":"english","Social Studies":"social","Languages":"languages","Science":"science","Math":"math","Coding":"coding","Test Prep":"testprep","Local":"local","For Tutors":"tutors"};
const fc = g => `--fc:var(--f-${FK[g] || "none"})`;
const RSYM = {"Math":"Ma","Science":"Sc","English":"En","Social Studies":"So","Languages":"La","Coding":"Co","Test Prep":"Tp","Local":"Lo","For Tutors":"Tu"};
const RESALL = D.resources || [];
// the Tutors page draws a subject's open spot with the same symbol and family colour
if (U) U.subjectLook = name => { const s = SUBJ.find(x => x.n === name); return s ? {sym: sym(s), color: `var(--f-${FK[s.g] || "none"})`} : {sym: String(name).slice(0, 2), color: "var(--muted)"}; };
const tile = (s, tag = "div", extra = "") => `<${tag} class="el${s.d === "STEM" ? " stem" : ""}" data-f="${FK[s.g]}" style="${fc(s.g)}"${extra}><span class="top"><span>${SUBJ.indexOf(s) + 1}</span><span>${esc(s.g)}</span></span><span class="sym">${esc(sym(s))}</span><span class="nm">${esc(s.n)}</span></${tag}>`;
// booking a subject opens the Book page with it already chosen
const bookSubject = name => { document.dispatchEvent(new CustomEvent("msto:prefill", {detail: {type: "Tutoring Session", subject: name}})); U.go("#book"); };

/* ---------- subject finder ---------- */
let dept = "All", query = "", picked = SUBJ.find(s => s.n === "Algebra") || SUBJ[0];
function matches() {
  const q = query.trim().toLowerCase();
  return SUBJ.filter(s => (dept === "All" || s.d === dept) && (!q || (s.n + " " + s.g + " " + s.d + " " + s.t).toLowerCase().includes(q)));
}
function drawList() {
  const list = matches();
  if (list.length && !list.includes(picked)) picked = list[0];
  $("#subjlist").innerHTML = list.length ? list.map(s => `<button type="button" class="srow" role="option" aria-selected="${s === picked}" data-n="${esc(s.n)}"><span>${esc(s.n)}</span><small style="${fc(s.g)}"><i class="fd"></i>${esc(s.g)}</small></button>`).join("")
    : `<p class="empty">No subject matches “${esc(query)}”. Try a broader word, or <a href="#contact">ask us</a>.</p>`;
  if (list.length) drawCard();
}
// each subject bonds with the resources of its family
function bondTo(s) {
  const rs = RESALL.filter(r => r.s === s.g); if (!rs.length) return "";
  const nm = rs.map(r => r.t), more = nm.length > 2 ? `${nm[0]}, ${nm[1]} and ${nm.length - 2} more` : nm.join(" and ");
  return `<a class="bond" href="#resources" data-res="${esc(s.g)}" style="${fc(s.g)}"><span class="mel" aria-hidden="true">${esc(RSYM[s.g] || s.g.slice(0, 2))}</span><span class="bt"><b>Bonds with ${rs.length} ${esc(s.g)} Resources</b><small>${esc(more)}</small></span></a>`;
}
function drawCard() {
  const s = picked; if (!s) return;
  $("#excard").innerHTML = tile(s) + `<p>${esc(s.t)}</p><div class="actions"><button type="button" class="btn" id="exbook">Book ${esc(s.n)}</button><a class="btn ghost" href="#mission">All Subjects</a></div>` + bondTo(s);
  $("#exbook").addEventListener("click", () => bookSubject(s.n));
}
$("#q").addEventListener("input", e => { query = e.target.value; drawList(); });
{ // a slim window has room for one example only
  const slim = matchMedia("(max-width:359px)"), hint = () => { $("#q").placeholder = slim.matches ? "Try “equations”" : "Try “essay” or “equations”"; };
  hint(); slim.addEventListener("change", hint);
}
$("#dept").addEventListener("click", e => {
  const b = e.target.closest(".chip"); if (!b || b.dataset.d === dept) return;
  soft(() => { dept = b.dataset.d; $$("#dept .chip").forEach(x => x.setAttribute("aria-pressed", x === b)); drawList(); }, "sort");
});
$("#subjlist").addEventListener("click", e => {
  const b = e.target.closest(".srow"); if (!b || b.dataset.n === picked.n) return;
  const to = SUBJ.find(s => s.n === b.dataset.n);
  soft(() => { picked = to; $$("#subjlist .srow").forEach(x => x.setAttribute("aria-selected", x === b)); drawCard(); }, SUBJ.indexOf(to) > SUBJ.indexOf(picked) ? "down" : "up");
});
drawList();

/* ---------- a few subjects float on the lake under the opening words, from different families. A press on one takes you to it in the finder. It's the same
   list as there, so keys and screen readers skip this one. Phones show the first few, in a row (sections.css) ---------- */
{
  const FLOAT = [["Algebra", 4, 14], ["Biology", 43, 9], ["Writing", 76, 17], ["Spanish", 21, 38], ["Calculus", 58, 43], ["U.S. History", 0, 66], ["Physics", 40, 72], ["Chemistry", 72, 70]]; // name, and where on the water: left and top, in %
  const box = $("#buoys");
  box.innerHTML = FLOAT.filter(([n]) => SUBJ.some(s => s.n === n)).map(([n, x, y], i) => `<button type="button" class="buoy" tabindex="-1" data-n="${esc(n)}" style="--x:${x}%;--y:${y}%;--i:${i}"><i></i>${esc(n)}</button>`).join("");
  box.addEventListener("mousedown", e => e.preventDefault()); // no focus on what screen readers can't see
  box.addEventListener("click", e => {
    const b = e.target.closest("[data-n]"); if (!b) return;
    picked = SUBJ.find(s => s.n === b.dataset.n); dept = "All"; query = $("#q").value = "";
    $$("#dept .chip").forEach(x => x.setAttribute("aria-pressed", x.dataset.d === dept)); drawList();
    U.glide(matchMedia("(max-width:900px)").matches ? $("#excard") : $("#h-explore"));
  });
}

/* ---------- pictures of ISO tutoring on Home, once data.js has some ---------- */
{
  const box = $("#shots"), all = (D.photos || []).filter(p => p && p.src).slice(0, 4);
  box.style.setProperty("--n", all.length === 4 ? 2 : all.length);
  box.innerHTML = all.map(p => `<figure><img src="${esc(p.src)}" alt="${esc(p.alt || "")}" decoding="async">${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ""}</figure>`).join("");
  box.hidden = !all.length;
}

/* ---------- subject grid (mission page). Each tile is glass (pages.css), and its writing is there twice: on the glass, and in white in the water that comes
   up when you point at it (table.js) ---------- */
const glass = s => { const no = SUBJ.indexOf(s) + 1; return `<button type="button" class="el" data-f="${FK[s.g]}" data-s="${esc(s.n)}" aria-label="Book ${esc(s.n)}" style="${fc(s.g)}"><span class="glass"><i class="low"></i>
  <span class="on"><span class="top">${no}</span><span class="sym">${esc(sym(s))}</span><span class="nm">${esc(s.n)}</span></span>
  <span class="deep" aria-hidden="true"><span class="top"><i data-t="${no}"></i><i data-t="Book"></i></span><span class="sym" data-t="${esc(sym(s))}"></span><span class="nm" data-t="${esc(s.n)}"></span></span></span></button>`; };
const FAMS = ["English", "Social Studies", "Languages", "Science", "Math"];
$("#groups").innerHTML = ["Humanities", "STEM"].map(d => { const list = SUBJ.filter(s => s.d === d); return `<div class="gh"><b>${d}</b><span>${list.length} subjects</span></div>` + list.map(glass).join(""); }).join("");
$("#groups").insertAdjacentHTML("beforebegin", `<div class="legend" id="legend" role="group" aria-label="Subject families">${FAMS.map(f => `<button type="button" data-f="${FK[f]}" style="${fc(f)}" aria-pressed="false"><i class="fd"></i>${esc(f)}</button>`).join("")}</div>`);
$("#groups").addEventListener("click", e => { const b = e.target.closest("[data-s]"); if (b) bookSubject(b.dataset.s); });

// a subject name with one long word (like "Environmental") shrinks a little to fit its tile instead of breaking mid-word
{
  const tiles = $("#groups"), fit = () => $$(".el .nm", tiles).forEach(n => {
    n.style.fontSize = ""; if (!n.offsetWidth) return;
    let size = parseFloat(getComputedStyle(n).fontSize); const least = size * .75;
    while (n.scrollWidth > n.clientWidth + 1 && size > least) { size -= .5; n.style.fontSize = size + "px"; }
  });
  if ("ResizeObserver" in window) new ResizeObserver(() => requestAnimationFrame(fit)).observe(tiles);
  if (document.fonts) document.fonts.ready.then(fit);
}

/* ---------- team ---------- */
const named = (D.tutors || []).filter(t => t.name);
const ALL = (D.team || []).concat(D.leads || [], named);
const initials = n => n.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase();
// data.js: photo is a picture in assets/img/team. Until there is one, the plate shows their initials
const portrait = m => m.photo ? `<img src="${esc(m.photo)}" alt="" loading="lazy" decoding="async">` : esc(initials(m.name));
// the plate's color goes by their place in their own group, so someone new on the executive team doesn't change the others'
const tone = i => (i < nT ? i : i - nT + 1) % 4;
const plate = (m, i) => `<div class="plate p${tone(i)}${m.photo ? " pic" : ""}" aria-hidden="true">${portrait(m)}</div>`;
function person(m, i) {
  if (!m.name) return `<div class="person open-pos"><div class="plate open">Position Open</div><p class="role">${esc(m.role)}</p><h3>Join the Team</h3><a class="go" href="${esc(D.typeform)}" target="_blank" rel="noopener">Apply to Tutor</a></div>`;
  return `<article class="person" role="button" tabindex="0" aria-haspopup="dialog" data-i="${i}" aria-label="${esc(m.name + ", " + (m.full || m.role) + ". Open bio")}">${plate(m, i)}<p class="role">${esc(m.role)}</p><h3>${esc(m.name)}</h3>${m.full ? `<p class="full">${esc(m.full)}</p>` : ""}</article>`;
}
// an executive role with no name yet keeps its place: its code and its title, no name and no bio
const seat = m => `<div class="person seat"><div class="plate open" aria-hidden="true"><b class="sc">${esc(m.role)}</b></div><p class="role">${esc(m.role)}</p><h3>${esc(m.full || m.role)}</h3></div>`;
const nT = (D.team || []).length, nL = (D.leads || []).length;
/* The executive team is a hexagon of hexagons: the first one in data.js in the middle, the others around them (pages.css), slowly going round.
   Each stands on a point that moves (.orb), at an angle that starts at the upper left and goes clockwise */
const ring = nT > 4 && nT < 8 ? $("#teamgrid") : null, turnOf = i => (i - 1) / (nT - 1) * 2 * Math.PI - Math.PI * 2 / 3;
const at = a => `translate(calc(${Math.cos(a).toFixed(5)}*var(--rx)),calc(${Math.sin(a).toFixed(5)}*var(--ry)))`;
function orb(m, i) {
  const full = `<p class="full">${esc(m.full || m.role)}</p>`;
  return `<div class="orb"${i ? ` style="transform:${at(turnOf(i))}"` : ""}>` + (m.name
    ? `<article class="person" role="button" tabindex="0" aria-haspopup="dialog" data-i="${i}" aria-label="${esc(m.name + ", " + (m.full || m.role) + ". Open bio")}">${plate(m, i)}<h3>${esc(m.name)}</h3>${full}</article>`
    : `<div class="person seat"><div class="plate open" aria-hidden="true"><b class="sc">${esc(m.role)}</b></div>${full}</div>`) + `</div>`;
}
if (ring) { ring.className = "hivebox rv"; ring.removeAttribute("data-stagger"); ring.innerHTML = `<div class="hive">${D.team.map(orb).join("")}</div>`; }
else $("#teamgrid").innerHTML = (D.team || []).map((m, i) => m.name ? person(m, i) : seat(m)).join("");
/* once around takes a minute and a half. They come to a soft stop while you point at one, have a finger on one or reach one with the keyboard, and
   they wait while a bio is open or the hexagon is off the screen */
const orbit = (() => {
  const orbs = ring ? $$(".orb", ring).slice(1) : [];
  if (!orbs.length || reduce || !orbs[0].animate) return () => {};
  const STEPS = 90, runs = orbs.map((o, i) => o.animate(Array.from({length: STEPS + 1}, (_, k) => ({transform: at(turnOf(i + 1) + k / STEPS * 2 * Math.PI)})), {duration: 90000, iterations: Infinity}));
  const why = new Set(["away"]); let rate = 0, last = 0, frame = 0;
  runs.forEach(r => r.pause());
  const set = to => { if (!rate && to) runs.forEach(r => r.play()); rate = to; if (rate) runs.forEach(r => { r.playbackRate = rate; }); else runs.forEach(r => r.pause()); };
  const ease = t => { // from standing to going, and back, in under a second
    const goal = why.size ? 0 : 1, by = Math.min(50, t - last) / 800; last = t;
    set(goal > rate ? Math.min(1, rate + by) : Math.max(0, rate - by));
    frame = rate === goal ? 0 : requestAnimationFrame(ease);
  };
  return (reason, on, now) => {
    if (on) why.add(reason); else why.delete(reason);
    ring.classList.toggle("held", !!why.size);
    if (why.size && now) { cancelAnimationFrame(frame); frame = 0; set(0); }
    else if (!frame && rate !== (why.size ? 0 : 1)) { last = performance.now(); frame = requestAnimationFrame(ease); }
  };
})();
if (ring) {
  let x = -1, y = -1, lift = 0; // only a pointer that moves can stop them: one that rests there lets them pass
  ring.addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse" || e.screenX === x && e.screenY === y) return;
    x = e.screenX; y = e.screenY; orbit("over", !!e.target.closest(".person")); orbit("keys", false);
  });
  ring.addEventListener("pointerleave", () => orbit("over", false));
  ring.addEventListener("pointerdown", e => { if (e.pointerType === "mouse" || !e.target.closest(".person")) return; clearTimeout(lift); orbit("touch", true, true); });
  const up = () => { clearTimeout(lift); lift = setTimeout(() => orbit("touch", false), 900); };
  addEventListener("pointerup", up); addEventListener("pointercancel", up);
  ring.addEventListener("focusin", e => orbit("keys", e.target.matches(":focus-visible")));
  ring.addEventListener("focusout", () => orbit("keys", false));
  if ("IntersectionObserver" in window) new IntersectionObserver(es => orbit("away", !es[es.length - 1].isIntersecting, true)).observe(ring); else orbit("away", false);
}
$("#leadgrid").innerHTML = (D.leads || []).map((m, i) => person(m, nT + i)).join("");
$("#tutorgrid").innerHTML = (named.length ? `<div class="people" data-stagger>${named.map((m, i) => person(m, nT + nL + i)).join("")}</div><div style="height:22px"></div>` : "") +
  `<div class="join rv"><div><h3>Our Tutor Team Is Growing</h3><p>Student tutors volunteer across every subject we offer. Join them, build real skills, and earn service hours.</p></div><a class="btn" href="${esc(D.typeform)}" target="_blank" rel="noopener">Become a Tutor</a></div>`;

const modal = $("#modal"), sheet = $(".sheet", modal), inner = $("#m-content"), closeBtn = $("#m-close");
/* A click makes the card itself grow into the bio: its picture, role and name travel along, and the bio appears in the room that opens up.
   Closing is the same way back. Closing while it still grows turns around from wherever it is. */
const FLOW = "cubic-bezier(.25,.6,.3,1)"; // --flow in base.css
let openCard = null, moves = [], onCard = [];
const written = el => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); };
const fontOf = el => parseFloat(getComputedStyle(el).fontSize);
// parts that only one side has fade, opening and closing: the bio's own (late), the card's own (early), and words that share a line in the bio but not on the card (swap)
const FADE = {
  late: [[{opacity: 0}, {opacity: 0, offset: .3}, {opacity: 1}], [{}, {opacity: 0, offset: .35}, {opacity: 0}]],
  early: [[{opacity: 1}, {opacity: 0, offset: .22}, {opacity: 0}], [{}, {opacity: 0, offset: .25}, {opacity: 1, offset: .6}, {opacity: 1}]],
  swap: [[{opacity: 0}, {opacity: 1, offset: .22}, {opacity: 1}], [{}, {opacity: 1, offset: .25}, {opacity: 0, offset: .6}, {opacity: 0}]],
  shut: [[{opacity: 0}, {opacity: 0, offset: .3}, {opacity: 1}], [{}, {color: "transparent", backgroundColor: "transparent", offset: .35}, {color: "transparent", backgroundColor: "transparent"}]], // the close button, whose own opacity is still busy with the press
};
// how every part of the bio looks while it's still the card: [part, look] or [part, null, how it fades]. Everything moves by left and top,
// so the box and the words are always drawn together (browsers run pure transforms apart from the rest, and on a busy device they drift)
function asCard(card) {
  const a = card.getBoundingClientRect(), b = sheet.getBoundingClientRect(), c = inner.getBoundingClientRect();
  // the finished bio keeps its size and place while the card grows around it
  inner.style.cssText = `flex:none;width:${c.width}px;height:${c.height}px`;
  sheet.style.cssText = `position:absolute;max-height:none;left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px`;
  // the card has no box of its own, so the bio starts out in the color of the page around it, and square: a round corner would cut into the words
  const parts = [[sheet, {left: a.left + "px", top: a.top + "px", width: a.width + "px", height: a.height + "px", backgroundColor: getComputedStyle(document.body).backgroundColor, borderRadius: "0px", boxShadow: "0 0 0 0 rgba(8,36,52,0),0 0 0 0 rgba(8,36,52,0)"}]];
  // the picture keeps filling its frame, whatever its shape on the card
  const p0 = $(".plate", card), p1 = $(".plate", sheet), q = p0.getBoundingClientRect(), m = p1.parentNode.getBoundingClientRect();
  parts.push([p1, {left: q.left - a.left - (m.left - b.left) + "px", top: q.top - a.top - (m.top - b.top) + "px", width: q.width + "px", height: q.height + "px", borderRadius: getComputedStyle(p0).borderRadius, fontSize: fontOf(p0) + "px"}]);
  [["h3", "h2"], [".role", ".role"], [".full", ".full"]].forEach(([x, y]) => {
    const e0 = $(x, card), e1 = $(y, sheet); if (!e1) return;
    if (!e0) { // in the hexagon a card has no short role: the bio's comes and goes along with the name, right above it
      const [h, look] = parts[2], up = h.offsetTop - e1.offsetTop, k = parseFloat(look.transform.slice(6));
      parts.push([e1, {left: look.left, top: parseFloat(look.top) + (1 - k) * up + "px", transform: look.transform}], [e1, null, "late"]); return;
    }
    const t0 = written(e0), t1 = written(e1), e = e1.getBoundingClientRect(), f0 = fontOf(e0), f1 = fontOf(e1);
    const same = Math.abs(t0.height / f0 - t1.height / f1) < .6, k = same ? t0.width / t1.width : f0 / f1; // the same number of lines?
    const s = getComputedStyle(e0), mid = s.textAlign === "center" ? .5 : 0, x0 = t0.left + mid * t0.width, x1 = t1.left + mid * t1.width; // the words meet at their left edge, or in the middle
    const dx = x0 - a.left - (e.left - b.left) - k * (x1 - e.left), dy = t0.top - a.top - (e.top - b.top) - k * (t1.top - e.top);
    parts.push([e1, {left: dx + "px", top: dy + "px", transform: `scale(${k})`, color: s.color}]);
    if (same) return;
    // two lines on a phone's card, one in the bio: the card's own lines go along with the new one, so only the words that change lines fade
    const copy = e0.cloneNode(true), at = e0.getBoundingClientRect(); copy.className = "m-copy"; copy.setAttribute("aria-hidden", "true");
    copy.style.cssText = `text-align:${s.textAlign};text-wrap:balance;left:${x1 - b.left - (x0 - at.left) / k - 1}px;top:${t1.top - b.top - (t0.top - at.top) / k - 1}px;transform:scale(${1 / k});`
      + `width:${s.width};font-size:${s.fontSize};font-weight:${s.fontWeight};line-height:${s.lineHeight};letter-spacing:${s.letterSpacing};color:${s.color}`;
    inner.append(copy); parts.push([copy, {left: at.left - a.left - 1 + "px", top: at.top - a.top - 1 + "px", transform: "scale(1)"}], [copy, null, "early"], [e1, null, "swap"]);
  });
  parts.push([$(".m-bio", sheet), null, "late"], [closeBtn, null, "shut"]);
  return parts;
}
function grow(opening) {
  const ms = opening ? 360 : 280;
  if (!moves.length) onCard = asCard(openCard);
  const now = onCard.map(([el, k, when]) => {
    if (!when) return el.animate(opening ? [k, {}] : [{}, k], {duration: ms, easing: FLOW, fill: "both"});
    return el.animate(FADE[when][opening ? 0 : 1], {duration: ms, fill: "both"});
  });
  moves.push(...now);
  return now[0].finished;
}
const rest = () => { moves.forEach(a => a.cancel()); moves = []; $$(".m-copy", inner).forEach(x => x.remove()); sheet.style.cssText = inner.style.cssText = ""; };
function landed() {
  const card = openCard; openCard = null; rest();
  modal.hidden = true; card.classList.remove("opened"); document.documentElement.style.overflow = ""; card.focus({preventScroll: true}); orbit("bio", false);
}
const shown = () => modal.classList.contains("show");
function openBio(card) {
  if (openCard) { if (shown()) return; landed(); }
  openCard = card; orbit("bio", true, true);
  const i = +card.dataset.i, m = ALL[i] || {};
  inner.innerHTML = `<div class="m-pic${card.closest(".hive") ? " hex" : ""}"${i % 2 ? ` style="--cell:var(--cellb)"` : ""}>${plate(m, i)}</div><p class="role">${esc(m.role)}</p><h2 id="m-name">${esc(m.name)}</h2>${m.full ? `<p class="full">${esc(m.full)}</p>` : ""}${m.bio ? `<p class="m-bio">${esc(m.bio)}</p>` : `<p class="m-bio empty">Bio coming soon.</p>`}`;
  modal.hidden = false; document.documentElement.style.overflow = "hidden"; inner.scrollTop = 0;
  if (!reduce) grow(true).then(() => { if (openCard === card && shown()) rest(); }, () => {});
  card.classList.add("opened"); void modal.offsetWidth; modal.classList.add("show");
  closeBtn.focus({preventScroll: true});
}
function closeBio() {
  if (!openCard || !shown()) return;
  modal.classList.remove("show");
  if (reduce) landed(); else grow(false).then(landed, () => {});
}
document.addEventListener("click", e => { const c = e.target.closest && e.target.closest(".person[data-i]"); if (c) openBio(c); });
document.addEventListener("keydown", e => {
  const c = e.target.closest && e.target.closest(".person[data-i]");
  if (c && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openBio(c); return; }
  if (!modal.hidden) { if (e.key === "Escape") { e.preventDefault(); closeBio(); } else if (e.key === "Tab") { e.preventDefault(); closeBtn.focus(); } }
});
closeBtn.addEventListener("click", closeBio); $("#scrim").addEventListener("click", closeBio);
document.addEventListener("msto:page", () => { if (openCard) landed(); }); // Back, while a bio is open

/* ---------- resources ---------- */
const RES = D.resources || [], cats = ["All", ...new Set(RES.map(r => r.s))];
let cat = "All";
$("#filters").innerHTML = cats.map(c => `<button type="button" class="chip" data-c="${esc(c)}" style="${fc(c)}">${c === "All" ? "" : `<i class="fd"></i>`}${esc(c)}</button>`).join("");
function drawRes() {
  $$("#filters .chip").forEach(b => b.setAttribute("aria-pressed", b.dataset.c === cat));
  $("#reslist").innerHTML = RES.filter(r => cat === "All" || r.s === cat).map(r => `<a class="rrow" href="${esc(r.u)}" target="_blank" rel="noopener"><span class="mel" style="${fc(r.s)}" aria-hidden="true">${esc(RSYM[r.s] || r.s.slice(0, 2))}</span><span class="sr">${esc(r.s)}: </span><b>${esc(r.t)}</b><p>${esc(r.d)}</p>${ic("ext")}</a>`).join("");
  drawBond();
}
// the chosen family leads back to the subjects our tutors teach, the map, or tutoring
$("#filters").insertAdjacentHTML("afterend", `<div class="rbond" id="rbond" hidden></div>`);
function drawBond() {
  const b = $("#rbond"), subs = SUBJ.filter(s => s.g === cat);
  let h = "";
  if (subs.length) h = `<p class="rbk">Need a person instead? Book one of our tutors for:</p><div class="btiles">${subs.map(s => `<button type="button" class="chip btile" data-s="${esc(s.n)}" aria-label="Book ${esc(s.n)}">${esc(s.n)}</button>`).join("")}</div>`;
  else if (cat === "Local") h = `<a class="rlink" href="#map" style="${fc(cat)}"><span class="mel" aria-hidden="true">${RSYM[cat]}</span><span class="bt"><b>Madison in 3D</b><small>See the places we serve on the map</small></span></a>`;
  else if (cat === "For Tutors") h = `<a class="rlink" href="${esc(D.typeform)}" target="_blank" rel="noopener" style="${fc(cat)}"><span class="mel" aria-hidden="true">${RSYM[cat]}</span><span class="bt"><b>Become a Tutor</b><small>Share what you know and earn service hours</small></span></a>`;
  b.innerHTML = h; b.hidden = !h;
}
$("#rbond").addEventListener("click", e => { const t = e.target.closest(".btile"); if (t) bookSubject(t.dataset.s); });
document.addEventListener("click", e => { const a = e.target.closest && e.target.closest("a[data-res]"); if (a && cats.includes(a.dataset.res)) { cat = a.dataset.res; drawRes(); } });
$("#filters").addEventListener("click", e => {
  const b = e.target.closest(".chip"); if (!b || b.dataset.c === cat) return;
  soft(() => { cat = b.dataset.c; drawRes(); }, "sort");
});
drawRes();

/* ---------- FAQ, terms, news ---------- */
$("#faqlist").innerHTML = (D.faq || []).map(([q, a], i) => `<div class="faq-item"><button type="button" class="q" aria-expanded="false" aria-controls="fa${i}"><span>${esc(q)}</span><span class="pm" aria-hidden="true"></span></button><div class="a" id="fa${i}"><div><p>${a}</p></div></div></div>`).join("");
$("#faqlist").addEventListener("click", e => { const b = e.target.closest(".q"); if (!b) return; const it = b.parentNode, o = !it.classList.contains("open"); it.classList.toggle("open", o); b.setAttribute("aria-expanded", o); });
$("#termslist").innerHTML = (D.terms || []).map(([h, p]) => `<div class="term"><h3>${esc(h)}</h3><p>${p}</p></div>`).join("");
// the privacy page: {email} becomes ISO's address
const mailLink = D.email ? `<a href="mailto:${esc(D.email)}">${esc(D.email)}</a>` : `<a href="#contact">our contact page</a>`;
$("#privacylist").innerHTML = (D.privacy || []).map(([h, p]) => `<div class="term"><h3>${esc(h)}</h3><p>${p.replace(/\{email\}/g, mailLink)}</p></div>`).join("");
const NEWS = D.news || [];
let ntype = "All";
function drawNews() {
  if (!NEWS.length) { $("#newsfilters").hidden = true; $("#newslist").innerHTML = `<div class="void rv"><h3>No Announcements Yet</h3><p>Upcoming events and news from ISO will appear here. In the meantime, book a session or join us as a tutor.</p><div class="actions"><a class="btn" href="#book">Book a Session</a><a class="btn ghost" href="${esc(D.typeform)}" target="_blank" rel="noopener">Become a Tutor</a></div></div>`; return; }
  if (!$("#newsfilters .chip")) $("#newsfilters").innerHTML = ["All", "News", "Event"].map(t => `<button type="button" class="chip" data-t="${t}">${t === "Event" ? "Events" : t}</button>`).join("");
  $$("#newsfilters .chip").forEach(b => b.setAttribute("aria-pressed", b.dataset.t === ntype));
  $("#newslist").innerHTML = NEWS.filter(n => ntype === "All" || n.type === ntype).map(n => {
    const p = (n.date || "").split("-"), d = p.length === 3 ? new Date(+p[0], +p[1] - 1, +p[2]) : null, ok = d && !isNaN(d);
    return `<article class="nrow"><div class="nd">${ok ? d.getDate() : "Soon"}<small>${ok ? esc(d.toLocaleDateString(undefined, {month: "long", year: "numeric"})) : ""}</small></div><div><span class="nt">${esc(n.type)}</span><h3>${esc(n.title)}</h3><p>${esc(n.text)}</p></div></article>`;
  }).join("");
}
$("#newsfilters").addEventListener("click", e => { const b = e.target.closest(".chip"); if (b && b.dataset.t !== ntype) soft(() => { ntype = b.dataset.t; drawNews(); }, "sort"); });
drawNews();

/* ---------- sending: straight to ISO through the request backend, or through the visitor's email app when none is set up ---------- */
const endpoint = () => String(D.endpoint || "").trim(), opened = Date.now();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
async function deliver(fields) {
  const ctl = window.AbortController ? new AbortController() : null, timer = ctl && setTimeout(() => ctl.abort(), 20000);
  try {
    // a plain form post: browsers send it without a preflight, which a Google Apps Script web app can't answer
    const res = await fetch(endpoint(), {method: "POST", body: new URLSearchParams({...fields, elapsed: String(Date.now() - opened)}), signal: ctl ? ctl.signal : undefined});
    let data = null; try { data = await res.json(); } catch (_) {}
    if (!res.ok || !data || !data.ok) { const er = new Error(data && data.error || ""); er.server = !!(data && data.error); er.taken = !!(data && data.taken); er.data = data; throw er; }
    return data;
  } finally { if (timer) clearTimeout(timer); }
}
// a button shows it is working while a request is on its way
const sending = (btn, on) => { const t = btn.firstChild; btn.classList.toggle("busy", on); if (on) { btn.dataset.label = t.nodeValue; t.nodeValue = "Sending\u2026"; btn.setAttribute("aria-busy", "true"); } else { t.nodeValue = btn.dataset.label || t.nodeValue; btn.removeAttribute("aria-busy"); } };
const okMark = `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M10 35.5 25.5 50 54 15"/></svg>`;

/* ---------- booking ---------- */
// the tutor a family picked on the Tutors page or the map (?tutor= in the address; tutors.js shows it on the form). The backend
// checks it's a tutor officers have listed, and tells officers who was asked for.
const reqTutor = () => { const t = new URLSearchParams(location.search).get("tutor") || ""; return /^t[0-9a-f]{11}$/.test(t) ? t : ""; };
const AV = D.avail || {}, BL = D.blocked || [];
const sel = {type: "Initial Consultation", subject: "", grade: "", goal: "", format: "", date: null, time: ""};
const today = (() => { const [m, d, y] = new Date().toLocaleDateString("en-US", {timeZone: "America/Chicago"}).split("/"); return new Date(+y, m - 1, +d); })(); // Madison's day, wherever someone is
const minD = new Date(today); minD.setDate(minD.getDate() + (D.minDays ?? 2));
const maxD = new Date(today); maxD.setDate(maxD.getDate() + (D.maxWeeks ?? 8) * 7);
let vy = minD.getFullYear(), vm = minD.getMonth(), last = {};
const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const parse = k => { const a = k.split("-"); return new Date(+a[0], +a[1] - 1, +a[2]); };
const longDate = d => d.toLocaleDateString(undefined, {weekday: "long", month: "long", day: "numeric"});
/* The open times come from the hours officers set on the Officer Dashboard, through ISO's backend. Until an officer
   sets their hours (or if the backend can't be reached), the usual hours in data.js are offered instead. */
let live = null, liveAt = 0, liveP = null; // live: null until it answers, then {configured: false} or {configured: true, times: {"2026-12-21": ["3:30 PM"]}}
const waiting = () => !!endpoint() && !live;
function timesOn(k) {
  if (live && live.configured) return live.times[k] || [];
  return waiting() ? [] : AV[parse(k).getDay()] || [];
}
const openDay = d => d >= minD && d <= maxD && !BL.includes(iso(d)) && timesOn(iso(d)).length > 0;
function anyOpen() { for (const d = new Date(minD); d <= maxD; d.setDate(d.getDate() + 1)) if (openDay(d)) return true; return false; }
/* The waitlist: when no open time works for a family, or nothing is open at all, they tell us what would work instead.
   The rest of the form stays the same. (Not while a family is changing their own booking.) */
let wait = false, mg = null;
const isFull = () => !waiting() && !anyOpen();
const isWait = () => !mg && (wait || isFull());
function loadTimes(force) {
  if (!endpoint()) return Promise.resolve();
  if (liveP) return liveP;
  if (live && !force && Date.now() - liveAt < (live.failed ? 30000 : 300000)) return Promise.resolve();
  let u;
  try { u = new URL(endpoint(), location.href); } catch (_) { return Promise.resolve(); }
  u.searchParams.set("action", "times"); u.searchParams.set("from", iso(minD)); u.searchParams.set("to", iso(maxD));
  const ctl = window.AbortController ? new AbortController() : null, timer = ctl && setTimeout(() => ctl.abort(), 15000);
  $("#calgrid").setAttribute("aria-busy", "true");
  liveP = fetch(u.href, {cache: "no-store", credentials: "omit", signal: ctl ? ctl.signal : undefined})
    .then(r => r.json())
    .then(d => { live = d && d.ok && d.configured === true && d.times && typeof d.times === "object" ? {configured: true, times: d.times} : {configured: false}; })
    .catch(() => { if (!live || live.failed) live = {configured: false, failed: true}; }) // keep the last good answer if there is one
    .then(() => { liveAt = Date.now(); liveP = null; if (timer) clearTimeout(timer); $("#calgrid").removeAttribute("aria-busy"); timesChanged(); });
  return liveP;
}
// New times: a choice that's no longer open is let go, and the calendar shows a month that has open days.
function timesChanged() {
  if (sel.date && !openDay(parse(sel.date))) { sel.date = null; sel.time = ""; }
  else if (sel.time && !timesOn(sel.date).includes(sel.time)) sel.time = "";
  const shown = d => d.getFullYear() === vy && d.getMonth() === vm;
  let any = false;
  for (const d = new Date(minD); d <= maxD && !any; d.setDate(d.getDate() + 1)) any = shown(d) && openDay(d);
  if (!any && !sel.date) for (const d = new Date(minD); d <= maxD; d.setDate(d.getDate() + 1)) if (openDay(d)) { vy = d.getFullYear(); vm = d.getMonth(); break; }
  drawCal(); drawSlots(); summary();
}
document.addEventListener("msto:page", e => { if (e.detail === "book") loadTimes(); });
// asked for ahead of time too, once the first page has been quiet for a moment (ui.js), so the calendar is ready before it opens
document.addEventListener("msto:quiet", () => loadTimes());
// a pointer on its way to a Book link starts asking, so the times are usually there when the page opens
["pointerover", "focusin"].forEach(t => document.addEventListener(t, e => { if (e.target.closest && e.target.closest('a[href="#book"]')) loadTimes(); }, {passive: true}));
$("#subject").insertAdjacentHTML("beforeend", ["Humanities", "STEM"].map(dp => `<optgroup label="${dp}">${SUBJ.filter(s => s.d === dp).map(s => `<option>${esc(s.n)}</option>`).join("")}</optgroup>`).join(""));
$("#grade").insertAdjacentHTML("beforeend", Array.from({length: 12}, (_, i) => `<option>Grade ${i + 1}</option>`).join(""));
$("#dow").innerHTML = ["S", "M", "T", "W", "T", "F", "S"].map(x => `<span class="dw">${x}</span>`).join("");
function drawCal() {
  const first = new Date(vy, vm, 1), n = new Date(vy, vm + 1, 0).getDate();
  let h = "<span></span>".repeat(first.getDay());
  $("#monthlabel").textContent = first.toLocaleDateString(undefined, {month: "long", year: "numeric"});
  for (let d = 1; d <= n; d++) {
    const dt = new Date(vy, vm, d), ok = openDay(dt), k = iso(dt);
    h += `<button type="button" class="day${ok ? " avail" : ""}${+dt === +today ? " today" : ""}"${ok ? "" : " disabled"} data-d="${k}" aria-pressed="${sel.date === k}" aria-label="${esc(longDate(dt))}${ok ? "" : ", unavailable"}">${d}</button>`;
  }
  $("#calgrid").innerHTML = h;
  $("#prev").disabled = vy === minD.getFullYear() && vm <= minD.getMonth();
  $("#next").disabled = new Date(vy, vm + 1, 1) > maxD;
}
function drawSlots() {
  const w = isWait(), full = isFull();
  $("#book").classList.toggle("waiting", w);
  $("#wl").hidden = !w;
  $("#wlink").hidden = w || !!mg || waiting();
  $("#dt-t").textContent = mg ? "Choose a New Time" : w ? "The Waitlist" : "Day and Time";
  if (w) {
    $("#slots").innerHTML = ""; $("#slothint").textContent = "";
    $("#wlhint").innerHTML = full ? "Every time is booked right now. Join the waitlist, and we’ll email you as soon as one opens up."
      : `Tell us when works, and we’ll email you as soon as a time like that opens up. <button type="button" class="linkbtn" id="wlback">See the open times instead</button>`;
    return;
  }
  if (!sel.date) {
    $("#slots").innerHTML = "";
    $("#slothint").textContent = waiting() ? "Checking open times…" : "Highlighted days have open times. Choose one to see them.";
    return;
  }
  const d = parse(sel.date);
  $("#slothint").textContent = "Open Times on " + longDate(d) + ":";
  $("#slots").innerHTML = timesOn(sel.date).map(t => `<button type="button" class="chip" aria-pressed="${sel.time === t}" data-t="${t}">${t}</button>`).join("");
}
// The waitlist’s choices on one line, always written the same way: "Mon, Wed (evenings)". Nothing chosen means any open time.
function wlTimes() {
  const days = $$("#wdays .chip[aria-pressed=true]").map(b => b.dataset.v), part = $("#b-part").value;
  return days.length || part ? (days.join(", ") || "Any day") + " (" + (part || "any time") + ")" : "";
}
// A choice goes on the first line of the notes or message, like "Main goal: Homework Help". The Officer Dashboard gives it a row of its own.
const withChoice = (label, choice, note) => [choice && label + ": " + choice, note].filter(Boolean).join("\n");
const held = s => esc(s).replace(/ (?=[AP]M\b|\d)/g, "&nbsp;"); // “December 27” and “at 1:00 PM” each stay on one line
// what the request still needs, from the top of the form down: where it is, the line under it, and what that line says
const needs = () => [
  [sel.type === "Initial Consultation" || sel.subject, "#subject", "#e-b-subject", "Choose a subject."],
  [sel.grade, "#grade", "#e-b-grade", "Choose the student’s grade."],
  [sel.format, "#fmt .chip", "#e-b-fmt", "Choose In-Person or Online."],
  [isWait() || sel.time, sel.date ? "#slots .chip" : "#calgrid .day.avail", "#e-b-when", sel.date ? "Choose a time." : "Choose a day, then a time."],
  [$("#b-student").value.trim(), "#b-student", "#e-b-student", "Enter the student’s name."],
  [EMAIL_RE.test($("#b-email").value.trim()), "#b-email", "#e-b-email", "Enter an email address like name@example.com."]
].filter(n => !n[0]);
// a line goes away once its answer is in. all: every line that's needed shows (Send Request was pressed)
function marks(all) {
  const left = needs();
  $$("#book .err").forEach(e => { const n = left.find(x => x[2] === "#" + e.id); if (all || e.textContent) e.textContent = n ? n[3] : ""; });
  return left;
}
function summary() {
  const consult = sel.type === "Initial Consultation", wl = isWait(), when = !wl && sel.date && sel.time ? longDate(parse(sel.date)) + " at " + sel.time : "";
  const rows = [["Session", sel.type], ["Subject", sel.subject || (consult ? "Optional" : "")], ["Grade", sel.grade], ["Goal", sel.goal || "Optional"], ["Format", sel.format], ["When", wl ? "Waitlist" : when]];
  $("#sumlist").innerHTML = rows.map(([k, v]) => `<li><span>${k}</span><b class="${v && v !== "Optional" ? "" : "empty"}${last[k] !== undefined && last[k] !== v && v ? " flash" : ""}">${held(v || "Not Chosen")}</b></li>`).join("");
  last = Object.fromEntries(rows);
  const ready = (consult || sel.subject) && sel.grade && sel.format && (wl || when), times = wlTimes(), goal = sel.goal ? `. Main goal: ${sel.goal}` : "";
  const txt = !ready ? "" : wl ? `Waitlist: ${sel.type}${sel.subject ? `, ${sel.subject}` : ""}, ${sel.grade}, ${sel.format}${goal}${times ? `. Times that work: ${times}` : ""}`
    : consult ? `Initial Consultation with student and parent/guardian, ${sel.grade}, ${sel.format}, on ${when}${sel.subject ? ` (interested in ${sel.subject})` : ""}${goal}` : `${sel.subject}, ${sel.grade}, ${sel.format} tutoring on ${when}${goal}`;
  const go = $("#go");
  if (!go.classList.contains("busy")) go.firstChild.nodeValue = wl ? "Join the Waitlist" : "Send Request";
  $("#summary").innerHTML = ready ? held(txt) : "Make your choices and your request will appear here.";
  $("#summary").dataset.txt = txt;
  $("#go").setAttribute("aria-disabled", ready ? "false" : "true");
  $("#copy").disabled = !ready; $("#copied").textContent = "";
  marks();
}
function setType(v) {
  sel.type = v; $$("#type .chip").forEach(x => x.setAttribute("aria-pressed", x.dataset.v === v));
  const c = v === "Initial Consultation";
  $$("#typehint span").forEach((s, i) => s.classList.toggle("on", c === !i));
  $("#subject-l").textContent = c ? "Subject (optional)" : "Subject"; summary();
}
const press = (g, b) => $$(".chip", g).forEach(x => x.setAttribute("aria-pressed", x === b));
$("#prev").addEventListener("click", () => soft(() => { if ($("#prev").disabled) return; if (--vm < 0) { vm = 11; vy--; } drawCal(); }, "prev"));
$("#next").addEventListener("click", () => soft(() => { if ($("#next").disabled) return; if (++vm > 11) { vm = 0; vy++; } drawCal(); }, "next"));
$("#calgrid").addEventListener("click", e => { const b = e.target.closest(".day"); if (!b || b.disabled) return;
  soft(() => { sel.date = b.dataset.d; sel.time = ""; $$(".day").forEach(x => x.setAttribute("aria-pressed", x.dataset.d === sel.date)); drawSlots(); summary(); if (mg) { mg.msg = ""; mgDraw(); } settled(() => bring($("#slots"), 1)); }); });
$("#slots").addEventListener("click", e => { const b = e.target.closest(".chip"); if (b) soft(() => { sel.time = b.dataset.t; press($("#slots"), b); summary(); if (mg) { mg.msg = ""; mgDraw(); settled(() => bring($("#mgnew"))); } }); });
// joining the waitlist, and back to the open times
$("#wlgo").addEventListener("click", () => soft(() => { wait = true; sel.date = null; sel.time = ""; drawCal(); drawSlots(); summary(); showTop($("#wdays .chip"), $("#dt-t").closest(".box")); }));
$("#wl").addEventListener("click", e => {
  if (!e.target.closest("#wlback")) return;
  soft(() => {
    wait = false; drawSlots(); summary();
    const d = $("#calgrid .day.avail"); if (d) showTop(d, $("#dt-t").closest(".box"));
  });
});
$("#wdays").addEventListener("click", e => { const b = e.target.closest(".chip"); if (b) soft(() => { b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true")); summary(); }); });
$("#b-part").addEventListener("change", () => soft(summary));
$("#fmt").addEventListener("click", e => { const b = e.target.closest(".chip"); if (b) soft(() => { sel.format = b.dataset.v; press($("#fmt"), b); summary(); }); });
$("#type").addEventListener("click", e => { const b = e.target.closest(".chip"); if (b && b.dataset.v !== sel.type) soft(() => setType(b.dataset.v)); });
$("#subject").addEventListener("change", e => soft(() => { sel.subject = e.target.value; summary(); }));
$("#grade").addEventListener("change", e => soft(() => { sel.grade = e.target.value; summary(); }));
$("#goal").addEventListener("change", e => soft(() => { sel.goal = e.target.value; summary(); }));
const bookMail = d => { const consult = sel.type === "Initial Consultation", wl = isWait();
  return "mailto:" + D.email + "?subject=" + encodeURIComponent(wl ? "Waitlist request" : consult ? "Initial Consultation request" : "Tutoring Session request") + "&body=" + encodeURIComponent("Hello ISO,\n\n" + (wl ? "We’d like to join the waitlist" : "I’d like to request this " + (consult ? "consultation" : "session")) + ":\n" + $("#summary").dataset.txt +
    "\n\nStudent name: " + d.student + "\nParent or guardian name: " + (d.guardian || "") + "\nEmail: " + d.email + (d.notes ? "\n\nNotes:\n" + d.notes : "") + "\n"); };
const sentView = on => { $("#book .summary").classList.toggle("sent", on); $("#bok").hidden = !on; };
// when a card changes to something new, like a sent form's answer, it's read from its top. (For a focus alone, iPhones move the page only part of the way.)
function showTop(el, card) {
  el.focus({preventScroll: true});
  const t = card.getBoundingClientRect().top; if (t < (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 90) || t > innerHeight * .6) { card.style.animation = "none"; card.scrollIntoView({block: "start"}); card.style.animation = ""; }
}
// brings a part of the form into view, unless it's there already. On phones the very bottom of the screen doesn't count: they have their own bar over it.
// at: where on the screen it goes. 0 is the top, so what's under it comes into view too, and 1 the bottom, so what's over it stays in view
function bring(el, at = .5) {
  const r = el.getBoundingClientRect(), top = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 90, low = touch.matches ? 96 : 24;
  if (r.top < top || r.bottom > innerHeight - low) U.glide(el, Math.max(24, (innerHeight - top - low - r.height) * at));
}
const settled = f => { const m = window.MSTO_MELT; if (m && m.settled) m.settled(f); else f(); }; // once what's changing has melted in (press.js)
// goes to a part that needs an answer. (Phones bring a field you type in into view themselves, over the keyboard.)
function goTo(where) {
  const el = $(where) || $("#calgrid"), part = el.closest(".field,#slots,#calgrid");
  if (el.matches("input")) return el.focus();
  // an iPhone opens a list the moment it gets the focus, right over the line that says what's needed. So there, that line gets it
  const line = el.matches("select") && touch.matches && $(".err", part);
  if (line) line.tabIndex = -1;
  (line || el).focus({preventScroll: true});
  bring(part);
}
$("#bdet").addEventListener("input", e => { const er = $(".err", e.target.closest(".field")); if (er) er.textContent = ""; });
// another request starts with what the session is for
const fromStart = () => showTop($("#type .chip[aria-pressed=true]") || $("#type .chip"), $("#type").closest(".box"));
$("#go").addEventListener("click", async e => {
  const go = e.currentTarget; if (go.classList.contains("busy")) return;
  const d = {student: $("#b-student").value.trim(), guardian: $("#b-guardian").value.trim(), email: $("#b-email").value.trim(), notes: $("#b-notes").value.trim()};
  $("#copied").textContent = "";
  const left = marks(true);
  if (left.length) return goTo(left[0][1]); // something's missing: every part that needs an answer says so, and the page goes to the first
  const mail = bookMail(d);
  if (!endpoint()) { window.location.href = mail; return; }
  sending(go, true);
  const sent = () => { sending(go, false); sentView(true); showTop($("#bok"), $("#book .summary")); }; // the button says Sending until the thank-you is up
  try {
    if (isWait()) {
      const r = await deliver({kind: "waitlist", type: sel.type, subject: sel.subject || "", grade: sel.grade, format: sel.format, times: wlTimes(),
        student: d.student, guardian: d.guardian, email: d.email, notes: withChoice("Main goal", sel.goal, d.notes), tutor: reqTutor(), website: $("#b-web").value});
      $("#bok").innerHTML = okMark + `<h3>You’re on the Waitlist!</h3><p>Thanks, ${esc(d.guardian || d.student)}. We’ll email <b>${esc(d.email)}</b> as soon as a time that works opens up.${r.emailed ? " We just sent you a note to confirm." : ""}</p><button type="button" class="btn ghost" id="again">Make Another Request</button>`;
      answered(sent);
      $("#again").addEventListener("click", () => soft(() => { sentView(false); $("#b-notes").value = ""; $$("#wdays .chip").forEach(b => b.setAttribute("aria-pressed", "false")); $("#b-part").value = ""; summary(); fromStart(); }));
      return;
    }
    const r = await deliver({kind: "booking", type: sel.type, subject: sel.subject || "", grade: sel.grade, format: sel.format, date: sel.date, day: longDate(parse(sel.date)), time: sel.time,
      student: d.student, guardian: d.guardian, email: d.email, notes: withChoice("Main goal", sel.goal, d.notes), tutor: reqTutor(), website: $("#b-web").value});
    const when = longDate(parse(sel.date)) + " at " + sel.time;
    $("#bok").innerHTML = okMark + `<h3>Request Sent!</h3><p>Thanks, ${esc(d.guardian || d.student)}. We got your request for ${held(when)}${r.emailed ? ` and just emailed a confirmation to <b>${esc(d.email)}</b>, with links to move or cancel. An officer will write soon to confirm.` : ` and will email <b>${esc(d.email)}</b> to confirm.`}</p><button type="button" class="btn ghost" id="again">Make Another Request</button>`;
    answered(sent);
    $("#again").addEventListener("click", () => soft(() => { sentView(false); $("#b-notes").value = ""; fromStart(); }));
    loadTimes(true); // the time just booked may be full now
  } catch (err) {
    if (err.taken) {
      // someone else got there first: show what's open now, and keep everything else they chose
      sel.time = "";
      await loadTimes(true);
      timesChanged();
      $("#copied").textContent = $("#e-b-when").textContent = err.message;
      goTo($("#slots .chip") ? "#slots .chip" : "#calgrid .day.avail");
    } else $("#copied").innerHTML = `${esc(err.server ? err.message : "We couldn’t send your request just now. Check your connection.")} Try again, or <a href="${esc(mail)}">send it by email</a>.`;
    sending(go, false);
  }
});
if (endpoint()) $("#sendnote").innerHTML = `Your request comes straight to us. You can also email ${mailLink}. <a href="#privacy">How we use your information</a>.`;
$("#copy").addEventListener("click", () => {
  const t = $("#summary").dataset.txt, done = m => { $("#copied").textContent = m; };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(() => done("Copied to your clipboard."), () => done("Couldn’t copy. Select the text above instead.")); else done("Couldn’t copy. Select the text above instead.");
});
document.addEventListener("msto:prefill", e => {
  const d = e.detail || {};
  if (d.type) setType(d.type);
  if (d.subject) { sel.subject = d.subject; $("#subject").value = d.subject; summary(); }
});
/* ---------- a family's own booking, from the links in our emails: see it, move it or cancel it ----------
   The link carries the booking's id and its secret key: ?manage=<id>.<key>&do=move (or cancel)#book. Only the session
   comes back (never a name or an email), and a change goes to ISO's backend, which checks the key again. */
{
  const q = new URLSearchParams(location.search), m = /^(r[a-z0-9]{6,20})\.([a-f0-9]{32})$/.exec(q.get("manage") || "");
  if (m) { mg = {ref: m[1], key: m[2], first: q.get("do"), state: "loading", msg: ""}; if (location.hash !== "#book") location.hash = "book"; }
}
const mgWhen = b => (b.date ? longDate(parse(b.date)) : b.day) + (b.time ? " at " + b.time : "");
function mgDraw(focus) {
  if (!mg) return;
  const b = mg.booking, bk = $("#book"), again = `<div class="actions"><button type="button" class="btn" data-mg="exit">Book a New Session</button></div>`;
  bk.classList.add("mg"); bk.classList.toggle("moving", !!mg.moving && mg.state === "active"); $("#mgwrap").hidden = false;
  let h;
  if (mg.state === "loading") h = `<h3 id="mg-t">Your Booking</h3><p class="hint">Finding your booking…</p>`;
  else if (mg.state === "missing") h = `<h3 id="mg-t">We Couldn’t Find Your Booking</h3><p>${esc(mg.msg)}</p>` + again;
  else if (mg.state === "cancelled") h = `<h3 id="mg-t">Your Session Is Cancelled</h3><p>${mg.justNow ? "Thanks for letting us know. ISO has been told, and the time is free for another family." : `Your session on ${held(mgWhen(b))} was cancelled.`} Whenever you’re ready, you can book a new one.</p>` + again;
  else if (mg.state === "past") h = `<h3 id="mg-t">This Session Has Passed</h3><p>Your session on ${held(mgWhen(b))} can’t be changed now. To meet again, book a new session.</p>` + again;
  else {
    const rows = [["Session", b.type], ["Subject", b.subject], ["Format", b.format], ["When", mgWhen(b)]].filter(r => r[1]);
    h = `<h3 id="mg-t">Your Booking</h3><ul class="sumlist">${rows.map(([k, v]) => `<li><span>${k}</span><b>${held(v)}</b></li>`).join("")}</ul>`;
    if (mg.confirm) h += `<p class="mgq">Cancel your session on ${held(mgWhen(b))}?</p><div class="actions"><button type="button" class="btn" data-mg="cancel">Yes, Cancel It</button><button type="button" class="btn ghost" data-mg="keep">Keep My Session</button></div>`;
    else if (mg.moving) h += `<p class="mgq">Choose a new day and time below.</p><div class="actions"><button type="button" class="btn ghost" data-mg="stay">Keep the Current Time</button></div>`;
    else h += `<div class="actions"><button type="button" class="btn" data-mg="moving">Choose a New Time</button><button type="button" class="btn ghost" data-mg="confirm">Cancel This Session</button></div><p class="hint small">Changes go straight to ISO, and we’ll email you to confirm.</p>`;
  }
  const word = mg.state === "active" && mg.msg || "", under = mg.state === "active" && !!mg.moving, pick = under && sel.date && sel.time ? longDate(parse(sel.date)) + " at " + sel.time : "";
  $("#manage").innerHTML = h + `<p class="hint mgmsg" role="status">${held(under ? "" : word)}</p>`;
  // the new time is confirmed right under the times it was chosen from, not back up here
  $("#mgnew").hidden = !pick && !(under && word);
  $("#mgnew").innerHTML = (pick ? `<p class="mgq">New time: <b>${held(pick)}</b></p><div class="actions"><button type="button" class="btn" data-mg="move">Move My Session</button></div>` : "") + `<p class="hint mgmsg" role="status">${held(under ? word : "")}</p>`;
  if (focus) { $("#manage").focus({preventScroll: true}); settled(() => bring($("#manage"), 0)); }
}
async function mgLoad() {
  if (!endpoint()) { mg.state = "missing"; mg.msg = "This copy of the site isn’t connected to ISO’s bookings. Reply to our email instead, and we’ll help."; mgDraw(true); return; }
  try {
    const u = new URL(endpoint(), location.href);
    u.searchParams.set("action", "booking"); u.searchParams.set("ref", mg.ref); u.searchParams.set("key", mg.key);
    const r = await fetch(u.href, {cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer"}).then(x => x.json());
    if (!r || !r.ok || !r.booking) { mg.state = "missing"; mg.msg = (r && r.error) || "We couldn’t find that booking."; }
    else {
      mg.booking = r.booking; mg.state = r.booking.state;
      if (mg.state === "active" && mg.first === "cancel") mg.confirm = true;
      if (mg.state === "active" && mg.first === "move") { mg.moving = true; loadTimes(); }
    }
  } catch (_) { mg.state = "missing"; mg.msg = "We couldn’t reach ISO just now. Check your connection and refresh this page, or reply to our email."; }
  soft(() => { drawSlots(); summary(); mgDraw(true); });
}
function mgExit() {
  mg = null;
  history.replaceState(null, "", location.pathname + "#book");
  $("#book").classList.remove("mg", "moving"); $("#mgwrap").hidden = true;
  sel.date = null; sel.time = ""; timesChanged();
  const f = $("#type .chip[aria-pressed=true]"); if (f) f.focus();
}
[$("#manage"), $("#mgnew")].forEach(box => box.addEventListener("click", async e => {
  const b = e.target.closest("[data-mg]"); if (!b || !mg) return;
  const a = b.dataset.mg, focusOn = sel2 => { const el = $(sel2); if (el) el.focus(); };
  if (a === "exit") return soft(mgExit);
  if (a === "confirm") return soft(() => { mg.confirm = true; mg.msg = ""; mgDraw(); focusOn('#manage [data-mg="keep"]'); });
  if (a === "keep") return soft(() => { mg.confirm = false; mgDraw(); focusOn('#manage [data-mg="confirm"]'); });
  if (a === "moving") return soft(() => { mg.moving = true; mg.msg = ""; sel.date = null; sel.time = ""; loadTimes(); timesChanged(); mgDraw(); settled(() => goTo("#calgrid .day.avail")); });
  if (a === "stay") return soft(() => { mg.moving = false; sel.date = null; sel.time = ""; timesChanged(); mgDraw(); focusOn('#manage [data-mg="moving"]'); });
  if ((a !== "cancel" && a !== "move") || b.getAttribute("aria-disabled") === "true" || b.classList.contains("busy")) return;
  sending(b, true);
  try {
    const r = await deliver(a === "cancel" ? {manage: "cancel", ref: mg.ref, key: mg.key} : {manage: "move", ref: mg.ref, key: mg.key, date: sel.date, time: sel.time});
    Object.assign(mg, {booking: r.booking, state: r.booking.state, confirm: false, moving: false, justNow: true,
      msg: a === "move" ? "Done! Your session is now on " + mgWhen(r.booking) + ". We’ve emailed you the new time." : ""});
    answered(() => { sel.date = null; sel.time = ""; mgDraw(); showTop($("#manage"), $("#manage")); loadTimes(true); });
  } catch (err) {
    if (err.data && err.data.booking) Object.assign(mg, {booking: err.data.booking, state: err.data.booking.state, confirm: false, moving: false});
    mg.msg = err.server ? err.message : "We couldn’t reach ISO just now. Try again, or reply to our email.";
    if (err.taken) { sel.time = ""; await loadTimes(true); timesChanged(); }
    mgDraw();
    if (err.taken) goTo($("#slots .chip") ? "#slots .chip" : "#calgrid .day.avail"); else if (mg.moving) focusOn('#mgnew [data-mg="move"]'); else showTop($("#manage"), $("#manage"));
  }
}));
if (mg) { mgDraw(); mgLoad(); }

drawCal(); drawSlots(); setType(sel.type);
if ($("#book").classList.contains("active") || location.hash === "#book") loadTimes(); // opened straight onto the Book page

/* ---------- contact ---------- */
const form = $("#form");
// for students, who they are says what it’s about, so the topic fills itself in; they can still change it
let filled = "";
$("#role").addEventListener("change", e => {
  const t = $("#topic"), about = {"Student Looking for a Tutor": "Getting a Tutor", "Student Who Wants to Tutor": "Becoming a Tutor"}[e.target.value] || "";
  if (!t.value || t.value === filled) { t.value = filled = about; if (about) $("#e-topic").textContent = ""; }
});
// a message about a field goes away once they change that field
form.addEventListener("input", e => { const f = e.target.closest(".field"), er = f && $(".err", f); if (er) er.textContent = ""; });
form.addEventListener("submit", async e => {
  e.preventDefault();
  const name = $("#name").value.trim(), email = $("#email").value.trim(), msg = $("#msg").value.trim(), role = $("#role").value, topic = $("#topic").value, good = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  $("#e-name").textContent = name ? "" : "Enter your name.";
  $("#e-email").textContent = good ? "" : "Enter an email address like name@example.com.";
  $("#e-role").textContent = role ? "" : "Choose the one that fits you best.";
  $("#e-topic").textContent = topic ? "" : "Choose what your message is about.";
  $("#e-msg").textContent = msg ? "" : "Write a short message.";
  if (!name || !good || !role || !topic || !msg) { const f = $(".err:not(:empty)", form); if (f) f.parentNode.querySelector("input,select,textarea").focus(); return; }
  const href = "mailto:" + D.email + "?subject=" + encodeURIComponent("ISO inquiry from " + name) + "&body=" + encodeURIComponent(msg + "\n\nFrom: " + name + " (" + email + ")\nI am a: " + role + "\nTopic: " + topic);
  const box = $("#ok");
  if (endpoint()) {
    const btn = $("button[type=submit]", form); if (btn.classList.contains("busy")) return;
    sending(btn, true);
    try {
      await deliver({kind: "message", name, email, role, message: withChoice("Topic", topic, msg), website: $("#c-web").value});
      box.innerHTML = okMark + `<h3>Message Sent!</h3><p>Thanks, ${esc(name)}. We’ll get back to you at <b>${esc(email)}</b>.</p>`;
      answered(() => { sending(btn, false); box.hidden = false; form.hidden = true; showTop(box, box); });
    } catch (err) {
      $("#e-msg").innerHTML = `${esc(err.server ? err.message : "We couldn’t send your message just now. Check your connection.")} Try again, or <a href="${esc(href)}">send it by email</a>.`;
      sending(btn, false);
    }
    return;
  }
  box.innerHTML = okMark + `<h3>Almost there, ${esc(name)}.</h3><p>Your email app should open with your message ready to send. If it doesn’t, <a href="${esc(href)}">open it here</a> or email us at <b>${esc(D.email)}</b>.</p>`;
  box.hidden = false; form.hidden = true; showTop(box, box); window.location.href = href;
});

/* ---------- map ---------- */
const PINS = D.pins || [], mapg = $("#mapg"), msvg = $("#mapsvg"), mbox = $("#mapbox"), tip = $("#maptip");
let mk = 1, mx = 0, my = 0, drag = null, dragMoved = false, selId = null, tourT = 0;
$("#pins").innerHTML = PINS.map(p => `<g class="pin" role="button" tabindex="0" data-id="${esc(p.id)}" aria-pressed="false" aria-label="${esc(p.name)}" transform="translate(${p.x},${p.y})"><g class="inv"><circle class="ring" r="9"/><g class="pin-in"><circle class="core" r="8"/></g><text class="pname" y="-18" text-anchor="middle">${esc(p.name)}</text></g></g>`).join("");
const pinById = id => PINS.find(p => p.id === id);
const drawPins = () => $$(".pin", msvg).forEach(g => g.setAttribute("aria-pressed", g.dataset.id === selId));
// the words beside the map melt from one place to the next, and the map isn't part of it, so it stays in hand (map.css)
const words = (change, late) => U.melt("part", change, late);
// the arrows have a corner of their own, so they stay under the pointer or the thumb however long the words are. BOOK ends the card, with which one it is
const arrows = (id, what) => `<div class="stepper"><button type="button" class="mbtn" id="${id}prev" aria-label="Previous ${what}">${ic("back")}</button><button type="button" class="mbtn" id="${id}next" aria-label="Next ${what}">${ic("arrow")}</button></div>`;
const ending = (i, n) => `<div class="mend"><a class="btn caps" href="#book">BOOK</a><span class="hint">${i + 1} of ${n}</span></div>`;
// an arrow that's pressed is drawn again, so it gets the focus back
function beside(html) {
  const el = $("#mapinfo"), had = el.contains(document.activeElement) && document.activeElement.id; el.innerHTML = html;
  const to = had && ($("#" + had) || $("#snext") || $("#mnext")); if (to) to.focus({preventScroll: true});
}
function mapInfo(p) {
  if (!p) return beside(`<h3>Explore the Area</h3><p>Select a pin or a high school (the red marks) to learn more, or take a guided tour of the places we serve.</p>${SCH.length ? `<button type="button" class="btn ghost sm" id="sbrowse">Browse High Schools</button>` : ""}`);
  beside(`${arrows("m", "area")}<h3>${esc(p.name)}</h3><p>${esc(p.note)}</p>${ending(PINS.indexOf(p), PINS.length)}`);
  evenNote();
}
// every area's words get the room the longest ones need, so Stop Tour stays where it is while the tour moves on
let noteFor = "", noteH = 0;
function evenNote() {
  const p = $("#mapinfo > p"), w = p ? p.clientWidth : 0; if (!w) return;
  const key = w + " " + getComputedStyle(p).fontSize;
  if (key !== noteFor) {
    const t = p.cloneNode(); t.style.cssText = `position:absolute;visibility:hidden;width:${w}px`; p.after(t);
    noteFor = key; noteH = 0; PINS.forEach(x => { t.textContent = x.note; noteH = Math.max(noteH, t.offsetHeight); }); t.remove();
  }
  p.style.minHeight = noteH + "px";
}
const clampM = () => { mx = Math.min(0, Math.max(1000 - 1000 * mk, mx)); my = Math.min(0, Math.max(700 - 700 * mk, my)); };
function apply(anim) { tip.classList.remove("on"); mapg.classList.toggle("noanim", !anim); mapg.style.transform = `translate(${mx.toFixed(1)}px,${my.toFixed(1)}px) scale(${mk})`; msvg.style.setProperty("--inv", (1 / mk).toFixed(3)); msvg.classList.toggle("zoomed", mk > 1.01); }
function zoomTo(k, cx, cy) { const nk = Math.max(1, Math.min(2.8, k)); mx = cx - (cx - mx) * nk / mk; my = cy - (cy - my) * nk / mk; mk = nk; clampM(); apply(true); }
const tourOff = () => { clearTimeout(tourT); tourT = 0; }, tourBtn = () => { const b = $("#mtour"); b.textContent = tourT ? "Stop Tour" : "Take a Tour"; b.setAttribute("aria-pressed", String(!!tourT)); };
function tourStop() { tourOff(); tourBtn(); }
function pickPin(id, fromTour) {
  const p = pinById(id); if (!p) return;
  if (!fromTour) tourOff();
  selId = id; schI = -1; drawPins(); drawSchools(); mk = 1.8; mx = 500 - p.x * mk; my = 350 - p.y * mk; clampM(); apply(true);
  words(() => { mapInfo(p); tourBtn(); }, fromTour);
  document.dispatchEvent(new CustomEvent("msto:mappin", {detail: id}));
}
function stepPin(d) { const i = PINS.findIndex(p => p.id === selId); pickPin(PINS[i < 0 ? (d > 0 ? 0 : PINS.length - 1) : (i + d + PINS.length) % PINS.length].id); }
function tourStep() { const i = PINS.findIndex(p => p.id === selId); tourT = setTimeout(tourStep, 4000); pickPin(PINS[(i + 1) % PINS.length].id, true); }
msvg.addEventListener("click", e => { if (dragMoved) { dragMoved = false; return; } const g = e.target.closest(".pin"); if (g) { pickPin(g.dataset.id); return; } const sc = e.target.closest(".school"); if (sc) pickSchool(+sc.dataset.s); });
msvg.addEventListener("keydown", e => { if (e.key !== "Enter" && e.key !== " ") return; const g = e.target.closest(".pin"), sc = e.target.closest(".school"); if (!g && !sc) return; e.preventDefault(); if (g) pickPin(g.dataset.id); else pickSchool(+sc.dataset.s); });
msvg.addEventListener("dblclick", e => { if (e.target.closest(".pin")) return; tourStop(); const r = msvg.getBoundingClientRect(); zoomTo(mk * (e.shiftKey ? 1 / 1.6 : 1.6), (e.clientX - r.left) / r.width * 1000, (e.clientY - r.top) / r.height * 700); });
msvg.addEventListener("pointerover", e => {
  if (e.pointerType !== "mouse") return; const g = e.target.closest(".pin, .school"); if (!g) return;
  const p = g.classList.contains("school") ? {name: SCH[+g.dataset.s].name, note: SCH[+g.dataset.s].about || ""} : pinById(g.dataset.id), r = g.querySelector(".pin-in, .sbox").getBoundingClientRect(), br = mbox.getBoundingClientRect();
  tip.innerHTML = `<b>${esc(p.name)}</b><span>${esc(p.note)}</span>`;
  tip.style.left = Math.max(125, Math.min(br.width - 125, r.left + r.width / 2 - br.left)) + "px"; tip.style.top = (r.top - br.top - 10) + "px"; tip.classList.add("on");
});
msvg.addEventListener("pointerout", e => { const g = e.target.closest(".pin, .school"); if (g && !g.contains(e.relatedTarget)) tip.classList.remove("on"); });
$("#mapinfo").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; if (b.id === "mprev") stepPin(-1); if (b.id === "mnext") stepPin(1); });
$("#mtour").addEventListener("click", () => { if (tourT) { tourOff(); words(tourBtn); } else tourStep(); });
const zoom3d = d => document.dispatchEvent(new CustomEvent("msto:mapzoom", {detail: d}));
$("#zin").addEventListener("click", () => { tourStop(); zoomTo(mk + .6, 500, 350); zoom3d(1); });
$("#zout").addEventListener("click", () => { tourStop(); zoomTo(mk - .6, 500, 350); zoom3d(-1); });
$("#zreset").addEventListener("click", () => { tourOff(); selId = null; schI = -1; mk = 1; mx = 0; my = 0; apply(true); drawPins(); drawSchools(); words(() => { mapInfo(null); tourBtn(); }); document.dispatchEvent(new CustomEvent("msto:mapreset")); });
/* full screen: the map grows out of its place on the page, and goes back into it (map.css). The 3D map's own button does the switching (map3d.js). What's
   pressed here waits, so the switch is part of the soft change. The page behind keeps its height, so the map finds its place again */
const mroot = document.documentElement, mgrid = $(".mapgrid"), fullBtn = () => $(".mfull", mbox), mapFull = () => mroot.classList.contains("mapfull");
let through = false;
function fullScreen(e) {
  const on = !mapFull(), wait = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  if (e.repeat) return wait();
  if (on) mgrid.style.setProperty("--tall", mgrid.offsetHeight + "px");
  let now = true, done = false;
  U.melt("full", () => {
    done = true; const h = $(".maphint", mbox); if (!on && h) h.classList.add("gone"); // it says how to close what's closing
    if (now || mapFull() === on || !mbox.clientWidth) return;
    through = true; fullBtn().click(); through = false;
  });
  now = false; if (!done) wait(); // done already: nothing melts here (press.js), so the press goes on and does it itself
}
mbox.addEventListener("click", e => { if (!through && e.target.closest(".mfull")) fullScreen(e); }, true);
addEventListener("keydown", e => { // F on the map, and F or Esc in full screen
  const pal = $("#kpal"); if (e.altKey || e.metaKey || e.ctrlKey || !fullBtn() || !mbox.clientWidth || pal && !pal.hidden) return;
  const full = mapFull(), on = s => !!e.target.closest && !!e.target.closest(s);
  if (full && e.key === "Escape" || e.key.toLowerCase() === "f" && (on(".map3d") || full && !on("input,textarea,select,[contenteditable]"))) fullScreen(e);
}, true);
// the 3D map (map3d.js) reports pins picked on it, and stops the tour when someone takes hold of it
document.addEventListener("msto:pinpick", e => pickPin(e.detail));
document.addEventListener("msto:mapuser", () => { if (tourT) tourStop(); });
/* high schools: on the flat map they are placed from their real coordinates, fitted to the hand-placed pins (the map is drawn,
   not to scale) and nudged off the drawn lakes; picked on either map, one shows in the panel with arrows to the next */
function flatSpot(s) {
  const P = PINS.filter(p => p.lat && p.x != null), k = Math.cos(43.07 * Math.PI / 180);
  // a least-squares fit of x and y to longitude and latitude, then each pin's own offset, blended by nearness
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], bx = [0, 0, 0], by = [0, 0, 0];
  P.forEach(p => { const r = [p.lon, p.lat, 1]; for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) M[i][j] += r[i] * r[j]; bx[i] += r[i] * p.x; by[i] += r[i] * p.y; } });
  const det = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const solve = b => { const d = det(M); return [0, 1, 2].map(c => det(M.map((row, i) => row.map((v, j) => j === c ? b[i] : v))) / d); };
  const cx = solve(bx), cy = solve(by), fit = (lon, lat) => [cx[0] * lon + cx[1] * lat + cx[2], cy[0] * lon + cy[1] * lat + cy[2]];
  let [x, y] = fit(s.lon, s.lat), wt = 0, ox = 0, oy = 0;
  P.forEach(p => { const [fx, fy] = fit(p.lon, p.lat), d2 = ((p.lon - s.lon) * k) ** 2 + (p.lat - s.lat) ** 2, w = 1 / (d2 + 1e-6); wt += w; ox += w * (p.x - fx); oy += w * (p.y - fy); });
  return [Math.min(965, Math.max(35, x + ox / wt)), Math.min(665, Math.max(35, y + oy / wt))];
}
const SCH = D.schools || [], schG = $("#schools");
let schI = -1;
if (schG) schG.innerHTML = SCH.map((s, i) => { const [x, y] = flatSpot(s);
  return `<g class="school" role="button" tabindex="0" data-s="${i}" aria-pressed="false" aria-label="${esc(s.name)}" transform="translate(${x.toFixed(1)},${y.toFixed(1)})"><g class="inv"><rect class="sbox" x="-5.5" y="-5.5" width="11" height="11" rx="3"/></g></g>`; }).join("");
// the drawn lakes can only be measured once the map page is on screen: any school that lands in one steps out to the nearest shore
let dry = false;
const dryOut = () => { if (dry || !schG) return; const lakes = $$(".lake", msvg); if (!lakes.length || !msvg.getBoundingClientRect().width) return; dry = true;
  const wet = (x, y) => { try { return lakes.some(l => l.isPointInFill(new DOMPoint(x, y))); } catch (_) { return false; } };
  $$(".school", schG).forEach(g => { let [x, y] = g.getAttribute("transform").match(/-?[\d.]+/g).map(Number); if (!wet(x, y)) return;
    search: for (let r = 8; r <= 160; r += 8) for (let a = 0; a < 16; a++) { const nx = x + Math.cos(a * Math.PI / 8) * r, ny = y + Math.sin(a * Math.PI / 8) * r;
      if (nx > 20 && nx < 980 && ny > 20 && ny < 680 && !wet(nx, ny)) { x = nx; y = ny; break search; } }
    g.setAttribute("transform", `translate(${x.toFixed(1)},${y.toFixed(1)})`); }); };
document.addEventListener("msto:page", e => { if (e.detail === "map") requestAnimationFrame(dryOut); });
// this flat map is the spare: while the 3D one is on its way (map3d.js) the frame says so, and if it takes too long, the flat one steps in
document.addEventListener("msto:page", e => { if (e.detail === "map") setTimeout(() => mbox.classList.remove("drawing"), 8000); });
if ($("#map.active")) requestAnimationFrame(dryOut);
function drawSchools() { if (schG) $$(".school", schG).forEach(g => g.setAttribute("aria-pressed", String(+g.dataset.s === schI))); }
function schoolInfo(i) {
  const s = SCH[i]; if (!s) return; tourOff(); selId = null; drawPins(); schI = i; drawSchools();
  words(() => {
    tourBtn();
    beside(`${arrows("s", "high school")}<p class="label">High School</p><h3>${esc(s.name)}</h3><p>${esc(s.about || "")}</p><div class="mtut" id="mtut" data-s="${i}"></div>${ending(i, SCH.length)}`);
    // the tutors who meet near it fill in below its name (tutors.js)
    document.dispatchEvent(new CustomEvent("msto:schoolshown", {detail: i}));
  });
}
// picked here (the flat map or the arrows): the 3D map flies there too; picked on the 3D map: it says so
function pickSchool(i) { schoolInfo(i); document.dispatchEvent(new CustomEvent("msto:mapschool", {detail: i})); }
document.addEventListener("msto:schoolpick", e => schoolInfo(e.detail));
$("#mapinfo").addEventListener("click", e => { const b = e.target.closest("button"); if (!b || !SCH.length) return;
  if (b.id === "sbrowse") pickSchool(0);
  if (b.id === "sprev" || b.id === "snext") pickSchool(((schI < 0 ? 0 : schI) + (b.id === "snext" ? 1 : -1) + SCH.length) % SCH.length); });
mbox.addEventListener("pointerdown", e => { if (e.target.closest("canvas")) tourStop(); });
msvg.addEventListener("pointerdown", e => { tourStop(); if (mk > 1.01) drag = {x: e.clientX, y: e.clientY, mx, my, id: e.pointerId}; dragMoved = false; });
msvg.addEventListener("pointermove", e => {
  if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!dragMoved) { if (Math.abs(dx) + Math.abs(dy) < 5) return; dragMoved = true; try { msvg.setPointerCapture(drag.id); } catch (_) {} }
  const u = 1000 / msvg.getBoundingClientRect().width; mx = drag.mx + dx * u; my = drag.my + dy * u; clampM(); apply(false);
});
["pointerup", "pointercancel"].forEach(t => msvg.addEventListener(t, () => { drag = null; }));
document.addEventListener("msto:page", e => { if (e.detail !== "map") tourStop(); });
drawPins(); mapInfo(null); apply(false);
}
