'use strict';
/* ==========================================================
   フルーツなげっこ — game logic (pure, DOM-free)
   座標系: x = 横 (左右), z = 奥行き (手前の1Pが z=0, 奥の2Pが z=640), y = 高さ
   判定は地面 (x,z) の2次元平面。高さ y はロブと障害物の高さ比較にだけ使う。
   ========================================================== */
const G = (function () {
  const FIELD = { halfW: 430, moveLim: 360, z0: 0, z1: 640, cz: 320 };
  const SHOT_Y = 38;     // 直進弾の高さ
  const LOB_Y0 = 56;     // ロブのリリース高さ
  const GRAV = 900;      // 重力加速度 (units/s^2)
  const INHERIT = 0.45;  // 投げた瞬間の横移動速度が弾に乗る割合
  const ROUND_TIME = 60;
  const WIN_ROUNDS = 2;
  const CHARGE1 = 0.6;   // ため撃ちに必要な長押し秒数
  const CHARGE2 = 1.4;   // 必殺に必要な長押し秒数 (ゲージ満タン時)
  const CHARGE_MOVE = 0.6; // ため中の移動速度倍率
  const DT = 1 / 120;
  const FEVER_T = 25;    // 残り25秒で弾速アップ
  const FEVER_MUL = 1.35;

  const CHARS = {
    panda: {
      id: 'panda', name: 'パンダ', speed: 250, accel: 2400, R: 30, H: 84, hp: 100,
      weapons: { normal: 'seeds', charge: 'melon', special: 'storm' },
      blurb: '見た目どおり力強い、素直なキャラ。まっすぐな攻撃で押し、必殺では障害物ごと壊す。体が大きく当たりやすい。',
      traits: [
        ['せいかく', '見た目どおり力持ちで、まっすぐな性格。体が大きいぶん当たりやすいけれど、そのぶん足が速い。'],
        ['たたかいかた', '3方向に飛ぶスイカの種（自動）と、着地点のまわりにも当たるまるごとスイカ（ため）を交互に投げて、相手を押していく。攻撃は正面に飛ぶので、相手を追いかけて正面を取ろう。'],
        ['ひっさつ', 'フルーツ乱れ投げで、じゃまな岩や竹をまとめて壊し、わざを通りやすくする。壊れた障害物は9秒で元に戻る。']
      ]
    },
    sloth: {
      id: 'sloth', name: 'ナマケモノ', speed: 235, accel: 2000, R: 25, H: 78, hp: 100,
      weapons: { normal: 'banana', charge: 'peel', special: 'avocado' },
      blurb: '頭を使い、あまり頑張らずに作戦で勝つキャラ。変化球・置き玉（罠）・透過球で守りを崩す。足は遅く、体は小さい。',
      traits: [
        ['せいかく', 'のんびり屋で、体は小さく動きもゆっくり。できるだけ頑張らずに、頭を使って勝ちたい。'],
        ['たたかいかた', 'バナナの皮（ため）を相手の通り道に置いて動きをしばり、曲がるバナナ（自動）で左右からはさみこむ。正面を取る必要はないので、相手の正面に入らないように動こう。皮は7秒で消える。'],
        ['バナナの向き', '障害物に当たらない側へ自動でふくらむ。向きは直接は選べないが、立ち位置で変えられる。弾道ガイドの点線を見て位置を合わせよう。'],
        ['ひっさつ', '障害物の後ろにかくれて、アボカドの種をすり抜けさせる。']
      ]
    }
  };

  // path: straight 直進 / curve カーブ / lob 山なり
  const WEAPONS = {
    seeds: {
      name: 'スイカの種 3連', slot: 'normal', kind: 'seed', path: 'straight',
      speed: 720, count: 3, spread: 13, dmg: 6, r: 6, cd: 0.36,
      desc: '3方向に広がる速い種。1発は弱いが横幅をカバーする。'
    },
    melon: {
      name: 'まるごとスイカ', slot: 'charge', kind: 'melon', path: 'lob',
      T: 1.2, dmg: 18, direct: 26, splashR: 80, splashDmg: 9, r: 18,
      desc: '高く山なりに飛ぶ。低い障害物を越え、着地で果汁が飛び散る。竹には当たる。'
    },
    storm: {
      name: 'フルーツ乱れ投げ', slot: 'special', kind: 'fruit', path: 'straight',
      speed: 640, count: 9, sweep: 20, interval: 0.05, dmg: 6, r: 10,
      desc: '9個の果物を扇状にばらまく。障害物に当たった果物は、その障害物を壊してその場で消える（障害物は9秒で戻る）。'
    },
    banana: {
      name: 'バナナブーメラン', slot: 'normal', kind: 'banana', path: 'curve',
      speed: 520, bow: 115, dmg: 9, r: 11, cd: 0.42,
      desc: '横にふくらんで戻ってくる。目の前の障害物を回り込む。障害物に当たらない側を自動で選んでふくらむ。'
    },
    peel: {
      name: 'バナナの皮', slot: 'charge', kind: 'peel', path: 'lob',
      T: 0.9, dmg: 5, stun: 0.75, r: 14, trapLife: 7, maxTraps: 2,
      desc: '相手の通り道に落ちて罠になる(最大2枚)。踏むとすべって少し動けない。'
    },
    avocado: {
      name: 'アボカドの種', slot: 'special', kind: 'avocado', path: 'straight',
      speed: 860, count: 3, interval: 0.12, dmg: 9, r: 10, pierce: true,
      desc: '超高速の3連射。障害物をすり抜ける(透過)。'
    }
  };

  // 障害物: 高さ h が直進弾の高さ(38)より高いので直進は止まる。ロブは高さで判定。
  const OBST_RESPAWN = 9; // 壊れた障害物が元に戻るまでの秒数 (木箱以外もパンダの必殺で壊れる)
  const OBST = {
    rock: { name: '岩', shape: 'circle', r: 34, h: 46 },
    bamboo: { name: '竹', shape: 'circle', r: 20, h: 270 },
    crate: { name: '木箱', shape: 'rect', w: 62, d: 52, h: 58, hp: 3, respawn: 9 },
    log: { name: '丸太', shape: 'rect', w: 150, d: 30, h: 42 }
  };

  // ステージは片側だけ定義し、中心 (0, 320) まわりの点対称で複製する (どちらの陣地から見ても同じ地形)
  const STAGES = [
    {
      id: 'bamboo', name: '竹林', desc: '高い竹はロブも止める壁。竹の列の後ろは安全地帯。',
      half: [['bamboo', -150, 215], ['bamboo', 150, 250], ['rock', -290, 300]],
      center: [['rock', 0, 320]]
    },
    {
      id: 'orchard', name: '果樹園', desc: '木箱は3発で壊れ、9秒で元に戻る。2段重ねの列は崩しにくい。',
      half: [['crate', -210, 222], ['crate', -210, 286], ['crate', 100, 214]],
      center: [['bamboo', 0, 320]]
    },
    {
      id: 'rocks', name: '岩場', desc: '低い岩が点在。ロブは全部越えられる。',
      half: [['rock', -270, 230], ['rock', -100, 268], ['rock', 85, 205]],
      center: []
    },
    {
      id: 'logs', name: '丸太橋', desc: '横に長い丸太の壁。端からの斜め投げが鍵。',
      half: [['log', -180, 245]],
      center: [['bamboo', 0, 320]]
    }
  ];

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  function buildObstacles(stage) {
    const list = [];
    const add = (type, x, z) => {
      const d = OBST[type];
      list.push({
        type, x, z, shape: d.shape, r: d.r, w: d.w, d: d.d, h: d.h,
        hp: d.hp || Infinity, maxHp: d.hp || Infinity, alive: true, respawnT: 0, shake: 0, pop: 0
      });
    };
    for (const [t, x, z] of stage.half) { add(t, x, z); add(t, -x, FIELD.z1 - z); }
    for (const [t, x, z] of stage.center) add(t, x, z);
    return list;
  }

  // autoThrow: 人間のプレイヤーは通常投げが自動で出て、ボタンは「ため」専用になる
  function newPlayer(idx, charId, autoThrow) {
    return {
      idx, char: charId, autoThrow: !!autoThrow, x: 0, z: idx === 0 ? FIELD.z0 : FIELD.z1, dir: idx === 0 ? 1 : -1,
      vx: 0, hp: CHARS[charId].hp, gauge: 0, cd: 0, charging: false, charge: 0, firePrev: false,
      stun: 0, hitT: 0, throwT: 0, burst: null, wins: 0, curveAlt: 1, moveIn: 0, ko: false,
      stats: { shots: 0, hits: 0, dmg: 0 }
    };
  }

  function createMatch(opts) {
    const s = {
      // オート投げは人間もCPUも全員 (シミュレーションで手動と比べるときだけ auto:[false,false] を渡す)
      t: 0, players: [newPlayer(0, opts.chars[0], (opts.auto || [true, true])[0]), newPlayer(1, opts.chars[1], (opts.auto || [true, true])[1])],
      proj: [], traps: [], obstacles: [], events: [], round: 0, phase: 'intro', phaseT: 0,
      timer: ROUND_TIME, stageOpt: opts.stage || 'random', stage: null, rng: mulberry32(opts.seed || 1),
      nextId: 1, roundWinner: -1, matchWinner: -1, noHit: false, obsVer: 0, lastStage: null
    };
    startRound(s);
    return s;
  }

  function pickStage(s) {
    if (s.stageOpt !== 'random') return STAGES.find(st => st.id === s.stageOpt) || STAGES[0];
    let st;
    do { st = STAGES[Math.floor(s.rng() * STAGES.length)]; } while (STAGES.length > 1 && st === s.lastStage);
    s.lastStage = st;
    return st;
  }

  function startRound(s) {
    s.round++;
    for (const p of s.players) {
      const c = CHARS[p.char];
      Object.assign(p, {
        x: 0, vx: 0, hp: c.hp, cd: 0.3, charging: false, charge: 0, stun: 0, hitT: 0,
        throwT: 0, burst: null, ko: false, moveIn: 0
      });
      p.gauge = Math.min(p.gauge, 50); // 必殺ゲージは半分まで持ち越し
    }
    s.proj.length = 0; s.traps.length = 0;
    s.stage = pickStage(s);
    s.obstacles = buildObstacles(s.stage);
    s.obsVer++;
    s.phase = 'intro'; s.phaseT = 2.4; s.timer = ROUND_TIME; s.noHit = false; s.roundWinner = -1;
    s.events.push({ type: 'round', round: s.round, stage: s.stage.name });
  }

  /* ---------- projectiles ---------- */
  function makeShots(s, p, wkey, opt) {
    const w = WEAPONS[wkey];
    const o = s.players[1 - p.idx];
    const dir = p.dir;
    const x0 = opt && opt.x !== undefined ? opt.x : p.x;
    const vxP = opt && opt.vx !== undefined ? opt.vx : p.vx;
    const z0 = p.z + dir * 22;
    const inh = vxP * INHERIT;
    const fm = s.timer <= FEVER_T && s.phase === 'fight' ? FEVER_MUL : 1;
    const base = {
      owner: p.idx, w: wkey, kind: w.kind, x: x0, z: z0, y: SHOT_Y, vx: inh, vy: 0, vz: 0, ax: 0, g: 0,
      r: w.r, dmg: w.dmg, pierce: !!w.pierce, lob: false, age: 0, alive: true, targetZ: o.z,
      spin: 0, fruit: 0, inObs: false, landX: null
    };
    const out = [];
    if (w.path === 'straight') {
      let angs;
      if (wkey === 'seeds') angs = [-w.spread, 0, w.spread];
      else if (wkey === 'storm') {
        const i = opt && opt.i || 0;
        angs = [-w.sweep + (2 * w.sweep * i) / (w.count - 1)];
      } else angs = [0];
      for (const a of angs) {
        const r = (a * Math.PI) / 180;
        const pr = Object.assign({}, base);
        pr.vx = Math.sin(r) * w.speed * fm + inh;
        pr.vz = Math.cos(r) * w.speed * fm * dir;
        out.push(pr);
      }
    } else if (w.path === 'curve') {
      const side = (opt && opt.side) || 1;
      const dist = Math.abs(o.z - z0);
      const T = dist / (w.speed * fm);
      const pr = Object.assign({}, base);
      pr.vx = (side * 4 * w.bow) / T + inh;
      pr.ax = (-side * 8 * w.bow) / (T * T);
      pr.vz = w.speed * fm * dir;
      pr.side = side;
      out.push(pr);
    } else if (w.path === 'lob') {
      const T = w.T / fm;
      const pr = Object.assign({}, base);
      pr.lob = true; pr.g = GRAV * fm * fm; pr.y = LOB_Y0;
      pr.vz = (o.z - z0) / T;
      pr.vy = (pr.g * T * T / 2 - LOB_Y0) / T;
      out.push(pr);
    }
    return out;
  }

  function obsOverlap(o, x, z, r) {
    if (o.shape === 'circle') {
      const dx = x - o.x, dz = z - o.z, rr = o.r + r;
      return dx * dx + dz * dz < rr * rr;
    }
    return Math.abs(x - o.x) < o.w / 2 + r && Math.abs(z - o.z) < o.d / 2 + r;
  }

  // 弾道シミュレーション (AI・ガイド・着地マーカー用)。実際の更新と同じ式を使う。
  function simulate(s, pr0, opts) {
    const pr = { x: pr0.x, y: pr0.y, z: pr0.z, vx: pr0.vx, vy: pr0.vy, vz: pr0.vz, ax: pr0.ax, g: pr0.g };
    const tz = pr0.targetZ;
    const pts = opts && opts.pts;
    const dt = (opts && opts.dt) || 1 / 60;
    const maxT = (opts && opts.maxT) || 3;
    let t = 0;
    if (pts) pts.push([pr.x, pr.y, pr.z]);
    while (t < maxT) {
      const pz = pr.z, px = pr.x;
      pr.vx += pr.ax * dt; pr.vy -= pr.g * dt;
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.z += pr.vz * dt; t += dt;
      if (pts) pts.push([pr.x, Math.max(0, pr.y), pr.z]);
      if (!pr0.pierce) {
        for (const o of s.obstacles) {
          if (o.alive && pr.y - pr0.r * 0.5 < o.h && obsOverlap(o, pr.x, pr.z, pr0.r)) {
            return { blocked: true, t, x: pr.x, z: pr.z, obs: o };
          }
        }
      }
      if (pr0.lob) {
        if (pr.y <= 0 && t > 0.2) return { blocked: false, t, x: pr.x, z: pr.z, land: true };
      } else if ((pz - tz) * (pr.z - tz) <= 0) {
        const f = (tz - pz) / (pr.z - pz || 1e-6);
        return { blocked: false, t: t - dt + f * dt, x: px + (pr.x - px) * f, z: tz };
      }
      if (pr.z < -200 || pr.z > 840 || Math.abs(pr.x) > 700) return { blocked: true, t, x: pr.x, z: pr.z, out: true };
    }
    return { blocked: true, t, x: pr.x, z: pr.z, out: true };
  }

  function spawn(s, p, shots) {
    for (const pr of shots) {
      pr.id = s.nextId++;
      pr.spin = s.rng() * 6.28;
      pr.fruit = Math.floor(s.rng() * 6);
      if (pr.lob) {
        const res = simulate(s, pr, { dt: 1 / 120 });
        pr.landX = res.blocked ? null : res.x;
      }
      s.proj.push(pr);
    }
    p.stats.shots += shots.length;
  }

  // カーブの向き: オート投げでは投げる瞬間を選べないので、障害物に当たらない側を自動で選ぶ。
  // 両側とも通る/通らないときは左右交互。手動のときは移動中の向き、止まっていれば左右交互。
  function curveSide(s, p, wkey, commit) {
    if (p.autoThrow) {
      const ok = [-1, 1].map(sd => !simulate(s, makeShots(s, p, wkey, { side: sd })[0]).blocked);
      if (ok[0] !== ok[1]) return ok[0] ? -1 : 1;
    } else if (p.moveIn) return p.moveIn;
    const sd = p.curveAlt;
    if (commit) p.curveAlt = -p.curveAlt;
    return sd;
  }

  function fireWeapon(s, p, slot) {
    const wkey = CHARS[p.char].weapons[slot];
    const w = WEAPONS[wkey];
    if (w.interval) {
      p.burst = { wkey, i: 0, t: 0, n: w.count };
      p.cd = w.interval * w.count + 0.3;
    } else {
      let side = 0;
      if (w.path === 'curve') side = curveSide(s, p, wkey, true);
      spawn(s, p, makeShots(s, p, wkey, { side }));
      p.cd = slot === 'normal' ? w.cd : 0.45;
    }
    p.throwT = 0.28;
    s.events.push({ type: 'throw', p: p.idx, w: wkey, slot });
  }

  /* ---------- damage ---------- */
  function damage(s, tgt, amount, ownerIdx, kind, x, y, z) {
    if (s.noHit || tgt.ko) return;
    tgt.hp = Math.max(0, tgt.hp - amount);
    tgt.hitT = 0.4;
    const own = s.players[ownerIdx];
    own.gauge = Math.min(100, own.gauge + amount * 1.3);
    tgt.gauge = Math.min(100, tgt.gauge + amount * 0.9);
    own.stats.hits++; own.stats.dmg += amount;
    s.events.push({ type: 'hit', p: tgt.idx, dmg: amount, kind, x, y, z });
    if (tgt.hp <= 0) { tgt.ko = true; tgt.charging = false; tgt.burst = null; }
  }

  function slip(s, p, ownerIdx, dmg, how) {
    p.stun = WEAPONS.peel.stun;
    p.charging = false; p.charge = 0;
    if (Math.abs(p.vx) < 120) p.vx = (p.vx >= 0 ? 1 : -1) * 160;
    s.events.push({ type: 'slip', p: p.idx, x: p.x, z: p.z, how });
    damage(s, p, dmg, ownerIdx, 'peel', p.x, 10, p.z);
  }

  function landLob(s, pr) {
    const tgt = s.players[1 - pr.owner];
    const R = CHARS[tgt.char].R;
    const d = Math.abs(pr.x - tgt.x);
    const w = WEAPONS[pr.w];
    if (pr.w === 'melon') {
      s.events.push({ type: 'splash', kind: 'melon', x: pr.x, z: pr.z, owner: pr.owner });
      if (d < R + w.direct) damage(s, tgt, w.dmg, pr.owner, 'melon', tgt.x, 40, tgt.z);
      else if (d < R * 0.5 + w.splashR) damage(s, tgt, w.splashDmg, pr.owner, 'melon', tgt.x, 40, tgt.z);
    } else if (pr.w === 'peel') {
      if (d < R + 12 && tgt.stun <= 0 && !s.noHit) slip(s, tgt, pr.owner, w.dmg, 'direct');
      else if (Math.abs(pr.x) < FIELD.moveLim + 30) {
        const mine = s.traps.filter(t => t.owner === pr.owner);
        if (mine.length >= w.maxTraps) {
          const old = mine[0];
          s.traps.splice(s.traps.indexOf(old), 1);
          s.events.push({ type: 'trapGone', x: old.x, z: old.z });
        }
        s.traps.push({ id: s.nextId++, owner: pr.owner, x: pr.x, z: tgt.z, life: w.trapLife, age: 0 });
        s.events.push({ type: 'trapSet', x: pr.x, z: tgt.z });
      }
    }
    pr.alive = false;
  }

  function updateProjectiles(s, dt) {
    for (const pr of s.proj) {
      if (!pr.alive) continue;
      pr.vx += pr.ax * dt; pr.vy -= pr.g * dt;
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.z += pr.vz * dt; pr.age += dt;
      pr.spin += dt * (pr.kind === 'banana' ? 16 : pr.kind === 'melon' ? 4 : 9);
      // 障害物
      let inObs = false;
      for (const o of s.obstacles) {
        if (!o.alive) continue;
        if (pr.y - pr.r * 0.5 < o.h && obsOverlap(o, pr.x, pr.z, pr.r)) {
          if (pr.pierce) { inObs = true; continue; }
          pr.alive = false;
          o.shake = 0.25;
          // パンダの必殺 (フルーツ乱れ投げ) は、どの障害物も1発で壊す。果物はその場で消える。
          if (pr.w === 'storm') o.hp = 0;
          else if (o.maxHp !== Infinity) o.hp -= pr.w === 'melon' ? 3 : 1;
          if (o.hp <= 0) {
            o.alive = false; o.respawnT = OBST[o.type].respawn || OBST_RESPAWN; s.obsVer++;
            s.events.push({ type: 'break', x: o.x, z: o.z, obs: o });
          }
          s.events.push({ type: 'block', kind: pr.kind, x: pr.x, y: pr.y, z: pr.z, obs: o.type, owner: pr.owner });
          if (pr.w === 'melon') s.events.push({ type: 'splash', kind: 'melon', x: pr.x, z: pr.z, y: pr.y, air: true });
          break;
        }
      }
      if (!pr.alive) continue;
      if (pr.pierce && inObs && !pr.inObs) s.events.push({ type: 'phase', x: pr.x, y: pr.y, z: pr.z });
      pr.inObs = inObs;
      // キャラ
      const tgt = s.players[1 - pr.owner];
      if (pr.lob) {
        if (pr.y <= 0 && pr.age > 0.2) landLob(s, pr);
      } else if (!s.noHit && !tgt.ko) {
        const c = CHARS[tgt.char];
        if (Math.abs(pr.z - tgt.z) < pr.r + 12 && Math.abs(pr.x - tgt.x) < pr.r + c.R && pr.y < c.H) {
          pr.alive = false;
          damage(s, tgt, pr.dmg, pr.owner, pr.kind, pr.x, pr.y, pr.z);
        }
      }
      if (pr.z < -220 || pr.z > 860 || Math.abs(pr.x) > 720) pr.alive = false;
    }
    if (s.proj.some(p => !p.alive)) s.proj = s.proj.filter(p => p.alive);
  }

  function updateObstacles(s, dt) {
    for (const o of s.obstacles) {
      o.shake = Math.max(0, o.shake - dt);
      o.pop = Math.max(0, o.pop - dt);
      if (!o.alive) {
        o.respawnT -= dt;
        if (o.respawnT <= 0 && !s.proj.some(pr => obsOverlap(o, pr.x, pr.z, pr.r))) {
          o.alive = true; o.hp = o.maxHp; o.pop = 0.4; s.obsVer++;
          s.events.push({ type: 'respawn', x: o.x, z: o.z });
        }
      }
    }
  }

  function updateTraps(s, dt) {
    for (const t of s.traps) { t.life -= dt; t.age += dt; }
    for (const p of s.players) {
      if (p.stun > 0 || p.ko) continue;
      const R = CHARS[p.char].R;
      for (const t of s.traps) {
        if (t.owner === p.idx || t.life <= 0 || t.age < 0.15) continue;
        if (Math.abs(t.z - p.z) < 5 && Math.abs(t.x - p.x) < R * 0.5 + 12) {
          t.life = 0;
          slip(s, p, t.owner, WEAPONS.peel.dmg, 'trap');
          break;
        }
      }
    }
    if (s.traps.some(t => t.life <= 0)) s.traps = s.traps.filter(t => t.life > 0);
  }

  /* ---------- players ---------- */
  function updatePlayer(s, p, inp, dt, canAct) {
    const c = CHARS[p.char];
    const fire = !!(inp && inp.fire) && canAct;
    let dirIn = canAct && inp ? (inp.right ? 1 : 0) - (inp.left ? 1 : 0) : 0;
    if (p.ko) dirIn = 0;
    p.moveIn = dirIn;
    if (p.stun > 0) {
      p.stun -= dt;
      p.vx *= Math.pow(0.08, dt);
      p.charging = false; p.charge = 0;
    } else {
      const maxV = c.speed * (p.charging && p.charge > 0.12 ? CHARGE_MOVE : 1);
      const target = dirIn * maxV;
      const a = c.accel * dt;
      p.vx += clamp(target - p.vx, -a, a);
      if (canAct && !p.ko) {
        const pressed = fire && !p.firePrev;
        const released = !fire && p.firePrev;
        if (pressed) {
          // オート投げのときは、押してもふつうの投げは出さず、ためだけを始める
          if (!p.autoThrow && p.cd <= 0 && !p.burst) fireWeapon(s, p, 'normal');
          p.charging = true; p.charge = 0;
        }
        if (fire && p.charging) p.charge += dt;
        if (released && p.charging) {
          if (!p.burst && p.charge >= CHARGE2 && p.gauge >= 100) { p.gauge = 0; fireWeapon(s, p, 'special'); }
          else if (!p.burst && p.charge >= CHARGE1) fireWeapon(s, p, 'charge');
          p.charging = false; p.charge = 0;
        }
        // オート投げ: ため中でなければ、投げられるようになるたびに自動で投げる
        if (p.autoThrow && !p.charging && p.cd <= 0 && !p.burst) fireWeapon(s, p, 'normal');
      } else { p.charging = false; p.charge = 0; }
    }
    p.firePrev = fire && p.stun <= 0;
    p.x += p.vx * dt;
    if (p.x > FIELD.moveLim) { p.x = FIELD.moveLim; p.vx = Math.min(0, p.vx); }
    if (p.x < -FIELD.moveLim) { p.x = -FIELD.moveLim; p.vx = Math.max(0, p.vx); }
    p.cd -= dt; p.hitT -= dt; p.throwT -= dt;
    if (p.burst) {
      p.burst.t -= dt;
      while (p.burst && p.burst.t <= 0) {
        spawn(s, p, makeShots(s, p, p.burst.wkey, { i: p.burst.i }));
        p.throwT = 0.12;
        s.events.push({ type: 'throw', p: p.idx, w: p.burst.wkey, slot: 'special', burst: true });
        p.burst.i++;
        if (p.burst.i >= p.burst.n) p.burst = null;
        else p.burst.t += WEAPONS[p.burst.wkey].interval;
      }
    }
  }

  function step(s, inputs, dt) {
    s.t += dt; s.phaseT -= dt;
    const fight = s.phase === 'fight';
    for (const p of s.players) updatePlayer(s, p, inputs[p.idx], dt, fight);
    updateProjectiles(s, dt);
    updateTraps(s, dt);
    updateObstacles(s, dt);
    if (s.phase === 'intro') {
      if (s.phaseT <= 0) { s.phase = 'fight'; s.events.push({ type: 'go' }); }
    } else if (s.phase === 'fight') {
      const before = s.timer;
      s.timer -= dt;
      if (before > FEVER_T && s.timer <= FEVER_T) s.events.push({ type: 'fever' });
      const [a, b] = s.players;
      const ka = a.hp <= 0, kb = b.hp <= 0;
      if (ka || kb || s.timer <= 0) {
        let w = -1;
        if (ka && !kb) w = 1; else if (kb && !ka) w = 0;
        else if (!ka && !kb) {
          const ra = a.hp / CHARS[a.char].hp, rb = b.hp / CHARS[b.char].hp;
          w = ra > rb ? 0 : rb > ra ? 1 : -1;
        }
        s.roundWinner = w;
        if (w >= 0) s.players[w].wins++;
        s.phase = 'roundEnd'; s.phaseT = 3.0; s.noHit = true;
        for (const p of s.players) { p.charging = false; p.burst = null; }
        s.events.push({ type: 'roundEnd', winner: w, ko: ka || kb, timeUp: !ka && !kb });
      }
    } else if (s.phase === 'roundEnd') {
      if (s.phaseT <= 0) {
        const mw = s.players.findIndex(p => p.wins >= WIN_ROUNDS);
        if (mw >= 0) { s.phase = 'matchEnd'; s.matchWinner = mw; s.phaseT = 0; s.events.push({ type: 'matchEnd', winner: mw }); }
        else startRound(s);
      }
    }
  }

  /* ---------- 弾道ガイド (人間プレイヤー用) ---------- */
  function guide(s, p, fireHeld) {
    const ws = CHARS[p.char].weapons;
    let slot = 'normal';
    if (fireHeld && p.charging) {
      if (p.charge >= CHARGE2 && p.gauge >= 100) slot = 'special';
      else if (p.charge >= CHARGE1 * 0.5) slot = 'charge';
    }
    const wkey = ws[slot];
    const w = WEAPONS[wkey];
    let side = 0;
    if (w.path === 'curve') side = curveSide(s, p, wkey, false);
    const shots = makeShots(s, p, wkey, { side, i: (w.count - 1) / 2 });
    const pick = shots.length === 3 ? [shots[0], shots[1], shots[2]] : [shots[0]];
    return {
      slot, wkey, paths: pick.map(pr => {
        const pts = [];
        const res = simulate(s, pr, { pts, dt: 1 / 60 });
        return { pts, res, lob: pr.lob };
      })
    };
  }

  /* ==========================================================
     CPU AI — 実際の物理で弾道を先読みして、よける・狙う
     ========================================================== */
  // easy=やさしい, normal=ふつう, hard=つよい, veryhard=とてもつよい
  // CPUもオート投げなので、ふつうの投げのタイミングは決めない。強さの差は位置取り・よけ方・ため投げの使い方で出る。
  // (fireMin と idle は、シミュレーションで手動投げのCPUと比べるときだけ使う)
  const AI_LEVELS = {
    easy: { think: 1.00, react: 1.00, notice: 0.05, aimErr: 220, fireMin: 0.30, lead: 0.0, charge: 0.05, idle: 0.10, wD: 0.4 },
    normal: { think: 0.42, react: 0.45, notice: 0.35, aimErr: 60, fireMin: 0.25, lead: 0.0, charge: 0.25, idle: 0.20, wD: 1.4 },
    hard: { think: 0.24, react: 0.30, notice: 0.55, aimErr: 28, fireMin: 0.35, lead: 0.5, charge: 0.40, idle: 0.08, wD: 1.8 },
    veryhard: { think: 0.14, react: 0.22, notice: 0.68, aimErr: 12, fireMin: 0.42, lead: 0.85, charge: 0.55, idle: 0.04, wD: 2.1 }
  };

  function createAI(level, seed) {
    return {
      lvl: AI_LEVELS[level] || AI_LEVELS.normal, rng: mulberry32(seed || 7), thinkT: 0, targetX: 0,
      notice: new Map(), pred: new Map(), cache: null, plan: null, fireOut: false, aimNoise: 0,
      sideHold: 0, util: -1e9
    };
  }

  // 候補位置ごと・武器ごとの到達点表 (障害物の状態が変わったときだけ作り直す)
  function shotTable(s, p, ai) {
    const key = s.obsVer + ':' + s.round + ':' + p.char;
    if (ai.cache && ai.cache.key === key) return ai.cache;
    const xs = [];
    for (let x = -FIELD.moveLim; x <= FIELD.moveLim + 1; x += 30) xs.push(x);
    const ws = CHARS[p.char].weapons;
    const table = xs.map(x => {
      const row = {};
      for (const slot of ['normal', 'charge', 'special']) {
        const wkey = ws[slot];
        const w = WEAPONS[wkey];
        const opts = [];
        if (w.path === 'curve') {
          for (const side of [-1, 1]) {
            const r = makeShots(s, p, wkey, { x, vx: 0, side }).map(pr => simulate(s, pr));
            opts.push({ side, res: r });
          }
        } else if (w.interval) {
          const r = [];
          for (let i = 0; i < w.count; i++) {
            for (const pr of makeShots(s, p, wkey, { x, vx: 0, i })) {
              const q = simulate(s, pr); q.t += i * w.interval; r.push(q);
            }
          }
          opts.push({ side: 0, res: r });
        } else {
          opts.push({ side: 0, res: makeShots(s, p, wkey, { x, vx: 0 }).map(pr => simulate(s, pr)) });
        }
        row[slot] = opts;
      }
      return row;
    });
    ai.cache = { key, xs, table };
    return ai.cache;
  }

  function hitValue(res, wkey, oPredFn, oR, trapF) {
    if (trapF === undefined) trapF = 1;
    const w = WEAPONS[wkey];
    let v = 0;
    for (const r of res) {
      if (r.blocked) continue;
      const ox = oPredFn(r.t);
      const d = Math.abs(r.x - ox);
      // 到達が遅い弾ほどよけられやすい
      const speedF = clamp(1.3 - r.t * 0.55, 0.25, 1);
      if (wkey === 'melon') {
        if (d < oR + w.direct) v += w.dmg * 0.5 * speedF; else if (d < oR * 0.5 + w.splashR) v += w.splashDmg * 0.5 * speedF;
      } else if (wkey === 'peel') {
        v += (d < oR + 12 ? 7 : d < 70 ? 2.5 : 0.8) * speedF * trapF; // 罠としての価値
      } else {
        const rad = oR + w.r;
        const f = clamp(1 - Math.max(0, d - rad * 0.6) / (rad * 1.1), 0, 1);
        v += w.dmg * f * speedF;
      }
    }
    return v;
  }

  function aiThink(s, idx, ai) {
    const L = ai.lvl;
    const p = s.players[idx], o = s.players[1 - idx];
    const cp = CHARS[p.char], co = CHARS[o.char];
    const rng = ai.rng;
    // 1) 脅威の列挙
    const threats = [];
    for (const pr of s.proj) {
      if (pr.owner === idx || !pr.alive) continue;
      if (pr.age < L.react) continue;
      if (!ai.notice.has(pr.id)) ai.notice.set(pr.id, rng() < (pr.lob ? Math.min(0.97, L.notice + 0.2) : L.notice));
      if (!ai.notice.get(pr.id)) continue;
      let pd = ai.pred.get(pr.id);
      if (!pd) {
        const r = simulate(s, pr, { maxT: 3 });
        pd = { blocked: r.blocked, tAbs: s.t + r.t, x: r.x };
        ai.pred.set(pr.id, pd);
      }
      if (pd.blocked) continue;
      const tArr = pd.tAbs - s.t;
      if (tArr < -0.05) continue;
      const w = WEAPONS[pr.w];
      let rad, dmg;
      if (pr.w === 'melon') { rad = cp.R * 0.5 + w.splashR; dmg = 13; }
      else if (pr.w === 'peel') { rad = cp.R + 16; dmg = 14; }
      else { rad = cp.R + pr.r; dmg = pr.dmg; }
      threats.push({ t: Math.max(0, tArr), x: pd.x, rad, dmg });
    }
    if (ai.notice.size > 400) { ai.notice.clear(); ai.pred.clear(); }
    const traps = s.traps.filter(t => t.owner !== idx && Math.abs(t.z - p.z) < 5);
    // 2) 相手の次の一投で狙われやすい位置
    const expo = [];
    if (o.cd < 0.5 && !o.ko) {
      const ow = CHARS[o.char].weapons.normal;
      const sides = WEAPONS[ow].path === 'curve' ? [-1, 1] : [0];
      for (const side of sides) for (const pr of makeShots(s, o, ow, { side })) {
        const r = simulate(s, pr);
        if (!r.blocked) expo.push(r.x);
      }
    }
    // 3) 候補位置の評価
    const tab = shotTable(s, p, ai);
    const charging = p.charging && p.charge > 0.12;
    const spd = cp.speed * (charging ? CHARGE_MOVE : 1);
    ai.aimNoise = (rng() * 2 - 1) * L.aimErr;
    const oPred = t => clamp(o.x + o.vx * t * L.lead + ai.aimNoise, -FIELD.moveLim, FIELD.moveLim);
    const allowCharge = rng() < L.charge;
    const myTraps = s.traps.filter(t => t.owner === idx).length;
    const trapF = myTraps >= WEAPONS.peel.maxTraps ? 0.3 : myTraps === 1 ? 0.7 : 1;
    let best = null;
    for (let k = 0; k < tab.xs.length; k++) {
      const xc = tab.xs[k];
      const dist = Math.abs(xc - p.x), sg = Math.sign(xc - p.x);
      const posAt = t => p.x + sg * Math.min(dist, spd * Math.max(0, t - 0.04));
      let danger = 0;
      for (const th of threats) {
        const d = Math.abs(posAt(th.t) - th.x);
        const m = 16;
        if (d < th.rad + m) danger += th.dmg * clamp((th.rad + m - d) / m, 0, 1) * (th.t < 1.2 ? 1 : 0.6);
      }
      for (const t of traps) {
        const lo = Math.min(p.x, xc), hi = Math.max(p.x, xc);
        if (t.x > lo - 30 && t.x < hi + 30) danger += 16;
      }
      let ex = 0;
      for (const ax of expo) if (Math.abs(xc - ax) < cp.R + 14) ex += 1;
      // 攻撃価値
      let atk = 0, atkSlot = 'normal', atkSide = 0;
      const row = tab.table[k];
      for (const slot of ['normal', 'charge', 'special']) {
        if (slot === 'special' && p.gauge < 100) continue;
        if (slot === 'charge' && !allowCharge) continue;
        for (const opt of row[slot]) {
          let v = hitValue(opt.res, CHARS[p.char].weapons[slot], oPred, co.R, trapF);
          if (slot === 'normal') v *= p.cd > 0.25 ? 0.6 : 1;
          if (slot === 'charge') v *= 0.6;
          if (slot === 'special') v *= 0.9;
          if (v > atk) { atk = v; atkSlot = slot; atkSide = opt.side; }
        }
      }
      const travel = (dist / cp.speed) * 3;
      const wall = Math.max(0, Math.abs(xc) - 250) / 110 * 2.5;
      const u = atk - danger * L.wD - ex * 2.2 - travel - wall + (xc === ai.targetX ? 1.2 : 0);
      if (!best || u > best.u) best = { x: xc, u, atk, atkSlot, atkSide, danger };
    }
    // 至近の脅威がないときは少しだけゆらぎを入れる (棒立ち防止)
    if (best.danger < 0.5 && rng() < 0.12) best.x = clamp(best.x + (rng() * 2 - 1) * 45, -FIELD.moveLim, FIELD.moveLim);
    ai.targetX = best.x;
    ai.best = best;
    // ため撃ち計画
    if (!ai.plan && !p.burst && best.atkSlot !== 'normal' && best.danger < 4) {
      ai.plan = { slot: best.atkSlot, side: best.atkSide, start: s.t };
    }
    ai.sideHold = best.atkSlot === 'normal' ? best.atkSide : 0;
  }

  // 現在位置・現在速度で今投げたらどうなるか
  function evalNow(s, p, o, slot, side, ai) {
    const wkey = CHARS[p.char].weapons[slot];
    const w = WEAPONS[wkey];
    const res = [];
    const n = w.interval ? w.count : 1;
    for (let i = 0; i < n; i++) {
      for (const pr of makeShots(s, p, wkey, { side, i, x: p.x + p.vx * (w.interval ? i * w.interval : 0) })) {
        const r = simulate(s, pr); if (w.interval) r.t += i * w.interval; res.push(r);
      }
    }
    const L = ai.lvl;
    const oPred = t => clamp(o.x + o.vx * t * L.lead + ai.aimNoise * 0.5, -FIELD.moveLim, FIELD.moveLim);
    return hitValue(res, wkey, oPred, CHARS[o.char].R);
  }

  function aiInput(s, idx, ai, dt) {
    const out = { left: false, right: false, fire: false };
    const p = s.players[idx], o = s.players[1 - idx];
    if (s.phase !== 'fight' || p.ko) { ai.plan = null; ai.fireOut = false; return out; }
    ai.thinkT -= dt;
    if (ai.thinkT <= 0) {
      ai.thinkT = ai.lvl.think * (0.75 + 0.5 * ai.rng());
      aiThink(s, idx, ai);
    }
    const L = ai.lvl;
    const cp = CHARS[p.char];
    // 移動
    const dx = ai.targetX - p.x;
    const stopDist = (p.vx * p.vx) / (2 * cp.accel) + 5;
    if (Math.abs(dx) > stopDist) { if (dx > 0) out.right = true; else out.left = true; }
    // 発射
    if (p.stun > 0) { ai.plan = null; return out; }
    if (ai.plan) {
      const need = ai.plan.slot === 'special' ? CHARGE2 + 0.05 : CHARGE1 + 0.05;
      if (!p.charging) {
        // 押し始め
        if (ai.fireOut) { ai.fireOut = false; return out; }
        out.fire = true; ai.fireOut = true;
        return out;
      }
      out.fire = true;
      if (ai.plan.slot === 'special' && p.gauge < 100) ai.plan.slot = 'charge';
      if (p.charge >= need) {
        const v = evalNow(s, p, o, ai.plan.slot, 0, ai);
        const waited = p.charge - need;
        if (v > 3.5 || waited > 1.2 || (waited > 0.4 && ai.rng() < dt * 2)) { out.fire = false; ai.plan = null; }
      }
      ai.fireOut = out.fire;
      return out;
    }
    if (ai.fireOut) { ai.fireOut = false; return out; } // 1フレーム離す
    // オート投げのCPUはふつうの投げを自分では出さない (位置取りとため投げだけを決める)
    if (!p.autoThrow && p.cd <= 0 && !p.burst) {
      const wkey = cp.weapons.normal;
      const w = WEAPONS[wkey];
      let side = 0;
      if (w.path === 'curve') {
        side = ai.sideHold || (ai.rng() < 0.5 ? -1 : 1);
        if (p.moveIn && Math.abs(dx) > stopDist) side = p.moveIn;
      }
      const v = evalNow(s, p, o, 'normal', side, ai);
      const thr = L.fireMin * w.dmg * (w.count || 1) * 0.5;
      if (v >= thr || ai.rng() < L.idle * dt * 10) {
        out.fire = true; ai.fireOut = true;
        if (w.path === 'curve' && side) { out.left = side < 0; out.right = side > 0; }
      }
    }
    return out;
  }

  return {
    FIELD, SHOT_Y, LOB_Y0, GRAV, INHERIT, ROUND_TIME, WIN_ROUNDS, CHARGE1, CHARGE2, DT, FEVER_T, FEVER_MUL,
    CHARS, WEAPONS, OBST, OBST_RESPAWN, STAGES, AI_LEVELS, createMatch, step, startRound, guide, simulate, makeShots,
    createAI, aiInput, mulberry32, buildObstacles, obsOverlap, clamp
  };
})();
if (typeof module !== 'undefined') module.exports = G;
