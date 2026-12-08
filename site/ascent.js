/* =========================================================
   Alvôco a Recordar: a subida.
   O terreno é real (modelo de elevação, tiles Terrarium) e o
   percurso é o GPX da Caminhada de 15 ago 2026. Quem visita
   sobe da ponte (293 m) ao Colcurinho (1236 m) a descer a página.
   Curvas de nível de 50 em 50 m, acesas pela lanterna.
   ========================================================= */
/* Built in short tasks (one yield between phases) so the first load never holds the main thread
   for long: a tap during the loader is answered at once. Resolves to the same API, or null. */
window.AlvAscent = async function (canvas, D, opt) {
  const T = window.THREE; if (!T) return null;
  const y = () => (window.scheduler && scheduler.yield ? scheduler.yield() : new Promise(r => setTimeout(r, 0)));
  let R; try { R = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (e) { return null; }
  const coarse = matchMedia('(pointer: coarse)').matches;
  R.setPixelRatio(Math.min(devicePixelRatio || 1, coarse ? 1.5 : 2)); R.setClearColor(0, 0);
  const N = D.n, W = D.w / 100, HH = D.h / 100, V = 1.6, E0 = 230;
  const bin = atob(D.z), Z = new Uint16Array(N * N); for (let i = 0; i < N * N; i++) Z[i] = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
  const hAt = (u, v) => { const x = Math.min(N - 1.001, Math.max(0, u * (N - 1))), y = Math.min(N - 1.001, Math.max(0, v * (N - 1))), i = x | 0, j = y | 0, fx = x - i, fy = y - j;
    const a = Z[j * N + i], b = Z[j * N + i + 1], c = Z[(j + 1) * N + i], d = Z[(j + 1) * N + i + 1]; return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy; };
  const P = (u, v, lift = 0) => new T.Vector3((u - .5) * W, (hAt(u, v) - E0) / 100 * V + lift, (v - .5) * HH);

  const scene = new T.Scene(), cam = new T.PerspectiveCamera(coarse ? 62 : 48, 1, .05, 400);
  const U = { uLamp: { value: new T.Vector3() }, uCam: { value: new T.Vector3() }, uDawn: { value: 0 }, uT: { value: 0 } };

  await y(); if (opt.dead && opt.dead()) { R.dispose(); return null; }
  /* terreno */
  const g = new T.PlaneGeometry(W, HH, N - 1, N - 1); g.rotateX(-Math.PI / 2);
  const pa = g.attributes.position, el = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, e = Z[k]; el[k] = e; pa.setY(k, (e - E0) / 100 * V); }
  g.setAttribute('aE', new T.BufferAttribute(el, 1));
  await y(); g.computeVertexNormals();
  const terrain = new T.Mesh(g, new T.ShaderMaterial({ uniforms: U, extensions: { derivatives: true },
    vertexShader: 'attribute float aE;varying float vE;varying vec3 vP;varying vec3 vN;void main(){vE=aE;vP=position;vN=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: [
      'uniform vec3 uLamp;uniform vec3 uCam;uniform float uDawn;varying float vE;varying vec3 vP;varying vec3 vN;',
      'float iso(float s){float f=vE/s;float w=fwidth(f);return 1.-smoothstep(0.,w*1.4,abs(fract(f-.5)-.5));}',
      'void main(){',
      ' vec3 sun=normalize(vec3(.9,.35,-.3));float sh=clamp(dot(normalize(vN),sun),0.,1.);',
      ' vec3 night=vec3(.03,.055,.04)+vec3(.035,.06,.045)*sh;',
      ' vec3 day=mix(vec3(.11,.17,.12),vec3(.36,.45,.33),sh);',
      ' vec3 c=mix(night,day,uDawn);',
      ' float d=distance(vP,uLamp);float lit=exp(-d*d/18.)+.55*exp(-d*d/220.);',
      ' float l=max(iso(50.)*.55,iso(250.));',
      ' vec3 lc=mix(vec3(.62,.70,.61),vec3(1.,.886,.651),clamp(lit*1.4,0.,1.));',
      ' c+=l*lc*(.24+lit*1.4)*(1.-uDawn*.5);',
      ' c+=vec3(1.,.886,.651)*lit*.05*(1.-uDawn);',
      ' float fd=distance(vP,uCam);vec3 fog=mix(vec3(.03,.055,.045),vec3(.62,.58,.52),uDawn);',
      ' c=mix(c,fog,smoothstep(24.,95.,fd)*.8);',
      ' gl_FragColor=vec4(c,1.);}'].join('\n') }));
  scene.add(terrain);
  await y();

  /* percurso: GPX, suavizado para a câmara */
  const tr = D.trk, pts = tr.map(p => P(p[0], p[1], .06)), dist = tr.map(p => p[3]), L = dist[dist.length - 1];
  const curve = new T.CatmullRomCurve3(pts, false, 'centripetal');
  const sm = []; for (let i = 0; i < pts.length; i += 3) { const a = Math.max(0, i - 12), b = Math.min(pts.length - 1, i + 12), v = new T.Vector3(); let n = 0; for (let k = a; k <= b; k++) { v.add(pts[k]); n++; } sm.push(v.divideScalar(n)); }
  sm.push(pts[pts.length - 1].clone());
  const camCurve = new T.CatmullRomCurve3(sm, false, 'centripetal');
  const lp = curve.getSpacedPoints(900), lg = new T.BufferGeometry().setFromPoints(lp), la = new Float32Array(lp.length); lp.forEach((_, i) => la[i] = i / (lp.length - 1));
  lg.setAttribute('aT', new T.BufferAttribute(la, 1));
  scene.add(new T.Line(lg, new T.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false,
    vertexShader: 'attribute float aT;varying float vT;void main(){vT=aT;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float uT;uniform float uDawn;varying float vT;void main(){float w=step(vT,uT);vec3 c=mix(vec3(.62,.70,.61),vec3(1.,.886,.651),w);gl_FragColor=vec4(c,mix(.28,.95,w)*(1.-uDawn*.4));}' })));

  /* lanternas: a nossa e as de quem vai à frente */
  const NL = 14, lgeo = new T.BufferGeometry(), lpos = new Float32Array(NL * 3), lsz = new Float32Array(NL);
  for (let i = 0; i < NL; i++) lsz[i] = i ? 38 - i : 54;
  lgeo.setAttribute('position', new T.BufferAttribute(lpos, 3)); lgeo.setAttribute('aS', new T.BufferAttribute(lsz, 1));
  const lamps = new T.Points(lgeo, new T.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: 'attribute float aS;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=min(aS*(6./-mv.z),22.)*'+R.getPixelRatio().toFixed(2)+';gl_Position=projectionMatrix*mv;}',
    fragmentShader: 'uniform float uDawn;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;float core=smoothstep(.1,.04,d);float glow=exp(-d*d*24.)*.95+exp(-d*d*7.)*.35;float a=min(1.,core+glow)*smoothstep(.5,.36,d);vec3 c=mix(vec3(1.,.86,.6),vec3(1.,.98,.92),core);gl_FragColor=vec4(c,a*(1.-uDawn*.6));}' }));
  lamps.frustumCulled = false; scene.add(lamps);

  /* estrelas */
  const NS = 900, sg = new T.BufferGeometry(), sp = new Float32Array(NS * 3);
  for (let i = 0; i < NS; i++) { const th = Math.random() * Math.PI * 2, ph = Math.random() * Math.PI * .42; sp.set([Math.cos(th) * Math.cos(ph) * 160, Math.sin(ph) * 160 + 4, Math.sin(th) * Math.cos(ph) * 160], i * 3); }
  sg.setAttribute('position', new T.BufferAttribute(sp, 3));
  const stars = new T.Points(sg, new T.PointsMaterial({ color: 0xf4f1e4, size: coarse ? 1.6 : 1.1, sizeAttenuation: false, transparent: true, opacity: .8, depthWrite: false }));
  scene.add(stars);

  /* câmara */
  const top = pts[pts.length - 1], camEnd = top.clone().add(new T.Vector3(-7, 4.2, 5.5)), lookEnd = top.clone().add(new T.Vector3(40, -2, -16));
  const cp = new T.Vector3(), lk = new T.Vector3(), tmp = new T.Vector3(), tmp2 = new T.Vector3();
  let t = 0, tc = 0, raf = 0, vis = true, dead = false, w = 0, h = 0;
  const camAt = (s, outP, outL) => {
    const a = Math.min(.995, Math.max(.001, s)), p = camCurve.getPointAt(a), ah = camCurve.getPointAt(Math.min(1, a + .045));
    const dir = tmp.subVectors(ah, p).setY(0).normalize();
    outP.copy(p).addScaledVector(dir, -5.2).add(tmp2.set(0, 3.1, 0));
    outL.copy(ah).add(tmp2.set(0, .4, 0));
    const k = Math.min(1, Math.max(0, (s - .9) / .1)), e = k * k * (3 - 2 * k);
    outP.lerp(camEnd, e); outL.lerp(lookEnd, e);
  };
  const size = () => { w = canvas.clientWidth; h = canvas.clientHeight; if (!w) return; R.setSize(w, h, false); cam.aspect = w / h; cam.fov = w / h < .8 ? 64 : 48; cam.updateProjectionMatrix(); };
  const frame = () => {
    tc += (t - tc) * (opt.reduced ? 1 : .085);
    camAt(tc, cp, lk); cam.position.copy(cp); cam.lookAt(lk);
    const me = curve.getPointAt(Math.min(.999, tc));
    U.uLamp.value.copy(me); U.uCam.value.copy(cp); U.uT.value = tc;
    U.uDawn.value = Math.min(1, Math.max(0, (tc - .72) / .26));
    for (let i = 0; i < NL; i++) { const q = curve.getPointAt(Math.min(.999, tc + (i ? .006 + i * .0055 : 0))); lpos.set([q.x, q.y + .18, q.z], i * 3); }
    lgeo.attributes.position.needsUpdate = true;
    stars.material.opacity = .8 * (1 - U.uDawn.value);
    R.render(scene, cam);
    if (vis && !dead && Math.abs(t - tc) > .0004) raf = requestAnimationFrame(frame); else raf = 0;
  };
  const kick = () => { if (!raf && vis && !dead) raf = requestAnimationFrame(frame); };
  const io = new IntersectionObserver(([e]) => { vis = e.isIntersecting; kick(); }); io.observe(canvas);
  await y(); if (opt.dead && opt.dead()) { R.dispose(); g.dispose(); return null; }
  size(); R.compile(scene, cam);
  await y(); if (opt.dead && opt.dead()) { R.dispose(); g.dispose(); return null; }
  addEventListener('resize', size); tc = t; frame();
  /* dados para o HUD: altitude e km reais do GPX */
  const at = s => { const d = s * L; let i = 0; while (i < dist.length - 2 && dist[i + 1] < d) i++; const f = (d - dist[i]) / Math.max(1, dist[i + 1] - dist[i]); return { km: d / 1000, ele: tr[i][2] + (tr[i + 1][2] - tr[i][2]) * f }; };
  return {
    set(s) { t = Math.min(1, Math.max(0, s)); kick(); return at(t); },
    at,
    destroy() { dead = true; cancelAnimationFrame(raf); io.disconnect(); removeEventListener('resize', size); R.dispose(); g.dispose(); }
  };
};
