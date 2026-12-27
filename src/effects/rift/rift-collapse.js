'use strict';

import { updateGlass, prepareHeader } from './peak-glass.js?v=20261227-glass1';

/**
 * HogRush 首页改版 1225 · 全局时空裂痕引擎（V5：双层 3D 纵深视差 + 滚动应力蔓延 + 极低 GPU）
 *
 * 两大新核心体验（基于方案二 + 方案三）：
 * 1. 【方案二 · 双层 3D 纵深视差】
 *    - 整页裂纹不再固定死贴在屏幕玻璃上，而是锚定在整页文档空间（0 → docH），真正跟着网页滚动！
 *    - 表层 SVG（1.0x）：锐利主刀口、高亮银锋、微晶羽裂与 T-Junction 贝壳崩口，死死刻在网页内容上；
 *    - 深层 SVG（0.84x 纵深视差）：3D 倾斜玻璃全内反射断面壁、后表面折射双影、克制棱镜微色散，
 *      由 Chrome 原生 CSS `animation-timeline: scroll(root block)` 在合成器线程驱动错速位移，
 *      一滑动立刻涌现立体玻璃纵深感，0 JS 滚动位姿计算、0 额外 GPU 负担！
 * 2. 【方案三 · 滚动应力蔓延】
 *    - 裂纹覆盖整个网站高度；进入碎裂态后首屏先裂开，当用户向下滚动页面浏览下方区块时，
 *      滚动本身施加额外拉应力，每跨过约 160px 就“咔嚓”向下撕裂推进一截（GPU stroke-dashoffset 展开
 *      + 极清脆玻璃延裂声 + 裂尖微晶碎屑 + 1.8px 应力微颤），已撕开的区域永久保持裂开状态！
 * 3. 【极低 GPU 红线】
 *    - 零巨型整页 Canvas、零 SVG filter、零 backdrop-filter、零后台空转 rAF；
 *    - 仅 1 张视口级瞬态 Canvas 在脉冲或新裂尖迸屑的 ~260ms 内唤醒，播完立刻清空并彻底休眠（0% GPU）！
 */

const { PI, sin, cos, atan2, hypot, min, max, abs, floor } = Math;
const TAU = PI * 2;
const SVG_NS = 'http://www.w3.org/2000/svg';

const clamp = (v, lo = 0, hi = 1) => max(lo, min(hi, v));

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function intersectSegments(ax, ay, bx, by, cx, cy, dx, dy) {
  const rX = bx - ax;
  const rY = by - ay;
  const sX = dx - cx;
  const sY = dy - cy;
  const denom = rX * sY - rY * sX;
  if (abs(denom) < 1e-6) return null;
  const qpx = cx - ax;
  const qpy = cy - ay;
  const t = (qpx * sY - qpy * sX) / denom;
  const u = (qpx * rY - qpy * rX) / denom;
  if (t > 0.02 && t <= 1.0 && u >= 0.0 && u <= 1.0) {
    return { x: ax + t * rX, y: ay + t * rY, t };
  }
  return null;
}

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

function pointsToPathD(pts) {
  if (!pts.length) return '';
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    d += `L${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)}`;
  }
  return d;
}

export function createCollapseEngine() {
  const root = document.documentElement;
  const mainEl = document.getElementById('main') || document.querySelector('main');
  const heroInner = document.querySelector('.hero-inner') || mainEl;
  const headerEl = document.querySelector('.site-header');
  const footerEl = document.querySelector('footer');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  let W = innerWidth;
  let H = innerHeight;
  let docH = max(H, document.documentElement.scrollHeight);
  let DPR = min(1.25, devicePixelRatio || 1);

  let stage = 0; // 0=正常, 1=初裂, 2=加深, 3=临界, 4=顶峰
  let audioEnabled = true;
  let built = false;
  const foleyEnabled = () => {
    try {
      return localStorage.getItem('hogrush.home.foley') !== 'off';
    } catch {
      return true;
    }
  };
  const audioAllowed = () => audioEnabled && foleyEnabled();
  let rafId = 0;
  let active = false;
  let lastFrameTime = 0;

  // 方案三：单调递增的「已撕裂前沿深度」（文档 Y 坐标，用户越往下滑裂痕越往下蔓延且永久保留）
  let crackedDepthY = H * 1.06;
  let lastScrollCrackAt = 0;

  // 整页物理断裂拓扑（覆盖 0 ~ docH）
  let fractures = []; // { pts, cum, normals, len, minY, maxY, tier, birthStage, reaches, baseDepth, baseWidth, tiltSign, tiltAngle, seed, hackles, svgEls }
  let chipNodes = []; // { x, y, ang, parent, distAlong, size, el }
  let builtDark = null;

  // 视口级瞬态特效数据（仅在 ~250ms 脉冲或滚动新裂瞬间活跃，随后清空休眠）
  let flyingShards = [];
  let crawlingArcs = [];
  let realityTears = [];
  let glitchBars = [];

  let impactEnd = 0;
  let impactDur = 340;
  let impactAmp = 0;
  let impactTwist = 0;
  let spasmEnd = 0;
  let spasmSeverity = 0;
  let pulseTimer = 0;
  let microJitterTimer = 0;
  let aftershockTimer = 0;
  let shardCleanupTimer = 0;
  let flashTimer = 0;
  let shatteringOut = false;
  let shakeApplied = false;

  // Web Audio（真实物理实录玻璃 + 空间气流 Foley 采样引擎）
  const FOLEY_URL = '/assets/hog-v1/foley-136b16c6ee.mp3';
  const GLASS_CLIPS = {
    flex: [10.61392, 0.151],
    snap: [10.81492, 0.21604],
    split: [11.08096, 0.224],
    chip: [11.35496, 0.156],
    dust: [11.56096, 0.106],
    air: [5.07096, 0.305],
    thud: [6.87696, 0.332],
    wind: [7.25896, 0.623],
    cloth: [7.93196, 0.544],
    page: [8.52596, 0.437],
  };
  let worldDeck = [];
  let actx = null;
  let foleyBuffer = null;
  let foleyLoading = null;
  let audioGen = 0;
  const activeAudioNodes = new Set();

  /* -------------------- 1. 注入文档级双层 3D SVG + 视口级轻量瞬态舞台 -------------------- */
  // A. 文档级双层 3D 视差裂纹层（position: absolute 覆盖整页，1:1 跟随网页滚动）
  const worldLayer = document.createElement('div');
  worldLayer.id = 'rift-world-layer';
  worldLayer.setAttribute('aria-hidden', 'true');
  worldLayer.setAttribute('data-html2canvas-ignore', '');
  worldLayer.hidden = true;

  const svgAbyss = svgEl('svg', { id: 'rift-svg-abyss', class: 'rift-svg-plane' });
  const svgDepth = svgEl('svg', { id: 'rift-svg-depth', class: 'rift-svg-plane' });
  const svgSurface = svgEl('svg', { id: 'rift-svg-surface', class: 'rift-svg-plane' });
  const peakPlane = svgEl('svg', { id: 'rift-peak-glass', class: 'rift-svg-plane' });
  worldLayer.append(svgAbyss, svgDepth, svgSurface, peakPlane);
  document.body.appendChild(worldLayer);

  // B. 视口级瞬态特效层（静态暗角/扫描线 + 仅脉冲期唤醒的单张轻量 Canvas）
  const layer = document.createElement('div');
  layer.id = 'rift-collapse-layer';
  layer.setAttribute('aria-hidden', 'true');
  layer.setAttribute('data-html2canvas-ignore', '');
  layer.hidden = true;

  const vignette = document.createElement('div');
  vignette.id = 'rift-collapse-vignette';

  const transientCanvas = document.createElement('canvas');
  transientCanvas.id = 'rift-transient-canvas';

  const scanlines = document.createElement('div');
  scanlines.id = 'rift-collapse-scanlines';

  layer.append(vignette, transientCanvas, scanlines);
  document.body.appendChild(layer);

  const flashEl = document.createElement('div');
  flashEl.id = 'rift-collapse-flash';
  flashEl.setAttribute('aria-hidden', 'true');
  flashEl.hidden = true;
  document.body.appendChild(flashEl);

  let tCtx = null;
  try {
    tCtx = transientCanvas.getContext('2d');
  } catch {}

  function isDarkMode() {
    return (
      root.classList.contains('dark') ||
      ['crt', 'bit', 'neo', 'void'].includes(root.dataset.world)
    );
  }

  function measureDocMetrics() {
    W = innerWidth;
    H = innerHeight;
    docH = max(H, document.documentElement.scrollHeight, document.body.scrollHeight);
    DPR = min(1.25, devicePixelRatio || 1);

    // 设置文档层总高 & 幽深远景层 0.84x 原生 CSS Scroll-Driven 视差偏移量
    const maxScroll = max(0, docH - H);
    const abyssShift = Math.round(min(360, maxScroll * 0.16));
    worldLayer.style.setProperty('--rift-doc-h', docH + 'px');
    worldLayer.style.setProperty('--rift-abyss-shift', abyssShift + 'px');

    svgAbyss.setAttribute('viewBox', `0 0 ${W} ${docH}`);
    svgDepth.setAttribute('viewBox', `0 0 ${W} ${docH}`);
    svgSurface.setAttribute('viewBox', `0 0 ${W} ${docH}`);

    transientCanvas.width = floor(W * DPR);
    transientCanvas.height = floor(H * DPR);
  }

  /* -------------------- 2. 整页连续物理断裂拓扑生成器（首屏 + 中下部纵深全覆盖） -------------------- */
  function growFracturePath({
    x0,
    y0,
    ang0,
    targetLen,
    curvature,
    roughness,
    stepSize,
    existingSegments,
    allowArrest,
    rand,
    skipSelfPrefix = 0,
  }) {
    const pts = [[x0, y0]];
    const cum = [0];
    let x = x0;
    let y = y0;
    let ang = ang0;
    let total = 0;
    let arrested = false;
    let arrestPoint = null;
    let curv = curvature;
    let minY = y0;
    let maxY = y0;

    while (total < targetLen) {
      const seg = stepSize * (0.72 + rand() * 0.56);
      curv += (rand() - 0.5) * 0.015;
      curv = clamp(curv, -0.05, 0.05);
      const microKink = rand() < 0.14 ? (rand() - 0.5) * roughness * 2.0 : (rand() - 0.5) * roughness * 0.55;
      ang += curv + microKink;

      const nx = x + cos(ang) * seg;
      const ny = y + sin(ang) * seg;

      if (allowArrest && total > skipSelfPrefix && existingSegments.length > 0) {
        let bestHit = null;
        for (let s = 0; s < existingSegments.length; s++) {
          const segItem = existingSegments[s];
          const hit = intersectSegments(x, y, nx, ny, segItem[0], segItem[1], segItem[2], segItem[3]);
          if (hit && (!bestHit || hit.t < bestHit.t)) bestHit = hit;
        }
        if (bestHit) {
          total += hypot(bestHit.x - x, bestHit.y - y);
          pts.push([bestHit.x, bestHit.y]);
          cum.push(total);
          if (bestHit.y < minY) minY = bestHit.y;
          if (bestHit.y > maxY) maxY = bestHit.y;
          arrested = true;
          arrestPoint = [bestHit.x, bestHit.y, ang];
          break;
        }
      }

      total += seg;
      pts.push([nx, ny]);
      cum.push(total);
      if (ny < minY) minY = ny;
      if (ny > maxY) maxY = ny;
      x = nx;
      y = ny;

      if (x < -14 || x > W + 14 || y < -14 || y > docH + 14) break;
    }

    const normals = [];
    for (let i = 0; i < pts.length; i++) {
      const prev = pts[max(0, i - 1)];
      const next = pts[min(pts.length - 1, i + 1)];
      const dx = next[0] - prev[0];
      const dy = next[1] - prev[1];
      const l = hypot(dx, dy) || 1;
      normals.push([-dy / l, dx / l]);
    }

    return { pts, cum, normals, len: total, minY, maxY, arrested, arrestPoint };
  }

  function buildFullDocumentFractures(seed = 202612259) {
    const rand = mulberry32(seed);
    fractures = [];
    chipNodes = [];
    const existingSegments = [];
    const screenDiag = hypot(W, H);

    function registerSegments(pts) {
      for (let i = 1; i < pts.length; i++) {
        existingSegments.push([pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]]);
      }
    }

    // 1) 首屏全局主断层（保持高质感首屏构图）+ 两条纵贯整页向下延展的「跨屏脊柱断层」
    const specs = [
      // 首屏左上切入斜贯（1/4 初裂即现身）
      { x0: -4, y0: H * 0.24, ang: 0.34, len: screenDiag * 0.78, curv: 0.011, birth: 1, reaches: [0, 0.24, 0.54, 0.82, 1.0], depth: 5.4, w: 1.4, arrest: false },
      // 首屏右下边缘斜切向左上（1/4 初裂遥相呼应）
      { x0: W + 4, y0: H * 0.72, ang: PI + 0.38, len: screenDiag * 0.74, curv: -0.009, birth: 1, reaches: [0, 0.2, 0.48, 0.78, 1.0], depth: 5.0, w: 1.35, arrest: true },
      // 顶部偏左向下切入，并继续向整页深处纵贯（方案三滚动蔓延主脊柱 #1！）
      { x0: W * 0.35, y0: -4, ang: PI * 0.46, len: docH * 0.92, curv: 0.005, birth: 2, reaches: [0, 0, 0.48, 0.82, 1.0], depth: 4.9, w: 1.32, arrest: false, spine: true },
      // 右侧上中沿斜切向左下（2/4 崩开）
      { x0: W + 4, y0: H * 0.31, ang: PI - 0.34, len: screenDiag * 0.72, curv: 0.01, birth: 2, reaches: [0, 0, 0.36, 0.74, 1.0], depth: 4.8, w: 1.32, arrest: true },
      // 右偏中顶部向下纵贯整页（方案三滚动蔓延主脊柱 #2！4/4 与滚动联动一路劈到底）
      { x0: W * 0.72, y0: -4, ang: PI * 0.54, len: docH * 0.94, curv: -0.005, birth: 3, reaches: [0, 0, 0, 0.72, 1.0], depth: 4.8, w: 1.3, arrest: false, spine: true },
      // 左侧偏下切入（3/4 崩开）
      { x0: -4, y0: H * 0.78, ang: -0.22, len: screenDiag * 0.58, curv: 0.009, birth: 3, reaches: [0, 0, 0, 0.62, 1.0], depth: 4.3, w: 1.2, arrest: true },
      // 首屏下沿偏左斜向上劈（4/4 顶峰交汇）
      { x0: W * 0.24, y0: H * 1.02, ang: -PI * 0.38, len: screenDiag * 0.58, curv: -0.01, birth: 4, reaches: [0, 0, 0, 0, 1.0], depth: 4.5, w: 1.24, arrest: true },
    ];

    // 2) 为页面中下部（H ~ docH）按垂直分段自动布置两侧切入的全局断层，确保滚到关于我/项目/页脚处处真实连贯！
    const bandHeight = max(520, H * 0.78);
    let bandIdx = 0;
    for (let y = H * 1.12; y < docH - 80; y += bandHeight) {
      const fromLeft = bandIdx % 2 === 0;
      specs.push({
        x0: fromLeft ? -4 : W + 4,
        y0: y + (rand() - 0.5) * 90,
        ang: fromLeft ? 0.22 + (rand() - 0.5) * 0.28 : PI - 0.22 + (rand() - 0.5) * 0.28,
        len: screenDiag * (0.62 + rand() * 0.22),
        curv: (rand() - 0.5) * 0.012,
        birth: bandIdx === 0 ? 2 : 3,
        reaches: [0, 0, 0.65, 0.88, 1.0],
        depth: 4.4 + rand() * 0.8,
        w: 1.22 + rand() * 0.16,
        arrest: true,
      });
      // 对侧补充一条斜向剪切主断层
      specs.push({
        x0: fromLeft ? W + 4 : -4,
        y0: y + bandHeight * 0.48 + (rand() - 0.5) * 70,
        ang: fromLeft ? PI + 0.28 + (rand() - 0.5) * 0.22 : -0.28 + (rand() - 0.5) * 0.22,
        len: screenDiag * (0.56 + rand() * 0.2),
        curv: (rand() - 0.5) * 0.012,
        birth: 3,
        reaches: [0, 0, 0, 0.78, 1.0],
        depth: 4.2 + rand() * 0.7,
        w: 1.18 + rand() * 0.14,
        arrest: true,
      });
      bandIdx++;
    }

    const primaryList = [];

    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      const poly = growFracturePath({
        x0: sp.x0,
        y0: sp.y0,
        ang0: sp.ang + (rand() - 0.5) * 0.05,
        targetLen: sp.len,
        curvature: sp.curv,
        roughness: 0.072,
        stepSize: sp.spine ? 28 : 22,
        existingSegments,
        allowArrest: sp.arrest,
        rand,
        skipSelfPrefix: 45,
      });

      const fObj = {
        ...poly,
        tier: 1,
        birthStage: sp.birth,
        reaches: sp.reaches,
        baseDepth: sp.depth,
        baseWidth: sp.w,
        tiltSign: i % 2 === 0 ? 1 : -1,
        tiltAngle: (rand() - 0.5) * 1.4,
        seed: i * 197 + 31,
        spine: !!sp.spine,
        hackles: [],
      };

      for (let p = 3; p < poly.pts.length - 2; p += 5) {
        if (rand() < 0.36) {
          const [hx, hy] = poly.pts[p];
          const [nx, ny] = poly.normals[p];
          const tAng = atan2(-nx, ny);
          const side = rand() > 0.5 ? 1 : -1;
          const hAng = tAng + side * (0.28 + rand() * 0.44);
          const hLen = 7 + rand() * 14;
          fObj.hackles.push({
            distAlong: poly.cum[p],
            y: hy,
            x0: hx,
            y0: hy,
            x1: hx + cos(hAng) * hLen,
            y1: hy + sin(hAng) * hLen,
            x2: hx + cos(hAng + side * 0.16) * (hLen * 1.38),
            y2: hy + sin(hAng + side * 0.16) * (hLen * 1.38),
          });
        }
      }

      if (poly.arrested && poly.arrestPoint) {
        chipNodes.push({
          x: poly.arrestPoint[0],
          y: poly.arrestPoint[1],
          ang: poly.arrestPoint[2],
          parent: fObj,
          distAlong: poly.len,
          size: 3.0 + rand() * 3.4,
        });
      }

      fractures.push(fObj);
      primaryList.push(fObj);
      registerSegments(poly.pts);
    }

    // 3) 为整页所有主断层衍生 Yoffe 二级分叉（T-Junction 止裂咬合，自然切割出整页碎玻璃板块）
    for (let i = 0; i < primaryList.length; i++) {
      const parent = primaryList[i];
      const pts = parent.pts;
      if (pts.length < 6) continue;
      const branchCount = parent.spine ? max(4, floor(docH / 580)) : i < 4 ? 3 : 2;

      for (let b = 0; b < branchCount; b++) {
        const frac = 0.14 + (b / branchCount) * 0.72 + rand() * 0.08;
        const pIdx = clamp(floor(pts.length * frac), 2, pts.length - 3);
        const [bx, by] = pts[pIdx];
        const prev = pts[pIdx - 1];
        const segAng = atan2(by - prev[1], bx - prev[0]);
        const side = (i + b) % 2 === 0 ? 1 : -1;
        const bAng = segAng + side * (0.56 + rand() * 0.52);
        const bLen = screenDiag * (0.16 + rand() * 0.24);

        const bPoly = growFracturePath({
          x0: bx,
          y0: by,
          ang0: bAng,
          targetLen: bLen,
          curvature: (rand() - 0.5) * 0.018,
          roughness: 0.095,
          stepSize: 18,
          existingSegments,
          allowArrest: true,
          rand,
          skipSelfPrefix: 24,
        });

        if (bPoly.len < 28) continue;

        const bBirth = min(4, max(2, parent.birthStage + (b % 2 === 0 ? 1 : 2)));
        const bReaches = [0, 0, 0, 0, 1.0];
        if (bBirth <= 2) {
          bReaches[2] = 0.45;
          bReaches[3] = 0.8;
        } else if (bBirth === 3) {
          bReaches[3] = 0.68;
        }

        const branchObj = {
          ...bPoly,
          parent,
          parentDistance: parent.cum[pIdx],
          tier: 2,
          birthStage: bBirth,
          reaches: bReaches,
          baseDepth: parent.baseDepth * (0.54 + rand() * 0.16),
          baseWidth: parent.baseWidth * 0.68,
          tiltSign: -parent.tiltSign,
          tiltAngle: (rand() - 0.5) * 1.6,
          seed: i * 113 + b * 47 + 9,
          hackles: [],
        };

        chipNodes.push({
          x: bx,
          y: by,
          ang: bAng,
          parent: branchObj,
          distAlong: 0,
          size: 2.2 + rand() * 2.6,
        });
        if (bPoly.arrested && bPoly.arrestPoint) {
          chipNodes.push({
            x: bPoly.arrestPoint[0],
            y: bPoly.arrestPoint[1],
            ang: bPoly.arrestPoint[2],
            parent: branchObj,
            distAlong: bPoly.len,
            size: 2.4 + rand() * 2.6,
          });
        }

        fractures.push(branchObj);
        registerSegments(bPoly.pts);
      }
    }
  }

  /* Keep the glass geometry and reveal offsets intact while the ambient light changes. */
  const canMixGlass = CSS.supports('stroke', 'color-mix(in srgb, black, white)');
  function glassTone(base, silver) {
    return canMixGlass ? `color-mix(in srgb, ${base}, ${silver} var(--rift-neutral, 0%))` : base;
  }

  /* -------------------- 3. 双层 3D 矢量 SVG 构建（一次生成、零每帧重绘、支持滚动应力揭开！） -------------------- */
  function buildSvgLayers(dark) {
    peakPlane.replaceChildren();
    builtDark = dark;
    const abyssFrag = document.createDocumentFragment();
    const depthFrag = document.createDocumentFragment();
    const surfFrag = document.createDocumentFragment();

    // 生成几条极淡幽深远景时空裂丝（位于 0.84x 慢速视差层，滚动时产生明显多维空间纵深错动）
    // 浅色模式采用冷冰蓝玻璃折射调，与暖米白底上的深炭黑字体彻底拉开材质与色温层级
    const abyssRand = mulberry32(202612257);
    const abyssStrokeCol = glassTone(
      dark ? 'rgba(120,232,255,0.28)' : 'rgba(66,148,178,0.20)',
      dark ? '#c9c6c348' : '#42414a40',
    );
    const abyssCount = max(4, floor(docH / 520));
    for (let a = 0; a < abyssCount; a++) {
      const fromLeft = a % 2 === 0;
      const ax0 = fromLeft ? -10 : W + 10;
      const ay0 = 140 + a * (docH / abyssCount) + (abyssRand() - 0.5) * 120;
      const aAng = fromLeft ? 0.18 + (abyssRand() - 0.5) * 0.35 : PI - 0.18 + (abyssRand() - 0.5) * 0.35;
      const aPoly = growFracturePath({
        x0: ax0,
        y0: ay0,
        ang0: aAng,
        targetLen: W * (0.45 + abyssRand() * 0.35),
        curvature: (abyssRand() - 0.5) * 0.014,
        roughness: 0.09,
        stepSize: 28,
        existingSegments: [],
        allowArrest: false,
        rand: abyssRand,
      });
      abyssFrag.appendChild(
        svgEl('path', {
          d: pointsToPathD(aPoly.pts),
          fill: 'none',
          stroke: abyssStrokeCol,
          'stroke-width': '0.85',
          'stroke-dasharray': 'none',
        }),
      );
    }

    for (let i = 0; i < fractures.length; i++) {
      const f = fractures[i];
      const pts = f.pts;
      const norms = f.normals;
      const len = max(1, f.len);

      // 计算后表面偏移点集（构建 3D 玻璃厚度内壁 & 后折射双影线）
      const backPts = [];
      const silverOffsetPts = [];
      const cyanPts = [];
      const pinkPts = [];

      for (let p = 0; p < pts.length; p++) {
        const u = clamp(f.cum[p] / len);
        const taper = max(0.18, (1 - u * 0.78) ** 1.15);
        const wobble = 0.74 + 0.32 * sin(p * 0.26 + f.seed * 0.13);
        const depth = f.baseDepth * taper * wobble * f.tiltSign;
        const [nx, ny] = norms[p];
        const [x, y] = pts[p];

        backPts.push([x + nx * depth, y + ny * depth]);
        silverOffsetPts.push([x + nx * 0.9 * f.tiltSign, y + ny * 0.9 * f.tiltSign]);
        cyanPts.push([x - nx * 1.15, y - ny * 1.15]);
        pinkPts.push([x + nx * (depth + 0.85), y + ny * (depth + 0.85)]);
      }

      const frontD = pointsToPathD(pts);
      const backD = pointsToPathD(backPts);
      const silverD = pointsToPathD(silverOffsetPts);

      // ----- 深层 SVG（0.84x 视差层）：3D 玻璃倾斜内壁分段多边形 + 后表面双影 + 克制色散 -----
      const depthGroup = svgEl('g', { class: 'rift-crack-wall', opacity: '0' });

      // 将 3D 玻璃内壁按 ~3-4 段合成平滑流光片段（兼顾连续银白全内反射质感 + 极少 SVG 节点数！）
      const chunkSize = 3;
      const wallChunks = [];
      for (let p = 0; p < pts.length - 1; p += chunkSize) {
        const end = min(pts.length - 1, p + chunkSize);
        const mid = floor((p + end) * 0.5);
        const [nx, ny] = norms[mid];
        const [mx, my] = pts[mid];
        // 光照角 + 平滑曲面倾角 -> 全内反射 TIR 明暗
        const ldx = W * 0.48 - mx;
        const ldy = (my % H) * 0.35 - H * 0.2;
        const lDist = hypot(ldx, ldy) || 1;
        const dot = (nx * ldx + ny * ldy) / lDist;
        const slope = 0.62 * sin(mid * 0.24 + f.seed * 0.19 + f.tiltAngle) + 0.2 * sin(mid * 0.62 + f.seed);
        const tir = clamp((abs(dot * 0.62 + slope * 0.54) - 0.18) / 0.8);
        const u = clamp(f.cum[mid] / len);
        const taper = max(0.18, (1 - u * 0.78) ** 1.15);

        let polyD = `M${pts[p][0].toFixed(1)} ${pts[p][1].toFixed(1)}`;
        for (let k = p + 1; k <= end; k++) polyD += `L${pts[k][0].toFixed(1)} ${pts[k][1].toFixed(1)}`;
        for (let k = end; k >= p; k--) polyD += `L${backPts[k][0].toFixed(1)} ${backPts[k][1].toFixed(1)}`;
        polyD += 'Z';

        let fill;
        if (dark) {
          const lum = floor(68 + tir * 187);
          const a = (0.16 + tir * tir * 0.56) * taper;
          fill = `rgba(${lum},${min(255, lum + 22)},${min(255, lum + 34)},${a.toFixed(3)})`;
        } else if (tir > 0.28) {
          // 浅色模式全内反射亮面：极清透的冰白镜面高光
          const alpha = ((0.46 + ((tir - 0.28) / 0.72) * 0.5) * taper).toFixed(3);
          fill = glassTone(`rgba(248,254,255,${alpha})`, `rgba(255,250,240,${alpha})`);
        } else {
          // 浅色模式背光断面：真实钠钙玻璃的冷海青绿折射阴影（彻底避开深炭灰，不与字体撞色）
          const alpha = ((0.08 + ((0.28 - tir) / 0.28) * 0.2) * taper).toFixed(3);
          fill = glassTone(`rgba(74,152,176,${alpha})`, `rgba(57,54,64,${alpha})`);
        }

        const wallEl = svgEl('path', {
          d: polyD,
          fill,
          class: 'rift-crack-wall',
          opacity: '0',
        });
        depthGroup.appendChild(wallEl);
        wallChunks.push({ el: wallEl, distEnd: f.cum[end] });
      }

      // 后表面折射双影细线（冷冰青透明玻璃后折射）
      const backStroke = svgEl('path', {
        d: backD,
        fill: 'none',
        stroke: glassTone(dark ? 'rgba(166,228,248,0.36)' : 'rgba(64,142,168,0.30)', dark ? '#b7b4b365' : '#4746507a'),
        'stroke-width': (f.baseWidth * 0.5).toFixed(2),
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'stroke-dasharray': len.toFixed(1),
        'stroke-dashoffset': len.toFixed(1),
        class: 'rift-crack-stroke',
      });
      depthGroup.appendChild(backStroke);

      // 极克制的深层棱镜色散光边（仅 3/4 & 4/4 主干与二级显现）
      let cyanStroke = null;
      let pinkStroke = null;
      if (f.tier <= 2) {
        cyanStroke = svgEl('path', {
          d: pointsToPathD(cyanPts),
          fill: 'none',
          stroke: glassTone(dark ? 'rgba(74,244,255,0.3)' : 'rgba(14,186,228,0.26)', dark ? '#c1c0c040' : '#211f2c40'),
          'stroke-width': (f.baseWidth * 0.68).toFixed(2),
          'stroke-linecap': 'round',
          'stroke-dasharray': len.toFixed(1),
          'stroke-dashoffset': len.toFixed(1),
          class: 'rift-crack-stroke',
          opacity: '0',
        });
        pinkStroke = svgEl('path', {
          d: pointsToPathD(pinkPts),
          fill: 'none',
          stroke: glassTone(dark ? 'rgba(255,58,146,0.24)' : 'rgba(218,56,138,0.16)', dark ? '#ffe8c330' : '#ffedcf45'),
          'stroke-width': (f.baseWidth * 0.6).toFixed(2),
          'stroke-linecap': 'round',
          'stroke-dasharray': len.toFixed(1),
          'stroke-dashoffset': len.toFixed(1),
          class: 'rift-crack-stroke',
          opacity: '0',
        });
        depthGroup.append(cyanStroke, pinkStroke);
      }

      depthFrag.appendChild(depthGroup);

      // ----- 表层 SVG（1.0x 锚定文档）：冰青折射光晕 + 锋利冷玻璃主刀口 + 镜面纯白银锋 + 羽裂 -----
      const surfGroup = svgEl('g');

      // 主干附加极淡冰蓝折射光带，让浅色暖纸面上的玻璃刀口具有真实透光体积感
      let causticStroke = null;
      if (f.tier === 1) {
        causticStroke = svgEl('path', {
          d: frontD,
          fill: 'none',
          stroke: glassTone(dark ? 'rgba(116,226,255,0.16)' : 'rgba(176,228,244,0.46)', dark ? '#fff4df1e' : '#f7efe02e'),
          'stroke-width': (f.baseWidth * 2.15).toFixed(2),
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          'stroke-dasharray': len.toFixed(1),
          'stroke-dashoffset': len.toFixed(1),
          class: 'rift-crack-stroke',
        });
        surfGroup.appendChild(causticStroke);
      }

      const mainStroke = svgEl('path', {
        d: frontD,
        fill: 'none',
        stroke: glassTone(dark ? 'rgba(182,238,255,0.72)' : 'rgba(52,124,152,0.52)', dark ? '#e1dfdcb8' : '#272630b0'),
        'stroke-width': f.baseWidth.toFixed(2),
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'stroke-dasharray': len.toFixed(1),
        'stroke-dashoffset': len.toFixed(1),
        class: 'rift-crack-stroke',
      });

      const silverStroke = svgEl('path', {
        d: silverD,
        fill: 'none',
        stroke: glassTone(dark ? 'rgba(255,255,255,0.84)' : 'rgba(255,255,255,0.96)', dark ? '#fffdf4d6' : '#fffdf2e0'),
        'stroke-width': (f.baseWidth * 0.72).toFixed(2),
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'stroke-dasharray': len.toFixed(1),
        'stroke-dashoffset': len.toFixed(1),
        class: 'rift-crack-stroke',
      });

      surfGroup.append(mainStroke, silverStroke);

      // 微晶羽裂（冷冰青细丝）
      const hackleEls = [];
      for (let h = 0; h < f.hackles.length; h++) {
        const hk = f.hackles[h];
        const hEl = svgEl('path', {
          d: `M${hk.x0.toFixed(1)} ${hk.y0.toFixed(1)}L${hk.x1.toFixed(1)} ${hk.y1.toFixed(1)}L${hk.x2.toFixed(1)} ${hk.y2.toFixed(1)}`,
          fill: 'none',
          stroke: glassTone(dark ? 'rgba(196,238,255,0.36)' : 'rgba(72,146,172,0.30)', dark ? '#eeebe562' : '#3a39434f'),
          'stroke-width': '0.52',
          class: 'rift-chip-node',
          opacity: '0',
        });
        surfGroup.appendChild(hEl);
        hackleEls.push({ el: hEl, distAlong: hk.distAlong });
      }

      surfFrag.appendChild(surfGroup);

      f.svg = {
        depthGroup,
        wallChunks,
        backStroke,
        cyanStroke,
        pinkStroke,
        causticStroke,
        mainStroke,
        silverStroke,
        hackleEls,
        revealedLen: 0,
      };
    }

    // 交汇微晶锐利贝壳崩口（放表层 SVG，冰白晶面 + 冷青棱边）
    for (let i = 0; i < chipNodes.length; i++) {
      const node = chipNodes[i];
      const sz = node.size;
      const a0 = node.ang;
      const a1 = a0 + 0.85;
      const a2 = a0 - 1.05;
      const g = svgEl('g', { class: 'rift-chip-node', opacity: '0' });
      const chipD =
        `M${node.x.toFixed(1)} ${node.y.toFixed(1)}` +
        `L${(node.x + cos(a1) * sz).toFixed(1)} ${(node.y + sin(a1) * sz).toFixed(1)}` +
        `L${(node.x + cos(a0 + 0.15) * sz * 1.25).toFixed(1)} ${(node.y + sin(a0 + 0.15) * sz * 1.25).toFixed(1)}` +
        `L${(node.x + cos(a2) * sz * 0.8).toFixed(1)} ${(node.y + sin(a2) * sz * 0.8).toFixed(1)}Z`;
      g.appendChild(
        svgEl('path', {
          d: chipD,
          fill: glassTone(dark ? 'rgba(216,246,255,0.42)' : 'rgba(246,253,255,0.86)', dark ? '#f5f1e66b' : '#fff9eaca'),
          stroke: glassTone(dark ? 'rgba(240,252,255,0.58)' : 'rgba(58,134,162,0.44)', dark ? '#f7f3ea96' : '#48444b88'),
          'stroke-width': '0.48',
        }),
      );
      const hairD =
        `M${node.x.toFixed(1)} ${node.y.toFixed(1)}L${(node.x + cos(a1 + 0.4) * sz * 2.1).toFixed(1)} ${(node.y + sin(a1 + 0.4) * sz * 2.1).toFixed(1)}` +
        `M${node.x.toFixed(1)} ${node.y.toFixed(1)}L${(node.x + cos(a2 - 0.35) * sz * 1.8).toFixed(1)} ${(node.y + sin(a2 - 0.35) * sz * 1.8).toFixed(1)}`;
      g.appendChild(
        svgEl('path', {
          d: hairD,
          fill: 'none',
          stroke: glassTone(dark ? 'rgba(196,238,255,0.38)' : 'rgba(74,148,174,0.32)', dark ? '#eee8db60' : '#42404965'),
          'stroke-width': '0.45',
        }),
      );
      surfFrag.appendChild(g);
      node.el = g;
    }

    svgAbyss.replaceChildren(abyssFrag);
    svgDepth.replaceChildren(depthFrag);
    svgSurface.replaceChildren(surfFrag);
  }

  /** 计算一条裂纹在当前 stage 与「滚动已撕裂前沿 crackedDepthY」下应该展开的物理长度 */
  function computeAllowedLength(f, targetStage, depthLimitY) {
    // Primaries are synchronized first. Never grow a floating branch ahead of its root.
    if (targetStage < 4 && f.parent && !root.hasAttribute('data-world') && f.parent.svg.revealedLen + 0.01 < f.parentDistance) return 0;
    if (targetStage <= 0 || f.birthStage > targetStage) return 0;
    const stageReach = f.reaches[targetStage] ?? 0;
    if (stageReach <= 0) return 0;

    // 起点在尚未滚动到达的区域下方 → 暂未撕裂到此处
    if (f.pts[0][1] > depthLimitY) return 0;

    const stageMaxDist = f.len * stageReach;
    // 遍历点集，找到裂纹延伸超出 depthLimitY 的截断点（实现顺着滚动一截截往下撕开！）
    let allowedByScroll = 0;
    for (let p = 0; p < f.pts.length; p++) {
      if (f.pts[p][1] <= depthLimitY) {
        allowedByScroll = f.cum[p];
      } else {
        // 向下越过前沿：插值截断在精确前沿 Y 处
        if (p > 0 && f.pts[p - 1][1] <= depthLimitY) {
          const y0 = f.pts[p - 1][1];
          const y1 = f.pts[p][1];
          const frac = clamp((depthLimitY - y0) / max(0.001, y1 - y0));
          allowedByScroll = f.cum[p - 1] + (f.cum[p] - f.cum[p - 1]) * frac;
        }
        break;
      }
    }
    return min(stageMaxDist, allowedByScroll);
  }

  /** 更新整页双层 SVG 的裂纹展开进度，并返回本次新延伸出的裂尖点列表（用于溅出玻璃碎屑） */
  function syncSvgFractures(targetStage, depthLimitY, { collectTips = false } = {}) {
    const dark = isDarkMode();
    if (builtDark !== dark) {
      buildSvgLayers(dark);
    }

    svgAbyss.setAttribute('opacity', targetStage >= 3 ? (targetStage === 4 ? '0.48' : '0.22') : '0');

    const newTips = [];
    const depthOpacity = [0, 0.35, 0.65, 0.88, 1.0][targetStage];

    for (let i = 0; i < fractures.length; i++) {
      const f = fractures[i];
      const s = f.svg;
      if (!s) continue;

      const prevLen = s.revealedLen;
      const nextLen = computeAllowedLength(f, targetStage, depthLimitY);
      s.revealedLen = nextLen;

      const offset = max(0, f.len - nextLen).toFixed(1);
      if (s.causticStroke) s.causticStroke.style.strokeDashoffset = offset;
      s.mainStroke.style.strokeDashoffset = offset;
      s.silverStroke.style.strokeDashoffset = offset;
      s.backStroke.style.strokeDashoffset = offset;

      // 宽度随阶段微微加深（让 1/4→4/4 有明显变深变厚感）
      const wScale = [0, 0.72, 0.85, 0.94, 1.05][targetStage];
      s.mainStroke.setAttribute('stroke-width', (f.baseWidth * wScale).toFixed(2));

      s.depthGroup.setAttribute('opacity', nextLen > 1 ? String(depthOpacity) : '0');

      // 3D 玻璃内壁分片按前沿逐段显现
      for (let c = 0; c < s.wallChunks.length; c++) {
        const ch = s.wallChunks[c];
        ch.el.setAttribute('opacity', nextLen >= ch.distEnd * 0.92 && nextLen > 2 ? '1' : '0');
      }

      // 克制棱镜微色散仅在 3/4 & 4/4 显现
      if (s.cyanStroke && s.pinkStroke) {
        s.cyanStroke.style.strokeDashoffset = offset;
        s.pinkStroke.style.strokeDashoffset = offset;
        s.cyanStroke.setAttribute('opacity', targetStage >= 3 && nextLen > 2 ? (targetStage === 4 ? '1' : '0.45') : '0');
        s.pinkStroke.setAttribute('opacity', targetStage >= 4 && nextLen > 2 ? '1' : '0');
      }

      // 微晶羽裂按到达进度浮现
      for (let h = 0; h < s.hackleEls.length; h++) {
        const hk = s.hackleEls[h];
        hk.el.setAttribute('opacity', targetStage >= 2 && nextLen >= hk.distAlong ? '1' : '0');
      }

      // 收集本次新延伸推进的裂尖位置（屏幕坐标），供滚动撕裂时喷出微晶碎屑！
      if (collectTips && nextLen > prevLen + 26) {
        let idx = 0;
        while (idx < f.pts.length - 1 && f.cum[idx] < nextLen) idx++;
        const [tx, ty] = f.pts[idx];
        const viewY = ty - scrollY;
        if (viewY > 20 && viewY < H - 20) {
          newTips.push([tx, viewY, f.normals[idx]]);
        }
      }
    }

    // 同步交汇微晶锐利贝壳崩口（仅当裂纹真正延伸到达时显现）
    for (let i = 0; i < chipNodes.length; i++) {
      const node = chipNodes[i];
      if (!node.el) continue;
      const revealed = node.parent?.svg?.revealedLen ?? 0;
      const visible = targetStage >= 2 && revealed >= node.distAlong - 1 && revealed > 2;
      node.el.setAttribute('opacity', visible ? '1' : '0');
    }

    if (targetStage === stage && targetStage > 0 && !root.hasAttribute('data-world')) {
      updateGlass(peakPlane, fractures, chipNodes, svgEl, mulberry32, dark, W, targetStage);
      prepareHeader(headerEl, svgEl, mulberry32, dark);
    }

    return newTips;
  }

  /* -------------------- 4. 方案三：滚动应力蔓延监听（极致轻量，不重绘全屏） -------------------- */
  function handleScrollStress() {
    if (stage < 2 || root.hasAttribute('data-jumping')) return;
    const targetDepth = scrollY + H * 0.88;
    // 只有向下跨过已撕裂前沿超过 145px 才触发一次“咔嚓”应力延裂（单调递增，向上滑不回退！）
    if (targetDepth <= crackedDepthY + 145) return;

    const now = performance.now();
    // 推进前沿 230px，制造清晰的“积蓄应力 → 咔嚓劈开一截”的物理节奏
    crackedDepthY = max(crackedDepthY + 230, targetDepth + 95);
    const tips = syncSvgFractures(stage, crackedDepthY, { collectTips: true });

    if (tips.length > 0 && now - lastScrollCrackAt > 210) {
      lastScrollCrackAt = now;
      playScrollCrackSound(stage);

      // 极轻的滚动应力微颤（仅 1.8px / 95ms，完全不阻碍阅读和滚动手感）
      impactAmp = max(impactAmp, stage >= 4 ? 2.6 : 1.5);
      impactEnd = max(impactEnd, now + 95);

      // 在新撕裂的裂尖位置迸出几粒微小玻璃碎屑
      spawnShardsAtTips(tips, stage >= 4 ? 10 : 5);
      ensureLoop();
    }
  }

  /* -------------------- 5. 真实物理实录玻璃裂纹声场引擎（零电子合成味） -------------------- */
  function ensureAudio() {
    if (!audioAllowed()) return null;
    try {
      actx ??= new AudioContext({ latencyHint: 'interactive' });
      if (actx.state === 'suspended') actx.resume().catch(() => {});
      warmFoleyBank();
      return actx;
    } catch {
      return null;
    }
  }

  function warmFoleyBank() {
    if (!audioAllowed()) return null;
    if (foleyBuffer || foleyLoading) return foleyLoading;
    foleyLoading = fetch(FOLEY_URL)
      .then((r) => {
        if (!r.ok) throw new Error('foley fetch failed');
        return r.arrayBuffer();
      })
      .then((bytes) => {
        const decoder = actx || new OfflineAudioContext(1, 1, 44100);
        return decoder.decodeAudioData(bytes);
      })
      .then((buf) => {
        foleyBuffer = buf;
        return buf;
      })
      .catch(() => {
        foleyLoading = null;
        return null;
      });
    return foleyLoading;
  }

  /** 播放单个真实物理实录片段（支持立体声声像、速率变调、高/低/带通塑形与自然包络） */
  function playGlassClip(
    ctx,
    name,
    { delayMs = 0, vol = 0.22, rate = 1, pan = 0, lp = 0, hp = 0, bp = 0, q = 1.6, atk = 0.002, maxDur = Infinity } = {},
  ) {
    if (!foleyBuffer || !ctx || !audioAllowed()) return;
    const clip = GLASS_CLIPS[name];
    if (!clip) return;
    const [offset, rawLen] = clip;
    const dur = min(maxDur, rawLen / max(0.35, rate));
    const t0 = ctx.currentTime + delayMs / 1000;

    const src = ctx.createBufferSource();
    src.buffer = foleyBuffer;
    src.playbackRate.value = rate;

    let node = src;
    if (hp > 0) {
      const fHp = ctx.createBiquadFilter();
      fHp.type = 'highpass';
      fHp.frequency.value = hp;
      node.connect(fHp);
      node = fHp;
    }
    if (bp > 0) {
      const fBp = ctx.createBiquadFilter();
      fBp.type = 'bandpass';
      fBp.frequency.value = bp;
      fBp.Q.value = q;
      node.connect(fBp);
      node = fBp;
    }
    if (lp > 0) {
      const fLp = ctx.createBiquadFilter();
      fLp.type = 'lowpass';
      fLp.frequency.value = lp;
      node.connect(fLp);
      node = fLp;
    }

    const gain = ctx.createGain();
    const aTime = min(atk, dur * 0.45);
    const rel = min(0.085, dur * 0.34);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + aTime);
    gain.gain.setValueAtTime(vol, max(t0 + aTime, t0 + dur - rel));
    gain.gain.linearRampToValueAtTime(0.0001, t0 + dur);
    node.connect(gain);

    if (pan && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = clamp(pan, -0.85, 0.85);
      gain.connect(panner).connect(ctx.destination);
    } else {
      gain.connect(ctx.destination);
    }

    const entry = { src, gain };
    activeAudioNodes.add(entry);
    src.onended = () => activeAudioNodes.delete(entry);
    src.start(t0, offset, rawLen);
    src.stop(t0 + dur + 0.015);
  }

  /** 注册一个柔化振荡器到受管声场（用于维度气压压降与异世界远景漏音，自动随静音/跳转清理） */
  function playFilteredTone(
    ctx,
    {
      type = 'sine',
      f0 = 110,
      f1 = 55,
      delayMs = 0,
      dur = 0.24,
      vol = 0.06,
      atk = 0.018,
      pan = 0,
      lp = 0,
      hp = 0,
      bp = 0,
      q = 1.4,
    },
  ) {
    const t0 = ctx.currentTime + delayMs / 1000;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(max(20, f0), t0);
    if (f1 !== f0) {
      osc.frequency.exponentialRampToValueAtTime(max(20, f1), t0 + dur);
    }

    let node = osc;
    if (hp > 0) {
      const f = ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = hp;
      node.connect(f);
      node = f;
    }
    if (bp > 0) {
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = bp;
      f.Q.value = q;
      node.connect(f);
      node = f;
    }
    if (lp > 0) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lp;
      node.connect(f);
      node = f;
    }

    const gain = ctx.createGain();
    const aTime = min(atk, dur * 0.45);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + aTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    node.connect(gain);

    if (pan && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = clamp(pan, -0.85, 0.85);
      gain.connect(panner).connect(ctx.destination);
    } else {
      gain.connect(ctx.destination);
    }

    const entry = { src: osc, gain };
    activeAudioNodes.add(entry);
    osc.onended = () => activeAudioNodes.delete(entry);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function stopGlassAudio(fadeSec = 0.08) {
    audioGen += 1;
    if (!actx || activeAudioNodes.size === 0) return;
    const now = actx.currentTime;
    for (const item of activeAudioNodes) {
      try {
        item.gain.gain.cancelScheduledValues(now);
        item.gain.gain.setValueAtTime(max(0.0001, item.gain.gain.value), now);
        item.gain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
        item.src.stop(now + fadeSec + 0.015);
      } catch {}
    }
    activeAudioNodes.clear();
  }

  function withFoley(fn) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const gen = audioGen;
    // A late foley fetch must not replay staged cracks after the rift stopped
    // or while the jump is already leaving the page.
    const fresh = () =>
      gen === audioGen &&
      stage > 0 &&
      !root.hasAttribute('data-jumping') &&
      audioEnabled &&
      !document.hidden &&
      audioAllowed();
    if (foleyBuffer) {
      if (fresh()) fn(ctx);
    } else {
      warmFoleyBank()?.then((buf) => {
        if (buf && fresh()) fn(ctx);
      });
    }
  }

  /** 方案三：向下滚动触发的真实玻璃应力延伸脆响（咯吱受压 → 细裂咔哒） */
  function playScrollCrackSound(st) {
    withFoley((ctx) => {
      const side = Math.random() > 0.5 ? 1 : -1;
      const pan = side * (0.2 + Math.random() * 0.45);
      const vScale = 0.72 + st * 0.14;
      const jitter = 0.94 + Math.random() * 0.14;

      // 先轻微玻璃受压摩擦咯吱，再咔嚓延裂一小截
      if (Math.random() < 0.65) {
        playGlassClip(ctx, 'flex', {
          delayMs: 0,
          vol: 0.11 * vScale,
          rate: 1.05 * jitter,
          pan: pan * 0.8,
          lp: 5800,
          maxDur: 0.09,
        });
      }
      playGlassClip(ctx, Math.random() < 0.55 ? 'snap' : 'split', {
        delayMs: 14,
        vol: 0.16 * vScale,
        rate: (1.14 + Math.random() * 0.22) * jitter,
        pan,
        lp: 8200,
        hp: 420,
        maxDur: 0.13,
      });
      if (st >= 3 && Math.random() < 0.55) {
        playGlassClip(ctx, Math.random() < 0.5 ? 'chip' : 'dust', {
          delayMs: 56 + Math.random() * 35,
          vol: 0.09 * vScale,
          rate: 0.95 + Math.random() * 0.25,
          pan: -pan * 0.6,
          lp: 8800,
        });
      }
    });
  }

  /** 分阶真实物理玻璃开裂声景（1/4 微裂 → 2/4 加深 → 3/4 连锁交汇 → 4/4 整面厚玻璃轰然崩裂！） */
  function playFractureAudio(st) {
    withFoley((ctx) => {
      if (st === 1) {
        // 1/4 初裂：厚玻璃受压微弯 → 清脆一声细纹初裂 → 微末余震
        playGlassClip(ctx, 'flex', { delayMs: 0, vol: 0.11, rate: 1.08, pan: -0.35, lp: 5400, maxDur: 0.095 });
        playGlassClip(ctx, 'snap', { delayMs: 28, vol: 0.22, rate: 1.24, pan: -0.28, lp: 8200 });
        playGlassClip(ctx, 'split', { delayMs: 92, vol: 0.11, rate: 1.18, pan: 0.36, lp: 7400, maxDur: 0.11 });
        playGlassClip(ctx, 'dust', { delayMs: 165, vol: 0.06, rate: 1.04, pan: 0.25, lp: 8600 });
        return;
      }

      if (st === 2) {
        // 2/4 加深：主断层延伸 + 对侧新裂纹 + 玻璃受力扭曲 + 微片崩落
        playGlassClip(ctx, 'snap', { delayMs: 0, vol: 0.28, rate: 1.04, pan: -0.3, lp: 8400 });
        playGlassClip(ctx, 'split', { delayMs: 24, vol: 0.19, rate: 0.96, pan: 0.44, lp: 7600 });
        playGlassClip(ctx, 'flex', { delayMs: 68, vol: 0.15, rate: 0.92, pan: 0.12, lp: 5800 });
        playGlassClip(ctx, 'chip', { delayMs: 118, vol: 0.14, rate: 1.08, pan: -0.42, lp: 8800 });
        playGlassClip(ctx, 'dust', { delayMs: 195, vol: 0.09, rate: 0.95, pan: 0.24, lp: 8200 });
        return;
      }

      if (st === 3) {
        // 3/4 临界：低沉主裂 + 高频分叉 + 双侧连锁补裂 + 碎碴散落
        playGlassClip(ctx, 'snap', { delayMs: 0, vol: 0.34, rate: 0.86, pan: -0.4, lp: 7800 });
        playGlassClip(ctx, 'split', { delayMs: 20, vol: 0.24, rate: 1.12, pan: 0.48, lp: 8400 });
        playGlassClip(ctx, 'flex', { delayMs: 62, vol: 0.19, rate: 0.84, pan: 0, lp: 5400 });
        playGlassClip(ctx, 'snap', { delayMs: 110, vol: 0.25, rate: 1.06, pan: 0.34, lp: 8200 });
        playGlassClip(ctx, 'split', { delayMs: 146, vol: 0.18, rate: 0.9, pan: -0.3, lp: 7400 });
        playGlassClip(ctx, 'chip', { delayMs: 205, vol: 0.16, rate: 0.88, pan: -0.46, lp: 9000 });
        playGlassClip(ctx, 'chip', { delayMs: 268, vol: 0.13, rate: 1.18, pan: 0.42, lp: 9200 });
        playGlassClip(ctx, 'dust', { delayMs: 318, vol: 0.11, rate: 0.86, pan: 0.1, lp: 8400 });
        return;
      }

      // 4/4 碎裂顶峰：整面厚玻璃从四面八方轰然应力炸穿 + 620ms 立体声连锁蔓延、崩口、碎碴簌簌落地
      // 1) 主体厚玻璃沉重结构炸裂（降速实录呈现大块厚玻璃低沉闷脆，非电子低音）
      playGlassClip(ctx, 'snap', { delayMs: 0, vol: 0.44, rate: 0.68, pan: -0.18, lp: 6400 });
      playGlassClip(ctx, 'snap', { delayMs: 8, vol: 0.36, rate: 0.94, pan: 0.32, lp: 8800 });
      // 2) 四周迅速蔓延撕裂
      playGlassClip(ctx, 'split', { delayMs: 24, vol: 0.3, rate: 1.08, pan: -0.58, lp: 8600 });
      playGlassClip(ctx, 'flex', { delayMs: 52, vol: 0.24, rate: 0.76, pan: 0.1, lp: 5200 });
      playGlassClip(ctx, 'snap', { delayMs: 86, vol: 0.32, rate: 0.84, pan: 0.56, lp: 8200 });
      playGlassClip(ctx, 'split', { delayMs: 122, vol: 0.25, rate: 0.8, pan: -0.36, lp: 7800 });
      playGlassClip(ctx, 'snap', { delayMs: 168, vol: 0.24, rate: 1.22, pan: -0.52, lp: 9400 });
      playGlassClip(ctx, 'flex', { delayMs: 215, vol: 0.18, rate: 0.96, pan: 0.4, lp: 6200 });
      // 3) 玻璃崩口微片弹飞（左右交错清脆回响）
      playGlassClip(ctx, 'chip', { delayMs: 196, vol: 0.22, rate: 0.78, pan: -0.62, lp: 9200 });
      playGlassClip(ctx, 'chip', { delayMs: 254, vol: 0.2, rate: 1.04, pan: 0.54, lp: 9400 });
      playGlassClip(ctx, 'chip', { delayMs: 326, vol: 0.15, rate: 1.26, pan: -0.22, lp: 9600 });
      // 4) 延后应力咯吱与微碴簌簌落地余韵
      playGlassClip(ctx, 'dust', { delayMs: 308, vol: 0.15, rate: 0.86, pan: 0.3, lp: 8800 });
      playGlassClip(ctx, 'flex', { delayMs: 392, vol: 0.12, rate: 1.18, pan: -0.4, lp: 6400, maxDur: 0.1 });
      playGlassClip(ctx, 'dust', { delayMs: 468, vol: 0.11, rate: 1.04, pan: -0.18, lp: 8600 });
      playGlassClip(ctx, 'chip', { delayMs: 535, vol: 0.08, rate: 1.32, pan: 0.46, lp: 9200, maxDur: 0.085 });
    });
  }

  /** 平行宇宙空间撕裂专属声场：玻璃剥落 + 气压抽吸 + 异世界远景漏音 + 空间回弹吸合 */
  function playRealityTearSound(world, { pan = 0, durMs = 860, heavy = false, delayMs = 0 } = {}) {
    withFoley((ctx) => {
      const p = clamp(pan, -0.78, 0.78);
      const gainScale = heavy ? 1.08 : 0.88;

      // 1) 撕裂瞬间：玻璃碎裂剥落 + 真空空气抽吸 + 电影感低频气压压降
      playGlassClip(ctx, 'split', {
        delayMs,
        vol: 0.2 * gainScale,
        rate: 1.04 + Math.random() * 0.16,
        pan: p,
        lp: 8400,
        hp: 360,
        maxDur: 0.15,
      });
      playGlassClip(ctx, 'air', {
        delayMs: delayMs + 8,
        vol: 0.16 * gainScale,
        rate: 1.32 + Math.random() * 0.18,
        pan: p,
        bp: 1450,
        q: 0.9,
        atk: 0.012,
        maxDur: 0.22,
      });
      playFilteredTone(ctx, {
        type: 'sine',
        f0: 96,
        f1: 42,
        delayMs: delayMs + 6,
        dur: 0.24,
        vol: 0.1 * gainScale,
        atk: 0.015,
        pan: p * 0.5,
        lp: 160,
      });
      playGlassClip(ctx, 'chip', {
        delayMs: delayMs + 34,
        vol: 0.11 * gainScale,
        rate: 1.12 + Math.random() * 0.24,
        pan: clamp(p + (Math.random() - 0.5) * 0.28, -0.8, 0.8),
        lp: 9000,
        maxDur: 0.11,
      });

      // 2) 异世界维度漏音（极克制、经带通滤波塑造“隔着狭缝从另一个世界飘来”的纵深听感）
      const leakDelay = delayMs + 55;
      const leakDur = clamp((durMs * 0.62) / 1000, 0.34, 0.62);
      if (world === 'neo') {
        // 2077 霓虹雨夜：远距离冷峻赛博双音合成微鸣 + 霓虹夜风
        playGlassClip(ctx, 'wind', {
          delayMs: leakDelay,
          vol: 0.12 * gainScale,
          rate: 1.15,
          pan: p,
          bp: 920,
          q: 1.3,
          atk: 0.045,
          maxDur: leakDur,
        });
        playFilteredTone(ctx, {
          type: 'sawtooth',
          f0: 220,
          f1: 214,
          delayMs: leakDelay + 12,
          dur: leakDur,
          vol: 0.028 * gainScale,
          atk: 0.05,
          pan: p,
          bp: 760,
          q: 2.2,
        });
        playFilteredTone(ctx, {
          type: 'triangle',
          f0: 330.5,
          f1: 325,
          delayMs: leakDelay + 18,
          dur: leakDur * 0.92,
          vol: 0.024 * gainScale,
          atk: 0.06,
          pan: p,
          bp: 1120,
          q: 1.9,
        });
      } else if (world === 'crt') {
        // 2199 磷光终端：细微电子束行频嗡鸣 + 错落数据读取微点
        playFilteredTone(ctx, {
          type: 'sine',
          f0: 1780,
          f1: 1740,
          delayMs: leakDelay,
          dur: leakDur,
          vol: 0.018 * gainScale,
          atk: 0.04,
          pan: p,
          bp: 1760,
          q: 3.5,
        });
        for (let b = 0; b < 3; b++) {
          playFilteredTone(ctx, {
            type: 'triangle',
            f0: 920 + b * 310,
            f1: 780 + b * 240,
            delayMs: leakDelay + 35 + b * 82,
            dur: 0.048,
            vol: 0.022 * gainScale,
            atk: 0.004,
            pan: p,
            bp: 1400,
            q: 2.0,
          });
        }
      } else if (world === 'ink') {
        // 水墨山河：空灵幽远古琴泛音 + 轻柔山岚清风
        playGlassClip(ctx, 'wind', {
          delayMs: leakDelay,
          vol: 0.14 * gainScale,
          rate: 0.78,
          pan: p,
          bp: 680,
          q: 1.1,
          atk: 0.06,
          maxDur: leakDur,
        });
        playFilteredTone(ctx, {
          type: 'sine',
          f0: 587.3,
          f1: 583.5,
          delayMs: leakDelay + 24,
          dur: leakDur * 1.05,
          vol: 0.036 * gainScale,
          atk: 0.024,
          pan: p,
          lp: 1800,
        });
        playFilteredTone(ctx, {
          type: 'sine',
          f0: 880,
          f1: 876,
          delayMs: leakDelay + 76,
          dur: leakDur * 0.82,
          vol: 0.02 * gainScale,
          atk: 0.02,
          pan: p,
          lp: 2200,
        });
      } else if (world === 'manga') {
        // 漫画次元：凌厉纸页唰裂与画笔破风声
        playGlassClip(ctx, 'page', {
          delayMs: delayMs + 22,
          vol: 0.2 * gainScale,
          rate: 1.48,
          pan: p,
          hp: 580,
          lp: 6800,
          maxDur: 0.22,
        });
        playGlassClip(ctx, 'cloth', {
          delayMs: leakDelay + 55,
          vol: 0.13 * gainScale,
          rate: 1.55,
          pan: p,
          bp: 1850,
          q: 1.2,
          maxDur: 0.24,
        });
      } else if (world === 'void') {
        // 余烬深渊：沉闷焦土热风 + 遥远废墟低鸣
        playGlassClip(ctx, 'wind', {
          delayMs: leakDelay - 10,
          vol: 0.22 * gainScale,
          rate: 0.58,
          pan: p,
          lp: 620,
          atk: 0.055,
          maxDur: leakDur + 0.1,
        });
        playGlassClip(ctx, 'thud', {
          delayMs: leakDelay + 24,
          vol: 0.15 * gainScale,
          rate: 0.62,
          pan: p,
          lp: 340,
          maxDur: 0.36,
        });
      } else {
        // Bit 像素王国：从时空缝隙漏出的柔化 8-bit 晶莹短琶音
        const notes = [523.25, 659.25, 783.99];
        for (let n = 0; n < notes.length; n++) {
          playFilteredTone(ctx, {
            type: 'square',
            f0: notes[n],
            f1: notes[n],
            delayMs: leakDelay + n * 78,
            dur: 0.088,
            vol: 0.02 * gainScale,
            atk: 0.005,
            pan: p,
            lp: 1650,
            hp: 260,
          });
        }
      }

      // 3) 弹合收束瞬间（约 78% 生命周期）：空间吸合气压回弹 + 细微玻璃复归脆响
      const closeDelay = delayMs + max(260, Math.round(durMs * 0.77));
      playFilteredTone(ctx, {
        type: 'sine',
        f0: 52,
        f1: 112,
        delayMs: closeDelay,
        dur: 0.14,
        vol: 0.072 * gainScale,
        atk: 0.015,
        pan: p * 0.55,
        lp: 220,
      });
      playGlassClip(ctx, 'air', {
        delayMs: closeDelay + 6,
        vol: 0.11 * gainScale,
        rate: 1.68,
        pan: p,
        hp: 900,
        lp: 5400,
        maxDur: 0.12,
      });
      playGlassClip(ctx, 'flex', {
        delayMs: closeDelay + 42,
        vol: 0.085 * gainScale,
        rate: 1.24,
        pan: p,
        lp: 6800,
        maxDur: 0.085,
      });
    });
  }

  /** 脉冲故障抽搐：真实玻璃应力回弹咯吱 + 微裂声（替代刺耳电子方波） */
  function playGlitchZap(heavy = false, { subtle = false } = {}) {
    withFoley((ctx) => {
      const pan = (Math.random() - 0.5) * 0.95;
      const scale = subtle ? 0.55 : 1;
      playGlassClip(ctx, 'flex', {
        delayMs: 0,
        vol: (heavy ? 0.18 : 0.11) * scale,
        rate: heavy ? 0.88 : 1.08,
        pan,
        lp: 6200,
        maxDur: heavy ? 0.13 : 0.085,
      });
      playGlassClip(ctx, heavy ? 'split' : 'chip', {
        delayMs: 18,
        vol: (heavy ? 0.19 : 0.11) * scale,
        rate: heavy ? 0.94 + Math.random() * 0.2 : 1.16 + Math.random() * 0.2,
        pan: -pan * 0.7,
        lp: 8800,
      });
      if (heavy && !subtle) {
        playGlassClip(ctx, 'dust', {
          delayMs: 92,
          vol: 0.09,
          rate: 0.92 + Math.random() * 0.16,
          pan: pan * 0.5,
          lp: 8400,
        });
      }
    });
  }

  /* -------------------- 6. 瞬态碎屑、电弧、故障条与异世界裂缝（自动对齐当前滚动视口） -------------------- */
  function spawnShardsAtTips(tips, count = 8) {
    for (let i = 0; i < count; i++) {
      const [sx, sy, norm] = tips[i % tips.length];
      const [nx, ny] = norm || [0, -1];
      const side = Math.random() > 0.5 ? 1 : -1;
      const speed = 55 + Math.random() * 170;
      flyingShards.push({
        x: sx,
        y: sy,
        vx: nx * side * speed + (Math.random() - 0.5) * 70,
        vy: ny * side * speed - 20 - Math.random() * 80,
        rot: Math.random() * TAU,
        vrot: (Math.random() - 0.5) * 14,
        size: 1.8 + Math.random() * 4.2,
        aspect: 0.4 + Math.random() * 0.55,
        life: 0,
        maxLife: 0.32 + Math.random() * 0.3,
        tint: stage >= 4 && i % 5 === 0 ? 'cyan' : 'glass',
      });
    }
  }

  function spawnVisibleViewportShards(count = 20) {
    const sy = scrollY;
    const pts = [];
    for (const f of fractures) {
      const rev = f.svg?.revealedLen ?? 0;
      if (rev < 10) continue;
      for (let p = 1; p < f.pts.length; p += 2) {
        if (f.cum[p] > rev) break;
        const vy = f.pts[p][1] - sy;
        if (vy > 20 && vy < H - 20) pts.push([f.pts[p][0], vy, f.normals[p]]);
      }
    }
    if (pts.length) spawnShardsAtTips(pts, count);
  }

  function spawnCrawlingArc(now) {
    const sy = scrollY;
    const visible = fractures.filter(
      (f) => f.tier === 1 && (f.svg?.revealedLen ?? 0) > 40 && f.maxY >= sy && f.minY <= sy + H,
    );
    if (!visible.length) return;
    crawlingArcs.push({
      fracture: visible[floor(Math.random() * visible.length)],
      start: now,
      dur: 240 + Math.random() * 180,
      color: Math.random() > 0.48 ? 'cyan' : 'pink',
      seed: Math.random() * 9999,
    });
  }

  function nextParallelWorld() {
    if (worldDeck.length === 0) {
      worldDeck = ['neo', 'crt', 'ink', 'void', 'manga', 'bit'];
      for (let i = worldDeck.length - 1; i > 0; i--) {
        const j = floor(Math.random() * (i + 1));
        [worldDeck[i], worldDeck[j]] = [worldDeck[j], worldDeck[i]];
      }
    }
    return worldDeck.pop();
  }

  /**
   * 生成真实物理「沿现有主裂纹曲线撕开的狭长时空裂隙」：
   * - 直接截取当前视口内已展开的一段真实 SVG 主裂纹折线作为脊柱，沿法向做非对称锯齿撑开
   * - 两端宽度精确收束为 0，100% 咬合进原本的玻璃裂纹，彻底消除“浮空多边形框/贴纸”感！
   */
  function spawnRealityTear(now, count = 1, { withAudio = true, heavy = false, audioDelayMs = 0 } = {}) {
    const sy = scrollY;
    // 收集视口内所有可用的真实主裂纹连续段（优先避开正中主标题与 Logo 核心区）
    const candidates = [];
    for (const f of fractures) {
      const rev = f.svg?.revealedLen ?? 0;
      if (f.tier !== 1 || rev < 140) continue;
      for (let p = 2; p < f.pts.length - 6; p += 2) {
        if (f.cum[p + 5] > rev) break;
        const mid = p + 3;
        const mx = f.pts[mid][0];
        const my = f.pts[mid][1] - sy;
        const inSafeX = W < 820 ? mx > 70 && mx < W - 70 : (mx > 95 && mx < W * 0.34) || (mx > W * 0.66 && mx < W - 95);
        const avoidCenter = !(mx > W * 0.28 && mx < W * 0.72 && my > H * 0.16 && my < H * 0.62);
        if (inSafeX && avoidCenter && my > H * 0.14 && my < H * 0.84) {
          candidates.push({ f, startIdx: p, mx, my });
        }
      }
    }

    // 限制同屏最多 2 道裂隙，避免画面杂乱重叠
    while (realityTears.length >= 2) realityTears.shift();

    const usedSides = new Set(realityTears.map((t) => (t.x < W * 0.5 ? 'L' : 'R')));
    const spawned = [];

    for (let k = 0; k < count; k++) {
      const pool = candidates.filter((c) => !usedSides.has(c.mx < W * 0.5 ? 'L' : 'R'));
      const activePool = pool.length ? pool : candidates;
      const worldType = nextParallelWorld();
      const rand = mulberry32(floor(now * 7 + k * 997 + Math.random() * 9999));

      // 构建脊柱点集（文档坐标，渲染时动态减去 scrollY，滚动时也严丝合缝贴在原裂纹上！）
      let spineDocPts = [];
      let spineNorms = [];
      if (activePool.length > 0) {
        const pick = activePool[floor(Math.random() * activePool.length)];
        const f = pick.f;
        const rev = f.svg?.revealedLen ?? f.len;
        const segLenTarget = clamp(W * 0.18, 165, 255) + rand() * 55;
        const d0 = f.cum[pick.startIdx];
        for (let idx = pick.startIdx; idx < f.pts.length; idx++) {
          if (f.cum[idx] > rev) break;
          spineDocPts.push(f.pts[idx]);
          spineNorms.push(f.normals[idx]);
          if (f.cum[idx] - d0 >= segLenTarget && spineDocPts.length >= 6) break;
        }
      }

      // 兜底：若当前视口尚无足够长主裂纹，则构造一条自然弯曲的斜向裂纹脊柱
      if (spineDocPts.length < 5) {
        spineDocPts = [];
        spineNorms = [];
        const side = usedSides.has('L') ? 'R' : 'L';
        const sx0 = side === 'R' ? W * 0.72 : W * 0.12;
        const sy0 = sy + H * (0.28 + rand() * 0.42);
        const ang = side === 'R' ? -0.35 + (rand() - 0.5) * 0.35 : 0.32 + (rand() - 0.5) * 0.35;
        const steps = 8;
        const stepLen = 26;
        for (let s = 0; s <= steps; s++) {
          const px = sx0 + cos(ang) * s * stepLen + sin(s * 0.7) * 4;
          const py = sy0 + sin(ang) * s * stepLen + cos(s * 0.6) * 4;
          spineDocPts.push([px, py]);
          spineNorms.push([-sin(ang), cos(ang)]);
        }
      }

      const nSpine = spineDocPts.length;
      const midPt = spineDocPts[floor(nSpine * 0.5)];
      const tx = midPt[0];
      const ty = midPt[1] - sy;
      usedSides.add(tx < W * 0.5 ? 'L' : 'R');

      // 为脊柱上每个真实裂纹节点生成非对称、狭长锯齿状的玻璃张开半宽（两端精确归零，自然融回裂纹！）
      const maxHalfW = clamp(W * 0.026, 22, 36) + rand() * 11;
      const upperOffsets = [];
      const lowerOffsets = [];
      for (let s = 0; s < nSpine; s++) {
        const t = s / (nSpine - 1);
        if (s === 0 || s === nSpine - 1) {
          upperOffsets.push(0);
          lowerOffsets.push(0);
        } else {
          // 细长纺锤包络 + 玻璃碎裂微锯齿折棱
          const env = sin(t * PI) ** 0.85;
          const jagU = 0.68 + rand() * 0.56;
          const jagL = 0.58 + rand() * 0.58;
          upperOffsets.push(maxHalfW * env * jagU);
          lowerOffsets.push(maxHalfW * env * jagL);
        }
      }

      // 计算包围盒尺寸供异世界背景填充使用
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let s = 0; s < nSpine; s++) {
        const [px, py] = spineDocPts[s];
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }

      const dur = 840 + Math.random() * 260;
      const tearObj = {
        x: tx,
        y: ty,
        w: max(150, maxX - minX + maxHalfW * 2.4),
        h: max(90, maxY - minY + maxHalfW * 2.4),
        spineDocPts,
        spineNorms,
        upperOffsets,
        lowerOffsets,
        world: worldType,
        start: now + k * 95,
        dur,
        seed: floor(rand() * 10000),
      };
      realityTears.push(tearObj);
      spawned.push(tearObj);

      // 沿脊柱中段迸飞细小透明冰青碎玻璃屑
      const tip1 = spineDocPts[floor(nSpine * 0.35)];
      const tip2 = spineDocPts[floor(nSpine * 0.65)];
      spawnShardsAtTips(
        [
          [tip1[0], tip1[1] - sy, spineNorms[floor(nSpine * 0.35)]],
          [tip2[0], tip2[1] - sy, spineNorms[floor(nSpine * 0.65)]],
        ],
        heavy ? 7 : 5,
      );

      if (withAudio) {
        const pan = clamp((tx / max(1, W)) * 2 - 1, -0.78, 0.78);
        playRealityTearSound(worldType, {
          pan,
          durMs: dur,
          heavy: heavy || k === 0,
          delayMs: audioDelayMs + k * 115,
        });
      }
    }
    return spawned;
  }

  function spawnGlitchBars(now, count = 6, heavy = false) {
    const kinds = ['chroma', 'block', 'slice', 'vsync'];
    for (let i = 0; i < count; i++) {
      const kind = kinds[i % kinds.length];
      const h =
        kind === 'vsync'
          ? 1 + Math.random() * 1.8
          : kind === 'block'
            ? (heavy ? 6 : 4) + Math.random() * (heavy ? 24 : 14)
            : (heavy ? 4 : 2) + Math.random() * (heavy ? 32 : 14);
      const y = Math.random() * H;
      const isPartial = kind === 'block' || Math.random() < 0.42;
      glitchBars.push({
        y,
        h,
        x: isPartial ? Math.random() * W * 0.72 : 0,
        w: kind === 'block' ? 56 + Math.random() * (heavy ? 220 : 120) : isPartial ? W * (0.28 + Math.random() * 0.56) : W,
        dx: (Math.random() - 0.5) * (heavy ? 48 : 20),
        kind,
        start: now + (heavy && i > count * 0.55 ? Math.random() * 65 : 0),
        dur: (kind === 'vsync' ? 42 : 65) + Math.random() * (heavy ? 155 : 85),
        seed: Math.random() * 5000,
      });
    }
  }

  function triggerFlash(dur = 220) {
    clearTimeout(flashTimer);
    flashEl.hidden = false;
    flashEl.classList.add('is-flashing');
    flashEl.animate([{ opacity: 0.76 }, { opacity: 0 }], { duration: dur, easing: 'ease-out' });
    flashTimer = setTimeout(() => {
      flashEl.classList.remove('is-flashing');
      flashEl.hidden = true;
    }, dur + 20);
  }

  function clearStageTimers() {
    clearTimeout(pulseTimer);
    clearTimeout(microJitterTimer);
    clearTimeout(aftershockTimer);
  }

  /** 4/4 顶峰态「不定时微抽搐」：在大脉冲间隔里制造极短促（65~105ms）的时空信号不稳感，无多余噪音 */
  function scheduleMicroJitter() {
    clearTimeout(microJitterTimer);
    if (stage !== 4 || reduced.matches || document.hidden || root.hasAttribute('data-jumping')) return;
    const waitMs = 760 + Math.random() * 820;
    microJitterTimer = setTimeout(() => {
      if (stage !== 4 || document.hidden || root.hasAttribute('data-jumping')) return;
      const now = performance.now();
      if (now >= spasmEnd + 120) {
        const dur = 68 + Math.random() * 44;
        spasmSeverity = 1;
        spasmEnd = now + dur;
        impactAmp = max(impactAmp, 2.2 + Math.random() * 1.6);
        impactDur = max(dur, 95);
        impactEnd = max(impactEnd, now + dur);
        impactTwist = max(impactTwist, 0.25);
        root.dataset.riftSpasm = '1';
        spawnGlitchBars(now, 3, false);
        if (Math.random() < 0.36) spawnCrawlingArc(now);
        ensureLoop();
      }
      scheduleMicroJitter();
    }, waitMs);
  }

  function scheduleNextPulse() {
    clearTimeout(pulseTimer);
    if (stage !== 4 || reduced.matches || document.hidden || root.hasAttribute('data-jumping')) return;
    const waitMs = 2300 + Math.random() * 1600;
    pulseTimer = setTimeout(() => {
      if (stage !== 4 || document.hidden || root.hasAttribute('data-jumping')) return;
      triggerSpasm(Math.random() < 0.5);
      scheduleNextPulse();
    }, waitMs);
  }

  function triggerSpasm(heavy = false) {
    if (stage < 4 || reduced.matches) return;
    const now = performance.now();
    spasmSeverity = heavy ? 2 : 1;
    const sDur = heavy ? 290 : 185;
    spasmEnd = max(spasmEnd, now + sDur);
    impactAmp = max(impactAmp, heavy ? 11.5 : 5.8);
    impactDur = heavy ? 290 : 190;
    impactEnd = max(impactEnd, now + impactDur);
    impactTwist = max(impactTwist, heavy ? 1.0 : 0.45);

    root.dataset.riftSpasm = String(spasmSeverity);

    spawnGlitchBars(now, heavy ? 13 : 6, heavy);
    spawnCrawlingArc(now);
    if (heavy) spawnCrawlingArc(now);
    const willTear = heavy || Math.random() < 0.82;
    if (willTear) {
      spawnRealityTear(now, heavy ? 2 : 1, { withAudio: true, heavy });
      playGlitchZap(heavy, { subtle: true });
    } else {
      playGlitchZap(heavy);
    }
    document.dispatchEvent(new CustomEvent('hogrush:rift-spasm', { detail: { heavy } }));
    ensureLoop();
  }

  /* -------------------- 7. 视口级瞬态 Canvas 绘制（播完立刻清空并休眠！） -------------------- */
  function renderTransientCanvas(ctx, now, dt, dark) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const sy = scrollY;

    // 1. 沿当前视口内裂纹蹿行的时空电弧
    for (let i = crawlingArcs.length - 1; i >= 0; i--) {
      const arc = crawlingArcs[i];
      const u = (now - arc.start) / arc.dur;
      if (u >= 1) {
        crawlingArcs.splice(i, 1);
        continue;
      }
      const f = arc.fracture;
      const revLen = f.svg?.revealedLen ?? f.len;
      const head = clamp(u * 1.26) * revLen;
      const tail = clamp(u * 1.26 - 0.3) * revLen;
      const col = arc.color === 'cyan' ? (dark ? '#56f7ff' : '#00b4e6') : (dark ? '#ff4a9e' : '#eb1c74');
      ctx.beginPath();
      let started = false;
      for (let p = 0; p < f.pts.length; p++) {
        const d = f.cum[p];
        if (d < tail || d > head) continue;
        const vy = f.pts[p][1] - sy;
        const jx = sin(p * 17.3 + now * 0.05 + arc.seed) * 2.0;
        const jy = cos(p * 13.7 + now * 0.05 + arc.seed) * 2.0;
        if (!started) {
          ctx.moveTo(f.pts[p][0] + jx, vy + jy);
          started = true;
        } else {
          ctx.lineTo(f.pts[p][0] + jx, vy + jy);
        }
      }
      if (started) {
        const fade = sin(PI * u);
        ctx.save();
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.6;
        ctx.globalAlpha = 0.45 * fade;
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.0;
        ctx.globalAlpha = 0.9 * fade;
        ctx.stroke();
        ctx.restore();
      }
    }

    // 2. 真实物理「沿主裂纹曲线撑开的狭长时空裂隙」渲染（精准锚定原裂纹 + 柔和深渊内影 + 细腻玻璃切面）
    for (let i = realityTears.length - 1; i >= 0; i--) {
      const tear = realityTears[i];
      if (now < tear.start) continue;
      if (now - tear.start >= tear.dur) {
        realityTears.splice(i, 1);
        continue;
      }
      const u = (now - tear.start) / tear.dur;
      const openFactor =
        u < 0.14
          ? 1 - (1 - u / 0.14) ** 3
          : u > 0.78
            ? max(0, 1 - ((u - 0.78) / 0.22) ** 2.1)
            : 1;
      const alpha = clamp(openFactor * 1.25);

      const nS = tear.spineDocPts.length;
      const scaledPoly = [];
      let sumX = 0;
      let sumY = 0;
      // 正向沿脊柱上壁
      for (let s = 0; s < nS; s++) {
        const [px, pyDoc] = tear.spineDocPts[s];
        const [nx, ny] = tear.spineNorms[s];
        const off = tear.upperOffsets[s] * openFactor;
        const vx = px + nx * off;
        const vy = pyDoc - sy + ny * off;
        scaledPoly.push([vx, vy]);
        sumX += vx;
        sumY += vy;
      }
      // 反向沿脊柱下壁回到起点，两端精准闭合在原裂纹端点上！
      for (let s = nS - 2; s >= 1; s--) {
        const [px, pyDoc] = tear.spineDocPts[s];
        const [nx, ny] = tear.spineNorms[s];
        const off = tear.lowerOffsets[s] * openFactor;
        const vx = px - nx * off;
        const vy = pyDoc - sy - ny * off;
        scaledPoly.push([vx, vy]);
        sumX += vx;
        sumY += vy;
      }
      const cxTear = sumX / scaledPoly.length;
      const cyTear = sumY / scaledPoly.length;

      const tracePoly = (pts = scaledPoly) => {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
        ctx.closePath();
      };

      ctx.save();
      ctx.globalAlpha = alpha;

      // A. 裁切进入狭长裂隙深处，绘制 6 大平行宇宙电影级动态深渊实景
      ctx.save();
      tracePoly();
      ctx.clip();

      const rx = cxTear - tear.w * 0.62;
      const ry = cyTear - tear.h * 0.62;
      const rw = tear.w * 1.24;
      const rh = tear.h * 1.24;
      const rand = mulberry32(tear.seed);
      const driftX = (u - 0.5) * 14;
      const driftY = sin(u * PI) * 3.5;

      if (tear.world === 'neo') {
        const sky = ctx.createLinearGradient(rx, ry, rx, ry + rh);
        sky.addColorStop(0, '#040412');
        sky.addColorStop(0.5, '#180936');
        sky.addColorStop(0.76, '#6a1050');
        sky.addColorStop(1, '#070418');
        ctx.fillStyle = sky;
        ctx.fillRect(rx, ry, rw, rh);

        const horizon = cyTear + tear.h * 0.12 + driftY * 0.4;
        const glowA = ctx.createRadialGradient(cxTear + driftX * 0.6, horizon - 4, 2, cxTear + driftX * 0.6, horizon, tear.w * 0.48);
        glowA.addColorStop(0, 'rgba(255,74,168,0.52)');
        glowA.addColorStop(0.45, 'rgba(42,208,255,0.22)');
        glowA.addColorStop(1, 'transparent');
        ctx.fillStyle = glowA;
        ctx.fillRect(rx, ry, rw, rh);

        for (let layerIdx = 0; layerIdx < 2; layerIdx++) {
          const countB = layerIdx === 0 ? 14 : 9;
          const pOff = driftX * (layerIdx === 0 ? 0.35 : 0.85);
          for (let b = 0; b < countB; b++) {
            const bx = rx + b * (rw / countB) + (rand() - 0.5) * 6 + pOff;
            const bw = (layerIdx === 0 ? 10 : 15) + rand() * 14;
            const bh = (layerIdx === 0 ? 14 : 20) + rand() * (tear.h * (layerIdx === 0 ? 0.42 : 0.58));
            ctx.fillStyle = layerIdx === 0 ? '#110c2e' : '#060516';
            ctx.fillRect(bx, horizon - bh, bw, bh);
            ctx.fillStyle = b % 2 ? 'rgba(64,244,255,0.82)' : 'rgba(255,66,162,0.78)';
            ctx.fillRect(bx, horizon - bh, bw, layerIdx === 0 ? 0.8 : 1.15);
            for (let wy = horizon - bh + 5; wy < horizon - 3; wy += 4.5) {
              if (rand() > 0.48) {
                ctx.fillStyle = rand() > 0.45 ? 'rgba(84,244,255,0.58)' : 'rgba(255,96,178,0.54)';
                ctx.fillRect(bx + 2.5, wy, max(2, (bw - 5) * rand()), 1.2);
              }
            }
          }
        }
        ctx.strokeStyle = 'rgba(64,236,255,0.34)';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        for (let gx = rx - 20; gx <= rx + rw + 20; gx += 18) {
          ctx.moveTo(gx + driftX * 0.5, horizon);
          ctx.lineTo(gx + (gx - cxTear) * 0.85 + driftX, ry + rh);
        }
        for (let gy = horizon; gy <= ry + rh; gy += 6.5) {
          ctx.moveTo(rx, gy);
          ctx.lineTo(rx + rw, gy);
        }
        ctx.stroke();
      } else if (tear.world === 'crt') {
        const cBg = ctx.createRadialGradient(cxTear, cyTear, 4, cxTear, cyTear, max(rw, rh) * 0.56);
        cBg.addColorStop(0, '#093822');
        cBg.addColorStop(0.6, '#031b0f');
        cBg.addColorStop(1, '#010a05');
        ctx.fillStyle = cBg;
        ctx.fillRect(rx, ry, rw, rh);

        ctx.font = '700 10px ui-monospace, monospace';
        const glyphs = '01ﾊﾐﾋｰｳｼﾅﾓﾆｻﾜﾂｵﾘｱﾎﾃﾏ';
        const cols = max(6, floor(rw / 9.5));
        const rows = max(8, floor(rh / 10));
        for (let c = 0; c < cols; c++) {
          const cx = rx + c * 9.5 + 2 + driftX * 0.2;
          const speed = 0.011 + (c % 3) * 0.004;
          const headRow = floor((rand() * rows + now * speed) % rows);
          for (let r = 0; r < rows; r++) {
            const dist = (headRow - r + rows) % rows;
            if (dist > 6) continue;
            const ch = glyphs[floor(abs(sin(c * 17 + r * 9 + floor(now * 0.012))) * glyphs.length)];
            ctx.fillStyle = dist === 0 ? '#f0fff8' : `rgba(62,255,156,${(0.9 - dist * 0.12).toFixed(2)})`;
            ctx.fillText(ch, cx, ry + 10 + r * 10);
          }
        }
        const scanY = ry + ((now * 0.065) % rh);
        const scanGrad = ctx.createLinearGradient(0, scanY - 12, 0, scanY + 12);
        scanGrad.addColorStop(0, 'transparent');
        scanGrad.addColorStop(0.5, 'rgba(116,255,184,0.26)');
        scanGrad.addColorStop(1, 'transparent');
        ctx.fillStyle = scanGrad;
        ctx.fillRect(rx, scanY - 12, rw, 24);
        ctx.fillStyle = 'rgba(0,0,0,0.24)';
        for (let sy2 = ry; sy2 < ry + rh; sy2 += 2.5) ctx.fillRect(rx, sy2, rw, 1);
      } else if (tear.world === 'manga') {
        // 深邃日漫黑白分镜空间：压暗基底避免浅色页出现突兀白块，突出黑白高反差漫画网点与爆发速度线
        const mBg = ctx.createLinearGradient(rx, ry, rx + rw, ry + rh);
        mBg.addColorStop(0, '#101116');
        mBg.addColorStop(0.5, '#252730');
        mBg.addColorStop(1, '#3b3d46');
        ctx.fillStyle = mBg;
        ctx.fillRect(rx, ry, rw, rh);

        // 局部斜切亮面漫画分镜格（深墨分镜框包裹）
        ctx.save();
        ctx.translate(cxTear + driftX * 0.4, cyTear);
        ctx.rotate(-0.26);
        ctx.fillStyle = '#ddd6c7';
        ctx.fillRect(-rw * 0.55, -rh * 0.14, rw * 1.1, rh * 0.34);
        ctx.fillStyle = '#0c0d11';
        ctx.fillRect(-rw * 0.55, -rh * 0.14 - 4, rw * 1.1, 4);
        ctx.fillRect(-rw * 0.55, rh * 0.2, rw * 1.1, 4);
        ctx.restore();

        ctx.fillStyle = 'rgba(14,14,20,0.34)';
        for (let dx = rx; dx < rx + rw; dx += 4.5) {
          for (let dy = ry; dy < ry + rh; dy += 4.5) {
            const gradDot = (dx - rx) / rw;
            if (gradDot < 0.65) {
              const rDot = clamp((0.65 - gradDot) * 2.2, 0.5, 1.45);
              ctx.fillRect(dx + (dy % 9 === 0 ? 2 : 0), dy, rDot, rDot);
            }
          }
        }
        const fx = cxTear + tear.w * 0.3 + driftX * 0.5;
        const fy = cyTear + tear.h * 0.08;
        ctx.fillStyle = 'rgba(10,10,14,0.88)';
        for (let s = 0; s < 24; s++) {
          const ang = PI * 0.65 + (s / 24) * PI * 0.9 + (rand() - 0.5) * 0.04;
          const rIn = 14 + rand() * 32;
          const rOut = max(rw, rh) * 1.1;
          const sp = 0.008 + rand() * 0.016;
          ctx.beginPath();
          ctx.moveTo(fx + cos(ang) * rIn, fy + sin(ang) * rIn);
          ctx.lineTo(fx + cos(ang - sp) * rOut, fy + sin(ang - sp) * rOut);
          ctx.lineTo(fx + cos(ang + sp) * rOut, fy + sin(ang + sp) * rOut);
          ctx.closePath();
          ctx.fill();
        }
      } else if (tear.world === 'void') {
        const bg = ctx.createLinearGradient(rx, cyTear - rh * 0.45, rx, cyTear + rh * 0.45);
        bg.addColorStop(0, '#120508');
        bg.addColorStop(0.42, '#4a1114');
        bg.addColorStop(0.74, '#a62a16');
        bg.addColorStop(1, '#e85a1c');
        ctx.fillStyle = bg;
        ctx.fillRect(rx, ry, rw, rh);

        const emberGlow = ctx.createRadialGradient(cxTear, cyTear + rh * 0.12, 4, cxTear, cyTear + rh * 0.12, max(rw, rh) * 0.48);
        emberGlow.addColorStop(0, 'rgba(255,134,48,0.52)');
        emberGlow.addColorStop(0.55, 'rgba(208,42,20,0.22)');
        emberGlow.addColorStop(1, 'transparent');
        ctx.fillStyle = emberGlow;
        ctx.fillRect(rx, ry, rw, rh);

        const ruinBase = cyTear + rh * 0.32;
        ctx.fillStyle = '#0d0407';
        for (let p = 0; p < 8; p++) {
          const px = rx + p * (rw / 8) + driftX * 0.5 + (rand() - 0.5) * 8;
          const pw = 8 + rand() * 14;
          const ph = 18 + rand() * (rh * 0.42);
          ctx.beginPath();
          ctx.moveTo(px, ry + rh);
          ctx.lineTo(px, ruinBase - ph);
          ctx.lineTo(px + pw * 0.65, ruinBase - ph + 5 + rand() * 5);
          ctx.lineTo(px + pw, ruinBase - ph * 0.72);
          ctx.lineTo(px + pw, ry + rh);
          ctx.closePath();
          ctx.fill();
        }
        for (let m = 0; m < 40; m++) {
          const spd = 0.045 + rand() * 0.065;
          const mx = rx + (((rand() * rw + now * 0.028 * (m % 2 ? 1 : -0.7)) % rw) + rw) % rw;
          const my = ry + rh - ((((rand() * rh + now * spd) % rh) + rh) % rh);
          const sz = 1.2 + rand() * 2.2;
          ctx.strokeStyle = m % 3 === 0 ? 'rgba(255,238,162,0.95)' : 'rgba(255,112,38,0.88)';
          ctx.lineWidth = sz * 0.8;
          ctx.beginPath();
          ctx.moveTo(mx, my);
          ctx.lineTo(mx - (m % 2 ? 3 : -2.2), my + 6 + rand() * 5);
          ctx.stroke();
        }
      } else if (tear.world === 'ink') {
        // 幽远水墨烟岚深谷：青灰宣墨暮色 + 朦胧晕染朱砂残阳 + 4 层险峰云雾 + 远空飞鸟
        const inkBg = ctx.createLinearGradient(rx, ry, rx, ry + rh);
        inkBg.addColorStop(0, '#8f9d9c');
        inkBg.addColorStop(0.45, '#bcc4bc');
        inkBg.addColorStop(1, '#5d6b6c');
        ctx.fillStyle = inkBg;
        ctx.fillRect(rx, ry, rw, rh);

        const sunX = cxTear + tear.w * 0.1 + driftX * 0.25;
        const sunY = cyTear - tear.h * 0.08 + driftY * 0.3;
        const sunR = max(18, tear.h * 0.24);
        const sunHalo = ctx.createRadialGradient(sunX, sunY, sunR * 0.15, sunX, sunY, sunR * 1.5);
        sunHalo.addColorStop(0, 'rgba(182,62,46,0.68)');
        sunHalo.addColorStop(0.44, 'rgba(182,68,52,0.34)');
        sunHalo.addColorStop(0.78, 'rgba(196,120,96,0.12)');
        sunHalo.addColorStop(1, 'transparent');
        ctx.fillStyle = sunHalo;
        ctx.fillRect(rx, ry, rw, rh);

        const mLayers = [
          { yBase: cyTear + tear.h * 0.02, amp: 18, freq: 0.032, par: 0.25, top: 'rgba(42,60,64,0.44)', bot: 'rgba(180,192,190,0.08)' },
          { yBase: cyTear + tear.h * 0.12, amp: 22, freq: 0.026, par: 0.45, top: 'rgba(26,42,48,0.64)', bot: 'rgba(154,168,168,0.14)' },
          { yBase: cyTear + tear.h * 0.24, amp: 16, freq: 0.041, par: 0.72, top: 'rgba(16,28,32,0.8)', bot: 'rgba(32,46,50,0.34)' },
          { yBase: cyTear + tear.h * 0.36, amp: 12, freq: 0.052, par: 1.0, top: 'rgba(10,18,22,0.92)', bot: 'rgba(8,14,18,0.95)' },
        ];
        for (let l = 0; l < mLayers.length; l++) {
          const ml = mLayers[l];
          const mg = ctx.createLinearGradient(0, ml.yBase - ml.amp, 0, ry + rh);
          mg.addColorStop(0, ml.top);
          mg.addColorStop(0.58, ml.bot);
          mg.addColorStop(1, ml.top);
          ctx.fillStyle = mg;
          ctx.beginPath();
          ctx.moveTo(rx - 10, ry + rh);
          for (let mx = rx - 10; mx <= rx + rw + 10; mx += 6) {
            const tVal = (mx - driftX * ml.par) * ml.freq + l * 4.3 + tear.seed * 0.17;
            const ridge =
              abs(sin(tVal)) * 0.62 +
              abs(sin(tVal * 2.17 + 1.1)) * 0.28 +
              abs(cos(tVal * 4.3 + 0.4)) * 0.14;
            ctx.lineTo(mx, ml.yBase - ridge * ml.amp);
          }
          ctx.lineTo(rx + rw + 10, ry + rh);
          ctx.closePath();
          ctx.fill();

          if (l < 3) {
            const mist = ctx.createLinearGradient(0, ml.yBase - 6, 0, ml.yBase + 14);
            mist.addColorStop(0, 'transparent');
            mist.addColorStop(0.5, 'rgba(220,228,224,0.32)');
            mist.addColorStop(1, 'transparent');
            ctx.fillStyle = mist;
            ctx.fillRect(rx, ml.yBase - 6, rw, 20);
          }
        }
        ctx.strokeStyle = 'rgba(18,28,32,0.62)';
        ctx.lineWidth = 0.85;
        for (let b = 0; b < 3; b++) {
          const bx = cxTear - tear.w * 0.1 + b * 13 + driftX * 0.6;
          const by = cyTear - tear.h * 0.1 + (b % 2) * 4;
          ctx.beginPath();
          ctx.moveTo(bx - 3.2, by + 1);
          ctx.quadraticCurveTo(bx - 1.4, by - 1.5, bx, by);
          ctx.quadraticCurveTo(bx + 1.4, by - 1.5, bx + 3.2, by + 1);
          ctx.stroke();
        }
      } else {
        const bSky = ctx.createLinearGradient(rx, ry, rx, ry + rh);
        bSky.addColorStop(0, '#140c3a');
        bSky.addColorStop(0.55, '#2f1e78');
        bSky.addColorStop(1, '#1c124c');
        ctx.fillStyle = bSky;
        ctx.fillRect(rx, ry, rw, rh);

        const moonX = floor((cxTear - tear.w * 0.05 + driftX * 0.25) / 4) * 4;
        const moonY = floor((cyTear - rh * 0.1) / 4) * 4;
        ctx.fillStyle = 'rgba(255,232,148,0.22)';
        ctx.fillRect(moonX - 10, moonY - 10, 24, 24);
        ctx.fillStyle = '#fff2ad';
        ctx.fillRect(moonX - 4, moonY - 4, 12, 12);

        for (let s = 0; s < 34; s++) {
          const sx = floor((rx + rand() * rw + driftX * 0.3) / 4) * 4;
          const sy2 = floor((ry + rand() * rh * 0.78) / 4) * 4;
          if (sin(now * 0.008 + s * 2.1) <= -0.35) continue;
          ctx.fillStyle = s % 3 === 0 ? '#ffe875' : '#d2c2ff';
          ctx.fillRect(sx, sy2, 2.5, 2.5);
          if (s % 4 === 0) {
            ctx.fillRect(sx - 2.5, sy2, 7.5, 2.5);
            ctx.fillRect(sx, sy2 - 2.5, 2.5, 7.5);
          }
        }
        const hillBase = cyTear + rh * 0.26;
        for (let px = rx - 12; px < rx + rw + 12; px += 8) {
          const hStep = floor(1.5 + abs(sin((px - driftX * 0.6) * 0.035 + tear.seed)) * 4.2) * 6;
          ctx.fillStyle = '#4e33a6';
          ctx.fillRect(px, hillBase - hStep, 8, ry + rh - (hillBase - hStep));
          ctx.fillStyle = '#180e3d';
          ctx.fillRect(px, hillBase - hStep * 0.45, 8, ry + rh - (hillBase - hStep * 0.45));
        }
      }

      // B. 真实物理柔和深渊内投影（使用高斯羽化阴影替代生硬黑粗框，呈现自然凹陷的空间深度！）
      ctx.save();
      ctx.shadowColor = 'rgba(2, 8, 18, 0.88)';
      ctx.shadowBlur = 15;
      ctx.shadowOffsetX = 2.5;
      ctx.shadowOffsetY = 3.5;
      tracePoly();
      ctx.strokeStyle = 'rgba(4, 12, 22, 0.72)';
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();

      // 极轻的玻璃斜反光
      const sheen = ctx.createLinearGradient(rx, ry, rx + rw * 0.6, ry + rh * 0.5);
      sheen.addColorStop(0, 'rgba(230,250,255,0.14)');
      sheen.addColorStop(0.35, 'rgba(230,250,255,0.02)');
      sheen.addColorStop(1, 'transparent');
      ctx.fillStyle = sheen;
      ctx.fillRect(rx, ry, rw, rh);

      ctx.restore(); // 退出缺口内部裁切

      // C. 精细 3D 倾斜玻璃断面切壁（厚度克制在 1.8~2.2px，精致真实、绝不厚重像相框！）
      const bevelThick = 2.1 * openFactor;
      if (bevelThick > 0.45) {
        const nPts = scaledPoly.length;
        for (let k = 0; k < nPts; k++) {
          const p0 = scaledPoly[k];
          const p1 = scaledPoly[(k + 1) % nPts];
          const edx = p1[0] - p0[0];
          const edy = p1[1] - p0[1];
          const eLen = hypot(edx, edy);
          if (eLen < 0.8) continue;
          const nx = edy / eLen;
          const ny = -edx / eLen;
          const lightDot = nx * -0.65 + ny * -0.76;

          ctx.beginPath();
          ctx.moveTo(p0[0], p0[1]);
          ctx.lineTo(p1[0], p1[1]);
          ctx.lineTo(p1[0] + nx * bevelThick, p1[1] + ny * bevelThick);
          ctx.lineTo(p0[0] + nx * bevelThick, p0[1] + ny * bevelThick);
          ctx.closePath();

          if (lightDot > 0.08) {
            ctx.fillStyle = dark
              ? `rgba(218,248,255,${(0.42 + lightDot * 0.42).toFixed(2)})`
              : `rgba(250,254,255,${(0.72 + lightDot * 0.24).toFixed(2)})`;
          } else {
            ctx.fillStyle = dark
              ? `rgba(62,188,224,${(0.28 + abs(lightDot) * 0.24).toFixed(2)})`
              : `rgba(68,150,178,${(0.28 + abs(lightDot) * 0.24).toFixed(2)})`;
          }
          ctx.fill();
        }
      }

      // D. 裂口极细光学微色散 + 与周围裂纹完全同源的冷冰青/纯白玻璃锐利刀锋
      if (openFactor > 0.25) {
        ctx.save();
        ctx.translate(-1.1, -0.4);
        tracePoly();
        ctx.strokeStyle = dark ? 'rgba(64,244,255,0.38)' : 'rgba(18,186,226,0.32)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.translate(2.2, 0.8);
        tracePoly();
        ctx.strokeStyle = dark ? 'rgba(255,58,142,0.32)' : 'rgba(218,52,136,0.22)';
        ctx.lineWidth = 0.75;
        ctx.stroke();
        ctx.restore();
      }

      tracePoly();
      ctx.strokeStyle = dark ? 'rgba(196,244,255,0.78)' : 'rgba(52,126,154,0.56)';
      ctx.lineWidth = 0.95;
      ctx.lineJoin = 'round';
      ctx.stroke();

      ctx.save();
      ctx.translate(0.65, 0.65);
      tracePoly();
      ctx.strokeStyle = dark ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.92)';
      ctx.lineWidth = 0.7;
      ctx.stroke();
      ctx.restore();

      // E. 撕裂初始 16% 沿真实裂纹脊柱闪过一道冰白时空切缝光丝
      if (u < 0.16) {
        const flashA = (1 - u / 0.16) ** 1.6;
        ctx.save();
        ctx.globalAlpha = flashA * 0.92;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2 * flashA;
        ctx.beginPath();
        for (let s = 0; s < nS; s++) {
          const [px, pyDoc] = tear.spineDocPts[s];
          if (s === 0) ctx.moveTo(px, pyDoc - sy);
          else ctx.lineTo(px, pyDoc - sy);
        }
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }

    // 3. 多层电影级时空信号故障条 + 块状丢包噪点 + 屏幕边缘色散溢出
    for (let i = glitchBars.length - 1; i >= 0; i--) {
      const bar = glitchBars[i];
      if (now < bar.start) continue;
      const u = (now - bar.start) / bar.dur;
      if (u >= 1) {
        glitchBars.splice(i, 1);
        continue;
      }
      const a = (1 - u) ** 0.85;
      const jitterX = sin(now * 0.14 + bar.seed) * 4;
      if (bar.kind === 'chroma') {
        ctx.fillStyle = dark ? `rgba(56, 242, 255, ${0.26 * a})` : `rgba(0, 186, 232, ${0.2 * a})`;
        ctx.fillRect(bar.x + bar.dx + jitterX, bar.y, bar.w, bar.h * 0.56);
        ctx.fillStyle = dark ? `rgba(255, 42, 134, ${0.26 * a})` : `rgba(236, 22, 112, ${0.2 * a})`;
        ctx.fillRect(bar.x - bar.dx * 0.85 - jitterX, bar.y + bar.h * 0.42, bar.w, bar.h * 0.56);
        // 锐利亮白扫切芯线
        ctx.fillStyle = `rgba(255, 255, 255, ${0.55 * a})`;
        ctx.fillRect(bar.x + bar.dx * 0.5, bar.y + bar.h * 0.48, bar.w, 1.1);
      } else if (bar.kind === 'block') {
        const blocks = 7;
        const bw = bar.w / blocks;
        for (let b = 0; b < blocks; b++) {
          const v = sin(bar.seed + b * 27.3 + floor(now * 0.045));
          if (v < -0.05) continue;
          const by = bar.y + sin(bar.seed + b * 9.1) * bar.h * 0.45;
          const bh = max(2, bar.h * (0.28 + abs(cos(bar.seed + b * 5.7)) * 0.52));
          ctx.fillStyle =
            v > 0.62
              ? `rgba(0, 234, 255, ${0.42 * a})`
              : v > 0.32
                ? `rgba(255, 32, 124, ${0.38 * a})`
                : v > 0.1
                  ? `rgba(255, 255, 255, ${0.46 * a})`
                  : dark ? `rgba(8, 12, 26, ${0.45 * a})` : `rgba(18, 22, 36, ${0.26 * a})`;
          ctx.fillRect(bar.x + b * bw + bar.dx * 0.35, by, bw * (0.55 + abs(v) * 0.4), bh);
        }
      } else if (bar.kind === 'vsync') {
        ctx.fillStyle = dark ? `rgba(220, 252, 255, ${0.58 * a})` : `rgba(0, 192, 232, ${0.44 * a})`;
        ctx.fillRect(0, bar.y + jitterX * 0.4, W, max(1, bar.h));
        ctx.fillStyle = `rgba(255, 255, 255, ${0.72 * a})`;
        ctx.fillRect(bar.x, bar.y + jitterX * 0.4, bar.w * 0.65, 0.9);
      } else {
        ctx.fillStyle = dark ? `rgba(240, 255, 255, ${0.42 * a})` : `rgba(20, 28, 44, ${0.24 * a})`;
        ctx.fillRect(bar.x + bar.dx, bar.y, bar.w, max(1.2, bar.h * 0.22));
      }
    }

    // 3b. 重度故障脉冲期视口左右极边缘青/洋红信号溢出边条
    if (spasmSeverity >= 2 && spasmEnd > now) {
      const edgeA = clamp((spasmEnd - now) / 260) * (spasmSeverity === 3 ? 0.52 : 0.34);
      const ew = spasmSeverity === 3 ? 5 : 3;
      ctx.fillStyle = `rgba(0, 228, 255, ${edgeA.toFixed(3)})`;
      ctx.fillRect(0, 0, ew, H);
      ctx.fillStyle = `rgba(255, 28, 124, ${edgeA.toFixed(3)})`;
      ctx.fillRect(W - ew, 0, ew, H);
    }

    // 4. 崩落微晶玻璃碎屑
    for (let i = flyingShards.length - 1; i >= 0; i--) {
      const s = flyingShards[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        flyingShards.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 640 * dt;
      s.vx *= 0.985;
      s.rot += s.vrot * dt;

      const u = s.life / s.maxLife;
      const flip = abs(cos(s.rot * 1.4));
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.scale(1, max(0.24, flip));
      ctx.globalAlpha = (1 - u) ** 1.3;
      ctx.beginPath();
      ctx.moveTo(-s.size * 0.5, -s.size * s.aspect * 0.4);
      ctx.lineTo(s.size * 0.55, -s.size * s.aspect * 0.15);
      ctx.lineTo(s.size * 0.2, s.size * s.aspect * 0.55);
      ctx.lineTo(-s.size * 0.45, s.size * s.aspect * 0.35);
      ctx.closePath();
      ctx.fillStyle =
        s.tint === 'cyan'
          ? dark ? '#7af8ff' : '#00b6e4'
          : s.tint === 'pink'
            ? dark ? '#ff64ae' : '#e61e74'
            : flip > 0.62
              ? '#ffffff'
              : dark ? 'rgba(196, 236, 255, 0.76)' : 'rgba(98, 174, 200, 0.66)';
      ctx.fill();
      ctx.restore();
    }
  }

  /* -------------------- 8. 全页多轴物理震动 + 表层玻璃反向错层 & 按需休眠主循环 -------------------- */
  function applyShake(sx, sy, rotDeg = 0, skewDeg = 0) {
    const mainTf =
      abs(rotDeg) > 0.02 || abs(skewDeg) > 0.05
        ? `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) rotate(${rotDeg.toFixed(2)}deg) skewX(${skewDeg.toFixed(2)}deg)`
        : `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
    const hdrTf = `translate3d(${(sx * 0.85).toFixed(1)}px, ${(sy * 0.75).toFixed(1)}px, 0)`;
    // 表层碎裂玻璃与页面正文做反向微错动，凸显“页面与表层玻璃脱离震颤”的真实 3D 崩塌感
    const glassTf = `translate3d(${(-sx * 0.42).toFixed(1)}px, ${(-sy * 0.35).toFixed(1)}px, 0)`;

    if (mainEl) mainEl.style.transform = mainTf;
    else if (heroInner) heroInner.style.transform = mainTf;
    if (headerEl) headerEl.style.transform = hdrTf;
    if (footerEl) footerEl.style.transform = hdrTf;
    worldLayer.style.transform = glassTf;
    shakeApplied = true;
  }

  function clearShake() {
    delete root.dataset.riftSpasm;
    if (!shakeApplied) return;
    shakeApplied = false;
    if (mainEl) mainEl.style.transform = '';
    if (heroInner) heroInner.style.transform = '';
    if (headerEl) headerEl.style.transform = '';
    if (footerEl) footerEl.style.transform = '';
    worldLayer.style.transform = '';
  }

  function frame(now) {
    if (!active) {
      rafId = 0;
      return;
    }

    const dt = clamp((now - (lastFrameTime || now)) / 1000, 0.001, 0.05);
    lastFrameTime = now;

    const jumping = root.hasAttribute('data-jumping');
    const dark = isDarkMode();

    if (spasmEnd && now >= spasmEnd) {
      spasmEnd = 0;
      spasmSeverity = 0;
      delete root.dataset.riftSpasm;
    }

    if (!jumping && now < impactEnd && impactAmp > 0.1) {
      const remain = clamp((impactEnd - now) / max(80, impactDur));
      const amp = impactAmp * (remain ** 1.55);
      const sx = (Math.random() * 2 - 1) * amp;
      const sy = (Math.random() * 2 - 1) * amp * 0.82;
      const rot = impactTwist > 0.1 ? (Math.random() * 2 - 1) * 0.42 * impactTwist * remain : 0;
      const sk = impactTwist > 0.3 && Math.random() < 0.45 ? (Math.random() * 2 - 1) * 1.6 * impactTwist * remain : 0;
      applyShake(sx, sy, rot, sk);
    } else {
      impactAmp = 0;
      impactTwist = 0;
      clearShake();
    }

    if (tCtx) renderTransientCanvas(tCtx, now, dt, dark);

    const hasWork =
      now < impactEnd ||
      spasmEnd > 0 ||
      crawlingArcs.length > 0 ||
      realityTears.length > 0 ||
      glitchBars.length > 0 ||
      flyingShards.length > 0;

    if (hasWork) {
      rafId = requestAnimationFrame(frame);
    } else {
      if (tCtx) {
        tCtx.setTransform(1, 0, 0, 1, 0, 0);
        tCtx.clearRect(0, 0, transientCanvas.width, transientCanvas.height);
      }
      clearShake();
      rafId = 0;
      active = false;
    }
  }

  function ensureLoop() {
    if (active) return;
    active = true;
    lastFrameTime = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function rebuildAll() {
    measureDocMetrics();
    buildFullDocumentFractures(202612259);
    buildSvgLayers(isDarkMode());
    built = true;
    if (stage > 0) {
      syncSvgFractures(stage, crackedDepthY);
    }
  }

  /* -------------------- 9. 外部状态 API -------------------- */
  function setStage(nextStage, { forceReplay = false, silent = false, resume = false } = {}) {
    const requested = clamp(floor(nextStage), 0, 4);
    const clamped = reduced.matches ? 0 : requested;
    if (clamped === 0 && shatteringOut) return;
    if (clamped === stage && !forceReplay) return;

    clearTimeout(shardCleanupTimer);
    clearStageTimers();
    shatteringOut = false;
    worldLayer.classList.remove('is-shattering-out');
    layer.classList.remove('is-shattering-out');

    const now = performance.now();
    stage = clamped;

    if (stage === 0) {
      root.removeAttribute('data-rift-stage');
      worldLayer.classList.remove('is-active');
      layer.classList.remove('is-active');
      worldLayer.hidden = true;
      layer.hidden = true;
      layer.dataset.stage = '0';
      crackedDepthY = H * 1.06;
      if (built) syncSvgFractures(0, crackedDepthY);
      stopGlassAudio(0.1);
      clearShake();
      flyingShards = [];
      crawlingArcs = [];
      realityTears = [];
      glitchBars = [];
      spasmEnd = 0;
      spasmSeverity = 0;
      impactEnd = 0;
      impactAmp = 0;
      if (tCtx) {
        tCtx.setTransform(1, 0, 0, 1, 0, 0);
        tCtx.clearRect(0, 0, transientCanvas.width, transientCanvas.height);
      }
      clearTimeout(flashTimer);
      flashEl.classList.remove('is-flashing');
      flashEl.hidden = true;
      active = false;
      cancelAnimationFrame(rafId);
      rafId = 0;
      return;
    }

    if (!built) rebuildAll();

    // 同步当前文档高度（防止懒加载/字体导致高度变化）
    const curDocH = max(H, document.documentElement.scrollHeight);
    if (abs(curDocH - docH) > 40) {
      rebuildAll();
    }

    // 确保当前所在视口范围至少处于已撕裂前沿内；同时保留之前往下滚已经撕开的区域
    crackedDepthY = max(crackedDepthY, scrollY + H * 1.06);

    const wasHidden = worldLayer.hidden;
    worldLayer.hidden = false;
    layer.hidden = false;
    worldLayer.classList.add('is-active');
    layer.classList.add('is-active');
    layer.dataset.stage = String(stage);
    root.dataset.riftStage = String(stage);

    if (forceReplay) {
      // 重播时先收回到上一档再平滑撕开，动画反馈极爽
      syncSvgFractures(max(0, stage - 1), crackedDepthY);
      void worldLayer.offsetWidth;
    } else if (wasHidden) {
      void worldLayer.offsetWidth;
    }

    syncSvgFractures(stage, crackedDepthY);

    // Rewind restores the resting composition without replaying the impact.
    if (resume) {
      if (stage === 4) {
        scheduleMicroJitter();
        scheduleNextPulse();
      }
      return;
    }

    if (stage === 1) {
      impactAmp = 1.6;
      impactEnd = now + 120;
      spawnVisibleViewportShards(5);
      if (!silent) playFractureAudio(1);
      ensureLoop();
    } else if (stage === 2) {
      impactAmp = 3.0;
      impactEnd = now + 160;
      spawnVisibleViewportShards(10);
      if (!silent) playFractureAudio(2);
      ensureLoop();
    } else if (stage === 3) {
      impactAmp = 5.0;
      impactEnd = now + 200;
      spawnVisibleViewportShards(14);
      spawnGlitchBars(now, 4, false);
      if (!silent) playFractureAudio(3);
      ensureLoop();
    } else if (stage === 4) {
      // 4/4 碎裂顶峰：双波段崩塌主震 + 极危 3 级全页过载故障 + 260ms 余震反冲
      impactAmp = 16.5;
      impactDur = 460;
      impactEnd = now + 460;
      impactTwist = 1.25;
      spasmSeverity = 3;
      spasmEnd = now + 320;
      root.dataset.riftSpasm = '3';
      crawlingArcs = [];
      realityTears = [];

      triggerFlash(260);
      spawnVisibleViewportShards(28);
      spawnGlitchBars(now, 15, true);
      spawnCrawlingArc(now);
      spawnCrawlingArc(now);
      spawnRealityTear(now, 1, { withAudio: !silent, heavy: true, audioDelayMs: 135 });

      // 260ms 次级余震反冲：强化时空崩塌的连环冲击节奏
      aftershockTimer = setTimeout(() => {
        if (stage !== 4 || document.hidden || root.hasAttribute('data-jumping')) return;
        const t2 = performance.now();
        impactAmp = max(impactAmp, 9.8);
        impactDur = 260;
        impactEnd = max(impactEnd, t2 + 260);
        impactTwist = max(impactTwist, 0.9);
        spasmSeverity = 2;
        spasmEnd = max(spasmEnd, t2 + 230);
        root.dataset.riftSpasm = '2';
        spawnGlitchBars(t2, 9, true);
        spawnCrawlingArc(t2);
        spawnRealityTear(t2, 1, { withAudio: !silent, heavy: false, audioDelayMs: 0 });
        ensureLoop();
      }, 260);

      if (!silent) playFractureAudio(4);
      ensureLoop();
      scheduleMicroJitter();
      scheduleNextPulse();
    }
  }

  function setLevel(lv, opts) {
    setStage(lv, opts);
  }

  function shatterIntoJump() {
    if (reduced.matches) {
      setStage(0);
      return;
    }
    clearStageTimers();
    stopGlassAudio(0.06);
    clearShake();
    if (stage > 0) {
      shatteringOut = true;
      triggerFlash(200);
      worldLayer.classList.add('is-shattering-out');
      layer.classList.add('is-shattering-out');
      shardCleanupTimer = setTimeout(() => {
        shatteringOut = false;
        setStage(0);
      }, 240);
    }
  }

  function setAudioEnabled(val) {
    audioEnabled = !!val;
    if (!audioAllowed()) stopGlassAudio(0.08);
    else warmFoleyBank();
  }

  // 滚动应力蔓延监听（极轻量 passive，仅在跨越 145px 步长时干活）
  window.addEventListener('scroll', handleScrollStress, { passive: true });

  // 首页互动音效开关（含关闭现有声音开关后立刻停掉未播完的样本）
  document.addEventListener('click', (event) => {
    if (event.target.closest?.('#home-sound')) setAudioEnabled(foleyEnabled());
  });

  // 深浅模式切换自动同步双层 SVG 配色
  new MutationObserver(() => {
    if (stage > 0 && builtDark !== isDarkMode()) {
      buildSvgLayers(isDarkMode());
      syncSvgFractures(stage, crackedDepthY);
    }
  }).observe(root, { attributes: true, attributeFilter: ['class', 'data-world'] });

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (built && (innerWidth !== W || abs(innerHeight - H) > 20)) {
        rebuildAll();
      }
    }, 120);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearStageTimers();
      stopGlassAudio(0.05);
    } else if (stage === 4 && !root.hasAttribute('data-jumping')) {
      scheduleMicroJitter();
      scheduleNextPulse();
    }
  });

  const onReducedChange = () => {
    if (reduced.matches) setStage(0);
  };
  if (typeof reduced.addEventListener === 'function') reduced.addEventListener('change', onReducedChange);
  else if (typeof reduced.addListener === 'function') reduced.addListener(onReducedChange);

  // 整页双层 3D SVG 在首次进入碎裂态时再构建，避免拖慢首屏。

  return {
    setStage,
    setLevel,
    triggerSpasm,
    shatterIntoJump,
    setAudioEnabled,
    get stage() {
      return stage;
    },
    get level() {
      return stage;
    },
    get crackedDepthY() {
      return crackedDepthY;
    },
    get audioEnabled() {
      return audioEnabled;
    },
  };
}
