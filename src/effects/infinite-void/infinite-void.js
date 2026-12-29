(() => {
  'use strict';

  const terms = document.querySelectorAll('.iv-term');
  if (!terms.length) return;

  /* =========================================================
   * 动漫原声音效路径（《咒术回战》五条悟「領域展開・無量空処」）
   * ========================================================= */
  const ANIME_SFX = {
    open: '/assets/infinite-void-v1/void-open.mp3',
    loop: '/assets/infinite-void-v1/void-loop.mp3',
    close: '/assets/infinite-void-v1/void-close.mp3',
  };

  const wait = ms => new Promise(r => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ease = {
    inOutCubic: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    inCubic: t => t * t * t,
    outQuart: t => 1 - Math.pow(1 - t, 4),
  };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function tween(dur, fn, e = ease.inOutCubic) {
    return new Promise(resolve => {
      const t0 = performance.now();
      const step = now => {
        const p = clamp((now - t0) / dur, 0, 1);
        fn(e(p));
        if (p < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
  }

  let sessionId = 0;

  /* =========================================================
   * 动漫原声音效引擎（Web Audio API 解码播放 + 无缝循环 + 精准淡入淡出）
   * ========================================================= */
  const Sfx = {
    ctx: null,
    master: null,
    on: true,
    raw: {},
    buffers: {},
    pending: {},
    activeOpen: null,
    activeLoop: null,
    activeClose: null,
    fallbackAudio: null,

    /* 首次交互意图（悬停 / 聚焦 / 按下）时才预取，避免文章页加载即拉 290KB 音频 */
    preload() {
      Object.entries(ANIME_SFX).forEach(([key, url]) => {
        if (!url || this.raw[key]) return;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10000);
        this.raw[key] = fetch(url, { signal: controller.signal })
          .then(r => (r.ok ? r.arrayBuffer() : null))
          .catch(() => null)
          .then(buf => {
            clearTimeout(timer);
            if (!buf) delete this.raw[key];
            return buf;
          });
      });
    },

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return true;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        const c = (this.ctx = new AC());
        this.master = c.createGain();
        this.master.gain.value = 1.0;
        this.master.connect(c.destination);
        return true;
      } catch {
        this.ctx = null;
        return false;
      }
    },

    async getBuffer(key) {
      if (this.buffers[key]) return this.buffers[key];
      if (this.pending[key]) return this.pending[key];
      if (!this.raw[key]) this.preload();
      if (!this.raw[key]) return null;
      const job = (async () => {
        try {
          const arr = await this.raw[key];
          if (!arr || !this.ctx) return null;
          const buf = await this.ctx.decodeAudioData(arr.slice(0));
          this.buffers[key] = buf;
          return buf;
        } catch {
          delete this.raw[key];
          return null;
        } finally {
          delete this.pending[key];
        }
      })();
      this.pending[key] = job;
      return job;
    },

    stopNode(handle, fadeSec = 0.25) {
      if (!handle) return;
      const { src, gain } = handle;
      const t = this.ctx ? this.ctx.currentTime : 0;
      try {
        if (gain && this.ctx) {
          gain.gain.cancelScheduledValues(t);
          gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.02, fadeSec));
        }
        src.stop(t + fadeSec + 0.04);
      } catch {
        /* 节点已停止时忽略 */
      }
    },

    stopAll(fadeSec = 0.2) {
      this.stopNode(this.activeOpen, fadeSec);
      this.activeOpen = null;
      this.stopNode(this.activeLoop, fadeSec);
      this.activeLoop = null;
      this.stopNode(this.activeClose, fadeSec);
      this.activeClose = null;
      if (this.fallbackAudio) {
        try {
          this.fallbackAudio.pause();
          this.fallbackAudio.currentTime = 0;
        } catch {
          /* 忽略 */
        }
        this.fallbackAudio = null;
      }
    },

    async playOpen(mySid) {
      if (!this.on) return;
      this.stopAll(0.12);
      const fallback = () => {
        try {
          const a = new Audio(ANIME_SFX.open);
          this.fallbackAudio = a;
          a.play().catch(() => {});
        } catch {
          /* 音效失败不影响画面 */
        }
      };
      if (!this.init()) {
        fallback();
        return;
      }
      try {
        const [openBuf, loopBuf] = await Promise.race([
          Promise.all([this.getBuffer('open'), this.getBuffer('loop')]),
          wait(800).then(() => [null, null]),
        ]);
        if (!this.on || mySid !== sessionId) return;
        if (!openBuf) {
          fallback();
          return;
        }
        const c = this.ctx;
        if (!c) return;
        const now = c.currentTime + 0.01;

        // ① 播放 100% 动漫原声「領域展開・無量空処」
        const openSrc = c.createBufferSource();
        openSrc.buffer = openBuf;
        const openGain = c.createGain();
        openGain.gain.setValueAtTime(1.0, now);
        openSrc.connect(openGain);
        openGain.connect(this.master);
        openSrc.start(now);
        this.activeOpen = { src: openSrc, gain: openGain };

        // ② 在原声 7.65s（信息洪流爆发后）无缝交叉淡入深空领域循环音
        if (loopBuf) {
          const loopSrc = c.createBufferSource();
          loopSrc.buffer = loopBuf;
          loopSrc.loop = true;
          loopSrc.loopStart = 0.05;
          loopSrc.loopEnd = Math.max(0.2, loopBuf.duration - 0.05);
          const loopGain = c.createGain();
          const loopStartAt = now + 7.65;
          loopGain.gain.setValueAtTime(0.0001, now);
          loopGain.gain.setValueAtTime(0.0001, loopStartAt);
          loopGain.gain.exponentialRampToValueAtTime(0.42, loopStartAt + 1.25);
          loopSrc.connect(loopGain);
          loopGain.connect(this.master);
          loopSrc.start(loopStartAt, 0.05);
          this.activeLoop = { src: loopSrc, gain: loopGain };
        }
      } catch {
        /* 解码失败等异常：静音降级，不打断领域展开 */
      }
    },

    async playClose(mySid) {
      this.stopNode(this.activeOpen, 0.25);
      this.activeOpen = null;
      this.stopNode(this.activeLoop, 0.55);
      this.activeLoop = null;
      if (this.fallbackAudio) {
        try {
          this.fallbackAudio.pause();
        } catch {
          /* 忽略 */
        }
        this.fallbackAudio = null;
      }
      if (!this.on || !this.init()) return;
      try {
        const closeBuf = await this.getBuffer('close');
        // 等待解码时可能已重新展开或离开页面，旧会话不能再调度关闭音。
        if (!this.on || mySid !== sessionId || document.hidden) return;
        if (!closeBuf) {
          this.fallbackAudio = new Audio(ANIME_SFX.close);
          this.fallbackAudio.play().catch(() => {});
          return;
        }
        const c = this.ctx;
        if (!c) return;
        const now = c.currentTime + 0.01;
        const closeSrc = c.createBufferSource();
        closeSrc.buffer = closeBuf;
        const closeGain = c.createGain();
        closeGain.gain.setValueAtTime(0.95, now);
        closeSrc.connect(closeGain);
        closeGain.connect(this.master);
        closeSrc.start(now);
        this.activeClose = { src: closeSrc, gain: closeGain };
      } catch {
        /* 音效失败不影响画面 */
      }
    },
  };

  /* ========================= 动态挂载领域 dialog ========================= */
  const root = document.createElement('dialog');
  root.id = 'iv-root';
  root.tabIndex = -1;
  root.setAttribute('aria-labelledby', 'iv-heading');
  root.setAttribute('aria-describedby', 'iv-desc');
  root.innerHTML =
    '<h2 class="visually-hidden" id="iv-heading">無量空処 · 領域展開</h2>' +
    '<p class="visually-hidden" id="iv-desc">全屏领域特效。点击任意处或按ESC逃离领域。</p>' +
    '<div class="iv-dim" aria-hidden="true"></div>' +
    '<div class="iv-layer" aria-hidden="true">' +
      '<canvas class="iv-gl"></canvas>' +
      '<canvas class="iv-fx"></canvas>' +
    '</div>' +
    '<div class="iv-title" aria-hidden="true"><div class="k">無量空処</div></div>' +
    '<div class="iv-hint" aria-hidden="true">点击任意处或按ESC逃离领域</div>' +
    '<div class="iv-chant" aria-hidden="true"><span>領</span><span>域</span><span>展</span><span>開</span></div>' +
    '<div class="iv-flash" aria-hidden="true"></div>' +
    '<button class="iv-mute" type="button"><span class="iv-mute-icon" aria-hidden="true">🔊</span><span class="iv-mute-text">音效：开</span></button>';
  document.body.appendChild(root);

  const layer = root.querySelector('.iv-layer');
  const chant = root.querySelector('.iv-chant');
  const title = root.querySelector('.iv-title');
  const hint = root.querySelector('.iv-hint');
  const flash = root.querySelector('.iv-flash');
  const muteBtn = root.querySelector('.iv-mute');
  const muteIcon = root.querySelector('.iv-mute-icon');
  const muteText = root.querySelector('.iv-mute-text');
  const glCanvas = root.querySelector('.iv-gl');
  const fxCanvas = root.querySelector('.iv-fx');

  muteBtn.addEventListener('click', e => {
    e.stopPropagation();
    Sfx.on = !Sfx.on;
    muteIcon.textContent = Sfx.on ? '🔊' : '🔇';
    muteText.textContent = Sfx.on ? '音效：开' : '音效：关';
    if (!Sfx.on) Sfx.stopAll(0.2);
  });

  /* ========================= WebGL 着色器 ========================= */
  const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FRAG = `
precision highp float;
uniform vec2 uRes; uniform vec2 uOrigin; uniform sampler2D uNoise;
uniform float uTime, uIn, uOut, uPulse, uReveal, uEdge, uScale;
#define TAU 6.2831853
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float tn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture2D(uNoise,(i+f+.5)/256.).r;}
float tg(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture2D(uNoise,(i+f+.5)/256.).g;}
float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);
  for(int i=0;i<5;i++){v+=a*tn(p);p=m*p+vec2(7.3,3.1);a*=.5;}return v;}
vec3 stars(vec2 uv,float t){
  vec3 c=vec3(0.);
  for(int i=0;i<3;i++){
    float fi=float(i);
    float depth=fract(fi*.3333+t*.07);
    float sc=mix(26.,2.,depth);
    float fade=smoothstep(0.,.3,depth)*smoothstep(1.,.82,depth);
    vec2 p=uv*sc+fi*17.3;
    vec2 id=floor(p), gv=fract(p)-.5;
    float h=hash(id+fi*3.7);
    vec2 off=vec2(hash(id+3.1),hash(id+7.7))-.5;
    float d=length(gv-off*.7);
    float s=(.010+.022*depth)/d*smoothstep(.5,.05,d)*step(.5,h);
    c+=mix(vec3(.62,.78,1.),vec3(1.,.86,.72),hash(id+1.3))*s*fade*(.7+.3*sin(t*4.+h*60.));
  }
  return c;
}
void main(){
  vec2 fc=gl_FragCoord.xy;
  vec2 dv=fc-uOrigin;
  float ang0=atan(dv.y,dv.x);
  float wob=(tn(vec2(ang0*4.+uTime*.7,uTime*2.))-.5)*18.*uScale*uEdge;
  float ed=length(dv)-(uReveal+wob);
  float halo=46.*uScale;
  if(ed>halo*3.){gl_FragColor=vec4(0.);return;}
  float inside=1.-smoothstep(-1.5*uScale,1.5*uScale,ed);
  float edgeLine=exp(-pow(ed/(2.2*uScale),2.));
  float edgeGlow=exp(-abs(ed)/halo);

  vec3 col=vec3(0.);
  if(inside>0.){
    vec2 uv=(fc-.5*uRes)/min(uRes.x,uRes.y);
    float t=uTime;
    uv*=1.+uOut*uOut*14.;
    float r=length(uv), a=atan(uv.y,uv.x);
    float R=(.125+.006*sin(t*1.7))*smoothstep(0.,1.,uIn)+uPulse*.015;
    float lens=R*R/max(r*r,R*R);
    vec2 luv=uv*(1.-.88*lens);
    float lr=length(luv), la=atan(luv.y,luv.x);

    float sw=.38/(lr+.12)+t*.045;
    vec2 q=mat2(cos(sw),-sin(sw),sin(sw),cos(sw))*luv;
    float n1=fbm(q*2.1+vec2(t*.03,-t*.02));
    float n2=fbm(q*4.2+n1*2.4+t*.05);
    col=vec3(.006,.008,.03);
    col=mix(col,vec3(.11,.045,.32),smoothstep(.3,.78,n1));
    col=mix(col,vec3(.04,.30,.74),smoothstep(.5,.86,n2)*.65);
    col+=vec3(.95,.62,1.)*pow(smoothstep(.5,.95,n1*n2*1.75),3.)*.6;
    col+=vec3(.5,.8,1.)*pow(smoothstep(.62,.9,n2),4.)*.35;
    col*=.45+1.15*exp(-lr*1.35);

    float z=1./max(lr,.02);
    float angU=(la/TAU+.5)*256.;
    float s1=tn(vec2(angU,z*.35-t*2.8));
    float s2=tg(vec2(angU*.5,z*.18-t*1.5));
    float streak=pow(s1,10.)*2.+pow(s2,7.)*.8;
    streak*=smoothstep(R,R+.3,lr)*smoothstep(2.2,.25,lr);
    col+=vec3(.62,.8,1.)*streak*(.55+uPulse*1.6)*uIn;

    col+=stars(luv,t)*uIn;
    col+=vec3(.45,.65,1.)*exp(-abs(uv.y)*70.)*exp(-abs(uv.x)*1.6)*.22*uIn;

    float w=.005+.0032*sin(a*3.+t*1.3);
    float flick=.65+.35*tn(vec2(a*5.+t*2.,t*3.));
    vec3 ring=vec3(exp(-pow((r*.993-R*1.02)/w,2.)),exp(-pow((r-R*1.02)/w,2.)),exp(-pow((r*1.007-R*1.02)/w,2.)));
    col+=vec3(.9,.95,1.)*ring*2.1*flick;
    col+=vec3(.38,.55,1.)*(.011/max(abs(r-R),.002))*smoothstep(.7,0.,r)*.55;
    col+=vec3(.55,.35,1.)*exp(-pow((r-R*1.4)/.07,2.))*.12;
    col*=smoothstep(R*.955,R*1.015,r);

    vec2 sv=fc/uRes;
    col*=.3+.7*pow(16.*sv.x*sv.y*(1.-sv.x)*(1.-sv.y),.22);
    col=clamp((col*(2.51*col+.03))/(col*(2.43*col+.59)+.14),0.,1.);
    col+=(hash(fc+fract(t*7.)*100.)-.5)*.045;
    col*=smoothstep(0.,.3,uIn)*(1.-smoothstep(.75,1.,uOut));
  }
  vec3 eg=vec3(.78,.88,1.)*(edgeLine*1.6+edgeGlow*.55)*uEdge;
  float ea=clamp((edgeLine+edgeGlow*.6)*uEdge,0.,1.);
  gl_FragColor=vec4(col*inside+eg*(1.-inside*.5), max(inside,ea));
}`;

  let gl = null;
  const U = {};

  function initGL() {
    if (gl) return true;
    try {
      gl = glCanvas.getContext('webgl', {
        antialias: false,
        alpha: true,
        premultipliedAlpha: true,
        powerPreference: 'high-performance',
      });
      if (!gl) return false;
      const sh = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
          console.error('infinite-void shader: ' + gl.getShaderInfoLog(s));
        }
        return s;
      };
      const prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        console.error('infinite-void program: ' + gl.getProgramInfoLog(prog));
        gl = null;
        return false;
      }
      gl.useProgram(prog);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      const N = 256;
      const data = new Uint8Array(N * N * 4);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 256) | 0;
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      ['uRes', 'uOrigin', 'uNoise', 'uTime', 'uIn', 'uOut', 'uPulse', 'uReveal', 'uEdge', 'uScale'].forEach(n => {
        U[n] = gl.getUniformLocation(prog, n);
      });
      gl.uniform1i(U.uNoise, 0);
      gl.viewport(0, 0, glCanvas.width, glCanvas.height);
      return true;
    } catch {
      gl = null;
      return false;
    }
  }

  glCanvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    gl = null;
  });
  glCanvas.addEventListener('webglcontextrestored', () => {
    gl = null;
    if (root.open && state !== 'idle') {
      initGL();
      resizeGL();
    }
  });

  /* ========================= 信息洪流贴图 ========================= */
  const fx = fxCanvas.getContext('2d');
  const WORDS = [
    'GPT', 'Claude', 'DeepSeek', 'Cursor', 'Codex', 'Claude Code', 'Agent', 'Token', 'LLM', 'MCP', 'RAG', 'Prompt',
    '迭代', '焦虑', '更新', '发布', '模型', '参数', '上下文', '范式', '颠覆', '新版本', 'Vibe Coding', '∞', '01',
    '知', '覚', '情', '報', '無', '量', '空', '処',
  ];
  const SPR = [];

  function buildSprites() {
    if (SPR.length) return;
    const tints = [
      ['#ffffff', 'rgba(120,170,255,.95)'],
      ['#d4ecff', 'rgba(60,200,255,.95)'],
      ['#e9dcff', 'rgba(170,110,255,.95)'],
    ];
    const fs = 44;
    const pad = 18;
    const fontFamily = '"Hiragino Mincho ProN", "Hiragino Mincho Pro", "Yu Mincho", "Noto Serif JP", "Noto Serif CJK JP", "Songti SC", "STSong", SimSun, serif';
    WORDS.forEach(w => {
      tints.forEach(([fill, glow]) => {
        const font = `${w.length <= 1 ? 900 : 600} ${fs}px ${fontFamily}`;
        const cv = document.createElement('canvas');
        const x = cv.getContext('2d');
        x.font = font;
        cv.width = Math.ceil(x.measureText(w).width) + pad * 2;
        cv.height = fs + pad * 2;
        x.font = font;
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.shadowColor = glow;
        x.shadowBlur = 14;
        x.fillStyle = fill;
        x.fillText(w, cv.width / 2, cv.height / 2);
        x.shadowBlur = 0;
        x.fillText(w, cv.width / 2, cv.height / 2);
        SPR.push(cv);
      });
    });
  }

  const P = [];

  function spawn(p, fresh) {
    const ang = Math.random() * Math.PI * 2;
    const rad = 0.14 + Math.pow(Math.random(), 0.7) * 1.3;
    p.x = Math.cos(ang) * rad;
    p.y = Math.sin(ang) * rad;
    p.z = fresh ? Math.random() * 0.95 + 0.05 : 1;
    p.s = (Math.random() * SPR.length) | 0;
    p.sp = 0.18 + Math.random() * 0.35;
    return p;
  }

  /* ========================= 尺寸 & 自适应分辨率 ========================= */
  let W = 0;
  let H = 0;
  let glScale = 0.75;
  let fxScale = 1;
  const maxGL = () => Math.min(window.devicePixelRatio || 1, 1.25);

  function resizeGL() {
    glCanvas.width = Math.round(W * glScale);
    glCanvas.height = Math.round(H * glScale);
    if (gl) gl.viewport(0, 0, glCanvas.width, glCanvas.height);
  }

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    fxScale = Math.min(window.devicePixelRatio || 1, 1.5);
    fxCanvas.width = Math.round(W * fxScale);
    fxCanvas.height = Math.round(H * fxScale);
    resizeGL();
  }

  const S = { uIn: 0, uOut: 0, pulse: 0, flow: 0, reveal: 0, edge: 0, running: false, t0: 0, last: 0, acc: 0, n: 0 };
  let ox = 0;
  let oy = 0;
  let maxR = 0;

  window.addEventListener('resize', () => {
    if (S.running) resize();
    else if (root.open && state === 'open' && reducedMotion.matches) {
      resize();
      drawStill();
    }
  });

  function renderScene(t, dt) {
    if (dt > 0) S.pulse *= Math.pow(0.04, dt);

    if (gl) {
      gl.uniform2f(U.uRes, glCanvas.width, glCanvas.height);
      gl.uniform2f(U.uOrigin, ox * glScale, (H - oy) * glScale);
      gl.uniform1f(U.uTime, t);
      gl.uniform1f(U.uIn, S.uIn);
      gl.uniform1f(U.uOut, S.uOut);
      gl.uniform1f(U.uPulse, S.pulse);
      gl.uniform1f(U.uReveal, S.reveal * glScale);
      gl.uniform1f(U.uEdge, S.edge);
      gl.uniform1f(U.uScale, glScale);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    fx.setTransform(1, 0, 0, 1, 0, 0);
    fx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
    const flow = S.flow * (1 - S.uOut);
    if (flow > 0.01) {
      fx.setTransform(fxScale, 0, 0, fxScale, 0, 0);
      fx.save();
      fx.beginPath();
      fx.arc(ox, oy, Math.max(0, S.reveal), 0, Math.PI * 2);
      fx.clip();
      fx.globalCompositeOperation = 'lighter';
      const cx = W / 2;
      const cy = H / 2;
      const sc = Math.min(W, H) * 0.5;
      const col = 1 + S.uOut * S.uOut * 14;
      for (const p of P) {
        if (dt > 0) {
          p.z -= dt * p.sp * (0.25 + flow * 1.2 + S.pulse * 2);
          if (p.z < 0.05) {
            spawn(p, false);
            continue;
          }
        }
        const sx = cx + ((p.x / p.z) * sc) / col;
        const sy = cy + ((p.y / p.z) * sc) / col;
        if (sx < -250 || sx > W + 250 || sy < -120 || sy > H + 120) {
          spawn(p, false);
          continue;
        }
        const a = Math.min(1, (1 - p.z) * 1.6) * Math.min(1, (p.z - 0.05) * 5) * flow * 0.5;
        if (a < 0.02) continue;
        const img = SPR[p.s];
        const k = Math.min(1.25, 0.15 / p.z);
        const w = img.width * k;
        const h = img.height * k;
        fx.globalAlpha = a;
        fx.drawImage(img, sx - w / 2, sy - h / 2, w, h);
      }
      fx.restore();
    }
  }

  function frame(now) {
    if (!S.running) return;
    const t = (now - S.t0) / 1000;
    const rawDt = (now - S.last) / 1000 || 0.016;
    const dt = Math.min(0.05, rawDt);
    S.last = now;

    S.acc += rawDt;
    S.n += 1;
    if (S.n >= 30) {
      const avg = (S.acc / S.n) * 1000;
      S.acc = 0;
      S.n = 0;
      if (avg > 20 && glScale > 0.4) {
        glScale = Math.max(0.4, glScale * 0.8);
        resizeGL();
      } else if (avg < 13 && glScale < maxGL()) {
        glScale = Math.min(maxGL(), glScale * 1.1);
        resizeGL();
      }
    }

    renderScene(t, dt);
    requestAnimationFrame(frame);
  }

  function drawStill() {
    S.t0 = performance.now();
    renderScene(0, 0);
  }

  /* ========================= 领域展开 / 解除 ========================= */
  let state = 'idle';

  function triggerFlashAndShake() {
    layer.classList.remove('iv-shake');
    void layer.offsetWidth;
    layer.classList.add('iv-shake');
    flash.classList.remove('go');
    void flash.offsetWidth;
    flash.classList.add('go');
    setTimeout(() => layer.classList.remove('iv-shake'), 520);
  }

  async function expand(x, y) {
    if (state !== 'idle') return;
    state = 'opening';
    const mySid = ++sessionId;
    ox = x;
    oy = y;
    maxR = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)) + 60;
    root.style.setProperty('--x', x + 'px');
    root.style.setProperty('--y', y + 'px');
    buildSprites();
    if (!P.length) {
      for (let i = 0; i < 150; i++) P.push(spawn({}, true));
    }
    resize();
    initGL();
    if (!root.open) root.showModal();
    root.focus({ preventScroll: true });
    root.classList.add('on', 'dim');

    if (reducedMotion.matches) {
      Sfx.playOpen(mySid).catch(() => {});
      Object.assign(S, { uIn: 1, uOut: 0, pulse: 0, flow: 0.55, reveal: maxR, edge: 0 });
      drawStill();
      chant.classList.add('hide');
      title.classList.add('show', 'settle');
      hint.classList.add('show');
      state = 'open';
      return;
    }

    Object.assign(S, { uIn: 0, uOut: 0, pulse: 0, flow: 0, reveal: 0, edge: 0, acc: 0, n: 0 });
    S.running = true;
    S.t0 = S.last = performance.now();
    requestAnimationFrame(frame);

    try {
      await Sfx.playOpen(mySid);
    } catch {
      /* 音效失败不打断画面 */
    }
    if (mySid !== sessionId) return;

    // 0.15s：五条悟念白「領域展開」同步浮现竖排文字
    await wait(150);
    if (mySid !== sessionId) return;
    chant.classList.remove('hide');
    chant.classList.add('show');

    // 1.75s：念完「領域展開」+ 凝滞一瞬，原声领域空间张开
    await wait(1600);
    if (mySid !== sessionId) return;
    chant.classList.add('hide');
    triggerFlashAndShake();
    S.pulse = 0.75;
    S.edge = 1;
    hint.classList.add('show');
    tween(2200, v => {
      if (mySid === sessionId) S.uIn = v;
    });
    wait(350).then(() => {
      if (mySid === sessionId) {
        tween(2600, v => {
          if (mySid === sessionId) S.flow = v * 0.55;
        });
      }
    });
    await tween(1600, v => {
      if (mySid === sessionId) S.reveal = v * maxR;
    }, ease.outQuart);
    if (mySid !== sessionId) return;
    tween(450, v => {
      if (mySid === sessionId) S.edge = 1 - v;
    });
    chant.classList.remove('show');

    // 5.00s：五条悟低沉念出「無量空処」，同步浮现主标题并允许解除
    await wait(1650);
    if (mySid !== sessionId) return;
    title.classList.add('show');
    state = 'open';

    // 7.10s：原声「無量空処」信息洪流重低音彻底爆发，触发二段脉冲与洪流全速涌入
    await wait(2100);
    if (mySid !== sessionId || state !== 'open') return;
    triggerFlashAndShake();
    S.pulse = 1.0;
    tween(900, v => {
      if (mySid === sessionId && state === 'open') S.flow = 0.55 + v * 0.45;
    });

    // 8.50s：主标题优雅上移停靠，显示解除提示
    await wait(1400);
    if (mySid === sessionId && state === 'open') {
      title.classList.add('settle');
      hint.classList.add('show');
    }
  }

  function finishClose() {
    S.running = false;
    if (root.open) root.close();
    root.classList.remove('on', 'dim');
    layer.classList.remove('iv-shake');
    chant.classList.remove('show', 'hide');
    title.classList.remove('show', 'settle', 'gone');
    hint.classList.remove('show');
    flash.classList.remove('go');
    Object.assign(S, { uIn: 0, uOut: 0, pulse: 0, flow: 0, reveal: 0, edge: 0 });
    state = 'idle';
  }

  async function release() {
    if (state !== 'open' && state !== 'opening') return;
    const wasOpening = state === 'opening';
    state = 'closing';
    sessionId += 1;
    hint.classList.remove('show');
    title.classList.add('gone');
    Sfx.playClose(sessionId).catch(() => {});
    if (wasOpening) {
      // Esc / click while the chant is still opening closes at once instead of
      // trapping the reader for the full intro.
      finishClose();
      return;
    }
    if (reducedMotion.matches || !S.running) {
      finishClose();
      return;
    }
    S.pulse = 0.6;
    await tween(800, v => {
      S.uOut = v;
    }, ease.inCubic);
    if (state !== 'closing') return;
    flash.classList.remove('go');
    void flash.offsetWidth;
    flash.classList.add('go');
    root.classList.remove('dim');
    S.edge = 1;
    await tween(420, v => {
      S.reveal = (1 - v) * maxR;
      S.edge = 1 - v;
    }, ease.inOutCubic);
    if (state !== 'closing') return;
    S.reveal = 0;
    await wait(450);
    if (state !== 'closing') return;
    finishClose();
  }

  /* 切后台 / 离开页面：立即收束并停音，避免循环音在后台常驻 */
  function hardClose() {
    sessionId += 1;
    S.running = false;
    Sfx.stopAll(0.05);
    if (root.open) root.close();
    root.classList.remove('on', 'dim');
    layer.classList.remove('iv-shake');
    chant.classList.remove('show', 'hide');
    title.classList.remove('show', 'settle', 'gone');
    hint.classList.remove('show');
    flash.classList.remove('go');
    Object.assign(S, { uIn: 0, uOut: 0, pulse: 0, flow: 0, reveal: 0, edge: 0 });
    state = 'idle';
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hardClose();
  });
  window.addEventListener('pagehide', hardClose);

  root.addEventListener('cancel', e => {
    e.preventDefault();
    release();
  });
  root.addEventListener('click', release);

  terms.forEach(term => {
    const prefetch = () => Sfx.preload();
    term.addEventListener('pointerenter', prefetch, { passive: true, once: true });
    term.addEventListener('pointerdown', prefetch, { passive: true, once: true });
    term.addEventListener('touchstart', prefetch, { passive: true, once: true });
    term.addEventListener('focus', prefetch, { once: true });
    term.addEventListener('click', e => {
      const r = term.getBoundingClientRect();
      const x = e.clientX || r.left + r.width / 2;
      const y = e.clientY || r.top + r.height / 2;
      Sfx.preload();
      Sfx.init();
      expand(x, y);
    });
  });
})();
