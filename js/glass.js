// Moya means mist. This file draws it: floating glass droplets, steam, and a misted pane you can wipe clear.
// Plain WebGL2, no library. Each effect only draws while it is on screen, and holds still for reduced motion.
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MAX_PIXELS = 2.6e6;

const COVER = /* glsl */`
uniform vec2 uSize; uniform vec4 uCover;               // section size in px; image offset.xy and drawn size.zw
vec2 cover(vec2 px){ return (px - uCover.xy) / uCover.zw; }`;

const NOISE = /* glsl */`
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }`;

const FULL = `#version 300 es
in vec2 p; out vec2 vPx; uniform vec2 uSize; void main(){ gl_Position=vec4(p,0,1); vPx=vec2(p.x*.5+.5,.5-p.y*.5)*uSize; }`;

const STEAM = `#version 300 es
precision highp float; in vec2 vPx; out vec4 o; uniform float uT,uSteam; uniform sampler2D uFg; uniform vec2 uFgOff; uniform float uHasFg;
${COVER}${NOISE}
void main(){
  vec2 q=vPx/uSize.y*vec2(1.7,1.15); q.y+=uT*.035; float w=fbm(q*1.3+vec2(uT*.012,0));
  float s=smoothstep(.42,.95,fbm(q+w*1.5)); float y=vPx.y/uSize.y;
  s*=smoothstep(0.,.35,y)*mix(1.,.55,smoothstep(.75,1.,y));
  float hat=uHasFg>0.?texture(uFg,cover(vPx-uFgOff)).a:0.;
  float a=s*uSteam*(1.-hat*.72); o=vec4(vec3(1.,.93,.84)*a,a);
}`;

const BALL_V = `#version 300 es
in vec2 p; in vec4 a; in vec4 b; out vec2 q; out vec2 vPx; flat out vec4 vB; flat out vec2 vC; flat out float vR; uniform vec2 uSize;
void main(){ q=p*1.4; vB=b; vC=a.xy; vR=a.z; vPx=a.xy+vec2(q.x,q.y)*a.z; vec2 n=vPx/uSize*2.-1.; gl_Position=vec4(n.x,-n.y,0,1); }`;

// b: focus blur, opacity, 1 = passes behind the hat, seed
const BALL_F = `#version 300 es
precision highp float; in vec2 q; in vec2 vPx; flat in vec4 vB; flat in vec2 vC; flat in float vR; out vec4 o;
uniform sampler2D uBg,uFg; uniform vec2 uFgOff; uniform float uHasFg;
${COVER}
vec3 scene(vec2 px,float lod){ vec2 u=cover(px); vec3 c=textureLod(uBg,clamp(u,.002,.998),lod).rgb;
  if(uHasFg>0.&&vB.z<.5){ vec4 f=textureLod(uFg,cover(px-uFgOff),lod); c=mix(c,f.rgb,f.a); } return c; }
float box(vec2 p,vec2 s,float e){ vec2 d=abs(p)-s; return smoothstep(e,-e,max(d.x,d.y)); }
void main(){
  float d=length(q), soft=vB.x; float edge=1.-smoothstep(1.-soft,1.+soft*.38,d); if(edge<=0.) discard;
  float dd=min(d,.995); vec2 dir=d>0.?q/d:vec2(0); vec3 n=vec3(dir.x*dd,-dir.y*dd,sqrt(1.-dd*dd));
  // a solid glass ball shows the room upside down, squeezed towards the rim
  float k=vR*(1.1+5.5*dd*dd*dd); vec2 off=-dir*dd*k; float lod=1.5+soft*5.;
  vec3 c=vec3(scene(vC+off*1.05,lod).r,scene(vC+off,lod).g,scene(vC+off*.95,lod).b);
  c=c*1.28+vec3(.018,.012,.007);
  float fr=pow(1.-n.z,3.);
  c*=1.-.62*smoothstep(.70,.97,dd)*(1.-fr*.4);
  c+=vec3(1.,.80,.56)*fr*(.10+.42*smoothstep(-.3,1.,n.y));
  vec3 r=2.*n.z*n-vec3(0,0,1);                                  // what the ball reflects
  float win=box(r.xy-vec2(-.66,.60),vec2(.12,.17),.05+soft*.3); win*=1.-.75*box(r.xy-vec2(-.66,.60),vec2(.008,.3),.012);
  c+=vec3(1.,.95,.88)*win*.95;
  c+=vec3(1.,.72,.42)*pow(max(dot(n,normalize(vec3(.50,-.62,.52))),0.),16.)*.42;   // light gathered at the far side
  c+=vec3(1.,.90,.76)*smoothstep(.93,.985,dd)*smoothstep(1.,.985,dd)*.28;
  float a=edge*vB.y; if(vB.z>.5&&uHasFg>0.) a*=1.-texture(uFg,cover(vPx-uFgOff)).a;
  o=vec4(c*a,a);
}`;

const MIST_F = `#version 300 es
precision highp float; in vec2 vPx; out vec4 o; uniform float uT; uniform sampler2D uBg,uMask;
${COVER}${NOISE}
vec3 pic(vec2 px,float l){ return textureLod(uBg,clamp(cover(px),.002,.998),l).rgb; }
vec3 blur(vec2 px){ vec3 s=vec3(0); float R=uSize.y*.045; for(int i=0;i<14;i++){ float f=float(i)+.5, r=sqrt(f/14.)*R, a=f*2.39996; s+=pic(px+r*vec2(cos(a),sin(a)),4.2); } return s/14.; }
// condensation: returns lens offset in xy, coverage in z
vec3 beads(vec2 px,float cell,float seed,float keep){ vec2 g=px/cell, id=floor(g), f=fract(g)-.5; float h=h21(id+seed), h2=h21(id+seed+7.7);
  if(h>keep) return vec3(0); vec2 c=(vec2(h2,h21(id+seed+3.1))-.5)*.5; float r=mix(.07,.25,h2*h2+.12); vec2 q=(f-c)/r; q.y*=.88; q.x+=.16*sin(q.y*2.+h*40.); float d=length(q);
  return vec3(q*r*cell,1.-smoothstep(.86,1.,d)); }
vec4 runs(vec2 px,float cell,float seed){ vec2 g=px/vec2(cell,cell*7.); float col=floor(g.x), h=h21(vec2(col,seed)); if(h>.34) return vec4(0);
  g.y-=h*9.; float t=uT*(.018+.03*h)+h*13.; float n=floor(t), ph=fract(t); float y=smoothstep(0.,1.,ph)*.72+.28*ph; float head=(y*1.5-.25)*uSize.y;
  float x=(col+.5+.22*sin(px.y/cell*.9+h*30.)*.5)*cell; float r=cell*(.13+.10*h); vec2 q=(px-vec2(x,head))/r; q.y*=q.y<0.?.55:1.; float d=length(q);
  float trail=smoothstep(r*.75,r*.25,abs(px.x-x))*step(px.y,head)*smoothstep(head-uSize.y*.5,head,px.y);
  return vec4(q*r,1.-smoothstep(.84,1.,d),trail); }
void main(){
  vec2 uv=vPx/uSize; float wipe=texture(uMask,uv).r; wipe=smoothstep(.12,.62,wipe+(fbm(vPx/uSize.y*9.)-.5)*.16);
  vec4 rn=runs(vPx,uSize.y*.055+14.,2.); float fog=(1.-wipe)*(1.-rn.w*.85);
  vec3 clear=pic(vPx,0.), haze=blur(vPx); float lum=dot(haze,vec3(.3,.55,.15));
  haze=mix(haze,vec3(lum)*vec3(1.08,1.,.9),.25)*.80+vec3(.150,.128,.104)*(.75+.5*fbm(vPx/uSize.y*3.+uT*.01));
  vec3 c=mix(clear,haze,fog*.94);
  float u=uSize.y/900.; float wet=max(fog,.0);
  vec3 b1=beads(vPx,58.*u+10.,1.,.40), b2=beads(vPx,25.*u+6.,5.,.62), b3=beads(vPx,11.*u+4.,9.,.6);
  b1.z*=smoothstep(.25,.8,wet); b2.z*=smoothstep(.1,.6,wet); b3.z*=smoothstep(.05,.5,wet)*.75;
  vec3 b=b1.z>.02?b1:(rn.z>.02?rn.xyz:(b2.z>.02?b2:b3));
  if(b.z>.0){ float rad=b1.z>.02?14.*u:(b2.z>.02?6.*u:3.*u); vec2 nn=clamp(b.xy/(rad+2.),-1.,1.); vec3 dr=pic(vPx-b.xy*9.,1.5)*1.18;
    float lit=smoothstep(.2,1.,dot(nn,normalize(vec2(-.6,-.8)))); float sh=smoothstep(.1,1.,dot(nn,normalize(vec2(.5,.9))));
    dr=dr*(1.-.42*lit)+vec3(1.,.86,.68)*sh*.16+vec3(1.,.95,.88)*smoothstep(.34,.1,length(nn-vec2(-.42,-.46)))*.55; c=mix(c,dr,b.z); }
  o=vec4(c,1.);
}`;

function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x);
    if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x);
  }
  ['p', 'a', 'b'].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
  return { p, u };
}
function texture(gl, unit, src, mip = true) {
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (mip) gl.generateMipmap(gl.TEXTURE_2D);
  return t;
}
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

/** Shared canvas, sizing and frame loop. `draw(t, dt)` runs only while the section is visible. */
function surface(host, className, alpha) {
  const cv = Object.assign(document.createElement('canvas'), { className }); cv.setAttribute('aria-hidden', 'true');
  const gl = cv.getContext('webgl2', { alpha, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' }); if (!gl) return null;
  const s = { cv, gl, w: 0, h: 0, ratio: 1, draw: null, visible: false };
  let raf = 0, last = 0, t = 0, slow = 0, cap = 1.5;
  s.size = () => {
    s.w = host.clientWidth; s.h = host.clientHeight; if (!s.w || !s.h) return;
    s.ratio = Math.min(devicePixelRatio, cap, Math.sqrt(MAX_PIXELS / (s.w * s.h)));
    cv.width = Math.round(s.w * s.ratio); cv.height = Math.round(s.h * s.ratio); gl.viewport(0, 0, cv.width, cv.height); s.onsize?.();
  };
  const frame = now => {
    const gap = now - last, dt = Math.min(.05, gap / 1000); last = now; t += dt;
    if (gap > 28 && gap < 200) { if (++slow > 40 && cap > 1) { cap *= .8; slow = 0; s.size(); } } else slow = Math.max(0, slow - 1);
    s.draw?.(t, dt); raf = s.visible && !reduce ? requestAnimationFrame(frame) : 0;
  };
  s.start = () => {
    const tri = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, tri); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    host.append(cv); s.size(); t = 20;
    new ResizeObserver(() => { s.size(); if (reduce) s.draw?.(t, 0); }).observe(host);
    new IntersectionObserver(e => { s.visible = e[0].isIntersecting; if (s.visible && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }).observe(host);
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); s.draw = null; cv.remove(); });
    requestAnimationFrame(() => cv.classList.add('on'));
  };
  return s;
}
const fit = (w, h, iw, ih, px, py) => { const k = Math.max(w / iw, h / ih); return [(w - iw * k) * px, (h - ih * k) * py, iw * k, ih * k]; };

/**
 * Glass droplets that refract the picture behind them.
 * balls: [x, y, radius, depth, blur, opacity], x and y as fractions of the section, radius as a fraction of its shorter side.
 * depth below 0 passes behind the hat, above 0 drifts in front.
 */
export async function droplets(host, { bg, fg, balls, steam = 0, focus = [.5, .5], rise = 1, state = {} }) {
  const s = surface(host, 'glass', true); if (!s) return; const { gl } = s;
  const [bi, fi] = await Promise.all([typeof bg === 'string' ? load(bg) : bg, fg ? load(fg) : null]);
  const A = steam ? program(gl, FULL, STEAM) : null, B = program(gl, BALL_V, BALL_F);
  texture(gl, 0, bi); texture(gl, 1, fi || bi);
  s.start();
  const data = new Float32Array(balls.length * 8), buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
  for (const [loc, off] of [[1, 0], [2, 16]]) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 32, off); gl.vertexAttribDivisor(loc, 1); }
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  let mx = 0, my = 0, sc = 0;
  s.draw = (t, dt) => {
    const { w, h } = s, u = Math.min(w, h * 1.3), k = 1 - Math.exp(-dt * 2.4), r = host.getBoundingClientRect();
    mx += ((state.x || 0) - mx) * k; my += ((state.y || 0) - my) * k; sc += (-r.top / h - sc) * (1 - Math.exp(-dt * 7));
    const cover = fit(w, h, bi.naturalWidth || bi.width, bi.naturalHeight || bi.height, ...focus);
    const common = P => { gl.useProgram(P.p); gl.uniform2f(P.u.uSize, w, h); gl.uniform4f(P.u.uCover, ...cover); gl.uniform1i(P.u.uBg, 0); gl.uniform1i(P.u.uFg, 1); gl.uniform1f(P.u.uHasFg, fi ? 1 : 0); gl.uniform2f(P.u.uFgOff, state.fx || 0, state.fy || 0); };
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (A) { common(A); gl.uniform1f(A.u.uT, t); gl.uniform1f(A.u.uSteam, steam); gl.vertexAttribDivisor(1, 0); gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2); gl.vertexAttribDivisor(1, 1); }
    balls.forEach(([x, y, rad, z, blur, op], i) => {
      const R = rad * u, near = 1 + Math.abs(z), seed = i * 1.7, span = h + R * 4;
      let py = y * h - t * rise * (3.2 + 5 * ((i * .618) % 1)) * near - sc * h * .16 * z; py = ((py + R * 2) % span + span) % span - R * 2;
      const px = x * w + Math.sin(t * .11 + seed) * w * .008 * near + Math.sin(t * .047 + seed * 2) * w * .006 + mx * 26 * z, breathe = 1 + .012 * Math.sin(t * .7 + seed);
      data.set([px, py + my * 18 * z, R * breathe, 0, blur, op, z < 0 ? 1 : 0, seed], i * 8);
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data); common(B); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, balls.length);
  };
}

/** A misted pane over a picture. Move across it to wipe it; it slowly mists over again. `clear` keeps the product visible. */
export async function mist(host, { img, focus, clear, tall = 1 }) {
  const s = surface(host, 'pane', false); if (!s) return; const { gl } = s, bi = await load(img), P = program(gl, FULL, MIST_F);
  // the wipe mask has the same shape as the section, so a round wipe stays round on a phone
  let W = 320, H = 180; const m = document.createElement('canvas'), g = m.getContext('2d', { willReadFrequently: true });
  const shape = () => { const k = 240 / Math.max(host.clientWidth, host.clientHeight, 1); W = m.width = Math.max(8, Math.round(host.clientWidth * k)); H = m.height = Math.max(8, Math.round(host.clientHeight * k)); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); };
  shape(); s.onsize = shape;
  texture(gl, 0, bi); const mt = texture(gl, 1, m, false);
  const dab = (x, y, r, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(.55, `rgba(255,255,255,${a * .7})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); };
  let prev = null, seen = 0;
  host.addEventListener('pointermove', e => {
    const r = host.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H, n = prev ? Math.min(24, Math.ceil(Math.hypot(x - prev[0], y - prev[1]) / 4)) : 1;
    for (let i = 1; i <= n; i++) dab(prev ? prev[0] + (x - prev[0]) * i / n : x, prev ? prev[1] + (y - prev[1]) * i / n : y, Math.min(W, H) * .15, .5); prev = [x, y]; host.classList.add('wiped');
  }, { passive: true });
  host.addEventListener('pointerleave', () => prev = null);
  s.start();
  let acc = 0;
  s.draw = (t, dt) => {
    acc += dt; if (acc > .12) { g.fillStyle = `rgba(0,0,0,${reduce ? 0 : .012})`; g.fillRect(0, 0, W, H); acc = 0; }
    const f = clear(s.w, s.h), c = fit(s.w, s.h * tall, bi.naturalWidth, bi.naturalHeight, ...focus());
    // one slow wipe across the hat as you arrive, then it stays clear there
    seen = reduce ? 1 : Math.min(1, seen + dt * .42); const X = (c[0] + f[0] * c[2]) / s.w * W, Y = (c[1] + f[1] * c[3]) / s.h * H, RX = f[2] * c[2] / s.w * W, RY = f[2] * c[2] / s.h * H;
    if (seen < 1) { const e = seen, x = X + Math.sin(e * 11) * RX * .8, y = Y - RY + e * RY * 2; dab(x, y, RY * .62, .34); }
    else for (let i = -2; i < 3; i++) dab(X, Y + i * RY * .45, RY * .8, .05);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, mt); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, m);
    gl.useProgram(P.p); gl.uniform2f(P.u.uSize, s.w, s.h); gl.uniform4f(P.u.uCover, ...c); gl.uniform1f(P.u.uT, t); gl.uniform1i(P.u.uBg, 0); gl.uniform1i(P.u.uMask, 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
}
