/* 3D without the wait: on someone's first visit the graphics chip turns each kind of surface into a small program, and
   three.js waits for them one at a time, which froze the page for seconds. prepare() walks through the first picture with a stand-in
   that draws nothing, only to hear which programs it needs, asks for all of them together, and hands them to the real renderer once
   they're ready. A browser that can't say when they're ready goes on as before. (Written for three.js r149, in lib/.) */
window.MSTO_PREPARE = async function (T, renderer, walk) { try {
  const gl = renderer.getContext(), par = window.WebGL2RenderingContext && gl instanceof WebGL2RenderingContext && gl.getExtension("KHR_parallel_shader_compile");
  if (!par) return;
  const none = () => {}, blank = {seq: [], map: {}, setValue: none, setOptional: none};
  // what the stand-in answers while it walks; only what makes a program goes through to the graphics chip
  let say = {getProgramParameter: () => true, getProgramInfoLog: () => "", getShaderInfoLog: () => "", checkFramebufferStatus: () => gl.FRAMEBUFFER_COMPLETE};
  const makes = /^(createProgram|createShader|shaderSource|compileShader|attachShader|bindAttribLocation|linkProgram|deleteShader|deleteProgram|get.*|is.*)$/;
  const quiet = new Proxy(gl, {get: (_, k) => {
    const v = gl[k]; return typeof v !== "function" ? v : say[k] || (makes.test(k) ? v.bind(gl) : k.startsWith("create") ? () => ({}) : none);
  }});
  const q = new T.WebGLRenderer({canvas: {width: 1, height: 1, style: {}, addEventListener: none, removeEventListener: none}, context: quiet, antialias: true});
  for (const k of ["outputEncoding", "toneMapping", "physicallyCorrectLights"]) q[k] = renderer[k];
  q.shadowMap.enabled = renderer.shadowMap.enabled; q.shadowMap.type = renderer.shadowMap.type;
  const made = q.info.programs, own = new Map();
  // asking a program about itself is what waits for it, so until it's ready it has nothing to say; and none is thrown away yet
  made.push = p => { own.set(p, [p.getUniforms, p.getAttributes, p.destroy]); p.getUniforms = () => blank; p.getAttributes = () => ({}); p.destroy = none; return Array.prototype.push.call(made, p); };
  await walk(q);
  const all = [...own.keys()], until = Date.now() + 9000; let left = all, nap = 4;
  while (left.length && Date.now() < until) { await new Promise(r => setTimeout(r, nap)); nap = Math.min(30, nap * 2); left = left.filter(p => gl.getProgramParameter(p.program, par.COMPLETION_STATUS_KHR) === false); }
  q.dispose(); say = {};
  all.forEach(p => {
    [p.getUniforms, p.getAttributes, p.destroy] = own.get(p); p.usedTimes = 0;
    if (/^\d/.test(p.cacheKey)) setTimeout(() => p.destroy(), 9000); // a surface with its own code goes by another number in each renderer, so that one is made again (quickly: the chip knows it now)
    else renderer.info.programs.push(p);
  });
} catch (e) { console.warn("The 3D scene starts without a warm-up:", e && e.message); } };
