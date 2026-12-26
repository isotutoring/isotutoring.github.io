/* ISO map: Madison as a live 3D model.
   Lakes, parks, every street and road, and the Yahara River are real OpenStreetMap data (madison-geo.js, plus
   madison-streets.js, fetched when the map opens). The Capitol is modelled; houses, shops, trees, traffic and lit
   windows are generated along the real streets, and heights are exaggerated. Pins fly the camera.
   It is built the first time someone heads for the map. Without WebGL the flat map stays.
   The phone apps show this same map (iso-app/map). They set MSTO_MAP before it starts: {still: no slow turn, names: the
   schools' names from far away too, sharp: how many pixels per point, far: how far back it may go, near: how close it flies to a
   school, lift: how much higher than the middle that school sits, top: how much of the top the phone's own bar covers, view: where the
   camera starts, for a screen of that shape}. */
(() => {
  const box = document.getElementById("mapbox");
  if (!box) return;
  if (!window.MSTO_GEO || !window.THREE) return box.classList.remove("drawing"); // the flat map steps in
  const VER = ((document.currentScript || {}).src || "").replace(/^[^?]*/, ""), U = window.MSTOUI || {};
  // the street network is its own file, fetched when someone opens the menu that holds the map, and drawn once they pick it
  let streets = null, started = false;
  const getStreets = () => streets || (streets = new Promise(done => {
    if (window.MSTO_STREETS) return done();
    const sc = document.createElement("script"); sc.src = "assets/js/madison-streets.js" + VER; sc.async = true;
    sc.onload = sc.onerror = () => done(); document.head.appendChild(sc);
  }));
  const start = () => {
    if (started) return; started = true;
    getStreets().then(build).catch(e => {
      box.classList.remove("is3d", "drawing"); box.querySelectorAll(".map3d, .maplabels, .maphint, .mcomp, .mfull, .m2d, .mmap").forEach(n => n.parentNode.removeChild(n));
      console.warn("3D map unavailable:", e && e.message); document.dispatchEvent(new CustomEvent("msto:mapfail"));
    });
  };
  const near = e => { const t = e.target.closest && e.target.closest('a[href="#map"], #more, #burger'); if (!t) return; getStreets(); if (t.matches("a")) start(); };
  ["pointerover", "focusin"].forEach(t => document.addEventListener(t, near, {passive: true}));
  document.addEventListener("msto:go", e => { if (e.detail === "map") start(); });
  document.addEventListener("msto:page", e => { if (e.detail === "map") start(); });
  if (U.nearMap) getStreets();
  if (U.toMap || (document.querySelector(".page.active") || {}).id === "map") start();
  // the city goes up in steps: between them the page can scroll, answer and move, so opening the map never freezes it
  const pause = () => document.hidden ? Promise.resolve() : new Promise(r => setTimeout(r));

  /* ---------- where the sun is over Madison, from the date, with the standard solar formulas (as in suncalc): its height above the
     horizon and its direction (from south, turning west), both in radians ---------- */
  const sunOver = date => {
    const RAD = Math.PI / 180, OBL = RAD * 23.4397, lw = 89.3842 * RAD, phi = 43.0747 * RAD, d = date.valueOf() / 864e5 - .5 + 2440588 - 2451545;
    const M = RAD * (357.5291 + .98560028 * d), L = M + RAD * (1.9148 * Math.sin(M) + .02 * Math.sin(2 * M) + .0003 * Math.sin(3 * M)) + RAD * 102.9372 + Math.PI;
    const dec = Math.asin(Math.sin(OBL) * Math.sin(L)), H = RAD * (280.16 + 360.9856235 * d) - lw - Math.atan2(Math.sin(L) * Math.cos(OBL), Math.cos(L));
    return {alt: Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H)), az: Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi))};
  };

  async function build() {
    const T = window.THREE, G = window.MSTO_GEO, D = window.MSTO || {}, WAY = window.MSTO_MAP || {};
    const root = document.documentElement, reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const small = matchMedia("(max-width: 700px)").matches || (navigator.hardwareConcurrency || 8) <= 4;
    const renderer = new T.WebGLRenderer({antialias: true, powerPreference: "high-performance"});
    if (!renderer.getContext()) throw new Error("no WebGL");
    const canvas = renderer.domElement; canvas.className = "map3d"; canvas.setAttribute("aria-hidden", "true");
    renderer.outputEncoding = T.sRGBEncoding; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.physicallyCorrectLights = true;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    // sharp, without drawing more pixels than the eye can use; lowered to 1 if frames keep arriving late
    let dprCap = WAY.sharp || (small ? 1.25 : 1.5);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1.4, .3, 400);
    const setc = (c, h) => c.set(h).convertSRGBToLinear();
    const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
    const rand = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(20261215);

    /* ---------- geography: x = km east, y = km north of the Capitol ---------- */
    const [LAT0, LON0] = G.origin, KX = 111.32 * Math.cos(LAT0 * Math.PI / 180), KY = 110.574, U = G.unit;
    const [X0, Y0, X1, Y1] = G.bounds;
    const dec = a => { const p = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; p.push([x * U, y * U]); } return p; };
    // the highways come in pieces, without their bridges: where one stops short of the next piece, in line with it, it carries on over the gap
    const BIG = {}; { const near = new Map(), ends = [], cell = (x, y) => Math.floor(x / .3) * 4096 + Math.floor(y / .3), put = (m, k, v) => { if (m.has(k)) m.get(k).push(v); else m.set(k, [v]); };
      ["primary", "trunk", "motorway"].forEach(k => { BIG[k] = (G.roads[k] || []).map(dec).filter(p => p.length > 1);
        BIG[k].forEach(p => [[p[0], p[1]], [p[p.length - 1], p[p.length - 2]]].forEach(([e, q]) => { const l = Math.hypot(e[0] - q[0], e[1] - q[1]) || 1, a = {k, p, x: e[0], y: e[1], dx: (e[0] - q[0]) / l, dy: (e[1] - q[1]) / l}; ends.push(a); put(near, cell(a.x, a.y), a); })); });
      const others = a => { const L = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) L.push(...(near.get(cell(a.x, a.y) + i * 4096 + j) || [])); return L.filter(b => b.p !== a.p); };
      ends.forEach(a => { a.met = others(a).some(b => Math.hypot(a.x - b.x, a.y - b.y) < .012); });
      ends.forEach(a => { if (a.met) return; let best = null, bd = .3;
        others(a).forEach(b => { const vx = b.x - a.x, vy = b.y - a.y, d = Math.hypot(vx, vy); if (d > 0 && d < bd && (vx * a.dx + vy * a.dy) / d > .9 && (vx * b.dx + vy * b.dy) / d < -.9) { best = b; bd = d; } });
        if (best) { a.met = best.met = true; BIG[a.k].push([[a.x, a.y], [best.x, best.y]]); } });
      // and a main road that heads for another one and stops just short of it goes on to meet it
      ends.forEach(a => { if (a.met || a.k !== "primary") return; let t = .36;
        [BIG.primary, BIG.trunk, BIG.motorway].forEach(L => L.forEach(p => { if (p === a.p) return; for (let i = 1; i < p.length; i++) { const [px, py] = p[i - 1], ex = p[i][0] - px, ey = p[i][1] - py, det = a.dx * ey - a.dy * ex; if (Math.abs(det) < 1e-9) continue;
          const qx = px - a.x, qy = py - a.y, u = (qx * ey - qy * ex) / det, s = (qx * a.dy - qy * a.dx) / det; if (u > .004 && u < t && s >= 0 && s <= 1) t = u; } }));
        if (t < .36) BIG.primary.push([[a.x, a.y], [a.x + a.dx * t, a.y + a.dy * t]]); }); }
    // streets come as encoded polylines (5 m steps), one per street, separated by commas
    const pdec = str => !str ? [] : str.split(",").map(w => { const p = [], u = S.unit; let i = 0, x = 0, y = 0;
      const num = () => { let r = 0, sh = 0, b; do { b = w.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32); return r & 1 ? ~(r >> 1) : r >> 1; };
      while (i < w.length) { x += num(); y += num(); p.push([x * u, y * u]); } return p; });
    const S = window.MSTO_STREETS || {}, ST = {sec: pdec(S.sec), ter: pdec(S.ter), min: pdec(S.min)};
    const ring = pts => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; pts.forEach(([x, y]) => { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }); return {pts, a, b, c, d}; };
    const LAKES = G.lakes.map(l => Object.assign(ring(dec(l.p)), {n: l.n, cx: l.c[0], cy: l.c[1]}));
    const PARKS = G.parks.map(p => Object.assign(ring(dec(p.p)), {n: p.n}));
    const pip = (x, y, r) => { if (x < r.a || x > r.c || y < r.b || y > r.d) return false; let o = false; const p = r.pts;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) o = !o; return o; };
    const wet = (x, y) => LAKES.some(l => pip(x, y, l)), green = (x, y) => PARKS.some(p => pip(x, y, p));
    const geo = (lat, lon) => [(lon - LON0) * KX, (lat - LAT0) * KY];
    const W3 = (x, y, h = 0) => new T.Vector3(x, h, -y);
    const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));

    /* ---------- palettes ---------- */
    const isDark = () => (root.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark";
    // a toy model of the city: leafy countryside with a patchwork of fields, cream towns, lush parks and bright lakes; by night the same model, lit up
    const PAL = {
      light: {land: 0xd3e6a8, field: 0xf0d27a, grid: 0xf2ead8, park: 0x74cc5c, side: 0xf0d49c, road: 0xfbfaf7, motor: 0xffffff, river: 0x2aa8e6,
              water: 0x1690e0, shallow: 0x3fd0d8, bld: 0xffffff, tree: 0xffffff, trunk: 0x8b5e3c, sunC: 0xfff3de, sun: 2.8, hemi: 1.0, sky: 0xe6f2ff, ground: 0x9a8a68, env: .32, wenv: .6, exp: 1.0, air: 0xdcecf5},
      dark: {land: 0x1c2521, field: 0x252b21, grid: 0x272b34, park: 0x1c3b2a, side: 0x5b6470, road: 0x3b3e46, motor: 0x4d515c, river: 0x1d6a8a,
             water: 0x0b3452, shallow: 0x13697e, bld: 0x7d8293, tree: 0x72887b, trunk: 0x3b2c22, sunC: 0xdfe6ff, sun: 2.1, hemi: .42, sky: 0xa3b6dc, ground: 0x1a1b20, env: .6, wenv: 1.5, exp: 1.12, air: 0x14232d}
    };
    const hexL = (c, h) => c.setHex(h).convertSRGBToLinear();
    let night = false;

    /* ---------- studio environment for reflections ---------- */
    let pmrem = new T.PMREMGenerator(renderer), ENV = {};
    function envFor(dark) {
      const es = new T.Scene(), sg = new T.SphereGeometry(20, 32, 16), pos = sg.attributes.position, col = [];
      const top = new T.Color(dark ? 0x1b2333 : 0xe6eefa), hor = new T.Color(dark ? 0x0b0d12 : 0xfaf7f0);
      for (let i = 0; i < pos.count; i++) { const c = hor.clone().lerp(top, Math.max(0, pos.getY(i) / 20)); col.push(c.r, c.g, c.b); }
      sg.setAttribute("color", new T.Float32BufferAttribute(col, 3));
      es.add(new T.Mesh(sg, new T.MeshBasicMaterial({side: T.BackSide, vertexColors: true})));
      const soft = new T.Mesh(new T.PlaneGeometry(14, 5), new T.MeshBasicMaterial({color: dark ? 0x9aa6bb : 0xffffff})); soft.position.set(-6, 9, 6); soft.lookAt(0, 0, 0); es.add(soft);
      return pmrem.fromScene(es, .03).texture;
    }

    await pause();
    /* ---------- the land: one slab with the lakes cut out ---------- */
    const R = 2.6, shape = new T.Shape();
    shape.moveTo(X0 + R, Y0); shape.lineTo(X1 - R, Y0); shape.quadraticCurveTo(X1, Y0, X1, Y0 + R); shape.lineTo(X1, Y1 - R); shape.quadraticCurveTo(X1, Y1, X1 - R, Y1);
    shape.lineTo(X0 + R, Y1); shape.quadraticCurveTo(X0, Y1, X0, Y1 - R); shape.lineTo(X0, Y0 + R); shape.quadraticCurveTo(X0, Y0, X0 + R, Y0);
    LAKES.forEach(l => shape.holes.push(new T.Path(l.pts.map(([x, y]) => new T.Vector2(x, y)))));
    const DEPTH = .55, BT = .02;
    const landGeo = new T.ExtrudeGeometry(shape, {depth: DEPTH, bevelEnabled: true, bevelThickness: BT, bevelSize: .02, bevelSegments: 2, curveSegments: 20});
    landGeo.rotateX(-Math.PI / 2); landGeo.translate(0, -(DEPTH + BT), 0);

    await pause();
    // One painted mask: red = parks, green = street grid, blue = farm fields. The land shader turns it into colour.
    const MW = small ? 1536 : 2048, MH = Math.round(MW * (Y1 - Y0) / (X1 - X0)), sx = MW / (X1 - X0), sy = MH / (Y1 - Y0);
    const P2 = (x, y) => [(x - X0) * sx, (Y1 - y) * sy];
    const mask = mk(MW, MH), mg = mask.getContext("2d");
    mg.fillStyle = "#000"; mg.fillRect(0, 0, MW, MH);
    for (let i = 0; i < 900; i++) {
      const x = X0 + rand() * (X1 - X0), y = Y0 + rand() * (Y1 - Y0), w = .35 + rand() * .7, h = .3 + rand() * .6, [px, py] = P2(x, y);
      mg.fillStyle = `rgb(0,0,${Math.round(60 + rand() * 195)})`; mg.fillRect(px, py, w * sx, h * sy);
    }
    // where the towns are: Madison, Middleton, Sun Prairie, Monona, Fitchburg, the west and east sides, the north side, Waunakee, McFarland, Verona
    const TOWNS = [[-1.4, .5, 7.2], [-10.4, 1.8, 2.2], [13.9, 12.0, 2.6], [4.1, -1.5, 1.6], [-3.2, -8.0, 2.2], [-5.6, -.1, 1.6], [7.5, 1.5, 2.2], [1.0, 5.5, 2.4], [-5.8, 12.7, 1.6], [7.6, -6.9, 1.2], [-12.1, -9.4, 1.5]];
    if (!ST.min.length) {
    const grid = mk(MW, MH), gg = grid.getContext("2d");
    gg.strokeStyle = "#0f0"; gg.lineWidth = 1.05; gg.beginPath();
    for (let x = X0; x < X1; x += .16) { const [px] = P2(x, 0); gg.moveTo(px, 0); gg.lineTo(px, MH); }
    for (let y = Y0; y < Y1; y += .16) { const [, py] = P2(0, y); gg.moveTo(0, py); gg.lineTo(MW, py); }
    gg.stroke();
    const town = mk(MW, MH), tg = town.getContext("2d"); tg.globalCompositeOperation = "lighter";
    TOWNS.forEach(([x, y, r]) => { const [px, py] = P2(x, y), gr = tg.createRadialGradient(px, py, 0, px, py, r * sx);
      gr.addColorStop(0, "rgba(255,255,255,.9)"); gr.addColorStop(.6, "rgba(255,255,255,.55)"); gr.addColorStop(1, "rgba(255,255,255,0)"); tg.fillStyle = gr; tg.fillRect(0, 0, MW, MH); });
    gg.globalCompositeOperation = "destination-in"; gg.drawImage(town, 0, 0);
    // the isthmus grid turns with the Capitol Square
    const [cx0, cy0] = P2(.4, .3);
    gg.globalCompositeOperation = "destination-out"; gg.beginPath(); gg.arc(cx0, cy0, 1.9 * sx, 0, 7); gg.fill();
    gg.globalCompositeOperation = "source-over"; gg.save(); gg.beginPath(); gg.arc(cx0, cy0, 1.9 * sx, 0, 7); gg.clip(); gg.translate(cx0, cy0); gg.rotate(Math.PI / 4);
    gg.beginPath(); for (let k = -2.2; k < 2.2; k += .11) { gg.moveTo(k * sx, -2.2 * sx); gg.lineTo(k * sx, 2.2 * sx); gg.moveTo(-2.2 * sx, k * sx); gg.lineTo(2.2 * sx, k * sx); } gg.stroke(); gg.restore();
    mg.globalCompositeOperation = "lighter"; mg.drawImage(grid, 0, 0); mg.globalCompositeOperation = "source-over";
    } else {
      // the real streets: where they are dense the land reads as town, and the farm fields stay outside it
      const urb = mk(MW, MH), ug = urb.getContext("2d");
      ug.strokeStyle = "#0f0"; ug.lineWidth = .2 * sx; ug.lineCap = ug.lineJoin = "round"; ug.globalAlpha = .3;
      [ST.min, ST.ter, ST.sec].forEach(L => L.forEach(p => { ug.beginPath(); p.forEach(([x, y], i) => { const [px, py] = P2(x, y); i ? ug.lineTo(px, py) : ug.moveTo(px, py); }); ug.stroke(); }));
      const urb2 = mk(MW, MH), u2 = urb2.getContext("2d"); u2.shadowColor = "#0f0"; u2.shadowBlur = MW / 160; u2.shadowOffsetX = MW * 2; u2.drawImage(urb, -MW * 2, 0); // softened with a shadow: Safari can't blur a canvas
      mg.globalCompositeOperation = "multiply"; mg.drawImage(urb2, 0, 0);
      mg.globalCompositeOperation = "lighter"; mg.drawImage(urb2, 0, 0); mg.globalCompositeOperation = "source-over";
    }
    mg.fillStyle = "#f00"; PARKS.forEach(p => { mg.beginPath(); p.pts.forEach(([x, y], i) => { const [px, py] = P2(x, y); i ? mg.lineTo(px, py) : mg.moveTo(px, py); }); mg.closePath(); mg.fill(); });
    { const [qx, qy] = P2(0, 0); mg.save(); mg.translate(qx, qy); mg.rotate(Math.PI / 4); mg.fillRect(-.15 * sx, -.15 * sx, .3 * sx, .3 * sx); mg.restore(); } // Capitol grounds
    await pause();
    const maskTex = new T.CanvasTexture(mask); maskTex.anisotropy = 4;
    const LU = {uMask: {value: maskTex}, uLand: {value: new T.Color()}, uPark: {value: new T.Color()}, uGrid: {value: new T.Color()}, uField: {value: new T.Color()}, uSide: {value: new T.Color()}, uBox: {value: new T.Vector4(X0, Y0, X1 - X0, Y1 - Y0)}};
    const landMat = new T.MeshStandardMaterial({roughness: .94, metalness: 0});
    landMat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, LU);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vEN;\nvarying float vUp;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvEN = vec2(position.x, -position.z);\nvUp = objectNormal.y;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vEN;\nvarying float vUp;\nuniform sampler2D uMask;\nuniform vec3 uLand, uPark, uGrid, uField, uSide;\nuniform vec4 uBox;")
        .replace("#include <map_fragment>", `vec4 mk = texture2D(uMask, (vEN - uBox.xy) / uBox.zw);
vec3 lc = mix(uLand, uField, mk.b * .8);
lc = mix(lc, uGrid, mk.g * (1.0 - mk.r) * .8);
lc = mix(lc, uPark, mk.r);
diffuseColor.rgb = mix(uSide, lc, smoothstep(.55, .9, vUp));`);
    };
    landMat.customProgramCacheKey = () => "msto-land";
    const land = new T.Mesh(landGeo, landMat); land.receiveShadow = true; scene.add(land);
    const shadowMat = new T.MeshBasicMaterial({transparent: true, depthWrite: false, toneMapped: false, color: 0x000000});
    {
      const SW = 512, SH = Math.round(SW * (Y1 - Y0 + 12) / (X1 - X0 + 12)), c = mk(SW, SH), g = c.getContext("2d"), k = SW / (X1 - X0 + 12);
      g.fillStyle = "#000"; g.fillRect(0, 0, SW, SH); g.fillStyle = "#fff"; g.shadowColor = "#fff"; g.shadowBlur = 2.2 * k; g.shadowOffsetX = SW * 2;
      g.beginPath(); const x = 6 * k - SW * 2, y = 6 * k, w = (X1 - X0) * k, h = (Y1 - Y0) * k, r = R * k;
      g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); g.fill();
      shadowMat.alphaMap = new T.CanvasTexture(c);
      const sh = new T.Mesh(new T.PlaneGeometry(X1 - X0 + 12, Y1 - Y0 + 12), shadowMat);
      sh.rotation.x = -Math.PI / 2; sh.position.set((X0 + X1) / 2 + .9, -(DEPTH + 2 * BT) - .02, -(Y0 + Y1) / 2 + .7); scene.add(sh);
    }

    /* ---------- past the edge, the countryside runs on and fades away, so greater Madison never ends at a hard edge ---------- */
    const FR = 14, fringeMat = new T.MeshStandardMaterial({roughness: .94, metalness: 0, transparent: true}) /* it writes depth, so the old drop shadow below never shows through */;
    let farms = () => {}; // paints it with the same patchwork of fields as the land, in the colors of day or night
    {
      const e = .06, x0 = X0 + e, y0 = Y0 + e, x1 = X1 - e, y1 = Y1 - e, r = R - e, o = new T.Shape(), hole = new T.Path();
      o.moveTo(X0 - FR, Y0 - FR); o.lineTo(X1 + FR, Y0 - FR); o.lineTo(X1 + FR, Y1 + FR); o.lineTo(X0 - FR, Y1 + FR); o.closePath();
      hole.moveTo(x0 + r, y0); hole.lineTo(x1 - r, y0); hole.quadraticCurveTo(x1, y0, x1, y0 + r); hole.lineTo(x1, y1 - r); hole.quadraticCurveTo(x1, y1, x1 - r, y1);
      hole.lineTo(x0 + r, y1); hole.quadraticCurveTo(x0, y1, x0, y1 - r); hole.lineTo(x0, y0 + r); hole.quadraticCurveTo(x0, y0, x0 + r, y0); o.holes.push(hole);
      const fgeo = new T.ShapeGeometry(o, 12); fgeo.rotateX(-Math.PI / 2);
      // solid for the first few kilometres past the land's outline, gone about thirteen out
      const FW = X1 - X0 + 2 * FR, FH = Y1 - Y0 + 2 * FR, N = 512, M = Math.round(N * FH / FW), c = mk(N, M), g = c.getContext("2d"), k = N / FW;
      g.fillStyle = "#000"; g.fillRect(0, 0, N, M); g.fillStyle = "#fff"; g.shadowColor = "#fff"; g.shadowBlur = 12 * k; g.shadowOffsetX = N * 2;
      const gx = (FR - 5.5) * k - N * 2, gy = (FR - 5.5) * k, gw = (X1 - X0 + 11) * k, gh = (Y1 - Y0 + 11) * k, gr = (R + 5.5) * k;
      g.beginPath(); g.moveTo(gx + gr, gy); g.arcTo(gx + gw, gy, gx + gw, gy + gh, gr); g.arcTo(gx + gw, gy + gh, gx, gy + gh, gr); g.arcTo(gx, gy + gh, gx, gy, gr); g.arcTo(gx, gy, gx + gw, gy, gr); g.closePath();
      for (let i = 0; i < 3; i++) g.fill();
      const ftex = new T.CanvasTexture(c); ftex.repeat.set(1 / FW, 1 / FH); ftex.offset.set(-(X0 - FR) / FW, -(Y0 - FR) / FH); fringeMat.alphaMap = ftex;
      const fc = mk(1024, Math.round(1024 * FH / FW)), fg = fc.getContext("2d"), fk = 1024 / FW, map = new T.CanvasTexture(fc); map.encoding = T.sRGBEncoding; map.repeat.copy(ftex.repeat); map.offset.copy(ftex.offset); fringeMat.map = map;
      const plots = Array.from({length: 3400}, () => [rand() * FW * fk, rand() * FH * fk, (.35 + rand() * .7) * fk, (.3 + rand() * .6) * fk, (60 + rand() * 195) / 255 * .8]);
      farms = P => { const css = n => "#" + n.toString(16).padStart(6, "0"); fg.globalAlpha = 1; fg.fillStyle = css(P.land); fg.fillRect(0, 0, fc.width, fc.height); fg.fillStyle = css(P.field); plots.forEach(([x, y, w, h, a]) => { fg.globalAlpha = a; fg.fillRect(x, y, w, h); }); map.needsUpdate = true; };
      const fringe = new T.Mesh(fgeo, fringeMat); fringe.position.y = -.003; fringe.renderOrder = -1; scene.add(fringe);
    }

    await pause();
    /* ---------- the lakes: glossy water with two ripple layers drifting against each other ---------- */
    function rippleTex() {
      const N = 256, c = mk(N, N), x = c.getContext("2d"), img = x.createImageData(N, N), h = new Float32Array(N * N);
      const wv = [[3, 1, .5], [1, 4, .38], [5, -2, .26], [-3, 5, .2], [7, 3, .13], [2, -7, .1], [9, -4, .07]];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let v = 0; wv.forEach(([a, b, m], k) => { v += m * Math.sin(2 * Math.PI * (a * i + b * j) / N + k * 1.9); }); h[j * N + i] = v; }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const L = h[j * N + (i + N - 1) % N], Rr = h[j * N + (i + 1) % N], Up = h[((j + N - 1) % N) * N + i], Dn = h[((j + 1) % N) * N + i];
        const nx = (L - Rr) * 1.6, ny = (Up - Dn) * 1.6, l = Math.hypot(nx, ny, 1), o = (j * N + i) * 4;
        img.data[o] = (nx / l * .5 + .5) * 255; img.data[o + 1] = (ny / l * .5 + .5) * 255; img.data[o + 2] = (1 / l * .5 + .5) * 255; img.data[o + 3] = 255;
      }
      x.putImageData(img, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
    }
    const n1 = rippleTex(), n2 = n1.clone(); n2.needsUpdate = true;
    n1.repeat.set(1.3, 1.3); n2.repeat.set(.7, .7); n2.rotation = .6;
    const waterMat = new T.MeshPhysicalMaterial({roughness: .14, metalness: 0, clearcoat: 1, clearcoatRoughness: .05, normalMap: n1, normalScale: new T.Vector2(.3, .3), clearcoatNormalMap: n2, clearcoatNormalScale: new T.Vector2(.45, .45)});
    await pause();
    // shallows: a band of turquoise along every shore, and a thin line of surf where the water meets the land
    const WAU = {uShore: {value: null}, uShallow: {value: new T.Color()}, uFoam: {value: .55}, uWBox: {value: LU.uBox.value}};
    { const N = small ? 768 : 1024, M = Math.round(N * (Y1 - Y0) / (X1 - X0)), kx = N / (X1 - X0), ky = M / (Y1 - Y0), c = mk(N, M), g = c.getContext("2d");
      g.fillStyle = "#000"; g.fillRect(0, 0, N, M); g.fillStyle = g.shadowColor = "#fff"; g.shadowBlur = kx * .32; g.shadowOffsetX = N * 2;
      LAKES.forEach(l => { g.beginPath(); l.pts.forEach(([x, y], i) => { const X = (x - X0) * kx - N * 2, Y = (Y1 - y) * ky; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }); g.closePath(); g.fill(); });
      WAU.uShore.value = new T.CanvasTexture(c); }
    waterMat.onBeforeCompile = sh => { Object.assign(sh.uniforms, WAU);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vWEN;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWEN = vec2(position.x, -position.z);");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vWEN;\nuniform sampler2D uShore;\nuniform vec3 uShallow;\nuniform float uFoam;\nuniform vec4 uWBox;")
        .replace("#include <color_fragment>", `#include <color_fragment>
float shr = texture2D(uShore, (vWEN - uWBox.xy) / uWBox.zw).r;
diffuseColor.rgb = mix(uShallow, diffuseColor.rgb, smoothstep(.5, .97, shr));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), (1.0 - smoothstep(.5, .6, shr)) * uFoam);`); };
    waterMat.customProgramCacheKey = () => "msto-water";
    const waterGeo = new T.ShapeGeometry(LAKES.map(l => new T.Shape(l.pts.map(([x, y]) => new T.Vector2(x, y)))), 1);
    waterGeo.rotateX(-Math.PI / 2);
    const water = new T.Mesh(waterGeo, waterMat); water.position.y = -.07; water.receiveShadow = true; scene.add(water);

    await pause();
    /* ---------- roads and the Yahara as ribbons ---------- */
    const SU = {uPx: {value: .001}, uBoost: {value: 1}};
    function ribbon(lines, w, h) {
      const pos = [], idx = []; let n = 0;
      lines.forEach(a => { const p = dec(a); if (p.length < 2) return;
        p.forEach((q, i) => { const A = p[Math.max(0, i - 1)], B = p[Math.min(p.length - 1, i + 1)]; let dx = B[0] - A[0], dy = B[1] - A[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
          pos.push(q[0] - dy * w / 2, h, -(q[1] + dx * w / 2), q[0] + dy * w / 2, h, -(q[1] - dx * w / 2)); if (i) idx.push(n - 2, n - 1, n, n - 1, n + 1, n); n += 2; }); });
      const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
    }
    const riverMat = new T.MeshStandardMaterial({roughness: .25, polygonOffset: true, polygonOffsetFactor: -2, side: T.DoubleSide});
    { const r = new T.Mesh(ribbon(G.roads.river || [], .05, .004), riverMat); r.receiveShadow = true; scene.add(r); }

    /* ---------- every street: its true width up close, never thinner than a pixel far away ---------- */
    function streetGeo(lines) {
      const pos = [], side = [], nor = [], aln = [], idx = []; let n = 0;
      lines.forEach(p => { if (p.length < 2) return; let s = 0;
        p.forEach((q, i) => { const A = p[Math.max(0, i - 1)], B = p[Math.min(p.length - 1, i + 1)]; let dx = B[0] - A[0], dy = B[1] - A[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
          if (i) s += Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]);
          pos.push(q[0], 0, -q[1], q[0], 0, -q[1]); side.push(-dy, -dx, dy, dx); nor.push(0, 1, 0, 0, 1, 0); aln.push(s, -1, s, 1);
          if (i) idx.push(n - 2, n - 1, n, n - 1, n + 1, n); n += 2; }); });
      const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("side", new T.Float32BufferAttribute(side, 2));
      g.setAttribute("normal", new T.Float32BufferAttribute(nor, 3)); g.setAttribute("aln", new T.Float32BufferAttribute(aln, 2)); g.setIndex(idx); return g;
    }
    // up close the main roads get painted lines, like a toy road mat: a dashed white lane line on the highways, a yellow centre line on the main roads
    function streetMat(hw, key, mark, line) {
      const m = new T.MeshStandardMaterial({roughness: .82, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2});
      if (mark) m.extensions = {derivatives: true};
      m.onBeforeCompile = sh => { sh.uniforms.uPx = SU.uPx; sh.uniforms.uHW = {value: hw}; sh.uniforms.uBoost = SU.uBoost; sh.uniforms.uLC = {value: new T.Color(line || 0xffffff).convertSRGBToLinear()};
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 side;\nattribute vec2 aln;\nuniform float uPx, uHW;\nvarying float vSA;\nvarying vec2 vAln;")
          .replace("#include <begin_vertex>", `#include <begin_vertex>
float sdep = -(modelViewMatrix * vec4(transformed, 1.0)).z;
float shw = max(uHW, .65 * sdep * uPx);
transformed.xz += side * shw; vSA = uHW / shw; vAln = aln;`);
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vSA;\nvarying vec2 vAln;\nuniform float uBoost;\nuniform vec3 uLC;")
          .replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.a *= min(1.0, vSA * uBoost);" + (mark ? `
float lnw = fwidth(vAln.y) * 1.3, lnk = (1.0 - smoothstep(.085 - lnw, .085 + lnw, abs(vAln.y))) * smoothstep(.8, 1.0, vSA);
${mark === 1 ? "lnk *= step(.42, fract(vAln.x / .03));" : ""}
diffuseColor.rgb = mix(diffuseColor.rgb, uLC, lnk);` : ""))
          .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= mix(1.0, .13, vSA);"); };
      m.customProgramCacheKey = () => key; return m;
    }
    const minMat = streetMat(.0055, "msto-st-min"), terMat = streetMat(.008, "msto-st-ter"), secMat = streetMat(.011, "msto-st-sec");
    const roadMat = streetMat(.0225, "msto-st-pri", 2, 0xffcf3f), motorMat = streetMat(.036, "msto-st-mot", 1, 0xffffff);
    for (const [l, m, y, o] of [[ST.min, minMat, .0022, 1], [ST.ter, terMat, .0028, 2], [ST.sec, secMat, .0034, 3], [BIG.primary, roadMat, .004, 4],
      [BIG.trunk, motorMat, .0046, 5], [BIG.motorway, motorMat, .0046, 5]]) { if (!l.length) continue;
      const sm = new T.Mesh(streetGeo(l), m); sm.position.y = y; sm.receiveShadow = true; sm.frustumCulled = false; sm.renderOrder = o; scene.add(sm); await pause(); }

    /* ---------- the State Capitol, on its square ---------- */
    const marble = new T.MeshStandardMaterial({roughness: .5}), gold = new T.MeshStandardMaterial({metalness: 1, roughness: .28});
    setc(marble.color, 0xf6f3ec); setc(gold.color, 0xd9b25a);
    const cap = new T.Group(), part = (g, m, y, r = 0) => { const o = new T.Mesh(g, m); o.position.y = y; o.rotation.y = r; o.castShadow = o.receiveShadow = true; cap.add(o); return o; };
    [0, Math.PI / 2].forEach(r => part(new T.BoxGeometry(.24, .085, .075), marble, .0425, r));
    part(new T.CylinderGeometry(.06, .066, .07, 40), marble, .12);
    part(new T.CylinderGeometry(.052, .056, .05, 40), marble, .18);
    part(new T.SphereGeometry(.052, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), marble, .205).scale.y = 1.45;
    part(new T.CylinderGeometry(.011, .014, .035, 16), marble, .3);
    part(new T.SphereGeometry(.008, 12, 8), gold, .325);
    cap.rotation.y = Math.PI / 4; scene.add(cap);

    /* ---------- city blocks and park trees, grown in from the Capitol outwards ---------- */
    const GU = {uGrow: {value: 1}, uTall: {value: 1}}; // uTall: from farther away everything stands taller, so the city never looks flat
    const grow = all => sh => { sh.uniforms.uGrow = GU.uGrow; sh.uniforms.uTall = GU.uTall;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uGrow, uTall;").replace("#include <begin_vertex>",
        `#include <begin_vertex>
float gd = length(vec2(instanceMatrix[3][0], instanceMatrix[3][2])) / 20.0;
float gk = clamp(uGrow * 2.0 - gd, 0.0, 1.0); gk = max(gk * gk * (3.0 - 2.0 * gk), .001);
${all ? "transformed *= gk * (1.0 + (uTall - 1.0) * .4);" : "transformed.y *= gk * uTall;"}`); };
    const growing = (geom, mat, list, all, key) => {
      mat.onBeforeCompile = grow(all); mat.customProgramCacheKey = () => key;
      const depth = new T.MeshDepthMaterial({depthPacking: T.RGBADepthPacking}); depth.onBeforeCompile = grow(all); depth.customProgramCacheKey = () => key + "-depth";
      const m = new T.InstancedMesh(geom, mat, Math.max(1, list.length)), m4 = new T.Matrix4(), q = new T.Quaternion(), e3 = new T.Euler();
      list.forEach(([x, y, w, d, h, a], i) => { m4.compose(new T.Vector3(x, 0, -y), q.setFromEuler(e3.set(0, a, 0)), new T.Vector3(w, h, d)); m.setMatrixAt(i, m4); });
      m.count = list.length; m.customDepthMaterial = depth; m.castShadow = m.receiveShadow = true; scene.add(m); return m;
    };
    const B = [];
    function blocks(cx, cy, r, sp, dens, h0, h1, ang, top) {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      for (let u = -r; u <= r; u += sp) for (let v = -r; v <= r; v += sp) {
        const x = cx + u * ca - v * sa, y = cy + u * sa + v * ca, d = Math.hypot(x - cx, y - cy) / r;
        if (d > 1 || rand() > dens * (1 - d * d)) continue;
        if (Math.hypot(x, y) < .24 || x < X0 + .8 || x > X1 - .8 || y < Y0 + .8 || y > Y1 - .8) continue;
        const e = sp * .4; if (wet(x, y) || wet(x + e, y) || wet(x - e, y) || wet(x, y + e) || wet(x, y - e) || green(x, y)) continue;
        const hh = Math.min(top, h0 + (h1 - h0) * Math.pow(rand(), 1.6) * (1 - d * .6));
        let w = sp * (.45 + rand() * .35), dd = sp * (.45 + rand() * .35), k = 0;
        // shrink a building until it fits between the real streets
        if (real) { while (k < 3 && nearRoad(x, y, Math.hypot(w, dd) * .42)) { w *= .72; dd *= .72; k++; } if (k === 3) continue; }
        B.push([x, y, w, dd, hh, ang + (rand() - .5) * .08]);
      }
    }
    // every street segment in a coarse grid, so buildings stand between the streets and never on them
    const SEG = new Map(), CS = .1, ck = (i, j) => i * 4096 + j, real = ST.min.length > 0;
    const addSeg = (a, b, hw) => { const i0 = Math.floor(Math.min(a[0], b[0]) / CS), i1 = Math.floor(Math.max(a[0], b[0]) / CS), j0 = Math.floor(Math.min(a[1], b[1]) / CS), j1 = Math.floor(Math.max(a[1], b[1]) / CS);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = ck(i, j); let c = SEG.get(k); if (!c) SEG.set(k, c = []); c.push(a[0], a[1], b[0], b[1], hw); } };
    if (real) [[ST.min, .0055], [ST.ter, .008], [ST.sec, .011], [BIG.primary, .0225], [BIG.trunk, .035], [BIG.motorway, .0375]]
      .forEach(([L, hw]) => L.forEach(p => { for (let i = 1; i < p.length; i++) addSeg(p[i - 1], p[i], hw); }));
    const nearRoad = (x, y, r) => { const m = r + .04, i0 = Math.floor((x - m) / CS), i1 = Math.floor((x + m) / CS), j0 = Math.floor((y - m) / CS), j1 = Math.floor((y + m) / CS);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const c = SEG.get(ck(i, j)); if (!c) continue;
        for (let k = 0; k < c.length; k += 5) { const ax = c[k], ay = c[k + 1], dx = c[k + 2] - ax, dy = c[k + 3] - ay, l2 = dx * dx + dy * dy || 1e-9;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)), ex = ax + dx * t - x, ey = ay + dy * t - y, rr = r + c[k + 4];
          if (ex * ex + ey * ey < rr * rr) return true; } }
      return false; };
    await pause();
    blocks(.6, .45, 1.55, real ? .062 : .105, .95, .03, .15, Math.PI / 4, .17); // downtown stays below the Capitol, as Madison's height limit keeps it
    blocks(-1.7, .05, 1.0, real ? .07 : .12, .75, .03, .1, 0, .12);             // the university
    await pause();
    const HS = [], TS = [], core = (x, y) => Math.hypot(x - .6, y - .45) < 1.25 || Math.hypot(x + 1.7, y - .05) < .8;
    if (!real) {
      blocks(-1.2, .4, 6.8, .2, small ? .34 : .5, .015, .05, 0, .06);
      [[-10.4, 1.8, 1.7], [13.9, 12.0, 2.0], [4.1, -1.5, 1.2], [-3.2, -8.0, 1.6], [-5.6, -.15, 1.1], [2.4, 2.5, 1.3], [7.5, 1.5, 1.6], [1.0, 5.5, 1.6], [-5.8, 12.7, 1.2], [7.6, -6.9, 1.0], [-12.1, -9.4, 1.2]]
        .forEach(([x, y, r]) => blocks(x, y, r, .17, small ? .4 : .6, .015, .06, 0, .08));
    } else {
      // houses and shops line the real streets and face them, out to the edge of each town
      const ZONES = small ? [[-.6, .3, 5.2]] : [[-.6, .3, 7.4], [-10.4, 1.8, 2.3], [13.9, 12.0, 2.7], [4.1, -1.5, 1.7], [-3.2, -8.0, 2.5], [-5.8, 12.7, 1.7], [7.6, -6.9, 1.4], [-12.1, -9.4, 1.7], [1.0, 5.5, 2.5], [7.5, 1.5, 2.5]];
      const inTown = (x, y) => ZONES.some(([zx, zy, zr]) => (x - zx) * (x - zx) + (y - zy) * (y - zy) < zr * zr);
      const lineUp = async (L, hw, step, size, h0, h1, out, trees) => { let since = performance.now(); for (const p of L) { if (performance.now() - since > 6) { await pause(); since = performance.now(); } for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], b = p[i], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy); if (len < step * .7) continue;
        const ux = dx / len, uy = dy / len, ang = Math.atan2(dy, dx);
        for (let s = step * (.3 + rand() * .5); s < len - step * .3; s += step * (.85 + rand() * .4)) {
          const cx = a[0] + ux * s, cy = a[1] + uy * s; if (!inTown(cx, cy) || core(cx, cy)) continue;
          for (let sd = -1; sd <= 1; sd += 2) { if (rand() < .14) continue;
            const w = size * (.8 + rand() * .5), d = size * (.7 + rand() * .45), off = hw + size * .5 + d / 2, x = cx - uy * off * sd, y = cy + ux * off * sd;
            if (wet(x, y) || green(x, y) || nearRoad(x, y, Math.max(w, d) * .5)) continue;
            out.push([x, y, w, d, h0 + (h1 - h0) * Math.pow(rand(), 2), ang + (rand() - .5) * .06]);
            if (trees && rand() < trees) { const o2 = off + d * .5 + .006, tx = cx - uy * o2 * sd + ux * (rand() - .5) * step, ty = cy + ux * o2 * sd + uy * (rand() - .5) * step, r = .006 + rand() * .005;
              if (!nearRoad(tx, ty, r) && !wet(tx, ty)) TS.push([tx, ty, r, r, r * 1.2, rand() * 6]); } } } } } };
      await lineUp(ST.min, .0055, small ? .055 : .036, .013, .006, .014, HS, small ? 0 : .32);
      await lineUp(ST.ter, .008, small ? .075 : .05, .024, .008, .022, B, 0);
      await lineUp(ST.sec, .011, small ? .075 : .055, .028, .01, .03, B, 0);
    }
    await pause();
    const bGeo = new T.BoxGeometry(1, 1, 1); bGeo.translate(0, .5, 0);
    const bMat = new T.MeshStandardMaterial({roughness: .72});
    // toy paint: about half the blocks cream or white, the rest in soft colours; houses get bolder walls and coloured roofs (below)
    const PAINT = [0xfffaf0, 0xfff3de, 0xffffff, 0xf4efe6, 0xfff7ec, 0xffb4a6, 0xffcf8c, 0xffe68c, 0xa9e8c4, 0xa2d6f6, 0xcbbcf6, 0xffbcd8, 0x93e0d6];
    { const bm = growing(bGeo, bMat, B, false, "msto-blocks"), c = new T.Color();
      B.forEach((_, i) => bm.setColorAt(i, hexL(c, PAINT[rand() < .48 ? (rand() * 5) | 0 : 5 + ((rand() * 8) | 0)]))); }
    await pause();
    // a house: walls and a pitched roof, its ridge along the street
    const hGeo = new T.ExtrudeGeometry(new T.Shape([new T.Vector2(-.5, 0), new T.Vector2(.5, 0), new T.Vector2(.5, .62), new T.Vector2(0, 1), new T.Vector2(-.5, .62)]), {depth: 1, bevelEnabled: false});
    hGeo.translate(0, 0, -.5); hGeo.rotateY(Math.PI / 2);
    const hMat = new T.MeshStandardMaterial({roughness: .8});
    const WALL = [0xfff6e6, 0xffffff, 0xffe9b5, 0xd3f2da, 0xd2e8fb, 0xffd8c8, 0xe5dafb, 0xffefc4, 0xfff6e6];
    if (HS.length) { const hm = growing(hGeo, hMat, HS, false, "msto-houses"), hc = new T.Color(); hm.castShadow = false;
      HS.forEach((_, i) => hm.setColorAt(i, hexL(hc, WALL[(rand() * WALL.length) | 0]))); }
    // after dark, windows light up floor by floor (mostly warm, some cool, the odd pink or aqua); far away they blend into a glow.
    // By day the panes read as glass up close; flat roofs are a paler shade of their walls, and pitched roofs come in terracotta, slate, teal and plum.
    const WU = {uWin: {value: 0}, uDay: {value: 1}};
    const windows = (mat, house) => { const g0 = mat.onBeforeCompile, k0 = mat.customProgramCacheKey();
      mat.onBeforeCompile = sh => { g0(sh); sh.uniforms.uWin = WU.uWin; sh.uniforms.uDay = WU.uDay;
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;\nvarying vec3 vWN;\nvarying float vIH;").replace("#include <project_vertex>", `vec4 wpw = vec4(transformed, 1.0);
vec3 wnn = objectNormal; vIH = 0.0;
#ifdef USE_INSTANCING
wpw = instanceMatrix * wpw; wnn = mat3(instanceMatrix) * wnn; vIH = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
#endif
vWP = (modelMatrix * wpw).xyz; vWN = mat3(modelMatrix) * wnn;
#include <project_vertex>`);
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;\nvarying vec3 vWN;\nvarying float vIH;\nuniform float uWin, uDay;\nfloat whash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }")
          .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
vec3 wn = normalize(vWN);
${house ? `vec3 rfc = vIH < .34 ? vec3(.64, .17, .1) : vIH < .56 ? vec3(.16, .23, .37) : vIH < .72 ? vec3(.1, .32, .3) : vIH < .86 ? vec3(.37, .13, .2) : vec3(.2, .19, .21);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * rfc, step(.3, wn.y));` : "diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, diffuse, .5), step(.5, wn.y));"}
if (abs(wn.y) < .2) {
  vec2 tg = normalize(vec2(-wn.z, wn.x));
  vec2 q = vec2(dot(vWP.xz, tg) / .008, vWP.y / .0068), c = floor(q), f = fract(q);
  float pane = step(.2, f.x) * step(f.x, .8) * step(.28, f.y) * step(f.y, .78), cd = length(vWP - cameraPosition);
  if (uDay > 0.0) diffuseColor.rgb *= mix(vec3(1.0), vec3(.56, .68, .86), uDay * .85 * mix(.3, pane, 1.0 - smoothstep(1.2, 3.5, cd)));
  if (uWin > 0.0) {
    float lum = pane * step(.64, whash(c + floor(vWP.xz * 23.0) * 7.0)) * (.55 + .45 * whash(c + 3.1)), wh = whash(c * 1.37);
    vec3 wc = wh < .7 ? vec3(1.0, .76, .48) : wh < .84 ? vec3(.72, .84, 1.0) : wh < .92 ? vec3(1.0, .55, .8) : vec3(.5, 1.0, .9);
    totalEmissiveRadiance += uWin * mix(vec3(.09, .072, .05), lum * wc, 1.0 - smoothstep(5.0, 16.0, cd));
  }
}`); };
      mat.customProgramCacheKey = () => k0 + "-win"; };
    windows(bMat, false); if (HS.length) windows(hMat, true);
    await pause();
    const TR = [];
    PARKS.forEach(p => { const n = Math.round((p.c - p.a) * (p.d - p.b) * (small ? 40 : 90));
      for (let k = 0; k < n; k++) { const x = p.a + rand() * (p.c - p.a), y = p.b + rand() * (p.d - p.b); if (pip(x, y, p) && !wet(x, y)) { const r = .02 + rand() * .022; TR.push([x, y, r, r, r * 1.15, rand() * 6]); } } });
    // toy trees: a round canopy on a little trunk, in eight greens, with the odd blossom or gold
    const tv = new T.Vector3();
    const lolli = detail => {
      const c = new T.IcosahedronGeometry(.9, detail), cp = c.attributes.position, cn = c.attributes.normal;
      for (let i = 0; i < cp.count; i++) { tv.fromBufferAttribute(cp, i).normalize(); cn.setXYZ(i, tv.x, tv.y, tv.z); }
      c.translate(0, 1.3, 0);
      const k = new T.CylinderGeometry(.12, .16, .62, 6, 1, true).toNonIndexed(); k.translate(0, .31, 0);
      const cat = n => { const a = k.attributes[n].array, b = c.attributes[n].array, o = new Float32Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
      const g = new T.BufferGeometry(), tk = new Float32Array(k.attributes.position.count + cp.count); tk.fill(1, 0, k.attributes.position.count);
      g.setAttribute("position", new T.BufferAttribute(cat("position"), 3)); g.setAttribute("normal", new T.BufferAttribute(cat("normal"), 3)); g.setAttribute("tk", new T.BufferAttribute(tk, 1)); return g;
    };
    const tMat = new T.MeshStandardMaterial({roughness: .9}), TU = {uTrunk: {value: new T.Color()}};
    const LEAF = [0x6cc35a, 0x5ab65c, 0x8fd16a, 0x4fa86a, 0x7bcb8c, 0xa7d86c, 0x41a05e, 0x96cf55], BLOOM = [0xffa3c8, 0xffb25c, 0xffd54f];
    const leaves = (m, n) => { const c = new T.Color(); for (let i = 0; i < n; i++) m.setColorAt(i, hexL(c, rand() < .07 ? BLOOM[(rand() * 3) | 0] : LEAF[(rand() * LEAF.length) | 0])); };
    await pause();
    leaves(growing(lolli(1), tMat, TR, true, "msto-trees"), TR.length);
    await pause();
    if (TS.length) { const sm = growing(lolli(0), tMat, TS, true, "msto-trees"); sm.castShadow = false; leaves(sm, TS.length); }
    { const g0 = tMat.onBeforeCompile; tMat.onBeforeCompile = sh => { g0(sh); sh.uniforms.uTrunk = TU.uTrunk;
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float tk;\nvarying float vTk;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvTk = tk;");
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vTk;\nuniform vec3 uTrunk;").replace("#include <color_fragment>", "#include <color_fragment>\nif (vTk > .5) diffuseColor.rgb = diffuse * uTrunk;"); };
      tMat.customProgramCacheKey = () => "msto-trees-trunk"; }

    await pause(); // the last one until everything exists: the listeners below use what comes after them
    /* ---------- light ---------- */
    const hemi = new T.HemisphereLight(0xffffff, 0x8a8478, 1), sun = new T.DirectionalLight(0xfff4e6, 3);
    sun.castShadow = true; sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02;
    scene.add(hemi, sun, sun.target);

    /* ---------- pins: beacons, labelled like elements ---------- */
    const PINS = (D.pins || []).filter(p => p.lat).map((p, i) => { const [x, y] = geo(p.lat, p.lon); return Object.assign({}, p, {x, y, i}); });
    const CORE = PINS.filter(p => Math.hypot(p.x, p.y) < 7);
    const beamTex = (() => { const c = mk(4, 128), g = c.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, 4, 128); const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,.05)"); g.fillStyle = gr; g.fillRect(0, 0, 4, 128); return new T.CanvasTexture(c); })();
    const headMat = new T.MeshPhysicalMaterial({roughness: .12, clearcoat: 1, emissiveIntensity: .45});
    const beamGeo = new T.CylinderGeometry(.005, .005, .22, 10, 1, true), headGeo = new T.SphereGeometry(.018, 24, 16), ringGeo = new T.RingGeometry(.022, .03, 48);
    const labels = document.createElement("div"); labels.className = "maplabels"; labels.setAttribute("role", "group"); labels.setAttribute("aria-label", "Places on the map");
    const pinObjs = PINS.map(p => {
      const g = new T.Group(); g.position.copy(W3(p.x, p.y, 0));
      const beam = new T.Mesh(beamGeo, new T.MeshBasicMaterial({alphaMap: beamTex, transparent: true, opacity: .7, depthWrite: false, toneMapped: false})); beam.position.y = .11;
      const head = new T.Mesh(headGeo, headMat); head.position.y = .24; head.castShadow = true; head.userData.id = p.id;
      const ringM = new T.Mesh(ringGeo, new T.MeshBasicMaterial({transparent: true, opacity: .6, depthWrite: false, toneMapped: false, side: T.DoubleSide}));
      ringM.rotation.x = -Math.PI / 2; ringM.position.y = .006;
      beam.renderOrder = ringM.renderOrder = 11; g.add(beam, head, ringM); scene.add(g);
      const el = document.createElement("button"); el.type = "button"; el.className = "mlab"; el.dataset.id = p.id;
      const ms = document.createElement("span"); ms.className = "ms3"; ms.setAttribute("aria-hidden", "true");
      const num = document.createElement("i"); num.textContent = String(p.i + 1); ms.append(num, document.createTextNode(p.sym || p.name.slice(0, 2)));
      const nm = document.createElement("span"); nm.className = "nm"; nm.textContent = p.name;
      el.append(ms, nm); labels.appendChild(el);
      return {p, g, beam, head, ringM, el};
    });
    /* ---------- high schools: little schoolhouses flying the accent colour, named as you come closer ---------- */
    const schBody = new T.MeshStandardMaterial({roughness: .72}), schRoof = new T.MeshStandardMaterial({roughness: .6}), schFlag = new T.MeshBasicMaterial({side: T.DoubleSide, toneMapped: false});
    const schBodyGeo = new T.BoxGeometry(.09, .042, .058); schBodyGeo.translate(0, .021, 0);
    const roofSh = new T.Shape(); roofSh.moveTo(-.037, 0); roofSh.lineTo(.037, 0); roofSh.lineTo(0, .03); roofSh.closePath();
    const schRoofGeo = new T.ExtrudeGeometry(roofSh, {depth: .1, bevelEnabled: false}); schRoofGeo.translate(0, .042, -.05); schRoofGeo.rotateY(Math.PI / 2);
    const schPoleGeo = new T.CylinderGeometry(.0016, .0016, .05, 6); schPoleGeo.translate(.04, .067, 0);
    const schFlagGeo = new T.PlaneGeometry(.024, .014); schFlagGeo.translate(.052, .085, 0);
    const schObjs = (D.schools || []).map((s, i) => { const [x, y] = s.lat ? geo(s.lat, s.lon) : [NaN, NaN]; return {s: Object.assign({}, s, {x, y, i})}; })
      .filter(({s}) => s.x > X0 + .2 && s.x < X1 - .2 && s.y > Y0 + .2 && s.y < Y1 - .2).map(o => {
        const g = new T.Group(); g.position.copy(W3(o.s.x, o.s.y, 0)); g.rotation.y = (o.s.i * 2.39) % (Math.PI * 2);
        const body = new T.Mesh(schBodyGeo, schBody), roof = new T.Mesh(schRoofGeo, schRoof);
        body.castShadow = roof.castShadow = true; body.userData.si = roof.userData.si = o.s.i;
        g.add(body, roof, new T.Mesh(schPoleGeo, schRoof), new T.Mesh(schFlagGeo, schFlag)); scene.add(g);
        const el = document.createElement("button"); el.type = "button"; el.className = "slab off"; el.dataset.si = String(o.s.i); el.setAttribute("aria-label", o.s.name);
        const ic = document.createElement("i"); ic.setAttribute("aria-hidden", "true"); const nm = document.createElement("span"); nm.textContent = o.s.short || o.s.name;
        el.append(ic, nm); labels.appendChild(el);
        return Object.assign(o, {g, body, roof, el});
      });
    const schMeshes = schObjs.flatMap(o => [o.body, o.roof]);
    // what the opening view shows: the places around downtown. On a map of schools alone, the schools around the one pin (or downtown)
    const far0 = p => Math.hypot(p.x - (PINS[0] ? PINS[0].x : 0), p.y - (PINS[0] ? PINS[0].y : 0));
    const nearest = schObjs.map(o => o.s).sort((a, b) => far0(a) - far0(b)), met = nearest.find(s => (D.tutorCounts || {})[s.name]);
    const FRAME = PINS.length > 1 ? (CORE.length ? CORE : PINS) : [...PINS, ...nearest.filter((p, i) => i < 3 || p === met)];
    // how many listed tutors meet near each school (from tutors.js), as a small number on its tag
    const tutorCounts = c => schObjs.forEach(o => {
      const n = o.many = (c && c[o.s.name]) || 0; let b = o.el.querySelector(".scount");
      o.el.setAttribute("aria-label", o.s.name + (n ? ", " + n + (n > 1 ? " tutors meet" : " tutor meets") + " near here" : ""));
      if (!n) { if (b) { b.remove(); o.w = 0; } return; }
      if (!b) { b = document.createElement("b"); b.className = "scount"; b.setAttribute("aria-hidden", "true"); o.el.append(b); }
      if (b.textContent !== String(n)) { b.textContent = String(n); o.w = 0; }
    });
    tutorCounts(D.tutorCounts);
    document.addEventListener("msto:tutorcounts", e => tutorCounts(e.detail));
    let schSel = -1;
    const lakeLabs = LAKES.map(l => { const el = document.createElement("span"); el.className = "llab"; el.setAttribute("aria-hidden", "true"); el.textContent = l.n; labels.appendChild(el); return {el, v: W3(l.cx, l.cy, .02)}; });
    // greater Madison's towns, written by hand when you pull back far enough to see them (a town with a pin is named just below it)
    const TOWNL = [["Madison", 6.0, 2.2, 1], ["Middleton", -10.4, 1.1], ["Verona", -12.1, -9.3], ["Fitchburg", -3.2, -9.4], ["Monona", 5.0, -2.7], ["McFarland", 8.6, -7.4], ["Sun Prairie", 13.9, 10.7], ["Waunakee", -5.8, 12.9], ["Cottage Grove", 15.0, .1]];
    const townLabs = TOWNL.filter(([, x, y]) => x > X0 + 1 && x < X1 - 1 && y > Y0 + .5 && y < Y1 - .5).map(([n, x, y, big]) => { const el = document.createElement("span"); el.className = "tlab off" + (big ? " big" : ""); el.setAttribute("aria-hidden", "true"); el.textContent = n; labels.appendChild(el); return {el, v: W3(x, y, .05)}; });
    if (document.fonts) document.fonts.ready.then(() => { lakeLabs.forEach(l => { l.w = 0; }); townLabs.forEach(l => { l.w = 0; }); schObjs.forEach(o => { o.w = 0; }); });
    // road names, set along the roads as on a printed map
    const roadLabs = (S.labels || []).map(([n, x, y, a, c]) => { const el = document.createElement("span"); el.className = "rlab off"; el.setAttribute("aria-hidden", "true"); el.textContent = n; labels.prepend(el);
      return {el, c, v: W3(x, y, .004), v2: W3(x + Math.cos(a) * .25, y + Math.sin(a) * .25, .004)}; });
    let tagDrag = -1e9; // when a drag that began on a name or a badge ended: that was no tap
    labels.addEventListener("click", e => { if (performance.now() - tagDrag < 350) return; const b = e.target.closest(".mlab"); if (b) pick(b.dataset.id); const c = e.target.closest(".slab"); if (!c) return; let i = +c.dataset.si;
      if (WAY.names && e.detail && c.classList.contains("dot") && !e.target.closest("span")) { // dots can sit close together, so a finger means the nearest one
        const r = box.getBoundingClientRect(), far = o => o.at ? Math.hypot(e.clientX - r.left - o.at[0], e.clientY - r.top - o.at[1]) : 1e9; i = schObjs.reduce((a, b) => far(b) < far(a) ? b : a).s.i; }
      pickSchool(i); });

    /* ---------- traffic: lights moving along the real road network ---------- */
    const LANES = [];
    [["motorway", 1], ["trunk", 1], ["primary", .45], ["sec", .25]].forEach(([k, w]) => (k === "sec" ? ST.sec : BIG[k]).forEach(p => {
      const cum = [0]; let L = 0;
      for (let i = 1; i < p.length; i++) { L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); cum.push(L); }
      const mid = p[p.length >> 1]; if (L > .6) LANES.push({p, cum, L, w: L * w * (1 + 4 * Math.exp(-((mid[0] - .4) ** 2 + (mid[1] - .4) ** 2) / 20))});
    }));
    const WT = LANES.reduce((s, l) => s + l.w, 0);
    const lane = () => { let r = rand() * WT; for (const l of LANES) { r -= l.w; if (r <= 0) return l; } return LANES[0]; };
    const ND = LANES.length ? (small ? 360 : 900) : 0;
    const dots = Array.from({length: ND}, () => { const l = lane(); return {l, s: rand() * l.L, v: (.16 + rand() * .22) * (rand() < .5 ? 1 : -1), k: rand()}; });
    const dPos = new Float32Array(ND * 3), dA = new Float32Array(ND), dC = new Float32Array(ND * 3), dD = new Float32Array(ND * 2), dGeo = new T.BufferGeometry();
    dGeo.setAttribute("position", new T.BufferAttribute(dPos, 3)); dGeo.setAttribute("a", new T.BufferAttribute(dA, 1)); dGeo.setAttribute("c", new T.BufferAttribute(dC, 3)); dGeo.setAttribute("dir", new T.BufferAttribute(dD, 2));
    // by day each car is a little toy, a rounded body with a pale cabin, turned the way it drives; by night only its lights show
    const dMat = new T.ShaderMaterial({
      uniforms: {uS: {value: 3}, uN: {value: 30}, uF: {value: 90}, uAsp: {value: 1.4}, uDk: {value: 0}},
      vertexShader: `attribute float a; attribute vec3 c; attribute vec2 dir; varying float va; varying vec3 vc; varying vec2 vd; uniform float uS, uN, uF, uAsp;
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
  vec4 p2 = projectionMatrix * (mv + viewMatrix * vec4(dir.x * .01, 0.0, -dir.y * .01, 0.0));
  vec2 s = (p2.xy / p2.w - gl_Position.xy / gl_Position.w) * vec2(uAsp, 1.0); float l = length(s); vd = l > 1e-7 ? s / l : vec2(1.0, 0.0);
  va = a * (1.0 - smoothstep(uN, uF, -mv.z)); vc = c; gl_PointSize = uS; }`,
      fragmentShader: `varying float va; varying vec3 vc; varying vec2 vd; uniform float uDk;
void main(){ vec2 p = gl_PointCoord - .5; p.y = -p.y;
  if (uDk > .5) { float d = length(p); if (d > .5) discard; gl_FragColor = vec4(vc, va * smoothstep(.5, .12, d)); return; }
  vec2 q = vec2(dot(p, vd), dot(p, vec2(-vd.y, vd.x)));
  float sd = length(max(abs(q) - vec2(.2, .05), 0.0)) - .11; if (sd > .03) discard;
  vec3 col = mix(vc, vec3(.86, .94, 1.0), step(abs(q.x - .03), .085) * step(abs(q.y), .095) * .7);
  col = mix(col, col * .42, smoothstep(-.035, 0.0, sd));
  gl_FragColor = vec4(col, va * (1.0 - smoothstep(0.0, .03, sd))); }`,
      transparent: true, depthWrite: false
    });
    const traffic = new T.Points(dGeo, dMat); traffic.frustumCulled = false; traffic.renderOrder = 10; scene.add(traffic);
    function moveDots(dt) {
      dots.forEach((d, i) => {
        d.s += d.v * dt;
        if (d.s < 0 || d.s > d.l.L) { d.l = lane(); d.s = d.v > 0 ? 0 : d.l.L; }
        const c = d.l.cum; let lo = 0, hi = c.length - 1;
        while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= d.s) lo = m; else hi = m; }
        const f = (d.s - c[lo]) / ((c[hi] - c[lo]) || 1), a = d.l.p[lo], b = d.l.p[hi], ex = b[0] - a[0], ey = b[1] - a[1], el = (Math.hypot(ex, ey) || 1) * Math.sign(d.v);
        dPos[i * 3] = a[0] + ex * f; dPos[i * 3 + 1] = .012; dPos[i * 3 + 2] = -(a[1] + ey * f); dD[i * 2] = ex / el; dD[i * 2 + 1] = ey / el;
        dA[i] = Math.min(1, Math.min(d.s, d.l.L - d.s) / .25);
      });
      dGeo.attributes.position.needsUpdate = true; dGeo.attributes.a.needsUpdate = true; dGeo.attributes.dir.needsUpdate = true;
    }
    moveDots(0);

    /* ---------- toy-town life: sailboats and their wakes, drifting clouds, hot-air balloons, and lights on the tallest roofs at night ---------- */
    // the sun: shadows fall the way the real sun is shining over Madison right now, kept high enough to light the streets
    const SUN0 = new T.Vector3(-.49, .82, .3).normalize(), SUN = SUN0.clone(); let sunAt = -99;
    const aimSun = () => { const s = sunOver(new Date()); if (night || s.alt < .03) { SUN.copy(SUN0); return; }
      const el = Math.min(1.1, Math.max(.66, s.alt + .38)), ca = Math.cos(el); SUN.set(-Math.sin(s.az) * ca, Math.sin(el), Math.cos(s.az) * ca).normalize(); };
    // sailboats keep to open water, sailing from one roomy spot to the next
    const roomy = (x, y, r) => { if (!wet(x, y)) return false; for (let k = 0; k < 8; k++) { const a = k * .7854; if (!wet(x + Math.cos(a) * r, y + Math.sin(a) * r)) return false; } return true; };
    const spot = (l, rnd) => { const r = Math.min(.3, (l.c - l.a) * .07); for (let k = 0; k < 50; k++) { const x = l.a + rnd() * (l.c - l.a), y = l.b + rnd() * (l.d - l.b); if (pip(x, y, l) && roomy(x, y, r)) return [x, y]; } return null; };
    const sea = (b, x1, y1) => { const r = Math.min(.2, (b.l.c - b.l.a) * .05); for (let k = 1; k <= 10; k++) { const f = k / 10; if (!roomy(b.x + (x1 - b.x) * f, b.y + (y1 - b.y) * f, r)) return false; } return true; };
    const FLEET = {"Lake Mendota": small ? 4 : 7, "Lake Monona": small ? 3 : 5, "Lake Wingra": 1, "Lake Waubesa": small ? 1 : 2, "Lake Kegonsa": small ? 1 : 2}, BOATS = [];
    LAKES.forEach(l => { for (let k = 0; k < (FLEET[l.n] || 0); k++) { const s = spot(l, rand); if (s) BOATS.push({l, x: s[0], y: s[1], h: rand() * 6.283, to: null, wait: 0, v: .05 + rand() * .04, ph: rand() * 6.283}); } });
    const NB = Math.max(1, BOATS.length), hullS = new T.Shape();
    hullS.moveTo(-.034, -.012); hullS.lineTo(.016, -.012); hullS.quadraticCurveTo(.036, -.008, .044, 0); hullS.quadraticCurveTo(.036, .008, .016, .012); hullS.lineTo(-.034, .012); hullS.closePath();
    const hullG = new T.ExtrudeGeometry(hullS, {depth: .01, bevelEnabled: false}); hullG.rotateX(-Math.PI / 2);
    const sailG = new T.BufferGeometry(); sailG.setAttribute("position", new T.Float32BufferAttribute([.004, .012, 0, .004, .088, 0, -.03, .014, 0, .006, .08, 0, .04, .012, 0, .006, .014, 0], 3)); sailG.computeVertexNormals();
    const hullM = new T.InstancedMesh(hullG, new T.MeshStandardMaterial({roughness: .45}), NB), sailM = new T.InstancedMesh(sailG, new T.MeshStandardMaterial({roughness: .7, side: T.DoubleSide}), NB);
    const wakeT = (() => { const c = mk(128, 32), g = c.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, 128, 32); const gr = g.createLinearGradient(128, 0, 0, 0); gr.addColorStop(0, "rgba(255,255,255,.95)"); gr.addColorStop(1, "rgba(255,255,255,0)");
      g.strokeStyle = gr; g.fillStyle = gr; g.lineWidth = 2.4; g.beginPath(); g.moveTo(128, 16); g.lineTo(0, 2); g.moveTo(128, 16); g.lineTo(0, 30); g.stroke();
      g.globalAlpha = .35; g.beginPath(); g.moveTo(128, 13); g.lineTo(0, 6); g.lineTo(0, 26); g.lineTo(128, 19); g.closePath(); g.fill(); return new T.CanvasTexture(c); })();
    const wakeG = new T.PlaneGeometry(.34, .1); wakeG.rotateX(-Math.PI / 2); wakeG.translate(-.034 - .17, 0, 0);
    const wakeM = new T.InstancedMesh(wakeG, new T.MeshBasicMaterial({alphaMap: wakeT, transparent: true, depthWrite: false, toneMapped: false, opacity: .85}), NB);
    { const HULL = [0xffffff, 0xff5a4e, 0x2f6fde, 0xffc23d, 0x1fb5a8, 0x27344c, 0xffffff], SAIL = [0xfffdf6, 0xfffdf6, 0xfffdf6, 0xff6b6b, 0xffd166, 0x6cc4ff], c = new T.Color();
      BOATS.forEach((b, i) => { hullM.setColorAt(i, hexL(c, HULL[(rand() * HULL.length) | 0])); sailM.setColorAt(i, hexL(c, SAIL[(rand() * SAIL.length) | 0])); }); }
    [hullM, sailM, wakeM].forEach(m => { m.count = BOATS.length; m.frustumCulled = false; scene.add(m); }); wakeM.renderOrder = 6;

    // clouds: soft puffs drifting east, each with a soft shadow sliding over the town below
    const puffG = (() => { const P = [];
      [[0, 0, 0, 1], [.95, -.12, .18, .74], [-.9, -.16, -.08, .7], [.38, .34, -.22, .7], [-.32, .3, .26, .62], [1.62, -.28, -.06, .5], [-1.55, -.32, .12, .48]].forEach(([x, y, z, r]) => {
        const p = new T.IcosahedronGeometry(r, 1).attributes.position;
        for (let i = 0; i < p.count; i++) { let py = p.getY(i) + y; if (py < -.3) py = -.3 - (-.3 - py) * .18; P.push(p.getX(i) + x, py, p.getZ(i) + z); } });
      const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g; })();
    const blobT = (() => { const c = mk(64, 64), g = c.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, "#fff"); gr.addColorStop(.5, "rgba(255,255,255,.6)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
    let cloudA = .92, shadeA = .08;
    const CLOUDS = Array.from({length: small ? 3 : 6}, () => {
      const m = new T.Mesh(puffG, new T.MeshStandardMaterial({color: 0xffffff, roughness: 1, flatShading: true, transparent: true, opacity: .92}));
      const s = .38 + rand() * .3; m.scale.set(s, s * (.7 + rand() * .25), s * (.75 + rand() * .2)); m.rotation.y = rand() * 6.283; m.renderOrder = 13;
      const sh = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({color: 0x1d3550, alphaMap: blobT, transparent: true, depthWrite: false, toneMapped: false, opacity: .08}));
      sh.rotation.x = -Math.PI / 2; sh.scale.set(s * 3.6, s * 2.5, 1); sh.renderOrder = 7; scene.add(m, sh);
      return {m, sh, x: X0 + rand() * (X1 - X0), y: -5 + rand() * 12, h: 1.4 + rand() * .5, v: .07 + rand() * .05};
    });

    // hot-air balloons, striped (one in ISO's own colour), loop slowly over the isthmus and Lake Mendota
    const envG = new T.LatheGeometry([[.12, 0], [.22, .07], [.4, .24], [.5, .46], [.49, .64], [.42, .8], [.27, .94], [.1, .995], [0, 1]].map(([r, y]) => new T.Vector2(r, y)), 16);
    const basG = new T.BoxGeometry(.028, .02, .028), basM = new T.MeshStandardMaterial({color: 0x7a5232, roughness: .9});
    const ropeG = new T.BufferGeometry(); ropeG.setAttribute("position", new T.Float32BufferAttribute([.017, 0, .017, .011, -.036, .011, -.017, 0, .017, -.011, -.036, .011, .017, 0, -.017, .011, -.036, -.011, -.017, 0, -.017, -.011, -.036, -.011], 3));
    const ropeM = new T.LineBasicMaterial({color: 0x6b5a48, transparent: true, opacity: .8});
    const stripes = (t, cols) => { const g = t.image.getContext("2d"); for (let i = 0; i < 16; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(i, 0, 1, 1); } t.needsUpdate = true; };
    const BALLOONS = (small ? [0] : [0, 1]).map(k => {
      const tex = new T.CanvasTexture(mk(16, 1)); tex.magFilter = T.NearestFilter; tex.encoding = T.sRGBEncoding;
      const em = new T.MeshStandardMaterial({roughness: .55, map: tex, emissive: 0xff9a3c, emissiveIntensity: 0, side: T.DoubleSide});
      const g = new T.Group(), env = new T.Mesh(envG, em), bas = new T.Mesh(basG, basM); env.scale.setScalar(.2); bas.position.y = -.046;
      g.add(env, bas, new T.LineSegments(ropeG, ropeM)); scene.add(g);
      if (k) stripes(tex, ["#ffc93c", "#22b8a8", "#ffc93c", "#ff7a59"]);
      return {g, env, em, tex, k, a: rand() * 6.283, cx: k ? -3.6 : .7, cy: k ? 3.4 : .2, rx: k ? 2.6 : 3.4, ry: k ? 1.7 : 1.9, w: (k ? -1 : 1) * (.011 + rand() * .004), h: k ? 1.05 : .85, hop: 0};
    });

    // after dark: red lights blink on the tallest roofs, and every boat shows a mast light
    const TALL = B.filter(b => b[4] > .085).sort((p, q) => q[4] - p[4]).slice(0, 36), NK = TALL.length + BOATS.length;
    const kPos = new Float32Array(Math.max(1, NK) * 3), kC = new Float32Array(Math.max(1, NK) * 3), kP = new Float32Array(Math.max(1, NK)), kGeo = new T.BufferGeometry();
    TALL.forEach((b, i) => { kPos.set([b[0], b[4] + .004, -b[1]], i * 3); kC.set([1, .2, .14], i * 3); kP[i] = reduce ? -1 : rand(); });
    BOATS.forEach((b, j) => { const i = TALL.length + j; kC.set([1, .94, .78], i * 3); kP[i] = -1; });
    kGeo.setAttribute("position", new T.BufferAttribute(kPos, 3)); kGeo.setAttribute("c", new T.BufferAttribute(kC, 3)); kGeo.setAttribute("ph", new T.BufferAttribute(kP, 1)); kGeo.setDrawRange(0, NK);
    const kMat = new T.ShaderMaterial({uniforms: {uS: {value: 6}, uT: {value: 0}, uTall: GU.uTall},
      vertexShader: "attribute vec3 c; attribute float ph; varying vec3 vc; varying float vb; uniform float uS, uT, uTall;\nvoid main(){ vec3 at = position; if (ph >= 0.0) at.y *= uTall; vec4 mv = modelViewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mv; vc = c; vb = ph < 0.0 ? .8 : .12 + .88 * pow(max(0.0, sin((uT * .8 + ph) * 6.2832)), 8.0); gl_PointSize = uS; }",
      fragmentShader: "varying vec3 vc; varying float vb;\nvoid main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(vc, vb * smoothstep(.5, .05, d)); }",
      transparent: true, depthWrite: false, blending: T.AdditiveBlending});
    const beacons = new T.Points(kGeo, kMat); beacons.frustumCulled = false; beacons.renderOrder = 12; beacons.visible = false; scene.add(beacons);

    const bm4 = new T.Matrix4(), bq = new T.Quaternion(), be = new T.Euler(0, 0, 0, "YXZ"), bv = new T.Vector3(), b1 = new T.Vector3(1, 1, 1);
    function moveBoats(dt) {
      BOATS.forEach((b, i) => {
        if (dt > 0) {
          if (b.to && Math.hypot(b.to[0] - b.x, b.to[1] - b.y) < .12) b.to = null;
          if (!b.to && (b.wait -= dt) <= 0) { b.wait = 1; for (let k = 0; k < 5 && !b.to; k++) { const s = spot(b.l, Math.random); if (s && sea(b, s[0], s[1])) b.to = s; } }
          if (b.to) b.h += wrapA(Math.atan2(b.to[1] - b.y, b.to[0] - b.x) - b.h) * Math.min(1, dt * .7); else b.h += dt * .5;
          const cx = Math.cos(b.h), sy = Math.sin(b.h), nx = b.x + cx * b.v * dt, ny = b.y + sy * b.v * dt;
          if (wet(nx, ny) && wet(nx + cx * .07, ny + sy * .07)) { b.x = nx; b.y = ny; } else { b.to = null; b.h += dt * 1.6; }
        }
        be.set(.1 + Math.sin(tt * .9 + b.ph) * .05, b.h, 0); bq.setFromEuler(be); bv.set(b.x, -.074 + Math.sin(tt * 1.7 + b.ph) * .0012, -b.y);
        bm4.compose(bv, bq, b1); hullM.setMatrixAt(i, bm4); sailM.setMatrixAt(i, bm4);
        be.set(0, b.h, 0); bq.setFromEuler(be); bv.y = -.0665; bm4.compose(bv, bq, b1); wakeM.setMatrixAt(i, bm4);
        const j = (TALL.length + i) * 3; kPos[j] = b.x + Math.cos(b.h) * .004; kPos[j + 1] = .016; kPos[j + 2] = -(b.y + Math.sin(b.h) * .004);
      });
      hullM.instanceMatrix.needsUpdate = sailM.instanceMatrix.needsUpdate = wakeM.instanceMatrix.needsUpdate = true;
      if (night) kGeo.attributes.position.needsUpdate = true;
    }
    function moveClouds(dt) {
      const flat = Math.min(1, Math.max(0, (cam.pitch - 1.2) / .2));
      CLOUDS.forEach(c => { c.x += c.v * dt; if (c.x > X1 + 4) { c.x = X0 - 4; c.y = -5 + Math.random() * 12; }
        c.m.position.set(c.x, c.h, -c.y);
        const k = Math.min(1, Math.max(0, (c.m.position.distanceTo(camera.position) - cam.dist * 1.15) / (cam.dist * .5))) * (1 - flat) * Math.min(1, Math.max(0, (34 - cam.dist) / 10)); // never between you and the place you're looking at
        c.m.material.opacity = cloudA * k; c.m.visible = k > .01;
        const f = c.h / Math.max(.3, SUN.y); c.sh.position.set(c.x - SUN.x * f, .008, -c.y - SUN.z * f); c.sh.material.opacity = shadeA * (1 - flat * .6); c.sh.visible = shadeA > 0; });
    }
    function moveBalloons(dt) {
      BALLOONS.forEach((b, i) => { b.a += b.w * dt; b.hop = Math.max(0, b.hop - dt);
        const x = b.cx + Math.cos(b.a) * b.rx, y = b.cy + Math.sin(b.a) * b.ry, up = b.hop > 0 ? Math.sin((1 - b.hop / 1.4) * Math.PI) * .2 : 0;
        b.g.position.set(x, b.h + Math.sin(tt * .35 + i * 2) * .05 + up, -y); b.g.rotation.y = tt * .06 + i * 2;
        b.em.emissiveIntensity = night ? .42 + Math.sin(tt * 9 + i) * .06 + Math.sin(tt * 23 + i * 3) * .05 : 0; });
    }
    // a click can find a balloon (it hops) or a boat (it says hello from its lake)
    const FUNX = [...BALLOONS.map(b => b.env), sailM, hullM];

    /* ---------- camera ---------- */
    const HOME = {x: .3, y: .1, yaw: .6, pitch: .46, dist: 9}, KEYS = ["x", "y", "yaw", "pitch", "dist"];
    const cam = Object.assign({}, HOME), goal = Object.assign({}, HOME);
    // from street level out to all of greater Madison (and no farther), and from a low angle to straight down
    const ZMIN = 1.2, PMIN = .3, PMAX = 1.5, FRINGE = 3.2;
    let sel = null, idle = 0, W = 0, H = 0, growT = 1, introLeft = 0, touched = false, full = false, pinged = 0;
    // the farthest view: greater Madison from above, filling the frame across its width (or its height, on a tall screen)
    const zTop = () => { const ty = Math.tan(camera.fov * Math.PI / 360), a = camera.aspect || 1.4; return Math.min((Y1 - Y0) / (2 * ty), (X1 - X0) / (2 * ty * a)) * (WAY.far || 1.1); };
    // pulled far back, the camera looks a little more steeply down, so the view stays over the land. It never lies flat by itself
    const pFloor = d => { const z = zTop(), k = Math.min(1, Math.max(0, (d - z * .55) / (z * .45))); return PMIN + (.8 - PMIN) * k * k * (3 - 2 * k); };
    // the middle of the view stays far enough inside greater Madison that the edges of the screen reach at most a little past it
    const clampXY = o => { const hh = o.dist * Math.tan(camera.fov * Math.PI / 360), hw = hh * (camera.aspect || 1.4), c = Math.abs(Math.cos(o.yaw)), sn = Math.abs(Math.sin(o.yaw));
      const ex = Math.max(0, c * hw + sn * hh - FRINGE), ey = Math.max(0, sn * hw + c * hh - FRINGE);
      o.x = X0 + ex <= X1 - ex ? Math.min(X1 - ex, Math.max(X0 + ex, o.x)) : (X0 + X1) / 2;
      o.y = Y0 + ey <= Y1 - ey ? Math.min(Y1 - ey, Math.max(Y0 + ey, o.y)) : (Y0 + Y1) / 2; };
    const clampGoal = () => { goal.dist = Math.min(zTop(), Math.max(ZMIN, goal.dist)); goal.pitch = Math.min(PMAX, Math.max(pFloor(goal.dist), goal.pitch)); clampXY(goal); };
    function placeCamera() {
      const cp = Math.cos(cam.pitch), t = W3(cam.x, cam.y, 0);
      camera.position.set(t.x + Math.sin(cam.yaw) * cp * cam.dist, Math.sin(cam.pitch) * cam.dist, t.z + Math.cos(cam.yaw) * cp * cam.dist);
      camera.near = Math.max(.02, cam.dist * .025); camera.far = cam.dist * 3 + 40; camera.updateProjectionMatrix(); camera.lookAt(t);
      const s = Math.max(2.2, cam.dist * .62), sc = sun.shadow.camera;
      sc.left = -s; sc.right = s; sc.top = s; sc.bottom = -s; sc.near = .5; sc.far = s * 4 + 20; sc.updateProjectionMatrix();
      const sd = s * 1.9 + 4.5; sun.position.set(t.x + SUN.x * sd, SUN.y * sd, t.z + SUN.z * sd); sun.target.position.copy(t);
      scene.fog.near = cam.dist * 1.25; scene.fog.far = cam.dist * 2.6 + 14; dMat.uniforms.uN.value = scene.fog.near; dMat.uniforms.uF.value = scene.fog.far;
    }
    // The opening view frames central Madison, whatever the box's shape; places farther out wait at the edges.
    const fc = new T.PerspectiveCamera(30, 1, .5, 400), fv = new T.Vector3();
    const room = () => WAY.names ? [48 / box.clientHeight - LIM.yb, 1 - 2 * (LIM.top + 32) / box.clientHeight] : [-.84, .66]; // the lowest and the highest a place may be: in the apps, whatever their own bars leave
    function stand(H, a) {
      const cp = Math.cos(H.pitch); fc.aspect = a; fc.fov = camera.fov;
      fc.position.set(H.x + Math.sin(H.yaw) * cp * H.dist, Math.sin(H.pitch) * H.dist, -H.y + Math.cos(H.yaw) * cp * H.dist);
      fc.lookAt(H.x, 0, -H.y); fc.updateMatrixWorld(); fc.updateProjectionMatrix();
      return Math.min(6, Math.max(1, H.dist / 6));
    }
    const lean = (H, a) => { const ps = stand(H, a), [low, up] = room(), ys = FRAME.map(p => fv.set(p.x, .24 * ps, -p.y).project(fc).y); return Math.abs(Math.min(...ys) + Math.max(...ys) - low - up); }; // how far off centre a view is
    function fits(H, a) {
      const ps = stand(H, a), [low, up] = room();
      return FRAME.every(p => { fv.set(p.x, .24 * ps, -p.y).project(fc); return Math.abs(fv.x) < .74 && fv.y < up && fv.y > low && !(fv.x > LIM.xr - .1 && fv.y > LIM.yt - .1); });
    }
    // It opens over downtown from a low angle, so Madison stands up at once. On a wide screen: across Lake Monona to the Capitol, with Lake Mendota
    // behind it. On a tall one: up the isthmus from the west, with a lake on either side.
    const VIEW = a => a >= 1.1 ? {x: .35, y: .25, yaw: .58, pitch: .35, dist: 8.6} : {x: -.2, y: .3, yaw: -.88, pitch: .5, dist: 12}, FOV = a => a >= 1.1 ? 32 : a > .7 ? 38 : 46;
    function fitHome() {
      const a = camera.aspect; Object.assign(HOME, (WAY.view || VIEW)(a));
      if (PINS.length === 1) { // a family's own spot: the schools closest to it have to be in the picture. From farther out it looks over their shoulder, toward downtown
      const me = PINS[0]; if (Math.hypot(me.x, me.y) > 3.5) HOME.yaw = Math.atan2(me.x, -me.y);
      const reach = () => { const top = zTop(); for (let d = 6; d < top; d *= 1.05) { const o = Object.assign({}, HOME, {dist: d}); if (WAY.names) clampXY(o); if (fits(o, a)) return d; } return top; };
      let hi = reach();
      if (PINS.length < 2 && FRAME.length) { // schools alone: from the middle of them, wherever the closest view that holds them all is
        const c = Math.cos(HOME.yaw), s = Math.sin(HOME.yaw), mid = f => { const L = FRAME.map(f); return (Math.min(...L) + Math.max(...L)) / 2; };
        const r = mid(p => p.x * c + p.y * s), u = mid(p => p.y * c - p.x * s), tries = [];
        for (let k = -9; k <= 9; k++) { const up = u + k * .6; HOME.x = r * c - up * s; HOME.y = r * s + up * c; tries.push({x: HOME.x, y: HOME.y, d: reach()}); }
        const best = Math.min(...tries.map(t => t.d)) * 1.08, off = t => { const o = Object.assign({}, HOME, {x: t.x, y: t.y, dist: best}); if (WAY.names) clampXY(o); return lean(o, a); };
        const at = tries.filter(t => t.d < best).map(t => [off(t), t]).sort((p, q) => p[0] - q[0])[0][1]; // several are about as close: the best centred one
        HOME.x = at.x; HOME.y = at.y; hi = best; }
      HOME.dist = Math.max(8, hi); }
      HOME.dist = Math.min(zTop(), HOME.dist); HOME.pitch = Math.max(HOME.pitch, pFloor(HOME.dist)); clampXY(HOME);
      if (!sel && schSel < 0 && !touched) { Object.assign(goal, HOME); goal.yaw = cam.yaw + wrapA(HOME.yaw - cam.yaw); }
    }
    const pick = id => document.dispatchEvent(new CustomEvent("msto:pinpick", {detail: id}));
    function fly(id) {
      const o = pinObjs.find(o => o.p.id === id); sel = o ? id : null; idle = 0; touched = false;
      pinObjs.forEach(x => x.el.classList.toggle("sel", x.p.id === sel)); if (o) letSchoolGo();
      if (!o) return;
      Object.assign(goal, {x: o.p.x, y: o.p.y - .1, dist: id === "downtown" ? 2.8 : id === "campus" ? 3 : 4.4, pitch: .5});
      goal.yaw = cam.yaw + wrapA(HOME.yaw + (o.p.i % 3 - 1) * .35 - cam.yaw); clampGoal(); wake();
    }
    function home() { sel = null; touched = false; pinObjs.forEach(x => x.el.classList.remove("sel")); letSchoolGo(); Object.assign(goal, HOME); goal.yaw = cam.yaw + wrapA(HOME.yaw - cam.yaw); idle = 0; wake(); }
    // a move of the visitor's own: the slow drift stops, and a running tour gives way
    const user = () => { touched = true; idle = 0; const now = performance.now(); if (now - pinged > 400) { pinged = now; document.dispatchEvent(new CustomEvent("msto:mapuser")); } wake(); };
    document.addEventListener("msto:mappin", e => fly(e.detail));
    document.addEventListener("msto:mapreset", home);
    document.addEventListener("msto:mapzoom", e => zoomAt(null, e.detail > 0 ? .6 : 1.65));
    // a high school, picked on the map or stepped to from the panel beside it
    function letSchoolGo() { schSel = -1; schObjs.forEach(x => x.el.classList.remove("sel")); }
    // its card may lie over the map: it takes the middle of what's left, above the phone apps' card, or under the website's when that covers the top (full screen on a phone)
    const lift = () => { if (WAY.lift) return WAY.lift; const c = document.documentElement.classList.contains("mapfull") && document.getElementById("mapinfo"), r = c && c.getBoundingClientRect();
      return r && r.width > innerWidth * .55 ? -.5 * r.bottom / innerHeight : 0; };
    const picked = () => schObjs.find(o => o.s.i === schSel);
    function centre(o) { const k = lift() * 2 * goal.dist * Math.tan(camera.fov * Math.PI / 360) / Math.sin(goal.pitch); goal.x = o.s.x + Math.sin(goal.yaw) * k; goal.y = o.s.y - .08 - Math.cos(goal.yaw) * k; }
    function aimSchool() {
      const o = picked(); if (!o) return;
      goal.dist = WAY.near || 2.8; goal.pitch = .52; goal.yaw = cam.yaw + wrapA(HOME.yaw - cam.yaw); centre(o);
      clampGoal(); wake();
    }
    function flySchool(i) {
      const o = schObjs.find(o => o.s.i === i); if (!o) { letSchoolGo(); wake(); return; } // -1: none is chosen any more
      schSel = i; schObjs.forEach(x => x.el.classList.toggle("sel", x.s.i === i)); sel = null; pinObjs.forEach(x => x.el.classList.remove("sel")); idle = 0; touched = false;
      aimSchool();
    }
    const pickSchool = i => { flySchool(i); document.dispatchEvent(new CustomEvent("msto:schoolpick", {detail: i})); aimSchool(); }; // again, now that its card is drawn
    document.addEventListener("msto:mapschool", e => flySchool(e.detail));

    /* ---------- where the pointer meets the ground ---------- */
    const pts = new Map(), ray = new T.Raycaster(), ndc = new T.Vector2(), plane = new T.Plane(new T.Vector3(0, 1, 0), 0);
    const sync = () => { placeCamera(); camera.updateMatrixWorld(); };
    function gnd(nx, ny, maxT) {
      ndc.set(nx, ny); ray.setFromCamera(ndc, camera); const o = ray.ray.origin, d = ray.ray.direction;
      let t = d.y < -1e-6 ? -o.y / d.y : Infinity; const hit = t <= maxT; if (!hit) t = maxT;
      return {x: o.x + d.x * t, y: -(o.z + d.z * t), hit};
    }
    const ground = (cx, cy) => { const r = canvas.getBoundingClientRect(); if (!r.width) return null;
      const g = gnd((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1, cam.dist * 9); return g.hit ? g : null; };
    // zoom about a point on screen (the cursor, the fingers), so the place under it stays where it is
    function zoomAt(e, s, direct) {
      const zt = zTop(), nd = Math.min(zt, Math.max(ZMIN, goal.dist * s)); s = nd / goal.dist; if (Math.abs(s - 1) < 1e-4) return;
      const p = e ? ground(e.clientX, e.clientY) : null;
      const f = o => { if (p) { o.x = p.x + (o.x - p.x) * s; o.y = p.y + (o.y - p.y) * s; } o.dist = Math.min(zt, Math.max(ZMIN, o.dist * s)); o.pitch = Math.min(PMAX, Math.max(o.pitch, pFloor(o.dist))); clampXY(o); };
      f(goal); if (direct) f(cam); user();
    }

    /* ---------- input: drag to move, right-drag (or Shift, Ctrl, ⌘, Alt) to turn and tilt, wheel or pinch to zoom, twist to turn ---------- */
    let drag = null, moved = false, engaged = false, turnMode = false, nudged = false, vel = {x: 0, y: 0, t: 0};
    const aim = e => { const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); };
    const hitPin = e => { aim(e); const h = ray.intersectObjects(pinObjs.map(o => o.head))[0]; return h && h.object.userData.id; };
    const hitSch = e => { if (!schMeshes.length) return null; aim(e); const h = ray.intersectObjects(schMeshes, false)[0]; return h ? h.object.userData.si : null; };
    const hitFun = e => { aim(e); const h = ray.intersectObjects(FUNX)[0]; if (!h) return null;
      if (h.object === sailM || h.object === hullM) return h.instanceId != null && BOATS[h.instanceId] ? {boat: BOATS[h.instanceId]} : null;
      return {balloon: BALLOONS.find(b => b.env === h.object)}; };
    let curT = 0;
    const aimAt = e => { const now = performance.now(); if (now - curT < 50) return; curT = now; const g = ground(e.clientX, e.clientY);
      document.dispatchEvent(new CustomEvent("msto:mapcursor", {detail: g ? {lat: LAT0 + g.y / KY, lon: LON0 + g.x / KX} : null})); };
    canvas.addEventListener("pointerleave", () => { curT = 0; document.dispatchEvent(new CustomEvent("msto:mapcursor", {detail: null})); });
    const found = f => { if (f.balloon) { f.balloon.hop = 1.4; say("You found a hot-air balloon!", 2600); } else if (f.boat) say(`Ahoy from ${f.boat.l.n}!`, 2600);
      document.dispatchEvent(new CustomEvent("msto:mapfun", {detail: f.balloon ? "balloon" : "boat"})); };
    const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || ""), coarse = matchMedia("(pointer: coarse)").matches;
    const hint = document.createElement("p"); hint.className = "maphint"; hint.setAttribute("aria-hidden", "true");
    const tidyDots = s => { const parts = s.split(" · "); return parts.length < 2 ? s : parts.map(x => x.replace(/ /g, "\u00a0").replace(/-/g, "-\u2060")).join("\u00a0· "); }; // on a narrow screen lines break after a dot, nowhere else
    hint.textContent = tidyDots(coarse ? "Drag to move · two fingers to zoom, turn and tilt" : "Drag to move · right-drag to turn · click, then scroll to zoom");
    let hintT = 0; const say = (txt, ms) => { hint.textContent = tidyDots(txt); hint.classList.remove("gone"); clearTimeout(hintT); hintT = setTimeout(() => hint.classList.add("gone"), ms); };
    // a grab: the spot under the pointer, or between two fingers, stays under it as it moves
    const grabAt = (x, y) => { sync(); return ground(x, y); };
    function slide(g, x, y) {
      if (!g) return null; sync(); const p = ground(x, y); if (!p) return null;
      let dx = p.x - g.x, dy = p.y - g.y; const m = Math.hypot(dx, dy), cap = cam.dist * .6; if (m > cap) { dx *= cap / m; dy *= cap / m; }
      cam.x -= dx; cam.y -= dy; goal.x -= dx; goal.y -= dy; clampXY(cam); clampXY(goal); return [dx, dy];
    }
    function begin() {
      const p = [...pts.values()]; vel = {x: 0, y: 0, t: 0};
      if (p.length === 1) drag = {x: p[0].x, y: p[0].y, turn: turnMode, g: turnMode ? null : grabAt(p[0].x, p[0].y)};
      else if (p.length > 1) { const [a, b] = p; drag = {two: true, d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), g: grabAt((a.x + b.x) / 2, (a.y + b.y) / 2), from: p.map(q => ({x: q.x, y: q.y})), beside: Math.abs(a.y - b.y) < Math.abs(a.x - b.x) * 1.2}; }
      else drag = null;
    }
    // a finger may also come down on a name or a badge (tag): a tap chooses it, anything more moves the map
    const down = e => {
      const tag = e.currentTarget === labels; if (e.pointerType === "mouse" && (tag || e.button > 2)) return;
      turnMode = e.pointerType !== "touch" && (e.button === 2 || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey);
      pts.set(e.pointerId, {x: e.clientX, y: e.clientY, tag, sx: e.clientX, sy: e.clientY}); idle = 0; moved = false; engaged = true;
      if (!tag) hold(e.pointerId);
      begin();
    };
    const hold = id => { try { canvas.setPointerCapture(id); } catch (_) {} };
    const move = e => {
      if (!pts.has(e.pointerId)) { if (e.pointerType === "mouse" && e.currentTarget === canvas) { canvas.classList.toggle("over", !!hitPin(e) || hitSch(e) != null || !!hitFun(e)); aimAt(e); } return; }
      const me = pts.get(e.pointerId); me.x = e.clientX; me.y = e.clientY;
      if (!drag) return;
      const p = [...pts.values()];
      if (!moved && p.length > 1) pts.forEach((_, id) => hold(id));
      else if (!moved && me.tag) { if (Math.hypot(me.x - me.sx, me.y - me.sy) < 8) return; hold(e.pointerId); begin(); moved = true; canvas.classList.add("drag"); hint.classList.add("gone"); user(); }
      if (drag.two && p.length > 1) {
        const [a, b] = p, d = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
        // two fingers side by side, going up or down together, tilt the city. Anything else they do moves, turns and zooms it
        if (!drag.way) { const [ax, ay, bx, by] = [a.x - drag.from[0].x, a.y - drag.from[0].y, b.x - drag.from[1].x, b.y - drag.from[1].y];
          const one = Math.hypot(ax, ay), other = Math.hypot(bx, by), most = Math.max(one, other); if (most < 7 || Math.min(one, other) < 3 && most < 18) return; // each finger reports for itself: wait for both
          if (drag.beside && ay * by > 0 && Math.min(Math.abs(ay), Math.abs(by)) > 2 && Math.abs(ay) > Math.abs(ax) * 1.4 && Math.abs(by) > Math.abs(bx) * 1.4 && Math.abs(ay - by) < 9) { drag.way = "tilt"; drag.y = (a.y + b.y) / 2; }
          else { drag.way = "move"; drag.d = d; drag.ang = ang; drag.g = grabAt((a.x + b.x) / 2, (a.y + b.y) / 2); } }
        if (drag.way === "tilt") { const y = (a.y + b.y) / 2; goal.pitch += (y - drag.y) * .006; drag.y = y; clampGoal(); if (!moved) { moved = true; user(); hint.classList.add("gone"); } touched = true; idle = 0; wake(); return; }
        if (d > 0 && drag.d > 0) { const nd = Math.min(zTop(), Math.max(ZMIN, goal.dist * drag.d / d)); cam.dist *= nd / goal.dist; goal.dist = nd; goal.pitch = Math.max(goal.pitch, pFloor(nd)); }
        const da = wrapA(ang - drag.ang); cam.yaw += da; goal.yaw += da; drag.d = d; drag.ang = ang;
        slide(drag.g, (a.x + b.x) / 2, (a.y + b.y) / 2);
        if (!moved) { moved = true; user(); hint.classList.add("gone"); } touched = true; idle = 0; wake(); return;
      }
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
      if (!moved) { if (Math.abs(dx) + Math.abs(dy) < 2) return; moved = true; canvas.classList.add("drag"); hint.classList.add("gone"); user(); }
      if (drag.turn) { goal.yaw -= dx * .006; goal.pitch += dy * .004; clampGoal(); }
      else { const m = slide(drag.g, e.clientX, e.clientY), now = performance.now();
        if (m) { const dt = Math.max(8, now - (vel.t || now - 16)); vel = {x: vel.x * .5 - m[0] / dt * .5, y: vel.y * .5 - m[1] / dt * .5, t: now}; } }
      touched = true; idle = 0; wake();
    };
    const up = e => {
      const me = pts.get(e.pointerId); if (!me) return; pts.delete(e.pointerId);
      if (me.tag && moved) tagDrag = performance.now();
      if (pts.size) { begin(); return; } // one finger lifted: carry on with the other
      const was = drag; drag = null; canvas.classList.remove("drag");
      if (!moved && me.tag) return; // its own click follows
      if (!moved && e.type === "pointerup") { const id = hitPin(e); if (id) { pick(id); return; } const si = hitSch(e); if (si != null) { pickSchool(si); return; } const f = hitFun(e); if (f) found(f); else document.dispatchEvent(new CustomEvent("msto:mapblank")); return; }
      // let go while moving: the map glides on and settles
      if (was && !was.turn && !was.two && e.type === "pointerup" && performance.now() - vel.t < 70) {
        let gx = vel.x * 260, gy = vel.y * 260; const m = Math.hypot(gx, gy), cap = cam.dist * .3; if (m > cap) { gx *= cap / m; gy *= cap / m; }
        goal.x += gx; goal.y += gy; clampXY(goal); wake(); }
    };
    [canvas, labels].forEach(n => { n.addEventListener("pointerdown", down); n.addEventListener("pointermove", move); n.addEventListener("pointerup", up); n.addEventListener("pointercancel", up); });
    canvas.addEventListener("contextmenu", e => e.preventDefault());
    // the wheel zooms in full screen, after a click on the map, or with Ctrl or ⌘ held (a trackpad pinch); otherwise the page scrolls on
    box.addEventListener("pointerleave", () => { engaged = false; nudged = false; });
    box.addEventListener("wheel", e => {
      if (!active) return;
      if (!(full || engaged || e.ctrlKey || e.metaKey)) { if (!nudged && !coarse) { nudged = true; say(`Click the map or hold ${mac ? "⌘" : "Ctrl"} to zoom with scroll`, 2400); } return; }
      e.preventDefault();
      let d = e.deltaY * (e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? 300 : 1); if (!d) return;
      const k = e.ctrlKey && Math.abs(d) < 40 ? .011 : .0028; d = Math.max(-200, Math.min(200, d));
      zoomAt(e.target.closest(".mmap,.mapctl") ? null : e, Math.exp(d * k));
    }, {passive: false});
    canvas.addEventListener("dblclick", e => zoomAt(e, e.shiftKey ? 2 : .5));
    // the keyboard: arrows or WASD move, + and − zoom, Q and E turn, Page Up and Page Down tilt, N faces north, 0 resets, F for full screen
    canvas.tabIndex = 0; canvas.removeAttribute("aria-hidden"); canvas.setAttribute("role", "application"); canvas.setAttribute("aria-roledescription", "3D map");
    canvas.setAttribute("aria-label", "Madison in 3D. Arrow keys move, plus and minus zoom, Q and E turn, Page Up and Page Down tilt, F opens full screen.");
    document.addEventListener("keydown", e => {
      if (!active || e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return;
      const kp = document.getElementById("kpal"); if (kp && !kp.hidden) return;
      if (e.key === "Escape" && full) { e.preventDefault(); setFull(false); return; }
      const t = e.target; if (t !== canvas && !(full && !(t.closest && t.closest("input,textarea,select,[contenteditable]")))) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key, st = goal.dist * .14, sn = Math.sin(goal.yaw), cs = Math.cos(goal.yaw);
      const go = (f, r) => { goal.x += (-sn * f + cs * r) * st; goal.y += (cs * f + sn * r) * st; clampXY(goal); user(); };
      switch (k) {
        case "ArrowUp": case "w": go(1, 0); break;
        case "ArrowDown": case "s": go(-1, 0); break;
        case "ArrowLeft": case "a": go(0, -1); break;
        case "ArrowRight": case "d": go(0, 1); break;
        case "+": case "=": zoomAt(null, 1 / 1.45); break;
        case "-": case "_": zoomAt(null, 1.45); break;
        case "q": goal.yaw -= .26; user(); break;
        case "e": goal.yaw += .26; user(); break;
        case "PageUp": goal.pitch += .12; clampGoal(); user(); break;
        case "PageDown": goal.pitch -= .12; clampGoal(); user(); break;
        case "n": goal.yaw = cam.yaw - wrapA(cam.yaw); user(); break;
        case "0": case "Home": home(); break;
        case "f": setFull(!full); break;
        default: return;
      }
      e.preventDefault();
    });

    const ctl = box.querySelector(".mapctl"), note = box.querySelector(".mapnote");
    const LIM = {xr: .78, yt: 0, yb: .74, mx: 9, my: -9, top: 0};

    /* ---------- compass: shows north, and turns the model back to it ---------- */
    const comp = document.createElement("button"); comp.type = "button"; comp.className = "mbtn mcomp"; comp.setAttribute("aria-label", "Turn the map to face north");
    comp.innerHTML = '<span class="needle" aria-hidden="true"><b>N</b></span>';
    const needle = comp.firstChild;
    comp.addEventListener("click", () => { goal.yaw = cam.yaw - wrapA(cam.yaw); user(); });

    /* ---------- 2D and 3D: look straight down at the map, or back at an angle ---------- */
    const tilt = document.createElement("button"); tilt.type = "button"; tilt.className = "mbtn m2d";
    let flat = null, pitch3 = .5, yaw3 = null;
    const tiltLabel = () => { const f = goal.pitch > 1.3; if (f === flat) return; flat = f; document.dispatchEvent(new CustomEvent("msto:mapflat", {detail: f})); tilt.textContent = f ? "3D" : "2D"; tilt.setAttribute("aria-label", f ? "Show the map in 3D" : "Show the map from straight above"); };
    document.addEventListener("msto:maptilt", e => { if (e.detail !== goal.pitch > 1.3) tilt.click(); });
    // 2D has north at the top, and 3D goes back to the side it was seen from. A chosen school that's in the middle stays there
    tilt.addEventListener("click", () => {
      const o = picked(), mid = o && Math.hypot(o.s.x - goal.x, o.s.y - goal.y) < goal.dist * .3;
      if (goal.pitch > 1.3) { goal.pitch = Math.min(1.2, pitch3); if (yaw3 !== null && Math.abs(wrapA(goal.yaw)) < .02) goal.yaw = cam.yaw + wrapA(yaw3 - cam.yaw); }
      else { pitch3 = goal.pitch; yaw3 = goal.yaw; goal.pitch = PMAX; goal.yaw = cam.yaw - wrapA(cam.yaw); }
      if (mid) centre(o); clampGoal(); user(); tiltLabel();
    });
    tiltLabel();

    /* ---------- full screen: the map takes the whole window, and every gesture goes to it ---------- */
    const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
    const EXPAND = svg("M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"), SHRINK = svg("M9 4v5H4M15 4v5h5M15 20v-5h5M9 20v-5H4");
    const fsBtn = document.createElement("button"); fsBtn.type = "button"; fsBtn.className = "mbtn mfull";
    const fsLabel = () => { fsBtn.innerHTML = full ? SHRINK : EXPAND; fsBtn.setAttribute("aria-label", full ? "Exit full screen" : "Open the map full screen");
      fsBtn.setAttribute("aria-pressed", String(full)); fsBtn.title = full ? "Exit full screen (Esc)" : "Full screen (F)"; };
    function setFull(on) {
      on = !!on; if (on === full) return; full = on;
      box.classList.toggle("full", on); root.classList.toggle("mapfull", on); root.style.overflow = on ? "hidden" : ""; fsLabel();
      if (on) { canvas.focus({preventScroll: true}); say(coarse ? "Drag to move · two fingers to zoom, turn and tilt" : "Drag to move · right-drag to turn · scroll to zoom · Esc to close", 4200); }
      idle = 0; wake();
    }
    fsBtn.addEventListener("click", () => setFull(!full)); fsLabel();
    document.addEventListener("msto:go", () => setFull(false));

    /* ---------- overview: all of Madison, north up, with the part in view outlined; press or drag on it to go there ---------- */
    const mm = document.createElement("div"); mm.className = "mmap"; mm.setAttribute("aria-hidden", "true");
    const mmc = document.createElement("canvas"), mmb = document.createElement("canvas"); mm.appendChild(mmc);
    const AR = (Y1 - Y0) / (X1 - X0), hex = n => "#" + n.toString(16).padStart(6, "0"), CORN = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    let mmOn = false, mmDrag = false, mmAcc = "#7e97ff";
    function mmBase() {
      const cw = mmc.clientWidth; if (!cw) return;
      const pr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(cw * pr), h = Math.round(cw * AR * pr);
      mmc.width = mmb.width = w; mmc.height = mmb.height = h;
      const g = mmb.getContext("2d"), dk = isDark(), P = PAL[dk ? "dark" : "light"], kx = w / (X1 - X0), ky = h / (Y1 - Y0);
      const path = pl => { g.beginPath(); pl.forEach(([x, y], i) => { const X = (x - X0) * kx, Y = (Y1 - y) * ky; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }); };
      g.clearRect(0, 0, w, h); g.lineJoin = g.lineCap = "round";
      g.fillStyle = hex(dk ? 0x26282e : P.land); g.beginPath(); if (g.roundRect) g.roundRect(0, 0, w, h, 7 * pr); else g.rect(0, 0, w, h); g.fill();
      g.fillStyle = hex(dk ? 0x22332a : P.park); PARKS.forEach(q => { path(q.pts); g.fill(); });
      g.strokeStyle = dk ? "rgba(255,206,150,.2)" : "rgba(80,68,50,.2)"; g.lineWidth = .5 * pr; [ST.ter, ST.sec].forEach(L => L.forEach(l => { path(l); g.stroke(); }));
      g.strokeStyle = dk ? "rgba(255,226,184,.6)" : "rgba(80,68,50,.55)"; g.lineWidth = .9 * pr; ["primary", "trunk", "motorway"].forEach(k => BIG[k].forEach(p => { path(p); g.stroke(); }));
      g.fillStyle = hex(dk ? 0x174a6c : 0x55b5e6); LAKES.forEach(l => { path(l.pts); g.closePath(); g.fill(); });
      g.strokeStyle = hex(dk ? 0x2a6f94 : 0x3aa6d8); g.lineWidth = 1.1 * pr; (G.roads.river || []).forEach(a => { path(dec(a)); g.stroke(); });
      g.fillStyle = dk ? "#ef8a7b" : "#d9604f"; schObjs.forEach(o => { g.beginPath(); g.arc((o.s.x - X0) * kx, (Y1 - o.s.y) * ky, 1.3 * pr, 0, 7); g.fill(); });
    }
    function mmDraw() {
      if (!mmOn || !mmc.width) return;
      const g = mmc.getContext("2d"), w = mmc.width, h = mmc.height, kx = w / (X1 - X0), ky = h / (Y1 - Y0), pr = w / (mmc.clientWidth || w);
      g.clearRect(0, 0, w, h); g.drawImage(mmb, 0, 0);
      g.beginPath(); CORN.forEach(([a, b], i) => { const q = gnd(a, b, cam.dist * 2.1), X = (q.x - X0) * kx, Y = (Y1 - q.y) * ky; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }); g.closePath();
      g.fillStyle = mmAcc; g.globalAlpha = .2; g.fill(); g.globalAlpha = 1; g.strokeStyle = mmAcc; g.lineWidth = 1.6 * pr; g.lineJoin = "round"; g.stroke();
      PINS.forEach(p => { g.globalAlpha = .75; g.beginPath(); g.arc((p.x - X0) * kx, (Y1 - p.y) * ky, 1.5 * pr, 0, 7); g.fill(); });
      g.globalAlpha = 1; g.beginPath(); g.arc((cam.x - X0) * kx, (Y1 - cam.y) * ky, 2.4 * pr, 0, 7); g.fill();
    }
    const mmGo = e => { const r = mmc.getBoundingClientRect(); if (!r.width) return;
      goal.x = X0 + (e.clientX - r.left) / r.width * (X1 - X0); goal.y = Y1 - (e.clientY - r.top) / r.height * (Y1 - Y0); clampXY(goal); user(); };
    mm.addEventListener("pointerdown", e => { e.preventDefault(); mmDrag = true; try { mm.setPointerCapture(e.pointerId); } catch (_) {} mmGo(e); });
    mm.addEventListener("pointermove", e => { if (mmDrag) mmGo(e); });
    ["pointerup", "pointercancel"].forEach(t => mm.addEventListener(t, () => { mmDrag = false; }));

    /* ---------- theme ---------- */
    function theme() {
      const dk = isDark(), P = PAL[dk ? "dark" : "light"], cs = getComputedStyle(root);
      const bg = new T.Color(P.air); // the far country fades into the sky's own color
      scene.background = bg; if (!scene.fog) scene.fog = new T.Fog(bg.clone(), 20, 80); else scene.fog.color.copy(bg);
      setc(LU.uLand.value, P.land); setc(LU.uPark.value, P.park); setc(LU.uGrid.value, P.grid); setc(LU.uField.value, P.field); setc(LU.uSide.value, P.side);
      farms(P);
      night = dk;
      setc(roadMat.color, P.road); setc(motorMat.color, P.motor); setc(riverMat.color, P.river); setc(waterMat.color, P.water); setc(bMat.color, P.bld); setc(tMat.color, P.tree);
      setc(hMat.color, P.bld); WU.uWin.value = dk ? 1.35 : 0; WU.uDay.value = dk ? 0 : 1; setc(WAU.uShallow.value, P.shallow); WAU.uFoam.value = dk ? .16 : .55; setc(TU.uTrunk.value, P.trunk);
      // the Capitol is floodlit after dark
      setc(marble.emissive, dk ? 0xffe2b4 : 0); marble.emissiveIntensity = dk ? .3 : 0; setc(gold.emissive, dk ? 0xffc46b : 0); gold.emissiveIntensity = dk ? .9 : 0;
      // streets: soft asphalt by day, a warm glow of street lights by night
      [[minMat, dk ? [0x30333a, 0xffc583, .24, .92] : [0xb3b6bd, 0, 0, .9]], [terMat, dk ? [0x3a3d46, 0xffd29a, .34, .96] : [0xa7abb4, 0, 0, .94]], [secMat, dk ? [0x40444d, 0xffdcae, .45, 1] : [0x9ca1ab, 0, 0, 1]],
       [roadMat, dk ? [0x464a54, 0xffe2b8, .62, 1] : [0x8f95a1, 0, 0, 1]], [motorMat, dk ? [0x4d515c, 0xffe9c9, .75, 1] : [0x858b98, 0, 0, 1]]]
        .forEach(([m, [c, e, ei, op]]) => { setc(m.color, c); setc(m.emissive, e); m.emissiveIntensity = ei; m.opacity = op; m.envMapIntensity = P.env; });
      SU.uBoost.value = dk ? 1 : 1.35;
      shadowMat.opacity = dk ? .7 : .28; setc(sun.color, P.sunC); sun.intensity = P.sun; hemi.intensity = P.hemi; setc(hemi.color, P.sky); setc(hemi.groundColor, P.ground); renderer.toneMappingExposure = P.exp;
      // clouds are white puffs by day and faint moonlit shapes by night (with no shadows); the blinking roof lights and mast lights come on after dark
      cloudA = dk ? .5 : .92; shadeA = dk ? 0 : .08; CLOUDS.forEach(c => setc(c.m.material.color, dk ? 0x56607c : 0xffffff));
      beacons.visible = dk; aimSun();
      const k = dk ? "d" : "l"; scene.environment = ENV[k] || (ENV[k] = envFor(dk));
      [landMat, fringeMat, roadMat, motorMat, riverMat, bMat, hMat, tMat, marble].forEach(m => { m.envMapIntensity = P.env; }); waterMat.envMapIntensity = P.wenv;
      const acc = cs.getPropertyValue("--accent").trim() || "#2347d9", ac = new T.Color(acc).convertSRGBToLinear(); mmAcc = acc; if (mmOn) mmBase();
      headMat.color.copy(ac); headMat.emissive.copy(ac); pinObjs.forEach(o => { o.beam.material.color.copy(ac); o.ringM.material.color.copy(ac); });
      setc(schBody.color, dk ? 0x9a5148 : 0xd9604f); setc(schRoof.color, dk ? 0x6a6f7e : 0xf7f2e8); schFlag.color.copy(ac);
      if (BALLOONS[0]) stripes(BALLOONS[0].tex, [acc, "#fff6e8", "#ff6a5c", "#fff6e8"]);
      // traffic: head and tail lights at night; by day toy cars in red, yellow, blue, green, orange, white, teal, pink and the accent colour
      const TOY = [0xff4b4b, 0xffc533, 0x3d8bff, 0x22c55e, 0xff8a3d, 0xffffff, 0x14b8a6, 0xf472b6].map(h => new T.Color(h)), A = new T.Color(acc), HL = new T.Color(0xfff1d6), TL = new T.Color(0xff5a48);
      dots.forEach((d, i) => { const c = dk ? (d.v > 0 ? HL : TL) : d.k < .1 ? A : TOY[Math.floor(d.k * 97) % TOY.length]; dC[i * 3] = c.r; dC[i * 3 + 1] = c.g; dC[i * 3 + 2] = c.b; });
      dGeo.attributes.c.needsUpdate = true; dMat.blending = dk ? T.AdditiveBlending : T.NormalBlending; dMat.uniforms.uDk.value = dk ? 1 : 0; dMat.needsUpdate = true;
      wake();
    }
    new MutationObserver(() => setTimeout(theme, 30)).observe(root, {attributes: true, attributeFilter: ["data-theme"]});
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => setTimeout(theme, 30));

    /* ---------- frame ---------- */
    const v = new T.Vector3(), v2 = new T.Vector3(), px = (n, s) => ((n * .5 + .5) * s).toFixed(1) + "px";
    function size() {
      const w = box.clientWidth, h = box.clientHeight; if (w < 2 || h < 2) return false;
      if (w !== W || h !== H) { W = w; H = h; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap, Math.sqrt(3.2e6 / (W * H))));
        renderer.setSize(W, H, false); camera.aspect = W / H; camera.fov = (WAY.fov || FOV)(camera.aspect);
        mmOn = getComputedStyle(mm).display !== "none";
        if (mmOn) { LIM.mx = 2 * (mm.offsetLeft - 16) / W - 1; LIM.my = 1 - 2 * (mm.offsetTop - 12) / H; mmBase(); } else { LIM.mx = 9; LIM.my = -9; }
        if (ctl) { LIM.xr = Math.min(.9, 2 * (ctl.offsetLeft - 20) / W - 1); LIM.yt = 1 - 2 * (ctl.offsetTop + ctl.offsetHeight + 8) / H; }
        if (WAY.top) LIM.top = WAY.top();
        if (note) LIM.yb = Math.min(.9, 1 - 2 * (H - note.offsetTop + 10) / H); lakeLabs.forEach(l => { l.w = 0; }); townLabs.forEach(l => { l.w = 0; }); schObjs.forEach(o => { o.w = 0; }); fitHome(); if (!touched) aimSchool(); }
      return true;
    }
    function place() {
      const close = cam.dist < 13;
      // a place out of frame waits at the edge, pointing the way
      pinObjs.forEach(o => { if (o.p.id === "downtown") v.set(o.g.position.x, .34 * cap.scale.y, o.g.position.z); else o.head.getWorldPosition(v); v.project(camera);
        let x = v.x, y = v.y; const behind = v.z > 1; if (behind) { x = -x; y = -y; }
        const away = behind || x > .94 || x < -.94 || y > (WAY.names ? .9 : 1 - 2 * (50 + LIM.top) / H) || y < -.9, under = !away && ((x > LIM.xr && y > LIM.yt) || (x > LIM.mx && y < LIM.my)), out = away || under;
        o.el.classList.toggle("edge", out);
        if (out) { const m = under ? 1 : Math.max(Math.abs(x) / .9, y > 0 ? y / .86 : -y / LIM.yb, 1e-6); x /= m; y /= m; if (x > LIM.xr && y > LIM.yt) { const m2 = x / LIM.xr; x /= m2; y /= m2; }
          if (x > LIM.mx && y < LIM.my) { const m3 = Math.min(x / LIM.mx, y / LIM.my); x /= m3; y /= m3; }
          o.el.style.setProperty("--a", Math.atan2(-v.y * (behind ? -1 : 1), v.x * (behind ? -1 : 1)).toFixed(3) + "rad"); }
        o.sx = (x * .5 + .5) * W; o.sy = (-y * .5 + .5) * H; o.out = out; o.z = v.z; });
      // the screen the names must keep clear of: the controls (top right), the minimap (bottom right) and the credit line
      const ctlX = (LIM.xr + 1) / 2 * W, ctlY = (1 - LIM.yt) / 2 * H, mmX = (LIM.mx + 1) / 2 * W, mmY = (1 - LIM.my) / 2 * H, botY = (1 + LIM.yb) / 2 * H;
      const dome = [0, .34].map(h => v.set(0, h * cap.scale.y, 0).project(camera) && [(v.x * .5 + .5) * W, (-v.y * .5 + .5) * H, v.z]), dw = Math.max(6, (dome[0][1] - dome[1][1]) * .42), domeBox = dome[0][2] < 1 ? [dome[0][0] - dw, dome[1][1], dome[0][0] + dw, dome[0][1]] : [-9, -9, -9, -9];
      // no tag lies on another: each shows its whole name where there's room and two letters where there isn't, on a taller pole or a step along the edge if it has to be
      const put = [[ctlX, 0, W, ctlY], [mmX, mmY, W, H]], hits = (a, L) => L.some(b => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]);
      const free = (b, pad) => { const a = [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad]; return a[0] > 3 && a[2] < W - 3 && a[1] > 3 + LIM.top && a[3] < H - 3 && !hits(a, put); };
      if (WAY.names) pinObjs.forEach(o => { o.box = [o.sx - 26, o.sy - 38, o.sx + 26, o.sy - 6]; });
      else [...pinObjs].sort((a, b) => a.out - b.out || (b.p.id === sel) - (a.p.id === sel) || a.p.i - b.p.i).forEach(o => {
        let best = null; const nm = o.el.lastChild, whole = o.nw || (o.nw = nm.scrollWidth + 28);
        if (o.out) { const side = Math.abs(o.sx / W - .5) > Math.abs(o.sy / H - .5);
          for (let i = 0; i < 25; i++) { const d = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 14, X = Math.max(24, Math.min(W - 24, o.sx + (side ? 0 : d))), Y = Math.max(24 + LIM.top, Math.min(H - 24, o.sy + (side ? d : 0))), b = [X - 18, Y - 17, X + 18, Y + 17]; if (free(b, 1)) { best = {b, X, Y}; break; } }
          if (!best) best = {b: [-9, -9, -9, -9], X: o.sx, Y: o.sy, none: true}; }
        else { const ways = close || o.p.id === sel ? [[1, 12], [1, 30], [1, 48], [1, 66], [0, 12], [0, 48], [0, 84]] : [[0, 12], [0, 48], [0, 84]];
          for (const [all, pole] of ways) { const h = all ? whole / 2 : 17, dx = Math.max(16 - h, Math.min(h - 16, Math.max(6 + h - o.sx, Math.min(0, W - 6 - h - o.sx)))), b = [o.sx + dx - h, o.sy - pole - 32, o.sx + dx + h, o.sy - pole + 2], now = o.all === all && o.pole === pole; if (free(b, now ? 1 : 6)) { best = {b, all, pole, dx}; break; } }
          if (!best) best = {b: [o.sx - 17, o.sy - 44, o.sx + 17, o.sy - 10], all: 0, pole: 12};
          Object.assign(best, {X: o.sx, Y: o.sy}); }
        put.push(best.b); o.box = best.b; o.all = best.all; o.pole = best.pole;
        const up = o.out ? 12 : best.pole; o.up = reduce || o.up == null || Math.abs(up - o.up) < .5 ? up : o.up + (up - o.up) * .22;
        o.el.classList.toggle("whole", !o.out && !!best.all); o.el.classList.toggle("off", !!best.none); o.el.style.setProperty("--pole", o.up.toFixed(1) + "px"); o.el.style.setProperty("--dx", (best.dx || 0).toFixed(1) + "px"); o.sx = best.X; o.sy = best.Y; });
      pinObjs.forEach(o => { o.el.style.setProperty("--x", o.sx.toFixed(1) + "px"); o.el.style.setProperty("--y", o.sy.toFixed(1) + "px"); o.el.style.zIndex = String(o.out ? 900 : 1000 - Math.round(o.z * 900)); });
      const pinBox = o => o.box;
      // a lake's name steps around any pin that would cover it and slides out from under the controls; with nowhere free it waits
      const lk = [];
      lakeLabs.forEach(l => { v.copy(l.v).project(camera); const lim = 1 - (l.w || (l.w = l.el.offsetWidth || 90)) / W - .04;
        let at = null;
        if (!(v.z > 1 || Math.abs(v.x) > lim + .3 || Math.abs(v.y) > .88 || cam.dist < 1.8)) {
          const x0 = (Math.max(-lim, Math.min(lim, v.x)) * .5 + .5) * W, y0 = (-v.y * .5 + .5) * H, hw = l.w / 2 + 4;
          const sx = hw * .6;
          for (const [dx, dy] of [[0, 0], [0, 30], [0, -30], [-sx, 0], [sx, 0], [-sx, 30], [sx, 30], [-sx, -30], [sx, -30], [0, 56], [0, -56]]) { const y = y0 + dy; let x = x0 + dx;
            if (y - 10 < ctlY && x + hw > ctlX) x = ctlX - hw; if (y + 10 > mmY && x + hw > mmX) x = Math.min(x, mmX - hw);
            if (x - hw < 4 || y - 10 < 4 + LIM.top || y + 10 > botY) continue;
            if (hits([x - hw, y - 11, x + hw, y + 11], [domeBox])) continue;
            if (pinObjs.some(o => { const b = pinBox(o); return x - hw < b[2] && x + hw > b[0] && y - 10 < b[3] && y + 10 > b[1]; })) continue;
            if (lk.some(b => x - hw < b[2] && x + hw > b[0] && y - 11 < b[3] && y + 11 > b[1])) continue;
            if (WAY.names && schObjs.some(o => o.at && x - hw < o.at[0] + 12 && x + hw > o.at[0] - 12 && y - 10 < o.at[1] + 12 && y + 10 > o.at[1] - 12)) continue;
            at = [x, y]; lk.push([x - hw, y - 11, x + hw, y + 11]); break; } }
        l.on = !!at; l.el.classList.toggle("off", !at);
        if (at) { l.sx = at[0]; l.sy = at[1]; l.el.style.setProperty("--x", at[0].toFixed(1) + "px"); l.el.style.setProperty("--y", at[1].toFixed(1) + "px"); } });
      // town names: each takes the first spot near its town that covers no pin, lake name, other town, the controls or the minimap
      const towns = !close && !WAY.names, taken = [], tShown = [];
      if (towns) { pinObjs.forEach(o => taken.push(pinBox(o)));
        lakeLabs.forEach(l => { if (l.on) taken.push([l.sx - l.w / 2 - 6, l.sy - 11, l.sx + l.w / 2 + 6, l.sy + 11]); }); }
      townLabs.forEach(l => { let at = null;
        if (towns) { v.copy(l.v).project(camera);
          if (v.z <= 1) { if (!l.w) { l.w = l.el.offsetWidth || 80; l.h = l.el.offsetHeight || 20; }
            const x0 = (v.x * .5 + .5) * W, y0 = (-v.y * .5 + .5) * H, hw = l.w / 2 + 4, hh = l.h / 2;
            for (const [dx, dy] of [[0, 0], [0, 32], [0, -32], [-hw, 0], [hw, 0]]) {
              const x = x0 + dx, y = y0 + dy, a = [x - hw, y - hh, x + hw, y + hh];
              if (a[0] < 8 || a[2] > W - 8 || a[1] < 8 || a[3] > botY || (a[2] > ctlX && a[1] < ctlY) || (a[2] > mmX && a[3] > mmY)) continue;
              if (taken.some(b => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1])) continue;
              at = [x, y]; taken.push(a); tShown.push(at); break; } } }
        l.el.classList.toggle("off", !at); if (at) { l.el.style.setProperty("--x", at[0].toFixed(1) + "px"); l.el.style.setProperty("--y", at[1].toFixed(1) + "px"); } });
      // high schools are places too. From far away each is a small red dot you can select (its name shows when you point at it);
      // close in, the dot becomes a name tag on the schoolhouse. Neither covers a pin or a lake's name, and tags keep clear of each other.
      const sNear = cam.dist < 9, sTaken = [];
      pinObjs.forEach(o => sTaken.push(pinBox(o))); lk.forEach(b => sTaken.push(b));
      // (In the apps the ones with tutors come first, and a tag that has no room above its schoolhouse goes under it.)
      const per = H / (2 * cam.dist * Math.tan(camera.fov * Math.PI / 360)), inTurn = WAY.names ? [...schObjs].sort((a, b) => (b.s.i === schSel) - (a.s.i === schSel) || (b.many || 0) - (a.many || 0)) : schObjs;
      inTurn.forEach(o => { let on = false, x0 = 0, y0 = 0; const tag = sNear || o.s.i === schSel;
        if (o.tag !== tag) { o.tag = tag; o.el.classList.toggle("dot", !tag); }
        o.g.localToWorld(v.set(0, tag ? .1 : .04, 0)).project(camera);
        if (v.z <= 1 && Math.abs(v.x) < .95 && Math.abs(v.y) < .92) {
          const x = (v.x * .5 + .5) * W, y = (-v.y * .5 + .5) * H; x0 = x; y0 = y;
          if (tag && !o.w) { o.w = o.el.offsetWidth || 96; o.h = o.el.offsetHeight || 26; }
          const spot = (d, p) => { const a = tag ? [x - o.w / 2, y + d - o.h - 6, x + o.w / 2, y + d - 6] : [x - 7, y - 7, x + 7, y + 7]; // p: more room than it needs
            return {a, d, clear: !(a[0] < 6 || a[2] > W - 6 || a[1] < 6 + LIM.top || a[3] > botY || (a[2] > ctlX && a[1] < ctlY) || (a[2] > mmX && a[3] > mmY)) && (WAY.names && !tag || !sTaken.some(b => a[0] - p < b[2] && a[2] + p > b[0] && a[1] - p < b[3] && a[3] + p > b[1]))}; };
          let at = spot(0, o.low ? 8 : 0); if (!at.clear && WAY.names && tag) { const under = spot(.15 * per + o.h + 12, 0); if (under.clear) at = under; } o.low = at.d > 0;
          if (at.clear || o.s.i === schSel) { on = true; if (tag) { sTaken.push(at.a); tShown.push([x, y + at.d - o.h / 2 - 6]); }
            o.el.style.setProperty("--x", x.toFixed(1) + "px"); o.el.style.setProperty("--y", (y + at.d).toFixed(1) + "px"); } }
        o.el.classList.toggle("off", !on); if (WAY.names) { o.at = on && !tag ? [x0, y0] : null; } });
      if (WAY.names) {
        const dots = schObjs.filter(o => o.at); taken.forEach(b => sTaken.push(b));
        [...schObjs].sort((a, b) => (b.named ? 1 : 0) - (a.named ? 1 : 0)).forEach(o => { let named = false;
          if (o.at) { const n = o.el.children[1]; if (!o.nw) { o.nw = n.offsetWidth || 70; o.nh = n.offsetHeight || 16; }
            const y = o.at[1], hn = o.nw / 2 + 3, x = Math.max(6 + hn, Math.min(W - 6 - hn, o.at[0])), dx = Math.abs(x - o.at[0]) < hn - 12 ? x - o.at[0] : NaN;
            if (dx === dx) for (const under of o.under ? [true, false] : [false, true]) { // above its dot, or under it
              const b = under ? [x - o.nw / 2 - 3, y + 9, x + o.nw / 2 + 3, y + 11 + o.nh] : [x - o.nw / 2 - 3, y - 11 - o.nh, x + o.nw / 2 + 3, y - 9];
              if (b[0] < 6 || b[2] > W - 6 || b[1] < 6 + LIM.top || b[3] > botY || (b[2] > ctlX && b[1] < ctlY) || sTaken.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])
                || dots.some(q => q !== o && b[0] < q.at[0] + 9 && b[2] > q.at[0] - 9 && b[1] < q.at[1] + 9 && b[3] > q.at[1] - 9)) continue;
              named = true; n.style.setProperty("--dx", dx.toFixed(1) + "px"); sTaken.push(b); tShown.push([x, (b[1] + b[3]) / 2]); if (!!o.under !== under) { o.under = under; o.el.classList.toggle("under", under); } break; } }
          if (o.named !== named) { o.named = named; o.el.classList.toggle("named", named); } });
      }
      // road names: the main roads first, more as you come closer, none on top of another
      const lim = cam.dist < 4.5 ? 1 : cam.dist < 7.5 ? 2 : cam.dist < 12 ? 3 : 9, shown = tShown; sTaken.push(domeBox);
      roadLabs.forEach(r => { let off = r.c < lim;
        if (!off) { v.copy(r.v).project(camera); off = v.z > 1 || Math.abs(v.x) > .9 || Math.abs(v.y) > .86;
          if (!off) { const lx = (v.x * .5 + .5) * W, ly = (-v.y * .5 + .5) * H; off = shown.some(([qx, qy]) => Math.abs(qx - lx) < 130 && Math.abs(qy - ly) < 30);
            v2.copy(r.v2).project(camera); let ang = Math.atan2(-(v2.y - v.y) * H, (v2.x - v.x) * W);
            let hw = 0, hh = 0;
            if (!off) { const w = r.w || (r.w = r.el.offsetWidth || 90), c = Math.abs(Math.cos(ang)), s = Math.abs(Math.sin(ang)); hw = (c * w + s * 16) / 2 + 3; hh = (s * w + c * 16) / 2 + 2; const a = [lx - hw, ly - hh, lx + hw, ly + hh];
              off = a[0] < 4 || a[2] > W - 4 || a[1] < 4 + LIM.top || a[3] > botY || (a[2] > ctlX && a[1] < ctlY) || (a[2] > mmX && a[3] > mmY) || hits(a, sTaken); }
            if (!off) { shown.push([lx, ly]); sTaken.push([lx - hw + 4, ly - hh + 3, lx + hw - 4, ly + hh - 3]);
              if (ang > Math.PI / 2) ang -= Math.PI; else if (ang < -Math.PI / 2) ang += Math.PI;
              r.el.style.setProperty("--x", lx.toFixed(1) + "px"); r.el.style.setProperty("--y", ly.toFixed(1) + "px"); r.el.style.setProperty("--r", ang.toFixed(3) + "rad"); } } }
        r.el.classList.toggle("off", off); });
      needle.style.transform = `rotate(${cam.yaw.toFixed(3)}rad)`;
    }
    let raf = 0, last = 0, t = 0, tt = 0, active = false, seen = false, calm = 1;
    let slowF = 0, shown = false;
    function frame(now) {
      raf = 0;
      // when nobody is steering, the city's own motion (boats, clouds, cars) looks just as smooth at 30 frames a second
      const gap = now - last;
      if (!drag && idle > 1.5 && introLeft <= 0 && growT >= 1 && gap < 30) { if (active && seen && !document.hidden) raf = requestAnimationFrame(frame); return; }
      if (gap > 45 && gap < 200) { if (++slowF > 40 && dprCap > 1) { dprCap = 1; W = 0; } } else slowF = Math.max(0, slowF - 1);
      const dt = Math.min(.05, Math.max(.001, gap / 1000)); last = now; idle += dt;
      calm += ((idle > 30 && !drag ? 0 : 1) - calm) * Math.min(1, dt * 1.2);
      const ld = dt * calm; t += ld; // the city's own clock: boats, clouds, traffic and the slow turn all run on it
      if (!size()) return;
      if (introLeft > 0) introLeft -= dt;
      if (!reduce && !WAY.still && !drag && !sel && schSel < 0 && !touched && idle > 6) goal.yaw -= ld * .04;
      const k = reduce ? 1 : 1 - Math.exp(-dt * (introLeft > 0 ? 2.1 : 4.2));
      KEYS.forEach(key => { cam[key] += (goal[key] - cam[key]) * k; });
      if (growT < 1) { growT = Math.min(1, growT + dt / 1.6); GU.uGrow.value = 1 - Math.pow(1 - growT, 3); }
      if (!reduce) { n1.offset.x += ld * .02; n1.offset.y += ld * .011; n2.offset.x -= ld * .013; n2.offset.y += ld * .017; moveDots(ld); }
      tt = reduce ? 0 : t; const md = reduce ? 0 : ld; moveBoats(md); moveClouds(md); moveBalloons(md);
      if (t - sunAt > 30) { sunAt = t; aimSun(); }
      const ps = Math.min(6, Math.max(1, cam.dist / 6)), up = Math.min(1, Math.max(0, (cam.dist - 2.5) / 28)), tall = 1 + 2 * up * (2 - up);
      GU.uTall.value = tall; cap.scale.set(1 + (tall - 1) * .55, tall, 1 + (tall - 1) * .55);
      pinObjs.forEach((o, i) => { const on = o.p.id === sel; o.g.scale.setScalar(ps * (on ? 1.5 : 1));
        const ph = (t * .5 + i * .137) % 1; o.ringM.scale.setScalar(1 + ph * 3.4); o.ringM.material.opacity = (1 - ph) * (on ? .9 : .55);
        o.head.position.y = .24 + Math.sin(t * 1.6 + i) * .006; o.beam.material.opacity = on ? .95 : .6; });
      schObjs.forEach(o => o.g.scale.setScalar(ps * (o.s.i === schSel ? 1.3 : 1)));
      const prr = renderer.getPixelRatio();
      dMat.uniforms.uS.value = prr * (night ? Math.min(5, 2.2 + 9 / cam.dist) : Math.min(16, 3 + 17 / cam.dist)); dMat.uniforms.uAsp.value = camera.aspect;
      kMat.uniforms.uT.value = tt; kMat.uniforms.uS.value = prr * Math.min(7, 2.4 + 7 / cam.dist);
      box.classList.toggle("flat", cam.pitch > 1.25);
      SU.uPx.value = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, H * renderer.getPixelRatio());
      placeCamera(); renderer.render(scene, camera); place(); mmDraw(); tiltLabel();
      if (!shown) { shown = true; box.classList.remove("drawing"); document.dispatchEvent(new CustomEvent("msto:mapready")); setTimeout(() => hint.classList.add("gone"), 7000); } // the map, its names and its buttons all appear with the first picture
      const still = calm < .004 && !drag && introLeft <= 0 && growT >= 1 && KEYS.every(key => Math.abs(goal[key] - cam[key]) < 1e-4);
      if (active && seen && !document.hidden && !still) raf = requestAnimationFrame(frame);
    }
    function wake() { if (!raf && active && seen && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }
    function intro() {
      if (reduce) { growT = 1; GU.uGrow.value = 1; return; }
      growT = 0; GU.uGrow.value = 0; introLeft = 1.5; idle = 0;
      Object.assign(cam, {x: HOME.x, y: HOME.y, yaw: HOME.yaw - .6, pitch: HOME.pitch + .28, dist: HOME.dist * 1.6}); // it swings in low, and is never seen lying flat
      if (!sel) { Object.assign(goal, HOME); touched = false; }
    }

    // everything is built: show it in place of the flat map
    box.prepend(canvas);
    box.addEventListener("pointermove", () => { if (idle > 20) { idle = 0; wake(); } }, {passive: true}); box.appendChild(labels); box.appendChild(hint);
    document.addEventListener("msto:page", e => { if (e.detail === "map") setTimeout(() => hint.classList.add("gone"), 7000); });
    if (ctl) { const zr = ctl.querySelector("#zreset"); ctl.prepend(fsBtn); ctl.insertBefore(tilt, zr); ctl.insertBefore(comp, zr); }
    box.appendChild(mm);
    if (note) note.innerHTML = 'Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors<span class="nx"> · heights exaggerated</span>';
    box.classList.add("is3d");
    new IntersectionObserver(es => { seen = es[es.length - 1].isIntersecting; wake(); }).observe(box);
    new ResizeObserver(() => wake()).observe(box);
    document.addEventListener("msto:mapmeasure", () => { W = 0; wake(); }); // what lies over the map changed
    document.addEventListener("visibilitychange", wake);
    const onPage = id => { const was = active; active = id === "map"; if (active && !was) intro(); wake(); };
    const set = async () => { theme(); await pause(); size(); Object.assign(cam, HOME); Object.assign(goal, HOME); placeCamera(); await pause(); };
    // the graphics chip prepares each kind of surface once: first all of them together, in the background (prepare.js). Then, still
    // before the map appears, everything is drawn once out of sight, a piece at a time
    const each = async (r, all) => {
      const known = new Set(), seen = all.map(o => o.visible); all.forEach(o => { o.visible = false; });
      try { for (const o of all) {
        const mats = [], cut = []; o.traverse(n => { if (n.material) mats.push(...[].concat(n.material)); if (n.frustumCulled) cut.push(n); }); if (mats.every(m => known.has(m))) continue;
        mats.forEach(m => known.add(m)); cut.forEach(n => { n.frustumCulled = false; }); o.visible = true;
        try { r.render(scene, camera); } finally { o.visible = false; cut.forEach(n => { n.frustumCulled = true; }); }
        await pause();
      } } finally { all.forEach((o, i) => { o.visible = seen[i]; }); }
    };
    // (surfaces with their own code go first: they are the ones that ask the chip a question, and it answers only once it has drawn what came before)
    const coded = o => o.material && o.material.isShaderMaterial ? 0 : 1, things = scene.children.filter(o => !o.isLight).sort((a, b) => coded(a) - coded(b)), own = pmrem;
    if (window.MSTO_PREPARE) await window.MSTO_PREPARE(T, renderer, async q => { pmrem = new T.PMREMGenerator(q); await set(); await each(q, things); });
    pmrem = own; ENV = {}; await set(); await each(renderer, things.filter(o => o.visible));
    document.addEventListener("msto:page", e => onPage(e.detail));
    onPage((document.querySelector(".page.active") || {}).id);
    // a place picked in the panel while the city was still going up
    const pin = document.querySelector('#mapsvg .pin[aria-pressed="true"]'), sch = document.querySelector('#mapsvg .school[aria-pressed="true"]');
    if (pin) fly(pin.dataset.id); else if (sch) flySchool(+sch.dataset.s);
  }
})();
