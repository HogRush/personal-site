// World-space orbit, painted in two passes around the opaque character.
export function orbitPainter(g) {
  const tau = Math.PI * 2;
  const star = new Path2D();
  for (let i = 0; i < 10; i++) {
    const a = (tau * i) / 10 - Math.PI / 2,
      r = i % 2 ? 0.52 : 1;
    star.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  star.closePath();
  const inks = [
    ['#fff98a', '#ffb119', '#bc5113'],
    ['#ffb1cc', '#ff467c', '#ac285c'],
    ['#a1fffa', '#18d4e9', '#13759c'],
    ['#fff987', '#ffad0d', '#c76314'],
  ];
  function jewel(x, y, r, spin, palette) {
    g.save();
    g.translate(x, y);
    g.rotate(spin);
    g.scale(r, r);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    const grad = g.createLinearGradient(0, -0.86, 0.22, 0.8);
    grad.addColorStop(0, palette[0]);
    grad.addColorStop(0.65, palette[1]);
    grad.addColorStop(1, palette[2]);
    g.lineWidth = 0.33;
    g.strokeStyle = '#fffcdf';
    g.stroke(star);
    g.strokeStyle = palette[2];
    g.lineWidth = 0.14;
    g.stroke(star);
    g.fillStyle = grad;
    g.fill(star);
    g.beginPath();
    g.moveTo(-0.53, -0.2);
    g.lineTo(-0.2, -0.27);
    g.lineTo(-0.06, -0.63);
    g.lineWidth = 0.13;
    g.strokeStyle = '#fffcea';
    g.stroke();
    g.restore();
  }
  return (front, age, x, y, amount, sway) => {
    if (amount <= 0) return;
    const spin = age * 0.0081 + 0.34 * Math.sin(age * 0.0032);
    g.save();
    g.globalAlpha = amount;
    g.translate(x, y);
    g.rotate(-0.11 + 0.105 * Math.sin(age * 0.006) + sway * 0.085);
    const size = 0.44 + 0.56 * amount + 0.1 * Math.sin(age * 0.015) * Math.exp(-age / 470);
    g.scale(size, size);
    const a = front ? 0 : Math.PI;
    function arc(rx, ry, from, to, ink, line) {
      g.strokeStyle = ink;
      g.lineWidth = line;
      g.beginPath();
      g.ellipse(0, 0, rx, ry, 0, from, to);
      g.stroke();
    }
    g.lineCap = 'round';
    arc(252, 70, a, a + Math.PI, '#fff6d5', 21);
    arc(252, 70, a, a + Math.PI, front ? '#ed8a18' : '#edaa31', 14);
    arc(252, 70, a, a + Math.PI, '#fff06a', 7);
    arc(282, 88, a + 0.33, a + 1.22, '#ffad25', 7);
    arc(278, 86, a + 2.15, a + 2.69, '#ff8750', 5);
    for (let i = 0; i < 4; i++) {
      const t = spin + (i * tau) / 4,
        d = Math.sin(t);
      if (d >= 0 !== front) continue;
      const px = Math.cos(t) * 252,
        py = d * 70;
      for (let j = 1; j <= 3; j++) {
        const f = t - j * 0.102;
        g.fillStyle = inks[i][1];
        g.beginPath();
        g.arc(252 * Math.cos(f), 70 * Math.sin(f), 10 - j * 2, 0, tau);
        g.fill();
      }
      jewel(px, py, (48 + d * 11) * (1 + 0.08 * Math.cos(t * 3)), spin * 1.12 + i * 0.88, inks[i]);
    }
    if (front)
      for (let i = 0; i < 5; i++) {
        const f = (tau * i) / 5 + 0.35,
          r = Math.max(0, Math.sin(age * 0.011 + i * 2.2)) * 22;
        g.save();
        g.translate(311 * Math.cos(f), 107 * Math.sin(f));
        g.rotate(f * 0.4);
        g.fillStyle = i % 2 ? '#ffb322' : '#ffd433';
        g.beginPath();
        g.moveTo(0, -r * 1.35);
        g.lineTo(r * 0.27, -r * 0.23);
        g.lineTo(r, 0);
        g.lineTo(r * 0.27, r * 0.24);
        g.lineTo(0, r * 1.35);
        g.lineTo(-r * 0.27, r * 0.24);
        g.lineTo(-r, 0);
        g.lineTo(-r * 0.27, -r * 0.23);
        g.fill();
        g.restore();
      }
    g.restore();
  };
}
