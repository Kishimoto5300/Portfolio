(function () {
  'use strict';
  const W = 960, H = 600;
  const DEG = Math.PI / 180;
  // カメラ: 1Pの後ろ・斜め上から見下ろす透視投影
  const CAM = { H: 560, Z: -520, th: 36 * DEG, F: 900, cx: 480, cy: 312 };
  const sT = Math.sin(CAM.th), cT = Math.cos(CAM.th);
  function proj(x, y, z) {
    const dy = y - CAM.H, dz = z - CAM.Z;
    const depth = -dy * sT + dz * cT;
    const up = dy * cT + dz * sT;
    const k = CAM.F / depth;
    return { x: CAM.cx + x * k, y: CAM.cy - up * k, k };
  }
  const PCOL = ['#ff5a6e', '#3aa4ef'];
  const PCOL_D = ['#c8324a', '#1f6fb0'];
  const FONT_POP = '"Mochiy Pop One", "M PLUS Rounded 1c", "Hiragino Maru Gothic ProN", "Yu Gothic UI", sans-serif';
  const FONT_BODY = '"M PLUS Rounded 1c", "Hiragino Maru Gothic ProN", "Yu Gothic UI", sans-serif';
  const FRUIT_COL = ['#e83a3a', '#ff9a1f', '#8e4bc4', '#ffab9a', '#d81b4a', '#ef3b4f'];
  const KIND_COL = { seed: '#2b2a2a', melon: '#ff4a5c', banana: '#ffd23f', peel: '#ffd23f', avocado: '#7cbf3c' };

  const $ = id => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const stageWrap = $('stageWrap');
  const bg = document.createElement('canvas'), bgx = bg.getContext('2d');
  let pxScale = 1, bgKey = '';

  /* ---------------- settings ---------------- */
  const DEFAULTS = { mode: 'cpu', c0: 'panda', c1: 'sloth', level: 'normal', stage: 'random', guide: 'on', sound: 'all' };
  let settings = Object.assign({}, DEFAULTS);
  try { const raw = localStorage.getItem('nagekko-settings'); if (raw) Object.assign(settings, JSON.parse(raw)); } catch (e) { /* storage unavailable */ }
  function saveSettings() { try { localStorage.setItem('nagekko-settings', JSON.stringify(settings)); } catch (e) { /* ignore */ } }

  /* ---------------- app state ---------------- */
  const app = { mode: 'menu', s: null, ais: [null, null], humans: [false, false], attract: true, acc: 0, last: 0, time: 0, firstRound: true };
  const fx = { parts: [], decals: [], pops: [], shake: 0, banners: [], hpShow: [100, 100], flash: 0 };
  const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ================= drawing helpers ================= */
  function ell(c, x, y, rx, ry, rot, fill, stroke) {
    c.beginPath(); c.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot || 0, 0, Math.PI * 2);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.stroke(); }
  }
  function rrect(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function text(c, str, x, y, size, fill, stroke, align, font, lw) {
    c.font = `${size}px ${font || FONT_POP}`;
    c.textAlign = align || 'center'; c.textBaseline = 'middle';
    c.lineJoin = 'round';
    if (stroke) { c.lineWidth = lw || Math.max(3, size * 0.16); c.strokeStyle = stroke; c.strokeText(str, x, y); }
    c.fillStyle = fill; c.fillText(str, x, y);
  }
  function groundEllipse(x, z, r) {
    const P = proj(x, 0, z), a = proj(x, 0, z - r), b = proj(x, 0, z + r);
    return { x: P.x, y: P.y, rx: r * P.k, ry: Math.abs(a.y - b.y) / 2, k: P.k };
  }

  /* ================= characters ================= */
  const OLP = '#262536';
  function armShape(c, side, ang, len, w, col, ol, sx, sy) {
    c.save(); c.translate(side * sx, sy); c.rotate(-side * ang);
    ell(c, 0, len * 0.48, w, len * 0.56, 0, col, ol);
    c.restore();
  }
  function handPos(side, ang, len, sx, sy) {
    return { x: side * sx + side * Math.sin(ang) * len, y: sy + Math.cos(ang) * len };
  }
  function eyes(c, front, A, xs, y, isPanda) {
    const col = '#fff';
    if (A.face === 'x') {
      c.strokeStyle = col; c.lineWidth = 2.2;
      for (const sx of [-xs, xs]) { c.beginPath(); c.moveTo(sx - 3, y - 3); c.lineTo(sx + 3, y + 3); c.moveTo(sx + 3, y - 3); c.lineTo(sx - 3, y + 3); c.stroke(); }
    } else if (A.face === 'hurt') {
      c.strokeStyle = col; c.lineWidth = 2.2;
      c.beginPath(); c.moveTo(-xs - 3, y - 3); c.lineTo(-xs + 2, y); c.lineTo(-xs - 3, y + 3);
      c.moveTo(xs + 3, y - 3); c.lineTo(xs - 2, y); c.lineTo(xs + 3, y + 3); c.stroke();
    } else if (A.face === 'dizzy') {
      c.strokeStyle = col; c.lineWidth = 1.6;
      for (const sx of [-xs, xs]) { c.beginPath(); for (let i = 0; i < 18; i++) { const a = i * 0.7, r = i * 0.22; c.lineTo(sx + Math.cos(a) * r, y + Math.sin(a) * r); } c.stroke(); }
    } else if (A.face === 'happy') {
      c.strokeStyle = col; c.lineWidth = 2.2;
      for (const sx of [-xs, xs]) { c.beginPath(); c.arc(sx, y + 1.5, 3, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
    } else {
      const blink = (A.t % 3.7) < 0.12;
      for (const sx of [-xs, xs]) {
        if (blink) { c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); c.moveTo(sx - 3, y); c.lineTo(sx + 3, y); c.stroke(); }
        else if (isPanda) { ell(c, sx, y, 3.6, 4, 0, '#fff'); ell(c, sx + (sx < 0 ? 0.6 : -0.6), y + 0.4, 2.5, 2.9, 0, '#141420'); ell(c, sx - 0.4, y - 1.2, 1, 1, 0, '#fff'); }
        else { ell(c, sx, y, 3.4, 3.8, 0, '#100c0a', 'rgba(255,255,255,.35)'); ell(c, sx - 1, y - 1.4, 1.3, 1.3, 0, '#fff'); ell(c, sx + 1.1, y + 1.2, 0.6, 0.6, 0, '#fff'); }
      }
    }
  }
  function drawPanda(c, front, A) {
    const BLK = '#272633', WHT = '#fdfcf6';
    c.lineWidth = 2.4; c.lineJoin = 'round';
    ell(c, -13, -9, 10.5, 9.5, 0, BLK); ell(c, 13, -9, 10.5, 9.5, 0, BLK);
    ell(c, 0, -35, 27, 26, 0, WHT, OLP);
    if (front) ell(c, 0, -29, 17, 15, 0, '#f1eee2');
    else {
      c.save(); c.beginPath(); c.ellipse(0, -35, 27, 26, 0, 0, Math.PI * 2); c.clip();
      ell(c, 0, -55, 34, 13, 0, BLK); c.restore();
      ell(c, 0, -13, 6, 5, 0, WHT, OLP);
    }
    // arms (throwing arm = A.side)
    const sx = 21, sy = -49;
    for (const side of [-1, 1]) {
      const ang = side === A.side ? A.arm : A.armIdle;
      armShape(c, side, ang, 23, 9.5, BLK, null, sx, sy);
      if (side === A.side && A.hold) { const h = handPos(side, ang, 25, sx, sy); A.hold(c, h.x, h.y); }
    }
    ell(c, -16, -89, 8.5, 8.5, 0, BLK); ell(c, 16, -89, 8.5, 8.5, 0, BLK);
    ell(c, 0, -69, 24.5, 22, 0, WHT, OLP);
    if (front) {
      ell(c, -9.5, -71, 7.2, 9.4, 0.45, BLK); ell(c, 9.5, -71, 7.2, 9.4, -0.45, BLK);
      eyes(c, front, A, 9.5, -72, true);
      ell(c, 0, -63.5, 3.6, 2.6, 0, BLK);
      c.strokeStyle = BLK; c.lineWidth = 1.6; c.beginPath();
      c.arc(-2.1, -61, 2.1, 0.2, Math.PI - 0.2); c.moveTo(4.2, -61); c.arc(2.1, -61, 2.1, 0.2, Math.PI - 0.2); c.stroke();
      ell(c, -16, -62, 4.2, 3, 0, 'rgba(255,120,150,.55)'); ell(c, 16, -62, 4.2, 3, 0, 'rgba(255,120,150,.55)');
    }
  }
  function drawSloth(c, front, A) {
    const FUR = '#ad865f', FUR2 = '#8c6746', MASK = '#f4e5c8', STRIPE = '#4b3427', OL = '#3d2b20', CLAW = '#f1e4c8';
    c.lineWidth = 2.4; c.lineJoin = 'round';
    ell(c, -12, -8, 9, 8, 0, FUR2, OL); ell(c, 12, -8, 9, 8, 0, FUR2, OL);
    ell(c, 0, -33, 24, 25, 0, FUR, OL);
    if (front) ell(c, 0, -28, 15, 16, 0, '#c9a77f');
    else { ell(c, 0, -40, 10, 7, 0, '#eaa844'); c.strokeStyle = '#5a3a20'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(0, -46); c.lineTo(0, -34); c.stroke(); }
    const sx = 19, sy = -45;
    for (const side of [-1, 1]) {
      const ang = side === A.side ? A.arm : A.armIdle;
      c.lineWidth = 2.2;
      armShape(c, side, ang, 36, 7.5, FUR, OL, sx, sy);
      const h = handPos(side, ang, 38, sx, sy);
      c.strokeStyle = CLAW; c.lineWidth = 2.2; c.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        const a = ang + i * 0.28;
        c.beginPath(); c.moveTo(h.x, h.y); c.lineTo(h.x + side * Math.sin(a) * 6, h.y + Math.cos(a) * 6); c.stroke();
      }
      if (side === A.side && A.hold) A.hold(c, h.x, h.y);
    }
    // head + tuft
    c.lineWidth = 2.4;
    ell(c, 0, -64, 23, 21, 0, FUR, OL);
    c.strokeStyle = FUR2; c.lineWidth = 2; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-6, -84); c.lineTo(-3, -89); c.moveTo(0, -85); c.lineTo(1, -91); c.moveTo(5, -84); c.lineTo(8, -88); c.stroke();
    if (front) {
      ell(c, 0, -62, 17.5, 13.5, 0, MASK);
      ell(c, -8.5, -63.5, 8.6, 3.8, 0.38, STRIPE); ell(c, 8.5, -63.5, 8.6, 3.8, -0.38, STRIPE);
      c.lineWidth = 1; eyes(c, front, A, 7.5, -64.8, false);
      ell(c, 0, -58, 4.2, 3, 0, '#3a2a20');
      c.strokeStyle = '#3a2a20'; c.lineWidth = 1.6; c.beginPath(); c.arc(0, -55.5, 4.5, 0.25, Math.PI - 0.25); c.stroke();
      ell(c, -13, -57, 3.6, 2.6, 0, 'rgba(255,120,120,.45)'); ell(c, 13, -57, 3.6, 2.6, 0, 'rgba(255,120,120,.45)');
    } else {
      ell(c, 0, -68, 14, 10, 0, FUR2);
    }
  }
  function drawChar(c, id, front, A) { if (id === 'panda') drawPanda(c, front, A); else drawSloth(c, front, A); }

  /* ================= projectiles / items ================= */
  function drawItem(c, kind, r, spin, fi) {
    c.save(); c.rotate(spin || 0); c.lineJoin = 'round';
    const lw = Math.max(1, r * 0.16);
    c.lineWidth = lw;
    switch (kind) {
      case 'seed': {
        c.beginPath(); c.moveTo(0, -r * 1.3); c.quadraticCurveTo(r, -r * 0.2, 0, r); c.quadraticCurveTo(-r, -r * 0.2, 0, -r * 1.3);
        c.fillStyle = '#1e1b1b'; c.fill(); ell(c, -r * 0.25, -r * 0.35, r * 0.22, r * 0.4, 0.3, 'rgba(255,255,255,.55)');
        break;
      }
      case 'melon': {
        ell(c, 0, 0, r, r * 0.92, 0, '#3f9b3c', '#1e4d22');
        c.strokeStyle = '#205a24'; c.lineWidth = r * 0.16;
        for (const o of [-0.55, 0, 0.55]) { c.beginPath(); c.ellipse(o * r, 0, r * 0.18, r * 0.88, 0, 0, Math.PI * 2); c.stroke(); }
        ell(c, -r * 0.35, -r * 0.4, r * 0.28, r * 0.18, -0.5, 'rgba(255,255,255,.35)');
        break;
      }
      case 'banana': {
        c.beginPath(); c.arc(0, r * 0.55, r * 1.25, Math.PI * 1.15, Math.PI * 1.85); c.arc(0, r * 1.35, r * 1.55, Math.PI * 1.78, Math.PI * 1.22, true); c.closePath();
        c.fillStyle = '#ffd53d'; c.fill(); c.strokeStyle = '#8a5a12'; c.stroke();
        ell(c, -r * 1.12, r * 0.12, r * 0.16, r * 0.16, 0, '#5a3a12'); ell(c, r * 1.12, r * 0.12, r * 0.14, r * 0.14, 0, '#6b4a1a');
        break;
      }
      case 'peel': {
        c.fillStyle = '#ffd53d'; c.strokeStyle = '#8a5a12';
        for (let i = 0; i < 4; i++) {
          c.save(); c.rotate(i * Math.PI / 2 + 0.3);
          c.beginPath(); c.moveTo(-r * 0.32, 0); c.quadraticCurveTo(-r * 0.4, r * 0.9, 0, r * 1.15); c.quadraticCurveTo(r * 0.4, r * 0.9, r * 0.32, 0); c.closePath(); c.fill(); c.stroke();
          ell(c, 0, r * 0.95, r * 0.1, r * 0.1, 0, '#6b4a1a');
          c.restore();
        }
        ell(c, 0, 0, r * 0.42, r * 0.42, 0, '#fff3c0', '#8a5a12');
        break;
      }
      case 'avocado': {
        ell(c, 0, 0, r, r, 0, '#8a5530', '#4a2a14');
        ell(c, -r * 0.3, -r * 0.35, r * 0.35, r * 0.24, -0.6, 'rgba(255,230,190,.55)');
        break;
      }
      case 'fruit': {
        const t = fi % 6;
        if (t === 0) { // apple
          ell(c, 0, 0, r, r * 0.92, 0, '#e8373a', '#7a1414'); c.strokeStyle = '#5a3a12'; c.lineWidth = lw; c.beginPath(); c.moveTo(0, -r * 0.8); c.lineTo(r * 0.15, -r * 1.25); c.stroke(); ell(c, r * 0.4, -r * 1.05, r * 0.32, r * 0.16, -0.5, '#52b043');
          ell(c, -r * 0.35, -r * 0.3, r * 0.25, r * 0.18, -0.6, 'rgba(255,255,255,.45)');
        } else if (t === 1) { // orange
          ell(c, 0, 0, r, r, 0, '#ff9a1f', '#9a4a05'); ell(c, 0, -r * 0.75, r * 0.12, r * 0.08, 0, '#4b8a2a'); ell(c, -r * 0.35, -r * 0.3, r * 0.25, r * 0.18, -0.6, 'rgba(255,255,255,.45)');
        } else if (t === 2) { // grapes
          for (const [x, y] of [[-0.4, -0.4], [0.4, -0.4], [0, -0.05], [-0.4, 0.3], [0.4, 0.3], [0, 0.65]]) ell(c, x * r, y * r, r * 0.38, r * 0.38, 0, '#8e4bc4', '#3c1a5a');
          ell(c, 0, -r * 0.9, r * 0.3, r * 0.14, 0.3, '#52b043');
        } else if (t === 3) { // peach
          ell(c, 0, 0, r, r * 0.95, 0, '#ffb3a1', '#a8524a'); c.strokeStyle = '#e07a6a'; c.lineWidth = lw; c.beginPath(); c.moveTo(0, -r * 0.9); c.quadraticCurveTo(-r * 0.3, 0, 0, r * 0.9); c.stroke(); ell(c, r * 0.35, -r * 0.95, r * 0.3, r * 0.14, 0.4, '#52b043');
        } else if (t === 4) { // cherries
          c.strokeStyle = '#3b6a1e'; c.lineWidth = lw; c.beginPath(); c.moveTo(-r * 0.45, r * 0.1); c.quadraticCurveTo(0, -r * 1.3, r * 0.15, -r * 1.1); c.moveTo(r * 0.45, r * 0.2); c.quadraticCurveTo(r * 0.3, -r * 0.6, r * 0.15, -r * 1.1); c.stroke();
          ell(c, -r * 0.45, r * 0.35, r * 0.48, r * 0.48, 0, '#d81b4a', '#6a0a20'); ell(c, r * 0.45, r * 0.45, r * 0.48, r * 0.48, 0, '#d81b4a', '#6a0a20');
        } else { // strawberry
          c.beginPath(); c.moveTo(-r, -r * 0.4); c.quadraticCurveTo(-r * 0.9, r * 0.7, 0, r * 1.05); c.quadraticCurveTo(r * 0.9, r * 0.7, r, -r * 0.4); c.quadraticCurveTo(0, -r * 0.8, -r, -r * 0.4);
          c.fillStyle = '#ef3b4f'; c.fill(); c.strokeStyle = '#7a1424'; c.stroke();
          for (const [x, y] of [[-0.4, 0], [0.4, 0], [0, 0.3], [-0.2, 0.6], [0.2, 0.6], [0, -0.25]]) ell(c, x * r, y * r, r * 0.07, r * 0.1, 0, '#ffe680');
          ell(c, 0, -r * 0.55, r * 0.6, r * 0.18, 0, '#3f9b3c');
        }
        break;
      }
    }
    c.restore();
  }
  function holdFn(kind, size, glow) {
    return (c, x, y) => {
      c.save(); c.translate(x, y);
      if (glow) { ell(c, 0, 0, size * 1.8, size * 1.8, 0, glow); }
      drawItem(c, kind, size, 0, 0);
      c.restore();
    };
  }

  /* ================= static background ================= */
  function buildBackground() {
    const key = `${bg.width}x${bg.height}`;
    if (bgKey === key) return;
    bgKey = key;
    const c = bgx;
    c.setTransform(pxScale, 0, 0, pxScale, 0, 0);
    // 奥の森の地面
    const gg = c.createLinearGradient(0, 0, 0, H);
    gg.addColorStop(0, '#3f7a3a'); gg.addColorStop(0.3, '#5c9a45'); gg.addColorStop(1, '#4f8f3e');
    c.fillStyle = gg; c.fillRect(0, 0, W, H);
    const rng = G.mulberry32(42);
    // 芝の外周
    fillQuad(c, [-1400, -200], [1400, -200], [1400, 1400], [-1400, 1400], '#4d8c3b');
    // いちばん奥の木々の天井 (画面上端)
    const tg = c.createLinearGradient(0, 0, 0, 150);
    tg.addColorStop(0, '#24592d'); tg.addColorStop(1, '#3f7f3a');
    c.fillStyle = tg; c.fillRect(0, 0, W, 150);
    for (let i = 0; i < 14; i++) ell(c, rng() * W, 10 + rng() * 60, 30 + rng() * 40, 18 + rng() * 20, 0, 'rgba(210,255,190,.18)');
    for (let i = 0; i < 30; i++) {
      const x = i * 34 + rng() * 20 - 10, y = 20 + rng() * 55, r = 40 + rng() * 30;
      ell(c, x, y, r, r * 0.75, 0, ['#2c6f35', '#367d3a', '#2a6630', '#3f8a42'][i % 4]);
      if (rng() < 0.35) ell(c, x - r * 0.3, y - r * 0.35, r * 0.4, r * 0.22, -0.3, 'rgba(160,220,130,.35)');
    }
    // 森 (奥から)
    const trees = [];
    for (let i = 0; i < 46; i++) {
      const z = 770 + rng() * 260;
      const P = proj(0, 0, z);
      const halfX = (W / 2 + 120) / P.k;
      trees.push({ z, x: (rng() * 2 - 1) * halfX, kind: rng() < 0.32 ? 'bamboo' : 'tree', s: 0.75 + rng() * 0.5, hue: rng() });
    }
    for (let i = 0; i < 40; i++) trees.push({ z: 735 + rng() * 25, x: -760 + i * 38 + rng() * 20, kind: 'bush', s: 0.7 + rng() * 0.4, hue: rng() });
    // 両わきの茂み
    for (let z = -80; z < 760; z += 34) {
      for (const sgn of [-1, 1]) trees.push({ z: z + rng() * 20, x: sgn * (480 + rng() * 120), kind: 'bush', s: 0.8 + rng() * 0.5, hue: rng() });
    }
    trees.sort((a, b) => b.z - a.z);
    for (const t of trees) if (t.z > 730) drawTree(c, t);
    // フィールド本体
    fillQuad(c, [-430, -80], [430, -80], [430, 720], [-430, 720], '#79bd53');
    for (let z = -80, i = 0; z < 720; z += 50, i++) {
      if (i % 2) fillQuad(c, [-430, z], [430, z], [430, Math.min(720, z + 50)], [-430, Math.min(720, z + 50)], '#83c55b');
    }
    // フィールドのふち
    strokeQuad(c, [-430, -80], [430, -80], [430, 720], [-430, 720], 'rgba(255,255,255,.5)', 3);
    // 投げ手のレーン
    for (const zl of [0, 640]) {
      fillQuad(c, [-392, zl - 30], [392, zl - 30], [392, zl + 30], [-392, zl + 30], '#e6c98d');
      fillQuad(c, [-392, zl - 30], [392, zl - 30], [392, zl - 25], [-392, zl - 25], 'rgba(120,80,30,.18)');
      strokeQuad(c, [-392, zl - 30], [392, zl - 30], [392, zl + 30], [-392, zl + 30], 'rgba(120,80,30,.45)', 2);
      for (const x of [-372, 372]) {
        const P = proj(x, 0, zl);
        c.save(); c.translate(P.x, P.y); c.scale(P.k, P.k);
        c.fillStyle = '#8a5a2b'; c.fillRect(-3, -36, 6, 36);
        c.fillStyle = zl === 0 ? PCOL[0] : PCOL[1];
        c.beginPath(); c.moveTo(3, -36); c.lineTo(22, -30); c.lineTo(3, -24); c.closePath(); c.fill();
        c.restore();
      }
    }
    // センターライン (破線)
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 2.5; c.setLineDash([10, 10]);
    c.beginPath(); const a = proj(-430, 0, 320), b = proj(430, 0, 320); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); c.setLineDash([]);
    // 花・小石
    for (let i = 0; i < 90; i++) {
      const x = (rng() * 2 - 1) * 420, z = -70 + rng() * 780;
      if (Math.abs(z) < 40 || Math.abs(z - 640) < 40) continue;
      const P = proj(x, 0, z);
      if (rng() < 0.5) {
        c.fillStyle = 'rgba(40,110,40,.35)';
        c.beginPath(); c.ellipse(P.x, P.y, 5 * P.k, 2 * P.k, 0, 0, 7); c.fill();
      } else {
        const col = ['#fff7d6', '#ffd23f', '#ff9ab0', '#c9a7ff'][Math.floor(rng() * 4)];
        for (let j = 0; j < 5; j++) { const an = j * 1.256; ell(c, P.x + Math.cos(an) * 2.6 * P.k, P.y + Math.sin(an) * 1.3 * P.k, 1.8 * P.k, 1.2 * P.k, 0, col); }
        ell(c, P.x, P.y, 1.2 * P.k, 0.9 * P.k, 0, '#e8a020');
      }
    }
    // 手前の茂み (左右)
    for (const t of trees) { if (t.z <= 730) drawTree(c, t); }
    // 木漏れ日
    const sun = c.createRadialGradient(W * 0.3, -40, 10, W * 0.3, -40, 520);
    sun.addColorStop(0, 'rgba(255,250,200,.35)'); sun.addColorStop(1, 'rgba(255,250,200,0)');
    c.fillStyle = sun; c.fillRect(0, 0, W, H);
  }
  function fillQuad(c, a, b, d, e, col) {
    const A = proj(a[0], 0, a[1]), B = proj(b[0], 0, b[1]), D = proj(d[0], 0, d[1]), E = proj(e[0], 0, e[1]);
    c.beginPath(); c.moveTo(A.x, A.y); c.lineTo(B.x, B.y); c.lineTo(D.x, D.y); c.lineTo(E.x, E.y); c.closePath();
    c.fillStyle = col; c.fill();
  }
  function strokeQuad(c, a, b, d, e, col, lw) {
    const A = proj(a[0], 0, a[1]), B = proj(b[0], 0, b[1]), D = proj(d[0], 0, d[1]), E = proj(e[0], 0, e[1]);
    c.beginPath(); c.moveTo(A.x, A.y); c.lineTo(B.x, B.y); c.lineTo(D.x, D.y); c.lineTo(E.x, E.y); c.closePath();
    c.strokeStyle = col; c.lineWidth = lw; c.stroke();
  }
  function drawTree(c, t) {
    const P = proj(t.x, 0, t.z);
    if (P.x < -200 || P.x > W + 200) return;
    const fade = Math.min(0.45, Math.max(0, (t.z - 740) / 600));
    const haze = '#b5dca3';
    c.save(); c.translate(P.x, P.y); c.scale(P.k * t.s, P.k * t.s);
    if (t.kind === 'bamboo') {
      for (let i = -1; i <= 1; i++) {
        const h = 380 + i * 40 + t.hue * 80;
        c.fillStyle = mix('#5cae3e', haze, fade); c.fillRect(i * 22 - 6, -h, 12, h);
        c.fillStyle = mix('#3f8a2a', haze, fade);
        for (let y = -40; y > -h; y -= 55) c.fillRect(i * 22 - 7, y, 14, 4);
      }
      c.fillStyle = mix('#3f9a35', haze, fade);
      for (let i = 0; i < 8; i++) { c.beginPath(); c.ellipse((i % 2 ? 1 : -1) * 30, -150 - i * 28, 32, 8, (i % 2 ? 0.5 : -0.5), 0, 7); c.fill(); }
    } else if (t.kind === 'bush') {
      const col = mix('#3a8a3a', '#4f9e44', t.hue);
      ell(c, -18, -14, 26, 20, 0, mix(col, '#1f5a28', 0.25)); ell(c, 16, -16, 28, 22, 0, col); ell(c, 0, -28, 26, 20, 0, mix(col, '#8fd06a', 0.3));
      ell(c, -6, -36, 12, 6, -0.3, 'rgba(200,255,170,.3)');
      if (t.hue > 0.55) { const fc = t.hue > 0.8 ? '#ff9ab0' : '#fff7d6'; ell(c, -8, -30, 4.5, 4.5, 0, fc); ell(c, 12, -22, 4.5, 4.5, 0, fc); ell(c, -20, -18, 4, 4, 0, fc); }
    } else {
      c.fillStyle = mix('#7a5230', haze, fade); c.fillRect(-9, -95, 18, 95);
      const cols = [mix('#2f7a33', haze, fade), mix('#3c8f3a', haze, fade), mix('#55ad48', haze, fade)];
      for (let i = 0; i < 3; i++) {
        c.fillStyle = cols[i];
        c.beginPath();
        c.arc(-38 + i * 8, -110 - i * 14, 46 - i * 8, 0, 7); c.arc(36 - i * 6, -116 - i * 12, 44 - i * 8, 0, 7); c.arc(0, -150 - i * 12, 46 - i * 9, 0, 7);
        c.fill();
      }
      if (t.hue > 0.4) { const fc = t.hue > 0.75 ? '#ff8a2f' : t.hue > 0.6 ? '#ffd23f' : '#e8373a'; for (let i = 0; i < 6; i++) ell(c, -42 + i * 17, -112 - (i % 2) * 30 - (i % 3) * 8, 7, 7, 0, mix(fc, haze, fade)); }
    }
    c.restore();
  }
  function rgbOf(s) {
    if (s[0] === '#') { const v = parseInt(s.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; }
    const m = s.match(/\d+(\.\d+)?/g); return m ? m.slice(0, 3).map(Number) : [0, 0, 0];
  }
  function mix(a, b, t) {
    const A = rgbOf(a), B = rgbOf(b);
    return `rgb(${Math.round(A[0] * (1 - t) + B[0] * t)},${Math.round(A[1] * (1 - t) + B[1] * t)},${Math.round(A[2] * (1 - t) + B[2] * t)})`;
  }

  /* ================= obstacles ================= */
  function drawObstacle(c, o, t) {
    const shake = o.shake > 0 ? Math.sin(t * 90) * o.shake * 8 : 0;
    if (!o.alive) {
      // 復活までの影
      const e = groundEllipse(o.x, o.z, o.shape === 'circle' ? o.r : o.w / 2);
      c.save(); c.setLineDash([4, 4]); c.strokeStyle = 'rgba(80,50,20,.5)'; c.lineWidth = 2;
      c.beginPath(); c.ellipse(e.x, e.y, e.rx, e.ry, 0, 0, 7); c.stroke(); c.restore();
      const frac = Math.max(0, o.respawnT) / (G.OBST[o.type].respawn || G.OBST_RESPAWN);
      c.fillStyle = 'rgba(80,50,20,.25)'; c.beginPath(); c.moveTo(e.x, e.y); c.ellipse(e.x, e.y, e.rx * 0.5, e.ry * 0.5, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - frac)); c.closePath(); c.fill();
      return;
    }
    const pop = o.pop > 0 ? 1 + Math.sin((o.pop / 0.4) * Math.PI) * 0.18 : 1;
    // 影
    if (o.shape === 'circle') { const e = groundEllipse(o.x + 8, o.z + 6, o.r * 1.05); ell(c, e.x, e.y, e.rx, e.ry, 0, 'rgba(20,50,10,.25)'); }
    else { const e = groundEllipse(o.x + 8, o.z + 4, o.w * 0.55); ell(c, e.x, e.y, e.rx, e.ry * (o.d / o.w) * 1.6, 0, 'rgba(20,50,10,.25)'); }
    c.save();
    if (shake || pop !== 1) {
      const B = proj(o.x, 0, o.z);
      c.translate(B.x + shake, B.y); c.scale(pop, pop); c.translate(-B.x, -B.y);
    }
    if (o.type === 'rock') drawRock(c, o);
    else if (o.type === 'bamboo') {
      // 手前の竹が奥のキャラに重なるときは半透明にして見えるようにする
      let fade = false;
      if (app.s) for (const p of app.s.players) {
        if (p.z <= o.z) continue;
        const P = proj(p.x, 0, p.z), ch = G.CHARS[p.char];
        const B = proj(o.x, 0, o.z), T = proj(o.x, o.h, o.z);
        const bw = o.r * B.k * 1.2, cw = ch.R * P.k * 1.3;
        if (Math.abs(P.x - B.x) < bw + cw && P.y - ch.H * P.k * 1.1 < B.y && P.y > T.y) fade = true;
      }
      if (fade) c.globalAlpha = 0.45;
      drawBambooObs(c, o, t);
      c.globalAlpha = 1;
    }
    else if (o.type === 'crate') drawCrate(c, o);
    else if (o.type === 'log') drawLog(c, o);
    // 果汁のしみ
    if (o.splats) for (const sp of o.splats) {
      const fz = o.shape === 'circle' ? o.z - o.r * 0.8 : o.z - o.d / 2 - 1;
      const P = proj(o.x + sp.dx, Math.min(sp.y, o.h - 4), fz);
      c.globalAlpha = 0.75 * Math.min(1, sp.life / 2);
      ell(c, P.x, P.y, sp.r * P.k, sp.r * P.k * 0.8, sp.rot, sp.col);
      for (let i = 0; i < 3; i++) ell(c, P.x + Math.cos(sp.rot + i * 2.1) * sp.r * 1.3 * P.k, P.y + Math.sin(sp.rot + i * 2.1) * sp.r * 0.9 * P.k, sp.r * 0.3 * P.k, sp.r * 0.3 * P.k, 0, sp.col);
      c.globalAlpha = 1;
    }
    c.restore();
  }
  function drawRock(c, o) {
    const B = proj(o.x, 0, o.z), T = proj(o.x, o.h, o.z);
    const e = groundEllipse(o.x, o.z, o.r);
    const hp = B.y - T.y;
    const cy = B.y - hp * 0.42;
    const ry = hp * 0.62 + e.ry * 0.35;
    c.lineWidth = 2.2;
    const gr = c.createLinearGradient(B.x - e.rx, cy - ry, B.x + e.rx, cy + ry);
    gr.addColorStop(0, '#c9c4b8'); gr.addColorStop(0.55, '#9a958a'); gr.addColorStop(1, '#6f6a61');
    c.beginPath(); c.ellipse(B.x, cy, e.rx, ry, 0, 0, Math.PI * 2); c.fillStyle = gr; c.fill(); c.strokeStyle = '#4b463f'; c.stroke();
    ell(c, B.x - e.rx * 0.2, cy - ry * 0.72, e.rx * 0.62, ry * 0.3, -0.1, '#7fb04f');
    ell(c, B.x - e.rx * 0.35, cy - ry * 0.25, e.rx * 0.18, ry * 0.12, -0.4, 'rgba(255,255,255,.35)');
    c.strokeStyle = 'rgba(70,60,50,.45)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(B.x + e.rx * 0.2, cy - ry * 0.1); c.lineTo(B.x + e.rx * 0.45, cy + ry * 0.3); c.stroke();
  }
  function drawBambooObs(c, o, t) {
    const stalks = [[-0.55, -0.3, 1], [0.45, 0.05, 0.93], [-0.05, 0.55, 0.86]];
    const list = stalks.map(([dx, dz, hs]) => ({ x: o.x + dx * o.r, z: o.z + dz * o.r, h: o.h * hs })).sort((a, b) => b.z - a.z);
    for (const s of list) {
      const B = proj(s.x, 0, s.z), T = proj(s.x, s.h, s.z);
      const w = 8.5 * B.k;
      const g = c.createLinearGradient(B.x - w, 0, B.x + w, 0);
      g.addColorStop(0, '#3f8f2c'); g.addColorStop(0.45, '#8fd36a'); g.addColorStop(1, '#3a7f28');
      c.fillStyle = g; c.strokeStyle = '#2a5a1c'; c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(B.x - w, B.y); c.lineTo(T.x - w * 0.8, T.y); c.lineTo(T.x + w * 0.8, T.y); c.lineTo(B.x + w, B.y); c.closePath(); c.fill(); c.stroke();
      for (let y = 40; y < s.h; y += 48) {
        const N = proj(s.x, y, s.z); c.fillStyle = '#2f6e22'; c.fillRect(N.x - w * 1.05, N.y - 1.6, w * 2.1, 3.2);
      }
      for (let i = 0; i < 4; i++) {
        const L = proj(s.x, s.h * (0.62 + i * 0.1), s.z);
        const sw = Math.sin(t * 1.5 + i + s.x) * 0.08;
        c.save(); c.translate(L.x, L.y); c.rotate((i % 2 ? 0.55 : -0.55) + sw);
        ell(c, (i % 2 ? 1 : -1) * 16 * B.k, 0, 17 * B.k, 4 * B.k, 0, '#4fae38', '#2a6a1c'); c.restore();
      }
    }
  }
  function boxCorners(o) {
    const x0 = o.x - o.w / 2, x1 = o.x + o.w / 2, z0 = o.z - o.d / 2, z1 = o.z + o.d / 2;
    return { x0, x1, z0, z1 };
  }
  function face(c, pts, fill, stroke, lw) {
    c.beginPath(); c.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y); c.closePath();
    c.fillStyle = fill; c.fill(); if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 2; c.stroke(); }
  }
  function drawCrate(c, o) {
    const { x0, x1, z0, z1 } = boxCorners(o), h = o.h;
    const p = (x, y, z) => proj(x, y, z);
    const OL = '#5a3414';
    // side face (visible side)
    if (x0 > 0) face(c, [p(x0, 0, z0), p(x0, 0, z1), p(x0, h, z1), p(x0, h, z0)], '#a8652c', OL);
    else if (x1 < 0) face(c, [p(x1, 0, z0), p(x1, 0, z1), p(x1, h, z1), p(x1, h, z0)], '#a8652c', OL);
    // top (open crate with fruit)
    face(c, [p(x0, h, z0), p(x1, h, z0), p(x1, h, z1), p(x0, h, z1)], '#6a3c18', OL);
    const fr = [[-0.28, 0.25, 0], [0.05, 0.3, 1], [0.3, 0.2, 0], [-0.15, -0.15, 1], [0.2, -0.2, 0], [-0.35, -0.25, 3]];
    for (const [fx_, fz, k] of fr) {
      const P = p(o.x + fx_ * o.w, h + 4, o.z + fz * o.d);
      c.save(); c.translate(P.x, P.y); drawItem(c, 'fruit', 7 * P.k, 0, k); c.restore();
    }
    const rim = 5;
    face(c, [p(x0, h, z0), p(x1, h, z0), p(x1, h, z0 + rim), p(x0, h, z0 + rim)], '#c47a3a', OL, 1.2);
    // front face
    const F = [p(x0, 0, z0), p(x1, 0, z0), p(x1, h, z0), p(x0, h, z0)];
    face(c, F, '#c98140', OL);
    c.strokeStyle = 'rgba(90,52,20,.65)'; c.lineWidth = 1.6;
    for (const yy of [h / 3, (2 * h) / 3]) { const a = p(x0, yy, z0), b = p(x1, yy, z0); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
    c.lineWidth = 3; c.strokeStyle = '#9a5a26';
    { const a = p(x0 + 4, 4, z0), b = p(x1 - 4, h - 4, z0); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
    // ひび
    if (o.hp < o.maxHp) {
      c.strokeStyle = '#3a1e08'; c.lineWidth = 2;
      const n = o.maxHp - o.hp;
      for (let i = 0; i < n; i++) {
        const cx_ = o.x + (i === 0 ? -0.2 : 0.22) * o.w, cy_ = h * (i === 0 ? 0.6 : 0.35);
        const a = p(cx_, cy_, z0);
        c.beginPath(); c.moveTo(a.x, a.y);
        for (let j = 1; j <= 4; j++) { const q = p(cx_ + (j % 2 ? 6 : -4) + j * 3, cy_ - j * 5, z0); c.lineTo(q.x, q.y); }
        c.stroke();
      }
    }
  }
  function drawLog(c, o) {
    const { x0, x1, z0, z1 } = boxCorners(o), h = o.h;
    const p = (x, y, z) => proj(x, y, z);
    const OL = '#4a2a12';
    face(c, [p(x0, h * 0.75, z0), p(x1, h * 0.75, z0), p(x1, h, z1 - o.d * 0.35), p(x0, h, z1 - o.d * 0.35)], '#a8703c', OL);
    const F = [p(x0, 0, z0), p(x1, 0, z0), p(x1, h * 0.75, z0), p(x0, h * 0.75, z0)];
    face(c, F, '#8a5428', OL);
    c.strokeStyle = 'rgba(60,30,10,.5)'; c.lineWidth = 1.5;
    for (let i = 1; i < 6; i++) {
      const a = p(x0 + (o.w * i) / 6, h * 0.1, z0), b = p(x0 + (o.w * i) / 6 + 8, h * 0.65, z0);
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
    }
    // 切り口
    const endX = x0 > 0 ? x0 : x1 < 0 ? x1 : null;
    for (const ex of [x0, x1]) {
      if (endX !== null && ex !== endX) continue;
      const C = p(ex, h * 0.5, o.z), k = C.k;
      ell(c, C.x, C.y, (o.d / 2) * k * 0.55, (h / 2) * k * 0.95, 0, '#e8c48a', OL);
      ell(c, C.x, C.y, (o.d / 2) * k * 0.32, (h / 2) * k * 0.55, 0, null, 'rgba(120,70,30,.6)');
    }
    // 小枝と葉
    const L = p(o.x + o.w * 0.25, h, o.z);
    ell(c, L.x, L.y - 4 * L.k, 9 * L.k, 4 * L.k, -0.4, '#5fbf55', '#2a6a1c');
  }

  /* ================= characters in world ================= */
  function charAnim(s, p) {
    const c = G.CHARS[p.char];
    const A = { side: p.idx === 0 ? 1 : -1, arm: 0.35, armIdle: 0.3, face: 'normal', t: app.time + p.idx * 1.3, hold: null };
    const wk = c.weapons;
    if (p.ko) A.face = 'x';
    else if (p.stun > 0) A.face = 'dizzy';
    else if (p.hitT > 0.1) A.face = 'hurt';
    else if (s.phase === 'roundEnd' && s.roundWinner === p.idx) A.face = 'happy';
    if (p.throwT > 0) {
      const q = 1 - p.throwT / 0.28;
      A.arm = q < 0.35 ? 0.4 + (q / 0.35) * 2.5 : 2.9 - ((q - 0.35) / 0.65) * 2.2;
    } else if (p.charging && p.charge > 0.12 && p.stun <= 0) {
      const lvl = p.charge >= G.CHARGE2 && p.gauge >= 100 ? 2 : p.charge >= G.CHARGE1 ? 1 : 0;
      A.arm = 2.75 + Math.sin(app.time * 18) * (lvl ? 0.12 : 0.05);
      const wkey = lvl === 2 ? wk.special : wk.charge;
      const w = G.WEAPONS[wkey];
      const kind = w.kind;
      A.hold = holdFn(kind, kind === 'melon' ? 13 : 9, lvl === 2 ? 'rgba(255,120,200,.45)' : lvl === 1 ? 'rgba(255,230,90,.45)' : null);
    }
    if (s.phase === 'roundEnd' && s.roundWinner === p.idx) { A.arm = 2.8 + Math.sin(app.time * 10) * 0.2; A.armIdle = 2.6; }
    return A;
  }
  function drawCharacter(c, s, p) {
    const ch = G.CHARS[p.char];
    const P = proj(p.x, 0, p.z), k = P.k;
    const front = p.idx === 1;
    // 影
    const e = groundEllipse(p.x, p.z, ch.R * 1.05);
    ell(c, e.x, e.y - 2 * k, e.rx * 0.95, e.rx * 0.3, 0, 'rgba(20,40,10,.3)');
    // ためリング
    if (p.charging && p.charge > 0.12 && !p.ko && p.stun <= 0) {
      const full = p.gauge >= 100;
      const lim = full ? G.CHARGE2 : G.CHARGE1;
      const f = Math.min(1, p.charge / lim);
      const lvl = p.charge >= G.CHARGE2 && full ? 2 : p.charge >= G.CHARGE1 ? 1 : 0;
      const col = lvl === 2 ? `hsl(${(app.time * 400) % 360},90%,62%)` : lvl === 1 ? '#ffb020' : '#fff4a8';
      c.lineWidth = 4 * k; c.strokeStyle = 'rgba(0,0,0,.25)';
      c.beginPath(); c.ellipse(e.x, e.y, e.rx * 1.45, e.ry * 1.45, 0, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = col;
      c.beginPath(); c.ellipse(e.x, e.y, e.rx * 1.45, e.ry * 1.45, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f); c.stroke();
      if (full && p.charge > G.CHARGE1) {
        const f1 = G.CHARGE1 / G.CHARGE2;
        const a = -Math.PI / 2 + Math.PI * 2 * f1;
        ell(c, e.x + Math.cos(a) * e.rx * 1.45, e.y + Math.sin(a) * e.ry * 1.45, 3 * k, 3 * k, 0, '#fff');
      }
      if (lvl >= 1 && Math.random() < 0.4) spark(p.x + (Math.random() - 0.5) * 50, 10 + Math.random() * 60, p.z, lvl === 2 ? `hsl(${Math.random() * 360},90%,65%)` : '#ffe066');
    }
    const A = charAnim(s, p);
    c.save();
    let ox = 0, oy = 0, rot = 0, sx = 1, sy = 1;
    const moving = Math.abs(p.vx) > 30;
    oy = moving ? -Math.abs(Math.sin(app.time * 14 + p.idx)) * 4 : Math.sin(app.time * 3 + p.idx) * 1.2;
    rot = moving ? Math.sin(app.time * 14 + p.idx) * 0.07 : 0;
    if (p.hitT > 0) { const q = p.hitT / 0.4; sx = 1 + q * 0.12; sy = 1 - q * 0.12; ox = Math.sin(app.time * 80) * q * 4; }
    if (p.stun > 0) { rot = (1 - p.stun / G.WEAPONS.peel.stun) * Math.PI * 2 * (p.vx >= 0 ? 1 : -1); }
    if (p.ko) { rot = (p.idx === 0 ? 1 : -1) * 1.45; oy = 2; }
    if (s.phase === 'roundEnd' && s.roundWinner === p.idx) oy = -Math.abs(Math.sin(app.time * 7)) * 22;
    c.translate(P.x + ox * k, P.y + oy * k); c.scale(k * sx, k * sy);
    if (rot) { c.translate(0, -40); c.rotate(rot); c.translate(0, 40); }
    if (p.hitT > 0.25 && Math.floor(app.time * 30) % 2) c.globalAlpha = 0.65;
    drawChar(c, p.char, front, A);
    c.restore();
    if (p.stun > 0 || p.ko) {
      for (let i = 0; i < 3; i++) {
        const a = app.time * 5 + (i * Math.PI * 2) / 3;
        const S = proj(p.x + Math.cos(a) * 28, ch.H + 12 + Math.sin(a) * 5, p.z + Math.sin(a) * 18);
        starShape(c, S.x, S.y, 6 * S.k, '#ffe14a');
      }
    }
  }
  function starShape(c, x, y, r, col) {
    c.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    c.closePath(); c.fillStyle = col; c.fill(); c.strokeStyle = 'rgba(120,80,0,.6)'; c.lineWidth = 1; c.stroke();
  }

  function drawProjectile(c, pr) {
    const P = proj(pr.x, pr.y, pr.z);
    let r = pr.r * 1.15;
    if (pr.kind === 'seed') r = 6.5;
    if (pr.kind === 'melon') r = 21;
    if (pr.kind === 'banana') r = 12;
    if (pr.kind === 'peel') r = 12;
    // 軌跡
    if (pr.kind === 'avocado' || pr.kind === 'banana' || pr.kind === 'fruit') {
      const tr = pr._tr || (pr._tr = []);
      if (tr.length) {
        c.lineCap = 'round';
        for (let i = 1; i < tr.length; i++) {
          const a = proj(tr[i - 1][0], tr[i - 1][1], tr[i - 1][2]), b = proj(tr[i][0], tr[i][1], tr[i][2]);
          c.globalAlpha = (i / tr.length) * 0.5;
          c.strokeStyle = pr.kind === 'avocado' ? '#b8ff6a' : pr.kind === 'banana' ? '#fff2a0' : '#ffffff';
          c.lineWidth = r * P.k * (i / tr.length) * (pr.kind === 'avocado' ? 1.2 : 0.7);
          c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
        }
        c.globalAlpha = 1;
      }
    }
    c.save(); c.translate(P.x, P.y);
    if (pr.kind === 'avocado') {
      const g = c.createRadialGradient(0, 0, 0, 0, 0, r * 2.4 * P.k);
      g.addColorStop(0, 'rgba(190,255,120,.85)'); g.addColorStop(1, 'rgba(190,255,120,0)');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, r * 2.4 * P.k, 0, 7); c.fill();
      if (pr.inObs) c.globalAlpha = 0.55;
    }
    let spin = pr.spin;
    if (pr.kind === 'seed') {
      const Q = proj(pr.x + pr.vx * 0.01, pr.y, pr.z + pr.vz * 0.01);
      spin = Math.atan2(Q.y - P.y, Q.x - P.x) + Math.PI / 2;
    }
    drawItem(c, pr.kind, r * P.k, spin, pr.fruit);
    c.restore();
  }
  function drawProjShadow(c, pr) {
    const e = groundEllipse(pr.x, pr.z, pr.r * (pr.lob ? 1.2 : 0.9));
    const h = Math.max(0, pr.y);
    const a = pr.lob ? Math.max(0.12, 0.38 - h / 900) : 0.18;
    ell(c, e.x, e.y, e.rx * (pr.lob ? Math.max(0.5, 1 - h / 500) : 1), e.ry, 0, `rgba(20,40,10,${a})`);
  }
  function drawLobMarker(c, pr) {
    if (pr.landX === null || pr.landX === undefined) return;
    const t = app.time;
    const w = G.WEAPONS[pr.w];
    const rad = pr.w === 'melon' ? w.splashR : 26;
    const e = groundEllipse(pr.landX, pr.targetZ, rad);
    c.save();
    c.setLineDash([7, 6]); c.lineDashOffset = -t * 30;
    c.strokeStyle = PCOL[pr.owner]; c.lineWidth = 3;
    c.beginPath(); c.ellipse(e.x, e.y, e.rx, e.ry, 0, 0, 7); c.stroke();
    c.setLineDash([]);
    if (pr.w === 'melon') {
      const e2 = groundEllipse(pr.landX, pr.targetZ, w.direct);
      c.fillStyle = PCOL[pr.owner] + '44'; c.beginPath(); c.ellipse(e2.x, e2.y, e2.rx, e2.ry, 0, 0, 7); c.fill();
    }
    c.restore();
  }
  function drawTrap(c, t) {
    const P = proj(t.x, 0, t.z);
    if (t.life < 2 && Math.floor(app.time * 8) % 2) return;
    const e = groundEllipse(t.x, t.z, 18);
    ell(c, e.x, e.y + 2, e.rx * 1.1, e.ry * 1.1, 0, 'rgba(0,0,0,.18)');
    c.save(); c.translate(P.x, P.y); c.scale(1, 0.5);
    drawItem(c, 'peel', 13 * P.k, 0.4 + t.x * 0.01, 0);
    c.restore();
  }

  /* ================= particles ================= */
  function addPart(o) { if (fx.parts.length < 700) fx.parts.push(Object.assign({ g: 900, life: 0.6, max: 0.6, size: 4, rot: 0, vr: 0, type: 'dot' }, o)); }
  function spark(x, y, z, col) { addPart({ x, y, z, vx: (Math.random() - 0.5) * 60, vy: 60 + Math.random() * 80, vz: (Math.random() - 0.5) * 60, g: 0, life: 0.45, max: 0.45, size: 3, color: col, type: 'star' }); }
  function burst(x, y, z, n, cols, spd, size, opt) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, el = Math.random() * Math.PI * 0.5;
      const v = spd * (0.4 + Math.random() * 0.8);
      addPart(Object.assign({
        x, y, z, vx: Math.cos(a) * Math.cos(el) * v, vy: Math.sin(el) * v + spd * 0.4, vz: Math.sin(a) * Math.cos(el) * v,
        life: 0.5 + Math.random() * 0.4, size: size * (0.6 + Math.random() * 0.8), color: cols[i % cols.length], rot: Math.random() * 6, vr: (Math.random() - 0.5) * 20
      }, opt || {}));
      fx.parts[fx.parts.length - 1].max = fx.parts[fx.parts.length - 1].life;
    }
  }
  function popup(x, y, z, str, col, size) { fx.pops.push({ x: x + (Math.random() - 0.5) * 40, y: y + Math.random() * 14, z, str, col, size: size || 26, life: 0.9, max: 0.9 }); }
  function banner(str, sub, dur, col, size) { fx.banners.push({ str, sub, t: 0, dur: dur || 1.2, col: col || '#fff', size: size || 64 }); }
  function updateFx(dt) {
    for (const q of fx.parts) {
      q.vy -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.life -= dt; q.rot += q.vr * dt;
      if (q.y < 0 && q.g > 0) { q.y = 0; q.vy *= -0.3; q.vx *= 0.6; q.vz *= 0.6; if (q.type === 'dot' && q.ground && !q.stuck) { q.stuck = true; } }
    }
    fx.parts = fx.parts.filter(q => q.life > 0);
    for (const d of fx.decals) d.life -= dt;
    fx.decals = fx.decals.filter(d => d.life > 0);
    for (const p of fx.pops) { p.life -= dt; p.y += 50 * dt; }
    fx.pops = fx.pops.filter(p => p.life > 0);
    if (fx.banners.length) { fx.banners[0].t += dt; if (fx.banners[0].t > fx.banners[0].dur) fx.banners.shift(); }
    fx.shake = Math.max(0, fx.shake - dt * 2.5);
    fx.flash = Math.max(0, fx.flash - dt * 3);
    if (app.s) for (const o of app.s.obstacles) if (o.splats) { for (const sp of o.splats) sp.life -= dt * 0.15; o.splats = o.splats.filter(sp => sp.life > 0); }
  }
  function drawPart(c, q) {
    const P = proj(q.x, Math.max(0, q.y), q.z);
    const a = Math.min(1, q.life / (q.max * 0.5));
    c.globalAlpha = a;
    if (q.type === 'star') starShape(c, P.x, P.y, q.size * P.k * 1.6, q.color);
    else if (q.type === 'chunk') { c.save(); c.translate(P.x, P.y); c.rotate(q.rot); c.fillStyle = q.color; c.fillRect(-q.size * P.k, -q.size * P.k * 0.6, q.size * 2 * P.k, q.size * 1.2 * P.k); c.restore(); }
    else if (q.type === 'item') { c.save(); c.translate(P.x, P.y); drawItem(c, q.kind, q.size * P.k, q.rot, q.fi || 0); c.restore(); }
    else if (q.type === 'ring') { c.strokeStyle = q.color; c.lineWidth = 3 * P.k; const e = groundEllipse(q.x, q.z, q.size * (1 - q.life / q.max) + 6); c.beginPath(); c.ellipse(e.x, e.y - q.y * P.k, e.rx, e.ry, 0, 0, 7); c.stroke(); }
    else { c.fillStyle = q.color; c.beginPath(); c.arc(P.x, P.y, q.size * P.k, 0, 7); c.fill(); }
    c.globalAlpha = 1;
  }

  /* ================= events → effects & sound ================= */
  function onEvent(e, s) {
    const quiet = app.attract;
    switch (e.type) {
      case 'throw': {
        if (!quiet) sfx.throw(e.w, e.slot);
        if (e.slot === 'special' && !e.burst) {
          const p = s.players[e.p];
          fx.flash = 0.6;
          banner('ひっさつ！', G.WEAPONS[e.w].name, 1.1, PCOL[e.p], 50);
          if (!quiet) sfx.special();
          burst(p.x, 50, p.z, 18, ['#ffe066', '#ff8ad8', '#8ae0ff'], 260, 3, { type: 'star', g: 200 });
        }
        break;
      }
      case 'hit': {
        const tgt = s.players[e.p];
        const col = e.kind === 'fruit' ? FRUIT_COL[Math.floor(Math.random() * 6)] : (KIND_COL[e.kind] || '#fff');
        burst(e.x, Math.max(20, e.y), e.z, e.kind === 'melon' ? 26 : 12, [col, '#ffffff', col], e.kind === 'melon' ? 320 : 220, e.kind === 'seed' ? 2.5 : 4);
        burst(e.x, Math.max(30, e.y), e.z, 5, ['#fff6a0'], 160, 3, { type: 'star', g: 300 });
        popup(tgt.x, G.CHARS[tgt.char].H + 20, tgt.z, '-' + e.dmg, '#fff', e.dmg >= 15 ? 34 : 26);
        fx.shake = Math.min(1, fx.shake + 0.25 + e.dmg * 0.02);
        if (!quiet) sfx.hit(e.dmg);
        break;
      }
      case 'block': {
        const obCol = { rock: ['#8d887e', '#b9b4a8'], bamboo: ['#5fae3e', '#2f6e22'], crate: ['#c98140', '#8a4e1c'], log: ['#8a5428', '#e8c48a'] }[e.obs] || ['#888'];
        burst(e.x, e.y, e.z, 6, obCol, 140, 3, { type: 'chunk' });
        const jc = e.kind === 'fruit' ? FRUIT_COL[Math.floor(Math.random() * 6)] : KIND_COL[e.kind];
        burst(e.x, e.y, e.z, 7, [jc], 160, 2.5);
        if (e.owner === 0 && e.kind !== 'seed') {
          const o = s.obstacles.find(o => o.type === e.obs && G.obsOverlap(o, e.x, e.z, 40));
          if (o) { o.splats = o.splats || []; if (o.splats.length > 7) o.splats.shift(); o.splats.push({ dx: G.clamp(e.x - o.x, -(o.r || o.w / 2) * 0.8, (o.r || o.w / 2) * 0.8), y: e.y, r: e.kind === 'melon' ? 14 : 6, col: jc, rot: Math.random() * 6, life: 6 }); }
        }
        if (!quiet) sfx.block(e.obs);
        break;
      }
      case 'splash': {
        burst(e.x, e.y || 4, e.z, 30, ['#ff4a5c', '#ff7a88', '#3f9b3c', '#1e1b1b'], 330, 4.2);
        for (let i = 0; i < 4; i++) addPart({ x: e.x, y: (e.y || 4) + 6, z: e.z, vx: (Math.random() - 0.5) * 260, vy: 200 + Math.random() * 150, vz: (Math.random() - 0.5) * 200, life: 0.8, max: 0.8, size: 7, type: 'chunk', color: i % 2 ? '#ff4a5c' : '#3f9b3c', vr: 12 });
        if (!e.air) { fx.decals.push({ x: e.x, z: e.z, r: 46, col: 'rgba(255,60,90,', life: 6, max: 6 }); addPart({ x: e.x, y: 0, z: e.z, vx: 0, vy: 0, vz: 0, g: 0, life: 0.4, max: 0.4, size: 90, type: 'ring', color: 'rgba(255,255,255,.8)' }); }
        fx.shake = Math.min(1, fx.shake + 0.2);
        if (!quiet) sfx.splash();
        break;
      }
      case 'slip': {
        const p = s.players[e.p];
        popup(p.x, G.CHARS[p.char].H + 44, p.z, 'すべった！', '#ffe14a', 22);
        burst(p.x, 8, p.z, 8, ['#ffd53d', '#fff'], 150, 3);
        if (!quiet) sfx.slip();
        break;
      }
      case 'trapSet': burst(e.x, 4, e.z, 5, ['#ffd53d'], 90, 2.5); if (!quiet) sfx.plop(); break;
      case 'trapGone': burst(e.x, 4, e.z, 4, ['#e8d08a'], 60, 2); break;
      case 'break': {
        const o = e.obs;
        const debris = { rock: ['#8d887e', '#b9b4a8', '#6f6a61'], bamboo: ['#5fae3e', '#2f6e22', '#8fd36a'], log: ['#8a5428', '#e8c48a', '#5a3414'], crate: ['#c98140', '#8a4e1c', '#e0a060'] }[o.type];
        burst(o.x, 30, o.z, o.type === 'bamboo' ? 30 : 22, debris, 300, 5, { type: 'chunk' });
        fx.shake = Math.min(1, fx.shake + 0.2);
        if (o.type === 'crate') for (let i = 0; i < 5; i++) addPart({ x: o.x + (Math.random() - 0.5) * 40, y: 50, z: o.z, vx: (Math.random() - 0.5) * 240, vy: 180 + Math.random() * 120, vz: (Math.random() - 0.5) * 200, life: 1.4, max: 1.4, size: 7, type: 'item', kind: 'fruit', fi: i % 6, vr: 8 });
        o.splats = [];
        if (!quiet) sfx.crash();
        break;
      }
      case 'respawn': burst(e.x, 30, e.z, 10, ['#fff', '#ffe066'], 160, 3, { type: 'star', g: 100 }); if (!quiet) sfx.plop(); break;
      case 'phase': burst(e.x, e.y, e.z, 6, ['#d9ffb0', '#ffffff'], 120, 2.5, { type: 'star', g: 0 }); break;
      case 'round':
        fx.banners.length = 0;
        banner(`ROUND ${e.round}`, `ステージ「${e.stage}」`, 1.2, '#fff', 64);
        banner('よーい…', '', 1.0, '#ffe14a', 56);
        app.firstRound = e.round === 1;
        fx.hpShow = [G.CHARS[s.players[0].char].hp, G.CHARS[s.players[1].char].hp];
        fx.decals.length = 0;
        if (!quiet) sfx.round();
        break;
      case 'go': fx.banners.length = 0; banner('なげろ！', '', 0.8, '#ff6a7e', 80); if (!quiet) sfx.go(); break;
      case 'fever': banner('おいこみタイム！', '弾がはやくなる', 1.5, '#ffb020', 52); if (!quiet) { sfx.fever(); music.setFever(true); } break;
      case 'roundEnd': {
        fx.banners.length = 0;
        if (e.ko) banner('KO!', '', 1.2, '#ff5a6e', 96); else banner('タイムアップ！', '', 1.2, '#ffe14a', 64);
        const name = e.winner >= 0 ? playerLabel(s, e.winner) : '';
        banner(e.winner >= 0 ? `${name}の勝ち！` : 'ひきわけ', '', 1.7, e.winner >= 0 ? PCOL[e.winner] : '#fff', 52);
        if (!quiet) { sfx.ko(); music.setFever(false); }
        if (e.ko) { const l = s.players.find(p => p.ko); if (l) burst(l.x, 40, l.z, 20, ['#ffe14a', '#fff'], 260, 4, { type: 'star', g: 200 }); }
        break;
      }
      case 'matchEnd':
        if (app.attract) { setTimeout(() => { if (app.attract && app.mode === 'menu') newMatch(true); }, 1500); }
        else { if (!quiet) sfx.win(); setTimeout(showResult, 600); }
        break;
    }
  }
  function playerLabel(s, i) {
    const nm = G.CHARS[s.players[i].char].name;
    if (s.players[0].char === s.players[1].char) return (i === 0 ? '1P ' : (app.humans[1] ? '2P ' : 'CPU ')) + nm;
    return nm;
  }

  /* ================= HUD ================= */
  // cx, cy = 顔の中心
  function drawHead(c, id, cx, cy, size) {
    const s = size / 56;
    c.save(); c.translate(cx, cy + 67 * s); c.scale(s, s);
    drawChar(c, id, true, { side: 1, arm: 0.3, armIdle: 0.3, face: 'normal', t: 1, hold: null });
    c.restore();
  }
  function drawHUD(c, s) {
    const t = app.time;
    for (let i = 0; i < 2; i++) {
      const p = s.players[i], ch = G.CHARS[p.char];
      const right = i === 1;
      const bx = right ? W - 20 - 330 : 20, by = 14, bw = 330;
      // 札
      c.save();
      rrect(c, bx, by, bw, 62, 16); c.fillStyle = 'rgba(255,248,228,.92)'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#3b2a20'; c.stroke();
      const hx = right ? bx + bw - 34 : bx + 34;
      c.save(); c.beginPath(); c.arc(hx, by + 31, 25, 0, 7); c.clip();
      c.fillStyle = PCOL[i]; c.fillRect(hx - 26, by + 5, 52, 52);
      drawHead(c, p.char, hx, by + 33, 54);
      c.restore();
      c.lineWidth = 2.5; c.strokeStyle = '#3b2a20'; c.beginPath(); c.arc(hx, by + 31, 25, 0, 7); c.stroke();
      const tag = i === 0 ? '1P' : app.humans[1] ? '2P' : 'CPU';
      text(c, tag, right ? hx - 26 : hx + 26, by + 54, 12, '#fff', PCOL_D[i], 'center', FONT_POP, 3);
      const nx = right ? bx + bw - 66 : bx + 66;
      text(c, ch.name, nx, by + 15, 15, '#3b2a20', null, right ? 'right' : 'left');
      // 勝ち星
      for (let k = 0; k < G.WIN_ROUNDS; k++) {
        const sx = right ? nx - 112 - k * 20 : nx + 112 + k * 20;
        starShape(c, sx, by + 15, 8, k < p.wins ? '#ffcf2a' : 'rgba(59,42,32,.18)');
      }
      // HP
      const hpw = bw - 86, hpx = right ? bx + 12 : bx + 74, hpy = by + 27;
      const frac = Math.max(0, p.hp / ch.hp);
      fx.hpShow[i] += (p.hp - fx.hpShow[i]) * Math.min(1, 0.04 * 60 / 60 * 3);
      const fracT = Math.max(0, fx.hpShow[i] / ch.hp);
      rrect(c, hpx, hpy, hpw, 15, 7); c.fillStyle = '#5a463a'; c.fill();
      const fw = hpw * fracT, fw2 = hpw * frac;
      c.fillStyle = '#fff';
      if (fw > 1) { rrect(c, right ? hpx + hpw - fw : hpx, hpy, fw, 15, 7); c.fill(); }
      const hpc = frac > 0.5 ? '#5fd35a' : frac > 0.25 ? '#ffc93a' : '#ff5a5a';
      if (fw2 > 1) { rrect(c, right ? hpx + hpw - fw2 : hpx, hpy, fw2, 15, 7); c.fillStyle = hpc; c.fill(); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(right ? hpx + hpw - fw2 + 4 : hpx + 4, hpy + 3, Math.max(0, fw2 - 8), 3); }
      rrect(c, hpx, hpy, hpw, 15, 7); c.lineWidth = 2; c.strokeStyle = '#3b2a20'; c.stroke();
      text(c, String(Math.ceil(p.hp)), right ? hpx + 14 : hpx + hpw - 14, hpy + 8, 11, '#fff', '#3b2a20', 'center', FONT_BODY, 3);
      // 必殺ゲージ
      const gy = hpy + 20, gw = hpw * 0.72, gx = right ? hpx + hpw - gw : hpx;
      rrect(c, gx, gy, gw, 8, 4); c.fillStyle = '#e9dcbc'; c.fill();
      const gf = p.gauge / 100;
      if (gf > 0.01) {
        rrect(c, right ? gx + gw - gw * gf : gx, gy, gw * gf, 8, 4);
        if (gf >= 1) { const gg = c.createLinearGradient(gx, 0, gx + gw, 0); for (let k = 0; k <= 6; k++) gg.addColorStop(k / 6, `hsl(${(t * 300 + k * 60) % 360},90%,60%)`); c.fillStyle = gg; }
        else c.fillStyle = '#c77dff';
        c.fill();
      }
      rrect(c, gx, gy, gw, 8, 4); c.lineWidth = 1.5; c.strokeStyle = '#3b2a20'; c.stroke();
      const lab = gf >= 1 ? 'ひっさつOK!' : 'ひっさつ';
      text(c, lab, right ? gx - 6 : gx + gw + 6, gy + 4, 10.5, gf >= 1 ? (Math.floor(t * 6) % 2 ? '#c03ad0' : '#3b2a20') : '#6d5747', null, right ? 'right' : 'left', FONT_BODY);
      c.restore();
    }
    // タイマー
    const fever = s.timer <= G.FEVER_T && s.phase === 'fight';
    const tx = W / 2, ty = 44;
    ell(c, tx, ty, 30, 30, 0, fever ? (Math.floor(t * 4) % 2 ? '#ff5a5a' : '#ff8a3a') : '#fff8e4', '#3b2a20');
    c.lineWidth = 3; c.strokeStyle = '#3b2a20'; c.beginPath(); c.arc(tx, ty, 30, 0, 7); c.stroke();
    text(c, String(Math.max(0, Math.ceil(s.timer))), tx, ty + 1, 26, fever ? '#fff' : '#3b2a20', fever ? '#3b2a20' : null, 'center', FONT_POP, 4);
    text(c, `ROUND ${s.round}`, tx, ty + 42, 12, '#fff', '#3b2a20', 'center', FONT_POP, 3);
    // 操作のヒント (1ラウンド目)
    if (app.firstRound && !app.attract && s.round === 1 && s.timer > G.ROUND_TIME - 7 && s.phase !== 'roundEnd') {
      const msg = isTouch ? '◀▶で移動（投げるのは自動）　「ため」長押しで ため投げ' : settings.mode === '2p' ? '1P: A D 移動 / W ため　　2P: ← → 移動 / ↑ ため　（投げるのは自動）' : '← → で移動（投げるのは自動）　スペース長押しで ため投げ';
      c.font = `14px ${FONT_BODY}`; const tw = c.measureText(msg).width + 36;
      rrect(c, W / 2 - tw / 2, H - 92, tw, 30, 14); c.fillStyle = 'rgba(40,30,20,.62)'; c.fill();
      text(c, msg, W / 2, H - 77, 14, '#fff', null, 'center', FONT_BODY);
    }
  }
  function drawBanners(c) {
    const b = fx.banners[0];
    if (!b) return;
    const q = b.t / b.dur;
    const sc = q < 0.15 ? 0.4 + (q / 0.15) * 0.7 : q < 0.25 ? 1.1 - ((q - 0.15) / 0.1) * 0.1 : 1;
    const a = q > 0.85 ? 1 - (q - 0.85) / 0.15 : 1;
    c.save(); c.globalAlpha = a; c.translate(W / 2, H * 0.42); c.scale(sc, sc);
    text(c, b.str, 0, 0, b.size, b.col, '#3b2a20', 'center', FONT_POP, b.size * 0.2);
    if (b.sub) text(c, b.sub, 0, b.size * 0.75, 22, '#fff', '#3b2a20', 'center', FONT_POP, 5);
    c.restore();
  }

  /* ================= guide line ================= */
  function drawGuide(c, s, p, held) {
    if (p.ko || p.stun > 0 || s.phase !== 'fight') return;
    const g = G.guide(s, p, held);
    c.save();
    c.lineCap = 'round';
    for (const path of g.paths) {
      const pts = path.pts;
      c.setLineDash(path.lob ? [2, 8] : [3, 9]);
      c.lineWidth = path.lob ? 3 : 2.5;
      c.strokeStyle = 'rgba(255,255,255,.75)';
      c.beginPath();
      for (let i = 0; i < pts.length; i++) { const P = proj(pts[i][0], pts[i][1], pts[i][2]); if (i === 0) c.moveTo(P.x, P.y); else c.lineTo(P.x, P.y); }
      c.stroke();
      if (path.lob) {
        c.strokeStyle = 'rgba(20,40,10,.3)'; c.beginPath();
        for (let i = 0; i < pts.length; i++) { const P = proj(pts[i][0], 0, pts[i][2]); if (i === 0) c.moveTo(P.x, P.y); else c.lineTo(P.x, P.y); }
        c.stroke();
      }
      c.setLineDash([]);
      const end = pts[pts.length - 1];
      const E = proj(end[0], end[1], end[2]);
      if (path.res.blocked && !path.res.out) {
        c.strokeStyle = 'rgba(255,90,90,.95)'; c.lineWidth = 3;
        const r = 6 * E.k; c.beginPath(); c.moveTo(E.x - r, E.y - r); c.lineTo(E.x + r, E.y + r); c.moveTo(E.x + r, E.y - r); c.lineTo(E.x - r, E.y + r); c.stroke();
      } else if (!path.res.blocked) {
        const e = groundEllipse(path.res.x, path.res.z, path.lob && g.wkey === 'melon' ? G.WEAPONS.melon.splashR : 14);
        c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 2;
        c.beginPath(); c.ellipse(e.x, e.y, e.rx, e.ry, 0, 0, 7); c.stroke();
      }
    }
    c.restore();
  }

  /* ================= scene ================= */
  function render() {
    const s = app.s;
    const c = ctx;
    c.setTransform(pxScale, 0, 0, pxScale, 0, 0);
    c.clearRect(0, 0, W, H);
    if (!s) return;
    const sh = reduceMotion ? 0 : fx.shake * fx.shake * 10;
    c.save();
    if (sh > 0.1) c.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
    c.drawImage(bg, 0, 0, bg.width, bg.height, -2, -2, W + 4, H + 4);
    // 地面のしみ
    for (const d of fx.decals) {
      const e = groundEllipse(d.x, d.z, d.r);
      c.fillStyle = d.col + (0.35 * Math.min(1, d.life / 2)).toFixed(3) + ')';
      c.beginPath(); c.ellipse(e.x, e.y, e.rx, e.ry, 0, 0, 7); c.fill();
    }
    for (const t of s.traps) drawTrap(c, t);
    for (const pr of s.proj) if (pr.lob) drawLobMarker(c, pr);
    for (const pr of s.proj) drawProjShadow(c, pr);
    // 弾道ガイド
    if (settings.guide === 'on' && !app.attract) {
      for (let i = 0; i < 2; i++) if (app.humans[i]) drawGuide(c, s, s.players[i], humanHeld[i]);
    }
    // Zソート描画
    const list = [];
    for (const o of s.obstacles) list.push({ z: o.shape === 'circle' ? o.z : o.z - o.d * 0.2, f: () => drawObstacle(c, o, app.time) });
    for (const p of s.players) list.push({ z: p.z + 0.5, f: () => drawCharacter(c, s, p) });
    for (const pr of s.proj) list.push({ z: pr.z, f: () => drawProjectile(c, pr) });
    for (const q of fx.parts) list.push({ z: q.z, f: () => drawPart(c, q) });
    list.sort((a, b) => b.z - a.z);
    for (const it of list) it.f();
    // ダメージ数字
    for (const p of fx.pops) {
      const P = proj(p.x, p.y, p.z);
      c.globalAlpha = Math.min(1, p.life / 0.3);
      const sc = 1 + Math.max(0, (p.life - p.max + 0.15) / 0.15) * 0.5;
      text(c, p.str, P.x, P.y, p.size * sc, p.col, '#3b2a20', 'center', FONT_POP, 5);
      c.globalAlpha = 1;
    }
    c.restore();
    if (fx.flash > 0) { c.fillStyle = `rgba(255,255,255,${fx.flash * 0.5})`; c.fillRect(0, 0, W, H); }
    if (s.timer <= G.FEVER_T && s.phase === 'fight') {
      const g = c.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.85);
      g.addColorStop(0, 'rgba(255,80,40,0)'); g.addColorStop(1, `rgba(255,80,40,${0.16 + Math.sin(app.time * 6) * 0.06})`);
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    }
    if (!app.attract) drawHUD(c, s);
    drawBanners(c);
    if (app.attract) {
      c.fillStyle = 'rgba(20,45,30,.12)'; c.fillRect(0, 0, W, H);
    }
  }

  /* ================= input ================= */
  const keys = new Set();
  const touch = [{ left: false, right: false, fire: false }, { left: false, right: false, fire: false }];
  const humanHeld = [false, false];
  const GAME_KEYS = new Set(['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter']);
  // 一瞬のタップ (1フレーム内で押して離す) も取りこぼさないように押下をラッチする
  const latch = [false, false];
  const FIRE_1P = ['Space', 'KeyJ', 'KeyZ', 'KeyK', 'ArrowUp', 'KeyW', 'Enter'];
  const FIRE_P1 = ['KeyW', 'Space', 'KeyF'];
  const FIRE_P2 = ['ArrowUp', 'Enter', 'Slash', 'ShiftRight', 'Numpad0', 'ControlRight'];
  window.addEventListener('keydown', e => {
    if (app.mode === 'play' && GAME_KEYS.has(e.code)) e.preventDefault();
    if ((e.code === 'Escape' || e.code === 'KeyP') && (app.mode === 'play' || app.mode === 'paused')) { e.preventDefault(); togglePause(); return; }
    if (!e.repeat && app.mode === 'play') {
      if (settings.mode === '2p') { if (FIRE_P1.includes(e.code)) latch[0] = true; if (FIRE_P2.includes(e.code)) latch[1] = true; }
      else if (FIRE_1P.includes(e.code)) latch[0] = true;
    }
    keys.add(e.code);
  });
  window.addEventListener('keyup', e => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); for (const t of touch) { t.left = t.right = t.fire = false; } if (app.mode === 'play') togglePause(); });
  const any = arr => arr.some(k => keys.has(k));
  let padsBlocked = false;
  function padState(i) {
    if (padsBlocked) return null;
    let pads = [];
    try { pads = navigator.getGamepads ? navigator.getGamepads() || [] : []; } catch (e) { padsBlocked = true; return null; }
    const list = []; for (const p of pads) if (p) list.push(p);
    const p = list[i];
    if (!p) return null;
    const ax = p.axes[0] || 0;
    const b = n => p.buttons[n] && p.buttons[n].pressed;
    return { left: ax < -0.4 || b(14), right: ax > 0.4 || b(15), fire: b(0) || b(1) || b(2) || b(3) || b(5) || b(7) };
  }
  function readInputs() {
    const two = settings.mode === '2p';
    const out = [{ left: false, right: false, fire: false }, { left: false, right: false, fire: false }];
    if (!two) {
      out[0].left = any(['ArrowLeft', 'KeyA']); out[0].right = any(['ArrowRight', 'KeyD']);
      out[0].fire = any(FIRE_1P);
      const gp = padState(0) ; if (gp) { out[0].left ||= gp.left; out[0].right ||= gp.right; out[0].fire ||= gp.fire; }
    } else {
      out[0].left = any(['KeyA']); out[0].right = any(['KeyD']); out[0].fire = any(FIRE_P1);
      out[1].left = any(['ArrowLeft']); out[1].right = any(['ArrowRight']); out[1].fire = any(FIRE_P2);
      for (let i = 0; i < 2; i++) { const gp = padState(i); if (gp) { out[i].left ||= gp.left; out[i].right ||= gp.right; out[i].fire ||= gp.fire; } }
    }
    for (let i = 0; i < 2; i++) { out[i].left ||= touch[i].left; out[i].right ||= touch[i].right; out[i].fire ||= touch[i].fire; }
    return out;
  }
  // タッチボタン (2Pの盤面は180度回転しているので左右を入れ替える)
  document.querySelectorAll('.pad button').forEach(btn => {
    const pi = +btn.dataset.p, k = btn.dataset.k;
    const key = pi === 1 && k !== 'fire' ? (k === 'left' ? 'right' : 'left') : k;
    const set = v => { touch[pi][key] = v; btn.classList.toggle('on', v); };
    btn.addEventListener('pointerdown', e => { e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } set(true); if (k === 'fire') latch[pi] = true; audio.unlock(); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(ev, () => set(false));
    btn.addEventListener('contextmenu', e => e.preventDefault());
  });

  /* ================= audio ================= */
  const audio = (() => {
    let ac = null, master = null, sfxGain = null, musGain = null;
    function unlock() {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ac = new AC(); master = ac.createGain(); master.gain.value = 0.9; master.connect(ac.destination);
        sfxGain = ac.createGain(); sfxGain.connect(master); musGain = ac.createGain(); musGain.connect(master);
        applyVolume();
      }
      if (ac.state === 'suspended') ac.resume();
    }
    function applyVolume() {
      if (!ac) return;
      sfxGain.gain.value = settings.sound === 'off' ? 0 : 0.55;
      musGain.gain.value = settings.sound === 'all' ? 0.22 : 0;
    }
    let noiseBuf = null;
    function noise() {
      if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.6, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      const s = ac.createBufferSource(); s.buffer = noiseBuf; return s;
    }
    function tone(type, f0, f1, dur, vol, when, dest) {
      if (!ac) return;
      const t = (when || ac.currentTime);
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(dest || sfxGain); o.start(t); o.stop(t + dur + 0.02);
    }
    function nz(dur, vol, fType, f0, f1, when) {
      if (!ac) return;
      const t = when || ac.currentTime;
      const s = noise(), f = ac.createBiquadFilter(), g = ac.createGain();
      f.type = fType; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur); f.Q.value = 1.2;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(sfxGain); s.start(t); s.stop(t + dur + 0.02);
    }
    return { unlock, applyVolume, tone, nz, get ac() { return ac; }, get mus() { return musGain; } };
  })();
  const sfx = {
    throw(w, slot) { audio.nz(0.13, slot === 'normal' ? 0.16 : 0.35, 'bandpass', w === 'melon' ? 600 : 1800, w === 'melon' ? 300 : 700); },
    hit(d) { audio.tone('sine', 700 + d * 10, 160, 0.16, 0.5); audio.nz(0.06, 0.25, 'highpass', 3000, 1500); },
    block(o) { audio.tone(o === 'bamboo' ? 'triangle' : 'sine', o === 'bamboo' ? 420 : 170, o === 'bamboo' ? 300 : 90, 0.12, 0.45); audio.nz(0.07, 0.2, 'lowpass', 900, 200); },
    splash() { audio.nz(0.35, 0.5, 'lowpass', 2200, 200); for (let i = 0; i < 3; i++) audio.tone('sine', 500 + i * 160, 900 + i * 200, 0.07, 0.15, audio.ac ? audio.ac.currentTime + 0.05 + i * 0.05 : 0); },
    slip() { audio.tone('sine', 1100, 180, 0.45, 0.35); },
    plop() { audio.tone('sine', 300, 600, 0.08, 0.3); },
    crash() { audio.nz(0.3, 0.5, 'lowpass', 1500, 120); audio.tone('square', 140, 60, 0.18, 0.15); },
    round() { audio.tone('triangle', 660, 660, 0.15, 0.3); },
    go() { const t = audio.ac ? audio.ac.currentTime : 0; audio.tone('triangle', 880, 880, 0.12, 0.35, t); audio.tone('triangle', 1320, 1320, 0.25, 0.35, t + 0.1); },
    fever() { const t = audio.ac ? audio.ac.currentTime : 0; for (let i = 0; i < 4; i++) audio.tone('square', i % 2 ? 990 : 740, i % 2 ? 990 : 740, 0.1, 0.12, t + i * 0.12); },
    ko() { audio.tone('sawtooth', 520, 90, 0.5, 0.18); },
    special() { const t = audio.ac ? audio.ac.currentTime : 0; [523, 659, 784, 1047].forEach((f, i) => audio.tone('triangle', f, f, 0.14, 0.3, t + i * 0.05)); },
    win() { const t = audio.ac ? audio.ac.currentTime : 0; [523, 659, 784, 1047, 784, 1047].forEach((f, i) => audio.tone('triangle', f, f, i === 5 ? 0.5 : 0.16, 0.32, t + i * 0.13)); },
    ready() { audio.tone('sine', 1200, 1600, 0.08, 0.2); }
  };
  // かんたんBGM (ペンタトニックのマリンバ風)
  const music = (() => {
    let on = false, next = 0, stepI = 0, fever = false, timer = null;
    const mel = [0, 2, 4, 7, 4, 2, 9, 7, 0, 4, 7, 9, 7, 4, 2, 4, 2, 4, 7, 9, 12, 9, 7, 4, 7, 9, 7, 4, 2, 0, 2, -1];
    const bass = [0, 0, 9, 9, 5, 5, 7, 7];
    const base = 392;
    const semi = n => base * Math.pow(2, n / 12);
    function tick() {
      const ac = audio.ac;
      if (!on || !ac) return;
      const spb = (fever ? 0.2 : 0.26);
      while (next < ac.currentTime + 0.25) {
        const m = mel[stepI % mel.length];
        if (m >= 0) audio.tone('triangle', semi(m), semi(m), 0.18, 0.22, next, audio.mus);
        if (stepI % 4 === 0) { const b = bass[(stepI / 4) % bass.length]; audio.tone('sine', semi(b - 24), semi(b - 24), 0.4, 0.4, next, audio.mus); }
        if (stepI % 2 === 1) audio.tone('square', 2400, 1800, 0.02, 0.03, next, audio.mus);
        next += spb; stepI++;
      }
    }
    return {
      start() { if (!audio.ac) return; on = true; next = audio.ac.currentTime + 0.1; if (!timer) timer = setInterval(tick, 90); },
      stop() { on = false; },
      setFever(v) { fever = v; }
    };
  })();

  /* ================= match control ================= */
  function newMatch(attract) {
    app.attract = attract;
    fx.parts.length = 0; fx.decals.length = 0; fx.pops.length = 0; fx.banners.length = 0;
    const seed = (Math.random() * 1e9) | 0;
    if (attract) {
      const chars = Math.random() < 0.5 ? ['panda', 'sloth'] : ['sloth', 'panda'];
      app.s = G.createMatch({ chars, stage: 'random', seed, auto: [true, true] });
      app.ais = [G.createAI('hard', seed + 1), G.createAI('hard', seed + 2)];
      app.humans = [false, false];
    } else {
      app.s = G.createMatch({ chars: [settings.c0, settings.c1], stage: settings.stage, seed, auto: [true, true] });
      app.humans = [true, settings.mode === '2p'];
      app.ais = [null, settings.mode === '2p' ? null : G.createAI(settings.level, seed + 3)];
    }
    music.setFever(false);
    processEvents();
  }
  function processEvents() {
    const s = app.s; if (!s) return;
    for (const e of s.events) onEvent(e, s);
    s.events.length = 0;
  }
  function stepGame(dt) {
    const s = app.s;
    const hin = readInputs();
    app.acc += dt;
    let n = 0;
    const tap = latch.slice(); latch[0] = latch[1] = false;
    while (app.acc >= G.DT && n < 12) {
      const inp = [null, null];
      for (let i = 0; i < 2; i++) {
        if (app.humans[i]) inp[i] = n === 0 && tap[i] && !hin[i].fire ? Object.assign({}, hin[i], { fire: true }) : hin[i];
        else if (app.ais[i]) inp[i] = G.aiInput(s, i, app.ais[i], G.DT);
      }
      const lvlOf = p => !p.charging ? 0 : p.charge >= G.CHARGE2 && p.gauge >= 100 ? 2 : p.charge >= G.CHARGE1 ? 1 : 0;
      const was = s.players.map(lvlOf);
      G.step(s, inp, G.DT);
      if (!app.attract) s.players.forEach((p, i) => { if (app.humans[i]) { const l = lvlOf(p); if (l > was[i]) { if (l === 2) sfx.special(); else sfx.ready(); } } });
      processEvents();
      for (const pr of s.proj) {
        if (pr.kind === 'avocado' || pr.kind === 'banana' || pr.kind === 'fruit') { const tr = pr._tr || (pr._tr = []); tr.push([pr.x, pr.y, pr.z]); if (tr.length > 8) tr.shift(); }
      }
      app.acc -= G.DT; n++;
    }
    if (n >= 12) app.acc = 0;
    for (let i = 0; i < 2; i++) humanHeld[i] = hin[i].fire;
    // 歩きの土ぼこり
    for (const p of s.players) if (Math.abs(p.vx) > 120 && Math.random() < 0.15) addPart({ x: p.x - Math.sign(p.vx) * 14, y: 2, z: p.z + 6, vx: -p.vx * 0.15, vy: 40, vz: (Math.random() - 0.5) * 30, g: 60, life: 0.4, max: 0.4, size: 3.5, color: 'rgba(230,205,150,.8)' });
  }

  function frame(ts) {
    const now = ts / 1000;
    let dt = app.last ? now - app.last : 0;
    app.last = now;
    dt = Math.min(dt, 0.1);
    if (app.mode === 'play' || app.mode === 'menu' || app.mode === 'result') {
      app.time += dt;
      if (app.s) stepGame(dt);
      updateFx(dt);
    }
    render();
    requestAnimationFrame(frame);
  }

  /* ================= layout ================= */
  function layout() {
    const vw = document.body.clientWidth - parseFloat(getComputedStyle(document.body).paddingLeft) - parseFloat(getComputedStyle(document.body).paddingRight);
    const vh = $('app').clientHeight;
    const pad1 = $('pad1'), pad2 = $('pad2');
    const showPads = isTouch && app.mode !== 'menu';
    const two = settings.mode === '2p';
    let reserve = 0;
    const portrait = vh > vw * 0.9;
    if (showPads && portrait) reserve = two ? 2 * 92 : 92;
    let w = Math.min(vw, ((vh - reserve - (reserve ? 16 : 8)) * W) / H);
    w = Math.max(200, Math.floor(w));
    const h = Math.floor((w * H) / W);
    stageWrap.style.width = w + 'px'; stageWrap.style.height = h + 'px';
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    pxScale = (w / W) * dpr;
    const bw = Math.round(W * pxScale), bh = Math.round(H * pxScale);
    if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; bg.width = bw; bg.height = bh; bgKey = ''; buildBackground(); }
    for (const [pad, on] of [[pad1, showPads], [pad2, showPads && two]]) {
      pad.hidden = !on;
      pad.classList.toggle('overlay', on && !portrait);
      pad.classList.toggle('below', on && portrait);
      if (on && !portrait) stageWrap.appendChild(pad);
      else if (on) { if (pad === pad1) $('app').insertBefore(pad, $('rotateHint')); else $('app').insertBefore(pad, stageWrap); pad.style.width = w + 'px'; }
      if (!portrait) pad.style.width = '';
    }
    $('rotateHint').hidden = !(isTouch && portrait && app.mode === 'play');
  }
  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', () => setTimeout(layout, 200));

  /* ================= menu / UI ================= */
  function buildLogo() {
    const str = 'フルーツなげっこ';
    const cols = ['#ff5a6e', '#ffd23f', '#5fbf55', '#ff9a1f', '#3aa4ef', '#c77dff', '#ff5a6e', '#ffd23f'];
    $('logoText').innerHTML = '';
    [...str].forEach((ch, i) => {
      const sp = document.createElement('span'); sp.textContent = ch; sp.style.color = cols[i % cols.length]; sp.style.animationDelay = (i * 0.12) + 's';
      $('logoText').appendChild(sp);
    });
  }
  function drawHeadCanvas(cvs, id) {
    const c = cvs.getContext('2d');
    c.clearRect(0, 0, cvs.width, cvs.height);
    c.save(); c.scale(cvs.width / 60, cvs.height / 60);
    c.beginPath(); c.arc(30, 30, 29, 0, 7); c.clip();
    c.fillStyle = id === 'panda' ? '#ffe2e6' : '#e3f1ff'; c.fillRect(0, 0, 60, 60);
    drawHead(c, id, 30, 33, 54);
    c.restore();
  }
  function syncMenu() {
    document.querySelectorAll('.seg').forEach(seg => {
      const key = seg.dataset.set;
      seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(settings[key] === b.dataset.v)));
    });
    const two = settings.mode === '2p';
    $('lab-c1').textContent = two ? '2P (奥)' : 'CPU (奥)';
    $('lab-lv').classList.toggle('hide', two); $('seg-lv').classList.toggle('hide', two);
    $('ctrlHint').innerHTML = isTouch
      ? (two ? 'タブレットを2人ではさんで遊べます。奥の人は上側のボタンを使います。投げるのは自動です。' : '◀ ▶ で移動。投げるのは自動。「ため」を長押しして離すとため投げ。')
      : (two ? '1P: <kbd>A</kbd><kbd>D</kbd>移動 <kbd>W</kbd>ため ／ 2P: <kbd>←</kbd><kbd>→</kbd>移動 <kbd>↑</kbd>ため（投げるのは自動）'
        : '<kbd>←</kbd><kbd>→</kbd> 移動 ／ 投げるのは自動 ／ <kbd>Space</kbd> 長押しで ため投げ ／ ゲームパッドも使えます');
  }
  document.querySelectorAll('.seg').forEach(seg => {
    seg.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      settings[seg.dataset.set] = b.dataset.v;
      saveSettings(); syncMenu();
      if (seg.dataset.set === 'sound') { audio.unlock(); audio.applyVolume(); if (settings.sound === 'all') music.start(); }
    });
  });
  function showOnly(id) {
    for (const k of ['menu', 'guide', 'pause', 'result']) $(k).hidden = k !== id;
    $('pauseBtn').hidden = app.mode !== 'play';
  }
  function blurUI() { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }
  function startGame() {
    blurUI();
    audio.unlock(); audio.applyVolume(); music.start();
    app.mode = 'play';
    newMatch(false);
    showOnly(null);
    layout();
    cv.focus && cv.focus();
  }
  function toMenu() {
    app.mode = 'menu';
    newMatch(true);
    showOnly('menu');
    layout();
  }
  function togglePause() {
    blurUI();
    if (app.mode === 'play') { app.mode = 'paused'; showOnly('pause'); music.stop(); }
    else if (app.mode === 'paused') { app.mode = 'play'; showOnly(null); app.last = 0; if (settings.sound === 'all') music.start(); }
  }
  function showResult() {
    const s = app.s;
    if (!s || app.attract) return;
    app.mode = 'result';
    const w = s.matchWinner;
    const two = settings.mode === '2p';
    let title;
    if (two) title = `${w === 0 ? '1P' : '2P'} ${G.CHARS[s.players[w].char].name}の勝ち！`;
    else title = w === 0 ? 'かち！' : 'まけ…';
    $('resTitle').textContent = title;
    const rc = $('resCv').getContext('2d');
    rc.clearRect(0, 0, 320, 320);
    rc.save(); rc.translate(160, 290); rc.scale(2.6, 2.6);
    ell(rc, 0, 0, 34, 10, 0, 'rgba(0,0,0,.15)');
    drawChar(rc, s.players[w].char, true, { side: -1, arm: 2.8, armIdle: 2.6, face: 'happy', t: 1, hold: null });
    rc.restore();
    const rows = s.players.map((p, i) => {
      const lab = i === 0 ? '1P' : two ? '2P' : 'CPU';
      const acc = p.stats.shots ? Math.round((p.stats.hits / p.stats.shots) * 100) : 0;
      return `<tr><th>${lab} ${G.CHARS[p.char].name}</th><td>${p.wins}本</td><td>投げた ${p.stats.shots}</td><td>命中 ${acc}%</td><td>与ダメ ${p.stats.dmg}</td></tr>`;
    });
    $('resTbl').innerHTML = rows.join('');
    showOnly('result');
    $('pauseBtn').hidden = true;
  }
  $('startBtn').addEventListener('click', startGame);
  $('againBtn').addEventListener('click', startGame);
  $('menuBtn').addEventListener('click', toMenu);
  $('quitBtn').addEventListener('click', () => { music.stop(); toMenu(); });
  $('resumeBtn').addEventListener('click', togglePause);
  $('pauseBtn').addEventListener('click', togglePause);
  $('guideBtn').addEventListener('click', () => { buildGuide(); showOnly('guide'); $('guide').scrollTop = 0; });
  $('guideClose').addEventListener('click', () => showOnly('menu'));
  document.addEventListener('visibilitychange', () => { if (document.hidden && app.mode === 'play') togglePause(); });

  /* ================= あそびかた・キャラしょうかい (図はすべて実際の物理シミュレーションから描く) ================= */
  let guideBuilt = false;
  function fakeState(obs) {
    const s = G.createMatch({ chars: ['panda', 'sloth'], stage: 'rocks', seed: 1 });
    s.obstacles = obs.map(([type, x, z]) => { const d = G.OBST[type]; return { type, x, z, shape: d.shape, r: d.r, w: d.w, d: d.d, h: d.h, hp: d.hp || Infinity, maxHp: d.hp || Infinity, alive: true }; });
    s.phase = 'fight';
    return s;
  }
  function drawSide() {
    const cvs = $('sideCv'), c = cvs.getContext('2d');
    const w = cvs.width, h = cvs.height;
    c.clearRect(0, 0, w, h);
    const zx = z => 40 + (z / 640) * (w - 80);
    const yy = y => h - 34 - y * 0.6;
    c.fillStyle = '#e9f6ff'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#9ad46f'; c.fillRect(0, yy(0), w, h - yy(0));
    c.strokeStyle = '#3b2a20'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, yy(0)); c.lineTo(w, yy(0)); c.stroke();
    const obsList = [['rock', 220], ['log', 300], ['crate', 380], ['bamboo', 460]];
    for (const [type, z] of obsList) {
      const o = G.OBST[type];
      const ow = (o.shape === 'circle' ? o.r * 2 : o.d) / 640 * (w - 80);
      const top = Math.max(18, yy(o.h));
      c.fillStyle = { rock: '#a8a397', log: '#9a6030', crate: '#c98140', bamboo: '#6fbf4a' }[type];
      rrect(c, zx(z) - ow / 2, top, ow, yy(0) - top, 4); c.fill(); c.stroke();
      text(c, `${o.name} ${o.h}`, zx(z), Math.max(12, top - 10), 13, '#3b2a20', '#fff', 'center', FONT_BODY, 3);
    }
    // 直進
    c.strokeStyle = '#3b2a20'; c.setLineDash([6, 5]); c.lineWidth = 2.2;
    c.beginPath(); c.moveTo(zx(22), yy(G.SHOT_Y)); c.lineTo(zx(220) - 12, yy(G.SHOT_Y)); c.stroke(); c.setLineDash([]);
    text(c, '直進弾 (高さ38) → 全部で止まる', zx(30), yy(G.SHOT_Y) + 14, 12, '#3b2a20', '#fff', 'left', FONT_BODY, 3);
    const s = fakeState([]);
    const p = s.players[0];
    for (const [wk, col] of [['melon', '#e8394d'], ['peel', '#c79a00']]) {
      const pr = G.makeShots(s, p, wk, { x: 0, vx: 0 })[0];
      const pts = []; G.simulate(s, pr, { pts, dt: 1 / 120 });
      c.strokeStyle = col; c.lineWidth = 3; c.beginPath();
      pts.forEach((q, i) => { const X = zx(q[2]), Y = yy(q[1]); if (i) c.lineTo(X, Y); else c.moveTo(X, Y); }); c.stroke();
      const mid = pts[Math.floor(pts.length * 0.42)];
      text(c, G.WEAPONS[wk].name, zx(mid[2]), yy(mid[1]) - 12, 13, col, '#fff', 'center', FONT_POP, 4);
    }
    text(c, '投げる側', zx(0), h - 14, 12, '#3b2a20', null, 'center', FONT_BODY);
    text(c, '相手', zx(640), h - 14, 12, '#3b2a20', null, 'center', FONT_BODY);
    text(c, '横から見た図 (数字は高さ)', w - 12, 14, 12, '#6d5747', null, 'right', FONT_BODY);
  }
  function drawTopDiagram(cvs, charId, wkey) {
    const c = cvs.getContext('2d');
    const w = cvs.width, h = cvs.height;
    c.clearRect(0, 0, w, h);
    const s = fakeState([['rock', 0, 320]]);
    s.players[0].char = charId;
    const p = s.players[0];
    const XR = 270;
    const X = x => w / 2 + (x / XR) * (w / 2);
    const Z = z => h - 14 - (z / 650) * (h - 26);
    c.fillStyle = '#8ccf6a'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#e6c98d'; c.fillRect(0, Z(30), w, Z(-30) - Z(30)); c.fillRect(0, Z(670), w, Z(610) - Z(670));
    const rock = s.obstacles[0];
    c.lineWidth = 2;
    ell(c, X(0), Z(320), (rock.r / XR) * (w / 2), (rock.r / 650) * (h - 26), 0, '#a8a397', '#3b2a20');
    text(c, '岩', X(0), Z(320), 20, '#3b2a20', null, 'center', FONT_BODY);
    const W8 = G.WEAPONS[wkey];
    const shots = [];
    if (W8.path === 'curve') { shots.push(...G.makeShots(s, p, wkey, { x: 0, vx: 0, side: -1 }), ...G.makeShots(s, p, wkey, { x: 0, vx: 0, side: 1 })); }
    else if (W8.interval && wkey === 'storm') { for (let i = 0; i < W8.count; i++) shots.push(...G.makeShots(s, p, wkey, { x: 0, vx: 0, i })); }
    else shots.push(...G.makeShots(s, p, wkey, { x: 0, vx: 0 }));
    const col = { seed: '#2b2a2a', melon: '#e8394d', fruit: '#ff7a1f', banana: '#c99a00', peel: '#c99a00', avocado: '#2f8a2a' }[W8.kind];
    for (const pr of shots) {
      const pts = []; const res = G.simulate(s, pr, { pts, dt: 1 / 120 });
      c.lineWidth = 5; c.lineCap = 'round';
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const inside = G.obsOverlap(rock, b[0], b[2], pr.r);
        const over = inside && b[1] - pr.r * 0.5 >= rock.h;
        c.strokeStyle = col;
        c.globalAlpha = inside ? 0.35 : 1;
        c.setLineDash(over || (inside && pr.pierce) ? [7, 7] : []);
        c.beginPath(); c.moveTo(X(a[0]), Z(a[2])); c.lineTo(X(b[0]), Z(b[2])); c.stroke();
      }
      c.globalAlpha = 1; c.setLineDash([]);
      const e = pts[pts.length - 1];
      if (res.blocked && !res.out) {
        c.strokeStyle = '#e8394d'; c.lineWidth = 5; const r = 9;
        c.beginPath(); c.moveTo(X(e[0]) - r, Z(e[2]) - r); c.lineTo(X(e[0]) + r, Z(e[2]) + r); c.moveTo(X(e[0]) + r, Z(e[2]) - r); c.lineTo(X(e[0]) - r, Z(e[2]) + r); c.stroke();
      } else if (pr.lob && !res.blocked) {
        if (wkey === 'peel') { c.save(); c.translate(X(e[0]), Z(e[2])); c.scale(1, 0.6); drawItem(c, 'peel', 16, 0.4, 0); c.restore(); }
        else { c.strokeStyle = col; c.lineWidth = 4; c.setLineDash([9, 7]); c.beginPath(); c.ellipse(X(e[0]), Z(e[2]), (W8.splashR / XR) * (w / 2), (W8.splashR / 650) * (h - 26), 0, 0, 7); c.stroke(); c.setLineDash([]); }
      }
    }
    c.save(); c.translate(X(0), Z(0) + 10); c.scale(0.56, 0.56); drawChar(c, charId, false, { side: 1, arm: 2.6, armIdle: 0.3, face: 'normal', t: 1, hold: null }); c.restore();
    const note = { seeds: '中央は岩で止まる', melon: '岩の上を越える', storm: '当たった果物が岩を壊す', banana: '左右から回り込む', peel: '越えて罠になる', avocado: '岩をすり抜ける' }[wkey];
    if (note) { c.font = `800 22px ${FONT_BODY}`; const tw = c.measureText(note).width + 22; c.fillStyle = 'rgba(255,248,228,.94)'; rrect(c, 10, 10, tw, 36, 12); c.fill(); c.lineWidth = 2; c.strokeStyle = '#3b2a20'; c.stroke(); c.font = `800 22px ${FONT_BODY}`; c.fillStyle = '#3b2a20'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(note, 21, 29); }
  }
  function buildGuide() {
    if (guideBuilt) return;
    guideBuilt = true;
    drawSide();
    const og = $('obsGrid');
    const notes = { rock: '低い。ロブで越えられる。', crate: `3発で壊れて${G.OBST.crate.respawn}秒で戻る。スイカは1発で壊す。`, log: '低くて横に長い壁。', bamboo: 'とても高い。ロブも止める。透過だけが抜ける。' };
    const stormNote = `パンダの必殺はどれも1発で壊す（${G.OBST_RESPAWN}秒で戻る）。`;
    og.innerHTML = ['rock', 'crate', 'log', 'bamboo'].map(k => {
      const o = G.OBST[k];
      const size = o.shape === 'circle' ? `直径${o.r * 2}` : `幅${o.w}×奥行${o.d}`;
      return `<div class="obs"><b>${o.name}</b>　高さ${o.h}・${size}<br>${notes[k]}${stormNote}</div>`;
    }).join('');
    const cc = $('charCards');
    cc.innerHTML = '';
    const maxSpd = 860;
    const how = { normal: '自動', charge: '長押し0.6秒', special: 'ゲージMAXで長押し1.4秒' };
    const pathName = wk => {
      const w = G.WEAPONS[wk];
      const tags = [];
      if (w.path === 'straight') tags.push(w.count > 1 && !w.interval ? '拡散' : w.interval && w.sweep ? '扇状連射' : w.interval ? '連射' : '直進');
      if (w.path === 'curve') tags.push('カーブ');
      if (w.path === 'lob') tags.push('ロブ');
      if (w.pierce) tags.push('透過');
      if (w.trapLife) tags.push('罠');
      if (w.splashR) tags.push('範囲');
      return tags;
    };
    for (const id of ['panda', 'sloth']) {
      const ch = G.CHARS[id];
      const card = document.createElement('div');
      card.className = 'ccard ' + id;
      card.innerHTML = `<div class="chead"><canvas width="108" height="108" data-head="${id}"></canvas><div><h3>${ch.name}</h3><div class="meta">${ch.blurb}<br>体力${ch.hp}・移動速度${ch.speed}・当たり判定 半径${ch.R}</div></div></div><ul class="traits">${(ch.traits || []).map(([k, v]) => `<li><b>${k}</b>${v}</li>`).join('')}</ul><div class="wtitle">わざ</div><div class="wgrid"></div>`;
      const grid = card.querySelector('.wgrid');
      for (const slot of ['normal', 'charge', 'special']) {
        const wk = ch.weapons[slot], w = G.WEAPONS[wk];
        const spd = w.path === 'lob' ? Math.round(618 / w.T) : w.speed;  // ロブは水平方向の速さ
        const cnt = w.count || 1;
        const dmg = w.splashR ? `${w.dmg} (まわり${w.splashDmg})` : String(w.dmg);
        const div = document.createElement('div');
        div.className = 'wpn';
        div.innerHTML = `<canvas width="420" height="340" aria-label="${w.name}の弾道図"></canvas>
          <div class="nm">${w.name}<span class="tag how">${how[slot]}</span>${pathName(wk).map(t => `<span class="tag">${t}</span>`).join('')}</div>
          <div class="stats">
            <span>弾速</span><span class="bar"><i style="width:${(spd / maxSpd) * 100}%"></i></span><span class="v">${spd}${w.path === 'lob' ? ' (水平)' : ''}</span>
            <span>発射数</span><span class="bar"><i style="width:${(cnt / 9) * 100}%"></i></span><span class="v">${cnt}</span>
            <span>1発の威力</span><span class="bar"><i style="width:${(w.dmg / 18) * 100}%"></i></span><span class="v">${dmg}</span>
          </div>
          <div class="ds">${w.desc}</div>`;
        grid.appendChild(div);
        drawTopDiagram(div.querySelector('canvas'), id, wk);
      }
      cc.appendChild(card);
    }
    cc.querySelectorAll('canvas[data-head]').forEach(cvs => drawHeadCanvas(cvs, cvs.dataset.head));
  }

  /* ================= boot ================= */
  function boot() {
    buildLogo();
    syncMenu();
    document.querySelectorAll('canvas[data-head]').forEach(cvs => drawHeadCanvas(cvs, cvs.dataset.head));
    layout();
    newMatch(true);
    showOnly('menu');
    requestAnimationFrame(frame);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { bgKey = ''; buildBackground(); document.querySelectorAll('canvas[data-head]').forEach(cvs => drawHeadCanvas(cvs, cvs.dataset.head)); });
    window.__nagekko = { app, settings, G, startGame, toMenu, touch, keys };
  }
  if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(boot); else boot();
})();
