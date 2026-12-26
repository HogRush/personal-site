// Only loaded after landing in a parallel world. The original pen paths stay in the home SVG.
const ns = 'http://www.w3.org/2000/svg';
function el(tag, attrs, parent) {
  const node = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  parent.append(node);
  return node;
}
function path(parent, d, fill, attrs = {}) {
  return el('path', { d, fill, ...attrs }, parent);
}
function hand(parent, source, transform, color, weight = 1, attr = {}) {
  const group = el('g', { transform, stroke: color, fill: 'none', ...attr }, parent);
  const strokes = source.lastElementChild.cloneNode(true);
  for (const p of strokes.children) {
    const width = p.getAttribute('stroke-width') || strokes.getAttribute('stroke-width');
    p.setAttribute('stroke-width', Number(width) * weight);
  }
  group.append(strokes);
  return group;
}

// Taper each pen stroke along its own arc, retaining the distinctive loops of the original g and R.
function brush(parent, source, transform, ink, bold) {
  const g = el('g', { transform }, parent);
  const strokes = source.lastElementChild;
  const layer = el('g', { transform: strokes.getAttribute('transform') }, g);
  for (const [i, p] of [...strokes.children].entries()) {
    const length = p.getTotalLength();
    if (!(length > 0)) {
      // Detached or unlaid-out SVG can report zero length; keep the raw stroke.
      path(layer, p.getAttribute('d') || '', 'none', {
        stroke: ink,
        'stroke-width': Math.max(1, Number(p.getAttribute('stroke-width') || strokes.getAttribute('stroke-width') || 1) * 0.9),
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      });
      continue;
    }
    const count = Math.ceil(length / 1.6);
    const left = [], right = [];
    const width = Number(p.getAttribute('stroke-width') || strokes.getAttribute('stroke-width'));
    const point = (x,y) => x.toFixed(1) + ',' + y.toFixed(1);
    for (let j = 0; j <= count; j++) {
      const t = j / count, d = t * length, at = p.getPointAtLength(d);
      const a = p.getPointAtLength(Math.max(0,d - 1.6));
      const b = p.getPointAtLength(Math.min(length,d + 1.6));
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      const pressure = .22 + .78 * Math.pow(Math.sin(Math.PI * t), .55);
      const r = width * pressure * (bold ? 1.42 : .96) * (.79 + .32 * Math.sin(angle + .4));
      const dx = Math.sin(angle) * r, dy = Math.cos(angle) * r;
      left.push(point(at.x - dx,at.y + dy));
      right.push(point(at.x + dx,at.y - dy));
    }
    path(layer, 'M' + left.concat(right.reverse()).join('L') + 'Z', ink);
    if (!bold && i % 3 === 0) path(layer,p.getAttribute('d'),'none',{stroke:ink,'stroke-width':.7,transform:'translate(2.5 1)',opacity:.55});
  }
  return g;
}

// A small hand-built bitmap alphabet. The lowercase g descends two rows.
const letters = [
  [99,99,99,127,99,99,99,99,99],
  [0,0,30,51,51,51,51,51,30],
  [0,0,31,51,51,51,51,31,3,51,30],
  [126,99,99,99,126,108,102,99,99],
  [0,0,51,51,51,51,51,51,31],
  [0,0,31,48,48,30,3,3,62],
  [48,48,62,51,51,51,51,51,51],
];
function pixelWord(svg, arcade) {
  let x = arcade ? 6 : 39;
  const scale = arcade ? 3.65 : 2.95;
  for (const [i,rows] of letters.entries()) {
    const w = i === 0 || i === 3 ? 7 : 6;
    const group = el('g', { transform:'translate(' + x + ' 16) scale(' + scale + ')', 'data-letter':'', 'shape-rendering':'crispEdges' },svg);
    let d = '';
    rows.forEach((row,y) => {
      for (let col=0;col<w;col++)
        if (row & (1 << (w-col-1))) d += 'M' + col + ' ' + y + 'h1v1h-1Z';
    });
    if (arcade) {
      path(group, d, '#1d1142',{ transform:'translate(0 1.5)',stroke:'#1d1142','stroke-width':1.4,'stroke-linejoin':'miter' });
      path(group, d, '#d37725',{ transform:'translate(0 .85)' });
    }
    path(group,d,arcade ? 'url(#sig-coin)' : '#8affb8');
    x += (w + (arcade ? 1.6 : 1.25)) * scale;
  }
}
function gradient(svg,id,colors) {
  const grad = el('linearGradient',{id,x1:'0%',x2:'0%',y1:'0%',y2:'100%'},svg);
  if (id === 'sig-fire') {
    grad.setAttribute('gradientUnits','userSpaceOnUse');
    grad.setAttribute('y1','424');
    grad.setAttribute('y2','535');
  }
  for (const [offset,color] of colors) el('stop',{offset,'stop-color':color},grad);
}
function spark(svg,x,y,size,color) {
  path(svg,'M0 -10L2 -2L9 0L2 2L0 10L-2 2L-9 0L-2 -2Z',color,
    { transform:'translate('+x+' '+y+') scale('+size+')', 'data-spark':'' });
}

export function makeWorldSignature(id, source) {
  const svg = document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 248 76');
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('stroke-linecap','round');
  svg.setAttribute('stroke-linejoin','round');
  switch (id) {
    case 'bit':
      gradient(svg,'sig-coin',[[0,'#fffbd0'],[.24,'#fff48e'],[.25,'#ffe159'],[.66,'#ffda43'],[.67,'#ffb02b'],[1,'#ffb02b']]);
      pixelWord(svg,true);
      path(svg,'M222 4h5v8h7v5h-7v8h-5v-8h-7v-5h7ZM236 29h4v4h4v4h-4v4h-4v-4h-4v-4h4Z','#96ffec',{'data-spark':''});
      break;
    case 'crt':
      path(svg,'M4 19L16 29L4 40','none',{stroke:'#36e982','stroke-width':4,'stroke-linecap':'square'});
      pixelWord(svg,false);
      path(svg,'M203 18h14v26h-14Z','#68ff9f',{'data-cursor':''});
      break;
    case 'win': {
      // Pixel pencil from the Windows-era Paint palette, next to a blue ballpoint signature.
      const pencil = el('g',{ transform:'translate(1 24) scale(2)', 'shape-rendering':'crispEdges','data-pen':'' },svg);
      path(pencil,'M0 16v-5L11 0h2l3 3v2L5 16Z','#111');
      path(pencil,'M1 14v-3l2 2 1 2H2v-1Z','#ffe8b6');
      path(pencil,'M2 11l7-7 3 3-7 7Z','#ffb900');
      path(pencil,'M2 11l7-7 1 1-7 7Z','#fff77d');
      path(pencil,'M9 3l1-1 4 4-1 1Z','#fff');
      path(pencil,'M11 2l1-1 3 3-1 1Z','#f77b84');
      hand(svg,source,'translate(7 1) skewX(-6)','#000080',1.26,{'data-script':''});
      break;
    }
    case 'neo': {
      const slant='translate(-18 5) skewX(-12) rotate(-3 110 36)';
      hand(svg,source,slant,'#00faff',2.4,{class:'neon-halo'});
      hand(svg,source,slant,'#c4ffff',1.12,{'data-script':''});
      path(svg,'M15 66L166 57L198 56M201 52l14-22M212 52l14-22','none',
        {stroke:'#ff59c6','stroke-width':2.8,class:'neon-tail','data-spark':''});
      break;
    }
    case 'ink': {
      brush(svg,source,'translate(-29 2) skewX(-4)','#262721',false);
      path(svg,'M5 61Q84 59 136 65Q70 62 25 64Z','#626050',{opacity:.52});
      const seal=el('g',{transform:'translate(184 24) rotate(-5 18 18)','data-seal':''},svg);
      path(seal,'M1 2L34 0L36 34L3 36Z','#a63121');
      path(seal,'M4 5L31 3L33 31L6 33Z','none',{stroke:'#f8e7c6','stroke-width':1.35});
      // A miniature boar cut into the seal.
      path(seal,'M10 17l1-5 5 3Q27 12 28 20l-1 5h-3v-3h-9v4h-3l-1-5H8v-4Z','none',{stroke:'#fff1da','stroke-width':1.8});
      el('circle',{cx:14,cy:18,r:1.15,fill:'#fff1da'},seal);
      break;
    }
    case 'void': {
      gradient(svg,'sig-fire',[[0,'#fff3ca'],[.54,'#ffb554'],[1,'#ff5328']]);
      const tilt='translate(-28 0) skewX(-5)';
      hand(svg,source,tilt,'#ff5512',2.7,{class:'ember-halo'});
      hand(svg,source,tilt,'url(#sig-fire)',1.47,{'data-script':''});
      path(svg,'M0 63L62 60L44 63ZM102 62L168 58L155 61L183 60L108 65Z','#ff732c');
      for (const [x,y,s] of [[187,50,1],[200,35,.74],[191,20,.5],[219,24,.55],[210,49,.42],[203,9,.36],[233,7,.28]]) {
        path(svg,'M0 0L2 -7L7 -13L5 -4Z',s>.7?'#ff7c2d':'#ffcf7d',
          {transform:'translate('+x+' '+y+') scale('+s+')','data-ember':''});
      }
      break;
    }
    case 'manga': {
      const tilt='translate(-14 3) skewX(-15) rotate(-5 100 40)';
      path(svg,'M0 28L53 22L47 26ZM1 44L35 36L30 41ZM6 65L206 53L121 63L138 59Z','#111');
      brush(svg,source,tilt,'#0c0c0c',true);
      path(svg,'M188 19L217 3L204 25L235 16L207 36L214 25L193 32L202 16Z','#111',{'data-spark':''});
      spark(svg,187,6,.65,'#111');
      break;
    }
    default: return null;
  }
  return svg;
}
