'use strict';
// ── Post-processing ────────────────────────────────────────────────────
// The game draws every frame with Canvas2D. Post uploads that finished frame to a
// WebGL canvas layered on top and adds what 2D can't do cheaply:
//   bloom (soft glow on everything bright: sonar lines, shards, flares),
//   refraction where ping wavefronts and charge shockwaves pass,
//   a faint underwater wobble, chromatic split on impacts, a per-depth grade,
//   vignette and film grain.
// If WebGL is missing or the setting is off, the 2D canvas is shown as before.
const Post = {
  ok: false, on: false,
  MAXR: 8,

  init(src) {
    this.src = src;
    const c = document.createElement('canvas');
    c.id = 'fx';
    c.setAttribute('aria-hidden', 'true');
    src.parentNode.insertBefore(c, src.nextSibling);
    this.canvas = c;
    let gl = null;
    try { gl = c.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' }); } catch (e) { gl = null; }
    if (!gl) { c.remove(); return; }
    this.gl = gl;
    try { this.build(); this.ok = true; } catch (e) { console.warn('post-fx disabled:', e.message); c.remove(); this.ok = false; return; }
    c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ok = false; this.apply(false); });
    this.impact = 0; // chromatic kick, decays
  },

  build() {
    const gl = this.gl;
    const VS = 'attribute vec2 a;varying vec2 v;void main(){v=a*0.5+0.5;gl_Position=vec4(a,0.,1.);}';
    const prog = (fs) => {
      const sh = (type, s) => { const o = gl.createShader(type); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
      const p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\nvarying vec2 v;' + fs));
      gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); const nm = info.name.replace(/\[0\]$/, ''); u[nm] = gl.getUniformLocation(p, info.name); }
      return { p, u };
    };
    // 4×4 box downsample + soft-knee bright pass
    this.pBright = prog(`uniform sampler2D t;uniform vec2 px;uniform float thr;
      void main(){vec3 c=texture2D(t,v+px*vec2(-1.,-1.)).rgb+texture2D(t,v+px*vec2(1.,-1.)).rgb+texture2D(t,v+px*vec2(-1.,1.)).rgb+texture2D(t,v+px*vec2(1.,1.)).rgb;c*=0.25;
      float l=max(c.r,max(c.g,c.b));float k=smoothstep(thr,thr+0.45,l);gl_FragColor=vec4(c*k,1.);}`);
    // 9-tap separable gaussian (linear-sampled offsets)
    this.pBlur = prog(`uniform sampler2D t;uniform vec2 dir;
      void main(){vec3 c=texture2D(t,v).rgb*0.227;
      c+=(texture2D(t,v+dir*1.385).rgb+texture2D(t,v-dir*1.385).rgb)*0.316;
      c+=(texture2D(t,v+dir*3.231).rgb+texture2D(t,v-dir*3.231).rgb)*0.070;
      gl_FragColor=vec4(c,1.);}`);
    // final composite
    this.pComp = prog(`uniform sampler2D t;uniform sampler2D b1;uniform sampler2D b2;
      uniform vec2 res;uniform float time;uniform float water;uniform float bloom;uniform float ca;uniform float sat;uniform float grain;uniform float vig;
      uniform vec3 tint;uniform vec4 rip[${this.MAXR}];uniform int nrip;
      float h(vec2 p){p=mod(p,vec2(97.,89.));return fract(sin(dot(p,vec2(0.129898,0.78233)))*437.585453);}
      void main(){
        vec2 p=v*res;vec2 off=vec2(0.);float band=0.;
        for(int i=0;i<${this.MAXR};i++){ if(i>=nrip)break; vec4 r=rip[i]; vec2 d=p-r.xy; float L=length(d)+0.001;
          float w=mix(10.,26.,clamp(r.z/600.,0.,1.)); float x=(L-r.z)/w; float g=exp(-x*x)*r.w;
          off+=d/L*g*(-x)*9.; band+=g; }
        off+=vec2(sin(p.y*0.021+time*1.15)+sin(p.y*0.047-time*0.8)*0.5, cos(p.x*0.019+time*0.95)+cos(p.x*0.043+time*1.3)*0.5)*water;
        vec2 uv=v+off/res;
        vec2 cc=(v-0.5);float edge=dot(cc,cc);
        float k=min(ca+band*0.45,2.2)*(0.6+edge*2.2)/res.x*3.6;
        vec2 dirc=normalize(cc+vec2(0.0001));
        vec3 col;col.r=texture2D(t,uv+dirc*k).r;col.g=texture2D(t,uv).g;col.b=texture2D(t,uv-dirc*k).b;
        vec3 bl=texture2D(b1,uv).rgb*0.8+texture2D(b2,uv).rgb*1.1;
        col+=bl*bloom;
        col+=band*0.05*tint;
        float l=dot(col,vec3(0.299,0.587,0.114));
        col=mix(vec3(l),col,sat);
        col+=tint*0.018*(1.-smoothstep(0.,0.35,l));
        // roll bright light off by its strongest channel, so a strong blue stays blue instead of each
        // channel clipping on its own and ending in white; only the very hottest cores lose their hue
        float mx=max(col.r,max(col.g,col.b));
        if(mx>0.8){float m2=0.8+0.2*(1.-exp(-(mx-0.8)/0.17));col*=m2/mx;col=mix(col,vec3(m2),0.35*smoothstep(1.35,2.6,mx));}
        col*=1.-vig*smoothstep(0.18,0.75,edge*1.6);
        col+=(h(p+floor(fract(time*7.3)*29.)*3.)-0.5)*grain;
        gl_FragColor=vec4(col,1.);}`);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.scene = this.tex();
    this.rbuf = new Float32Array(this.MAXR * 4);
    this.fbW = 0;
  },

  tex() {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  },
  fbo(w, h) {
    const gl = this.gl, t = this.tex();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { t, f, w, h };
  },
  sizeFbos(W, H) {
    const w1 = Math.max(8, W >> 2), h1 = Math.max(8, H >> 2), w2 = Math.max(4, W >> 3), h2 = Math.max(4, H >> 3);
    if (this.fbW === w1 && this.fbH === h1) return;
    const gl = this.gl;
    for (const k of ['a1', 'c1', 'a2', 'c2']) if (this[k]) { gl.deleteTexture(this[k].t); gl.deleteFramebuffer(this[k].f); }
    this.a1 = this.fbo(w1, h1); this.c1 = this.fbo(w1, h1); this.a2 = this.fbo(w2, h2); this.c2 = this.fbo(w2, h2);
    this.fbW = w1; this.fbH = h1;
  },

  // turn the effect layer on or off (the 2D canvas is always drawn underneath)
  apply(want) {
    this.on = !!(want && this.ok);
    if (this.canvas) this.canvas.style.display = this.on ? 'block' : 'none';
    if (this.src) this.src.style.opacity = this.on ? '0' : '1';
  },

  resize(w, h, dpr) {
    if (!this.ok) return;
    // exactly the 2D canvas's backing size: one texel per screen pixel, no resampling blur
    this.canvas.width = this.src.width; this.canvas.height = this.src.height;
    this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
  },

  kick(v) { this.impact = Math.max(this.impact, v); },

  render(G, dt) {
    if (!this.on) return;
    const gl = this.gl, W = this.canvas.width, H = this.canvas.height;
    this.sizeFbos(W, H);
    this.impact = Math.max(0, this.impact - dt * 2.4);
    // upload the 2D frame
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.scene);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.src);
    // bloom chain: bright pass at 1/4, blur; 1/8, blur
    const pass = (pr, target, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.f : null); gl.viewport(0, 0, w, h); gl.useProgram(pr.p); };
    const sw = this.src.width, sh = this.src.height;
    pass(this.pBright, this.a1, this.a1.w, this.a1.h);
    gl.uniform1i(this.pBright.u.t, 0); gl.uniform2f(this.pBright.u.px, 1 / sw, 1 / sh); gl.uniform1f(this.pBright.u.thr, 0.22);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const blur = (from, via) => {
      pass(this.pBlur, via, via.w, via.h); gl.bindTexture(gl.TEXTURE_2D, from.t);
      gl.uniform1i(this.pBlur.u.t, 0); gl.uniform2f(this.pBlur.u.dir, 1 / from.w, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      pass(this.pBlur, from, from.w, from.h); gl.bindTexture(gl.TEXTURE_2D, via.t);
      gl.uniform2f(this.pBlur.u.dir, 0, 1 / from.h); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    blur(this.a1, this.c1);
    pass(this.pBright, this.a2, this.a2.w, this.a2.h); gl.bindTexture(gl.TEXTURE_2D, this.a1.t);
    gl.uniform1i(this.pBright.u.t, 0); gl.uniform2f(this.pBright.u.px, 0.5 / this.a1.w, 0.5 / this.a1.h); gl.uniform1f(this.pBright.u.thr, 0.0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    blur(this.a2, this.c2); blur(this.a2, this.c2);

    // ripples: ping wavefronts and charge shockwaves, in CSS px (y up, as in GL)
    const cw = G.w, chh = G.h, z = G.zoom * (G.zoomMul || 1), cam = G.cam;
    const r = this.rbuf; let n = 0;
    const push = (wx, wy, rad, s) => {
      if (n >= this.MAXR || s < 0.01) return;
      r[n * 4] = (wx - cam.x) * z + cw / 2; r[n * 4 + 1] = chh - ((wy - cam.y) * z + chh / 2); r[n * 4 + 2] = rad * z; r[n * 4 + 3] = s; n++;
    };
    if (G.level) {
      if (G.ripples) for (const q of G.ripples) { const k = q.t / 0.35; push(q.x, q.y, 20 + easeOutCubic(k) * (140 + q.c * 160), (1 - k) * (0.5 + q.c)); }
      for (const pg of G.pings) if (pg.visible && pg.front < pg.R) push(pg.x, pg.y, pg.front, 0.35 * pg.intensity * (1 - pg.front / pg.R) * Math.min(1, pg.front / 40));
    }
    const p = G.player, play = G.state === 'play' || G.state === 'pause';
    const lowHp = p && !p.dead && p.hp === 1 && play;
    const dead = p && p.dead;
    const tint = G.depthCfg ? G.depthCfg.wall.split(',').map((x) => +x / 255) : [0.4, 0.8, 1];
    // final composite to screen
    pass(this.pComp, null, W, H);
    const u = this.pComp.u;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.scene); gl.uniform1i(u.t, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.a1.t); gl.uniform1i(u.b1, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.a2.t); gl.uniform1i(u.b2, 2);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform2f(u.res, cw, chh);
    gl.uniform1f(u.time, G.time);
    gl.uniform1f(u.water, G.state === 'menu' ? 0.35 : 0); // a constant wobble resamples (softens) every pixel, so only the menu drifts
    gl.uniform1f(u.bloom, (G.state === 'menu' ? 0.7 : 1.05) + (G.finaleT > 0 ? 0.6 : 0));
    gl.uniform1f(u.ca, this.impact * 1.2 + (G.flash || 0) * 1.6 + (lowHp ? 0.5 + Math.sin(G.time * 5) * 0.35 : 0));
    gl.uniform1f(u.sat, dead ? 0.45 : lowHp ? 0.8 : 1.12);
    gl.uniform1f(u.grain, 0.016);
    gl.uniform1f(u.vig, 0.55);
    gl.uniform3f(u.tint, tint[0], tint[1], tint[2]);
    gl.uniform4fv(u.rip, r); gl.uniform1i(u.nrip, n);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.frames = (this.frames || 0) + 1;
    if (!this.verified && play && this.frames % 30 === 0 && (this.tries = (this.tries || 0) + 1) <= 8) this.verify();
  },

  // Some GPUs/drivers can produce a black (NaN) or empty image from the effect chain even though
  // every WebGL call succeeds. Compare a grid of points of the effect output with the 2D frame:
  // if the 2D frame has light there and the output is black everywhere, fall back to plain 2D.
  verify() {
    const gl = this.gl, W = this.canvas.width, H = this.canvas.height;
    // copy the 25 sample points of the 2D frame into a tiny canvas: one readback, not 25
    const probe = this.probe || (this.probe = document.createElement('canvas'));
    probe.width = 5; probe.height = 5;
    const pc = probe.getContext('2d', { willReadFrequently: true });
    for (let i = 1; i <= 5; i++) for (let j = 1; j <= 5; j++) pc.drawImage(this.src, Math.floor((W * i) / 6), Math.floor((H * j) / 6), 1, 1, i - 1, j - 1, 1, 1);
    const all = pc.getImageData(0, 0, 5, 5).data;
    let lit = 0, black = 0;
    const px = new Uint8Array(4);
    for (let i = 1; i <= 5; i++) for (let j = 1; j <= 5; j++) {
      const x = Math.floor((W * i) / 6), y = Math.floor((H * j) / 6), o = ((j - 1) * 5 + (i - 1)) * 4;
      if (all[o] + all[o + 1] + all[o + 2] < 24) continue; // the game frame is dark here anyway
      lit++;
      gl.readPixels(x, H - 1 - y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      if (px[0] + px[1] + px[2] < 3) black++;
    }
    if (lit < 4) return; // not enough light on screen to judge yet; try again later
    this.verified = true;
    if (black === lit) {
      console.warn('post-fx disabled: the effect layer rendered black on this GPU');
      this.ok = false; this.apply(false);
    }
  },
};
