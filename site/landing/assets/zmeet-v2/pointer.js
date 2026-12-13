
  (() => {
    const button = document.getElementById('join-meeting-btn');
    const canvas = document.getElementById('venom-liquid');
    const threadsCanvas = document.getElementById('venom-threads');
    const labelOverlay = document.getElementById('venom-btn-label');
    if (!button || !canvas || !threadsCanvas) return;
    const threadsCtx = threadsCanvas.getContext('2d');
    if (!threadsCtx) return;

    function makePill(cx, cy, width, height) {
      const radius = height / 2;
      const half = Math.max(0, width / 2 - radius);
      const perimeter = 4 * half + 2 * Math.PI * radius;
      return { cx, cy, width, height, radius, half, perimeter };
    }
    function sdPill(pill, x, y) {
      const qx = Math.max(Math.abs(x - pill.cx) - pill.half, 0);
      const qy = y - pill.cy;
      return Math.hypot(qx, qy) - pill.radius;
    }
    function pillNormal(pill, x, y) {
      const dx = x - pill.cx;
      const qx = Math.sign(dx) * Math.max(Math.abs(dx) - pill.half, 0);
      const qy = y - pill.cy;
      const l = Math.hypot(qx, qy);
      if (l < 1e-6) return { x: 0, y: -1 };
      return { x: qx / l, y: qy / l };
    }
    function pointAt(pill, s) {
      const { cx, cy, half, radius: r } = pill;
      const P = pill.perimeter;
      s = ((s % P) + P) % P;
      const top = 2 * half;
      const capLen = Math.PI * r;
      if (s < top) return { x: cx - half + s, y: cy - r, nx: 0, ny: -1 };
      s -= top;
      if (s < capLen) {
        const a2 = -Math.PI / 2 + s / r;
        return { x: cx + half + Math.cos(a2) * r, y: cy + Math.sin(a2) * r, nx: Math.cos(a2), ny: Math.sin(a2) };
      }
      s -= capLen;
      if (s < top) return { x: cx + half - s, y: cy + r, nx: 0, ny: 1 };
      s -= top;
      const a = Math.PI / 2 + s / r;
      return { x: cx - half + Math.cos(a) * r, y: cy + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) };
    }
    function closestS(pill, x, y) {
      const { cx, cy, half, radius: r } = pill;
      const dx = x - cx;
      const top = 2 * half;
      const capLen = Math.PI * r;
      if (Math.abs(dx) <= half) return y < cy ? dx + half : top + capLen + (half - dx);
      if (dx > 0) {
        let a2 = Math.atan2(y - cy, x - (cx + half));
        a2 = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, a2));
        return top + (a2 + Math.PI / 2) * r;
      }
      let a = Math.atan2(y - cy, x - (cx - half));
      if (a < 0) a += 2 * Math.PI;
      a = Math.max(Math.PI / 2, Math.min(3 * Math.PI / 2, a));
      return 2 * top + capLen + (a - Math.PI / 2) * r;
    }
    function perimeterDelta(pill, a, b) {
      const P = pill.perimeter;
      let d = (((b - a) % P) + P) % P;
      if (d > P / 2) d -= P;
      return d;
    }

    const ARROW_SCALE = 1.25;
    const BASE = [[0,0],[0,18],[4.3,13.9],[7.2,20.6],[10.1,19.4],[7.2,12.8],[13,12.8]];
    const ARROW = BASE.map(([x, y]) => [x * ARROW_SCALE, y * ARROW_SCALE]);
    const SEGS = ARROW.map((p, i) => {
      const q = ARROW[(i + 1) % ARROW.length];
      return { ax: p[0], ay: p[1], bx: q[0], by: q[1], len: Math.hypot(q[0] - p[0], q[1] - p[1]) };
    });
    const OUTLINE_LENGTH = SEGS.reduce((s, g) => s + g.len, 0);
    const GRIP_S = [0, 9, 18, 26, 41, 56, 70];
    function sdArrow(x, y) {
      let d = Infinity, inside = false;
      for (const g of SEGS) {
        const ex = g.bx - g.ax, ey = g.by - g.ay;
        const wx = x - g.ax, wy = y - g.ay;
        const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey)));
        d = Math.min(d, Math.hypot(wx - ex * t, wy - ey * t));
        if ((g.ay > y) !== (g.by > y) && x < ((g.bx - g.ax) * (y - g.ay)) / (g.by - g.ay) + g.ax) inside = !inside;
      }
      return inside ? -d : d;
    }
    function closestOutlineS(x, y) {
      let best = Infinity, bestS = 0, acc = 0;
      for (const g of SEGS) {
        const ex = g.bx - g.ax, ey = g.by - g.ay;
        const t = Math.max(0, Math.min(1, ((x - g.ax) * ex + (y - g.ay) * ey) / (ex * ex + ey * ey)));
        const d = Math.hypot(x - g.ax - ex * t, y - g.ay - ey * t);
        if (d < best) { best = d; bestS = acc + t * g.len; }
        acc += g.len;
      }
      return bestS;
    }
    function outlinePoint(s) {
      s = ((s % OUTLINE_LENGTH) + OUTLINE_LENGTH) % OUTLINE_LENGTH;
      for (const g of SEGS) {
        if (s <= g.len) {
          const t = s / g.len;
          return { x: g.ax + (g.bx - g.ax) * t, y: g.ay + (g.by - g.ay) * t };
        }
        s -= g.len;
      }
      return { x: ARROW[0][0], y: ARROW[0][1] };
    }

    const DEFAULTS = {
      radius: 200, count: 12, length: 145, thickness: 3.2, attraction: 1,
      speed: 1, stiffness: 0.7, damping: 0.35, branching: 0.6, webbing: 0.7,
      viscosity: 0.5, weight: 0.75, reflection: 1.15, distortion: 0.22, quality: 'auto'
    };
    const MAIN_NODES = 20, BRANCH_NODES = 10, HAIR_NODES = 12;
    const MAX_BRANCHES = 3, MAX_HAIRS = 12, MAX_HOLD = 4;
    const BUILDS = ['thick','medium','thick','hair','medium','thick','medium','hair','thick','medium','hair','medium'];
    const STEP = 1 / 120;
    const MAX_TILT = 12 * Math.PI / 180;
    const ARROW_MAX = { x: Math.max(...ARROW.map((p) => p[0])), y: Math.max(...ARROW.map((p) => p[1])) };
    const ARROW_MID = { x: ARROW_MAX.x * 0.4, y: ARROW_MAX.y * 0.5 };
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const between = (rand, a, b) => a + (b - a) * rand();
    function mulberry32(seed) {
      return () => {
        seed = (seed + 1831565813) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    function makeChain(n) {
      return { n, x: new Float32Array(n), y: new Float32Array(n), px: new Float32Array(n), py: new Float32Array(n) };
    }
    function onCursor(cur, p) {
      const dx = p.x - cur.pvx, dy = p.y - cur.pvy;
      const c = Math.cos(cur.ang), s = Math.sin(cur.ang);
      return { x: cur.x + cur.pvx + dx * c - dy * s, y: cur.y + cur.pvy + dx * s + dy * c };
    }
    function toCursor(cur, x, y) {
      const dx = x - cur.x - cur.pvx, dy = y - cur.y - cur.pvy;
      const c = Math.cos(cur.ang), s = Math.sin(cur.ang);
      return { x: cur.pvx + dx * c + dy * s, y: cur.pvy - dx * s + dy * c };
    }
    function chainPoint(ch, f) {
      const x = clamp(f, 0, 1) * (ch.n - 1);
      const i = Math.min(Math.floor(x), ch.n - 2);
      const u = x - i;
      return { x: ch.x[i] + (ch.x[i + 1] - ch.x[i]) * u, y: ch.y[i] + (ch.y[i + 1] - ch.y[i]) * u };
    }

    class VenomSim {
      constructor(params2 = {}) {
        this.params = { ...DEFAULTS, ...params2 };
        this.pill = null;
        this.time = 0; this.prox = 0; this.memory = null; this.onButton = false;
        this.strikeGate = 0; this.spawnGate = 0; this.sC = null; this.sPtr = null; this.sVel = 0;
        this.rnd = mulberry32(4242);
        this.cur = { x: -1e4, y: -1e4, vx: 0, vy: 0, fx: 0, fy: 0, ready: false, held: 0, recover: 0, ang: 0, angV: 0, pvx: 8, pvy: 13 };
        this.tendrils = []; this.hairs = []; this.hairSeq = 0; this.webs = new Map(); this.webRnd = mulberry32(2718); this.acc = 0;
        this.build();
      }
      setPill(pill) {
        if (!(pill.width > 1 && pill.height > 1)) return;
        this.pill = pill;
      }
      build() {
        const rand = mulberry32(1337);
        const count = Math.round(this.params.count);
        this.tendrils = []; this.hairs = []; this.webs.clear();
        for (let i = 0; i < count; i++) {
          const build = BUILDS[i % BUILDS.length];
          const thick = build === 'thick' ? between(rand, 1.05, 1.5) : build === 'medium' ? between(rand, 0.5, 0.82) : between(rand, 0.14, 0.26);
          const t = {
            main: true, uid: i, build, thick, line: build === 'hair', gripPref: -1,
            spawned: false, newcomer: false, exit: null, dE: Infinity, rel: 0, rdx: 0, rdy: -1,
            rank: Infinity, spent: false, faceFree: false, vigor: 1, reach: 0, chain: makeChain(MAIN_NODES),
            len: 0, lenVel: 0, s: 0, placed: false, phase: rand() * Math.PI * 2,
            speed: build === 'hair' ? between(rand, 1.2, 1.6) : build === 'medium' ? between(rand, 0.9, 1.2) : between(rand, 0.7, 0.95),
            aggr: build === 'hair' ? between(rand, 0.9, 1.5) : between(rand, 0.6, 1.1),
            wait: 0, mode: 'rest', modeT: 0, shotLen: 0, extendedAt: 0, sdx: 0, sdy: 1,
            bias: rand() * 2 - 1, curl: rand() < 0.5 ? -1 : 1, rootDepth: between(rand, 4, 15),
            tearMul: 1, irr: [rand() * 6.28, rand() * 6.28, rand() * 6.28],
            retract: 0, strike: 0, stretch: 1, attached: false, grip: null, gripS: 0, pinBlend: 0, cooldown: 0,
            rng: mulberry32(9001 + i * 7919), branches: []
          };
          const branchCount = build === 'thick' ? 3 : build === 'medium' ? 2 : 0;
          for (let b = 0; b < MAX_BRANCHES; b++) {
            t.branches.push({
              main: false, parent: t, enabled: b < branchCount, chain: makeChain(BRANCH_NODES),
              len: 0, lenVel: 0, at: between(rand, 0.25, 0.75), side: rand() < 0.5 ? -1 : 1,
              angle: between(rand, 0.35, 0.9), lenFrac: between(rand, 0.3, 0.6), thickFrac: between(rand, 0.18, 0.36),
              threshold: (b + 0.3 + rand() * 0.6) / MAX_BRANCHES, phase: rand() * Math.PI * 2,
              speed: between(rand, 0.9, 1.4), aggr: between(rand, 0.6, 1.2), curl: rand() < 0.5 ? -1 : 1,
              bias: rand() * 2 - 1, retract: 0, strike: 0, stretch: 1, placed: false, mode: 'branch'
            });
          }
          this.tendrils.push(t);
        }
      }
      get scale() { return this.pill ? this.pill.radius / 39 : 1; }
      radiusAt(t, u) {
        if (!t.main) {
          const base2 = this.radiusAt(t.parent, t.at) * t.thickFrac;
          let r2 = base2 * (1 - 0.7 * Math.pow(u, 0.9));
          r2 *= 1 + 0.14 * Math.sin(u * 9 - this.time * 3.2 + t.phase);
          return Math.max(r2, 0.3);
        }
        const scale = this.scale, reachMax = this.params.length * scale, base = this.params.thickness * t.thick * t.vigor;
        let r = base * (1 - 0.74 * Math.pow(u, 0.85));
        r *= 1 + 0.11 * Math.sin(u * 11 + t.irr[0]) + 0.07 * Math.sin(u * 23 + t.irr[1]);
        r *= 1 + 0.16 * Math.sin(u * 9 - this.time * 2.4 * t.speed + t.irr[2]) * Math.sin(Math.PI * u);
        r *= 1 - 0.18 * t.strike;
        r /= Math.sqrt(Math.max(1, t.stretch));
        r *= 1 - smooth(reachMax * 0.667, reachMax, t.reach) * (0.45 + 0.25 * Math.sin(Math.PI * u));
        const depth = t.rootDepth * scale;
        const uExit = t.len > 0 ? Math.min(depth / t.len, 0.85) : 0;
        r *= 0.15 + 0.85 * smooth(0, Math.max(uExit, 1e-3), u);
        r *= 1 + 0.7 * Math.exp(-Math.abs(u - uExit) * t.len / (5 + base));
        const absorbing = t.mode === 'retreat' ? t.retract : 0;
        const sucker = t.build === 'hair' ? 0 : 0.45 * t.pinBlend;
        r += smooth(0.82, 1, u) * base * (0.5 * absorbing + sucker);
        return Math.max(r, 0.35);
      }
      update(dt, cursor2) {
        if (!this.pill || !(dt > 0)) return;
        this.acc = Math.min(this.acc + dt, 0.1);
        while (this.acc >= STEP) { this.step(STEP, cursor2); this.acc -= STEP; }
      }
      stepCursor(dt, ptr) {
        const P = this.params, c = this.cur;
        if (!ptr.on || !c.ready) {
          c.x = ptr.x; c.y = ptr.y; c.vx = c.vy = 0; c.ready = ptr.on; c.held = 0; c.ang = c.angV = 0;
          return;
        }
        const reachMax = P.length * this.scale;
        let fx = 0, fy = 0, holding = 0, torque = 0, fsum = 0, heldX = 0, heldY = 0;
        for (const t of this.tendrils) {
          if (!t.attached || !t.grip || !t.exit) continue;
          let dx = t.exit.x - c.x, dy = t.exit.y - c.y;
          const d = Math.hypot(dx, dy) || 1;
          dx /= d; dy /= d;
          const tension = 20 * this.scale + Math.max(0, t.reach - reachMax * 0.3) + Math.max(0, t.stretch - 1) * t.len * 1.5;
          const k = 60 * Math.max(0.35, t.thick) ** 2 * t.vigor * P.weight;
          const F = tension * k;
          fx += dx * F; fy += dy * F;
          const g = onCursor(c, t.grip);
          torque += (g.x - c.x - c.pvx) * dy * F - (g.y - c.y - c.pvy) * dx * F;
          fsum += F; heldX += t.grip.x * F; heldY += t.grip.y * F; holding++;
        }
        if (c.held && !holding) c.recover = 0.35;
        c.held = holding; c.recover = Math.max(0, c.recover - dt);
        let target = 0;
        if (holding && fsum > 0) {
          const gx = heldX / fsum, gy = heldY / fsum;
          const px = clamp(2 * ARROW_MID.x - gx, 0, ARROW_MAX.x), py = clamp(2 * ARROW_MID.y - gy, 0, ARROW_MAX.y);
          const settle = (1 - Math.exp(-dt * 6)) * (1 - smooth(0.02, 0.08, Math.abs(c.ang)));
          c.pvx += (px - c.pvx) * settle; c.pvy += (py - c.pvy) * settle;
          target = MAX_TILT * clamp(torque / (fsum * 18), -1, 1) * smooth(1500, 12e3, fsum);
        }
        c.angV += ((target - c.ang) * 140 - c.angV * 10.5) * dt; c.ang += c.angV * dt;
        const fk = 1 - Math.exp(-dt * 25);
        c.fx += (fx - c.fx) * fk; c.fy += (fy - c.fy) * fk;
        if (!holding && c.recover === 0) {
          c.x = ptr.x; c.y = ptr.y; c.vx = c.vy = 0; c.fx = c.fy = 0; return;
        }
        const K = holding ? 260 : 900, damp = 2 * Math.sqrt(K) * 0.85;
        c.vx += ((ptr.x - c.x) * K + c.fx - c.vx * damp) * dt;
        c.vy += ((ptr.y - c.y) * K + c.fy - c.vy * damp) * dt;
        c.x += c.vx * dt; c.y += c.vy * dt;
        const ox = c.x - ptr.x, oy = c.y - ptr.y, off = Math.hypot(ox, oy);
        const maxOff = (25 + 75 * P.weight) * Math.sqrt(this.scale);
        if (off > maxOff) { c.x = ptr.x + (ox / off) * maxOff; c.y = ptr.y + (oy / off) * maxOff; }
      }
      step(dt, ptr) {
        const P = this.params, pill = this.pill;
        this.time += dt; this.stepCursor(dt, ptr);
        const c = this.cur;
        const cursor2 = { x: c.x, y: c.y, vx: ptr.vx, vy: ptr.vy, on: ptr.on, show: ptr.show, ang: c.ang, pvx: c.pvx, pvy: c.pvy };
        let raw = 0;
        if (cursor2.on) raw = clamp(1 - sdPill(pill, cursor2.x, cursor2.y) / P.radius, 0, 1);
        const rate = raw > this.prox ? 8 : 3 + 3 * (1 - P.viscosity);
        this.prox += (raw - this.prox) * (1 - Math.exp(-dt * rate));
        if (cursor2.on && raw > 0) this.memory = { x: cursor2.x, y: cursor2.y, age: 0 };
        else if (this.memory) this.memory.age += dt;
        const memoryTime = 0.18 + 0.55 * P.viscosity;
        const live = cursor2.on && raw > 0;
        const chasing = !live && this.memory && this.memory.age < memoryTime;
        const tgt = live ? cursor2 : chasing ? this.memory : null;
        this.onButton = live && sdPill(pill, cursor2.x, cursor2.y) < 0;
        const scale = this.scale;
        let dC = Infinity, pC = null;
        if (tgt) {
          const sNow = closestS(pill, tgt.x, tgt.y);
          const sPtr = live ? closestS(pill, ptr.x, ptr.y) : sNow;
          const d = this.sPtr === null ? 0 : perimeterDelta(pill, this.sPtr, sPtr);
          if (Math.abs(d) < 40 * scale) this.sVel += (d / dt - this.sVel) * (1 - Math.exp(-dt * 6));
          this.sPtr = sPtr; this.sC = sNow; pC = pointAt(pill, sNow); dC = sdPill(pill, tgt.x, tgt.y);
        } else { this.sC = null; this.sPtr = null; this.sVel = 0; }
        const heading = Math.abs(this.sVel) > 35 * scale ? Math.sign(this.sVel) : 0;
        for (const t of this.tendrils) {
          if (!t.spawned) continue;
          t.exit = pointAt(pill, t.s);
          t.dE = pC ? Math.hypot(t.exit.x - pC.x, t.exit.y - pC.y) : Infinity;
          t.rel = this.sC === null ? 0 : perimeterDelta(pill, this.sC, t.s);
        }
        const free = []; this.farHold = 0;
        for (const t of this.tendrils) {
          t.rank = Infinity;
          if (!t.spawned) continue;
          if (t.attached) this.farHold = Math.max(this.farHold, t.dE);
          else if (t.mode !== 'retreat') free.push(t);
        }
        free.sort((p, q) => p.dE - q.dE);
        free.forEach((t, i) => t.rank = i);
        this.spawnTendrils(live, dC, heading);
        for (const t of this.tendrils) {
          if (!t.spawned) continue;
          if (!Number.isFinite(t.len) || !Number.isFinite(t.chain.x[t.chain.n - 1])) { this.resetTendril(t); continue; }
          this.stepMain(t, dt, cursor2, tgt, live);
          for (const b of t.branches) this.stepBranch(b, dt, cursor2, tgt);
        }
        this.stepHairs(dt, cursor2); this.stepWebs(dt);
      }
      spawnTendrils(live, dC, heading) {
        const P = this.params, pill = this.pill, scale = this.scale;
        if (!live || this.sC === null || this.time < this.spawnGate) return;
        const reachMax = P.length * scale;
        let wanted = dC < reachMax ? 2 + Math.round(2 * smooth(reachMax, 0, dC)) : this.prox > 0.05 ? 2 : 0;
        if (heading !== 0) wanted = Math.min(wanted, 2);
        let leaders = 0, out = 0;
        for (const t2 of this.tendrils) {
          if (!t2.spawned || t2.mode === 'retreat') continue;
          out++;
          const behind = heading !== 0 && Math.abs(t2.rel) < 150 * scale && t2.rel * heading < -30 * scale;
          if (!behind && t2.dE < 50 * scale) leaders++;
        }
        if (leaders >= wanted) return;
        const idle = this.tendrils.filter((t2) => !t2.spawned);
        if (!idle.length) return;
        const newcomer = heading !== 0 && out > 0;
        let s = newcomer ? this.sC + heading * (25 + this.rnd() * 20) * scale : this.sC + (this.rnd() - 0.5) * 44 * scale;
        for (let tries = 0; tries < 4; tries++) {
          if (!this.tendrils.some((t2) => t2.spawned && Math.abs(perimeterDelta(pill, t2.s, s)) < 7 * scale)) break;
          s += (newcomer ? heading : this.rnd() < 0.5 ? -1 : 1) * 9 * scale;
        }
        const prefer = leaders === 0 && !newcomer ? ['thick'] : newcomer ? ['thick', 'medium'] : ['thick', 'medium', 'hair'];
        const pool = idle.filter((t2) => prefer.includes(t2.build));
        const list = pool.length ? pool : idle;
        this.spawnOne(list[Math.floor(this.rnd() * list.length)], s, newcomer);
        this.spawnGate = this.time + (0.05 + this.rnd() * 0.07) / Math.max(0.35, P.attraction);
      }
      spawnOne(t, s, newcomer) {
        this.resetTendril(t);
        const P = this.pill.perimeter;
        t.spawned = true; t.s = ((s % P) + P) % P; t.exit = pointAt(this.pill, t.s);
        t.dE = 0; t.rel = 0; t.newcomer = newcomer; t.vigor = newcomer ? 0.4 : 1;
        t.wait = newcomer ? 0.05 + t.rng() * 0.15 : 0; t.shotLen = 0; t.tearMul = 0.95 + t.rng() * 0.13;
        t.rdx = t.exit.nx; t.rdy = t.exit.ny; t.gripPref = -1;
      }
      resetTendril(t) {
        this.snapHairs(t);
        for (const s of [t, ...t.branches]) {
          s.len = 0; s.lenVel = 0; s.retract = 0; s.strike = 0; s.stretch = 1; s.placed = false;
          s.chain.x.fill(0); s.chain.y.fill(0); s.chain.px.fill(0); s.chain.py.fill(0);
        }
        t.attached = false; t.spent = false; t.faceFree = false; t.grip = null; t.pinBlend = 0;
        t.reach = 0; t.mode = 'rest'; t.modeT = 0; t.cooldown = 0; t.spawned = false;
      }
      setMode(t, mode) { if (t.mode === mode) return; t.mode = mode; t.modeT = 0; }
      release(t) {
        t.spent = true; t.attached = false; t.grip = null; t.pinBlend = 0; t.stretch = 1;
        t.cooldown = 0.35 + t.rng() * 0.5; t.lenVel = -220 * this.scale; t.retract = Math.max(t.retract, 0.8);
        this.setMode(t, 'recoil'); this.snapHairs(t);
      }
      layStraight(t, root, T2) {
        const dx = T2.x - root.x, dy = T2.y - root.y, dl = Math.hypot(dx, dy) || 1;
        t.len = Math.max(t.len, 1); t.sdx = dx / dl; t.sdy = dy / dl;
        this.layAlong(t, root); t.rdx = t.sdx; t.rdy = t.sdy;
      }
      layAlong(t, root) {
        const ch = t.chain;
        for (let i = 0; i < ch.n; i++) {
          const f = (t.len * i) / (ch.n - 1);
          ch.x[i] = ch.px[i] = root.x + t.sdx * f;
          ch.y[i] = ch.py[i] = root.y + t.sdy * f;
        }
        t.placed = true;
      }
      chooseGrip(t, cursor2) {
        let best = -1, bestScore = Infinity;
        for (const s of GRIP_S) {
          const p = onCursor(cursor2, outlinePoint(s));
          let score = Math.hypot(p.x - t.exit.x, p.y - t.exit.y);
          for (const o of this.tendrils) {
            if (o === t || !o.spawned || o.spent || o.mode === 'retreat') continue;
            const os = o.attached ? o.gripS : o.gripPref;
            if (os < 0) continue;
            const d = Math.abs(((s - os + OUTLINE_LENGTH * 1.5) % OUTLINE_LENGTH) - OUTLINE_LENGTH / 2);
            if (d < 8) score += 30;
          }
          if (score < bestScore) { bestScore = score; best = s; }
        }
        t.gripPref = best;
      }
      spawnHairs(t) {
        const P = this.params, scale = this.scale;
        const count = Math.round(P.webbing * (t.build === 'thick' ? 2.6 : t.build === 'medium' ? 1.6 : 0));
        let side = t.rng() < 0.5 ? -1 : 1;
        for (let k = 0; k < count && this.hairs.length < MAX_HAIRS; k++, side = -side) {
          const s = t.s + side * ((8 + t.rng() * 8) * scale + 0.3 * t.reach);
          const a = pointAt(this.pill, s), depth = (2 + t.rng() * 2) * scale, chain = makeChain(HAIR_NODES);
          for (let i = 0; i < chain.n; i++) {
            chain.x[i] = chain.px[i] = a.x - a.nx * depth + a.nx * 0.01 * i;
            chain.y[i] = chain.py[i] = a.y - a.ny * depth + a.ny * 0.01 * i;
          }
          this.hairs.push({
            uid: this.hairSeq++, owner: t, s, depth, gripS: t.gripS + side * (5 + t.rng() * 6),
            chain, ex: a.x, ey: a.y, seg: 0, slack: 0.96 + t.rng() * 0.03,
            width: 0.55 + t.rng() * 0.25, state: 'shoot', reach: 0, alpha: 1
          });
        }
      }
      snapHairs(t) { for (const h of this.hairs) if (h.owner === t && h.state !== 'snap') h.state = 'snap'; }
      stepMain(t, dt, cursor2, tgt, live) {
        const P = this.params, ch = t.chain, tip = ch.n - 1, scale = this.scale, reachMax = P.length * scale;
        t.cooldown = Math.max(0, t.cooldown - dt); t.wait = Math.max(0, t.wait - dt); t.modeT += dt;
        const a = t.exit, depth = t.rootDepth * scale, root = { x: a.x - a.nx * depth, y: a.y - a.ny * depth };
        const near = 1 - smooth(10 * scale, 70 * scale, t.dE), vigorTarget = 0.4 + 0.6 * near;
        t.vigor += (vigorTarget - t.vigor) * (1 - Math.exp(-dt * (vigorTarget > t.vigor ? 5 : 1)));
        const canGrab = live && cursor2.show;
        let grip = null;
        if (t.attached) {
          if (!cursor2.on || !cursor2.show) this.release(t);
          else grip = onCursor(cursor2, t.grip);
        }
        if (t.attached) t.pinBlend = Math.min(1, t.pinBlend + dt / 0.09);
        let T2 = null;
        if (tgt) {
          if (canGrab) {
            if (t.gripPref < 0) this.chooseGrip(t, cursor2);
            T2 = onCursor(cursor2, outlinePoint(t.gripPref));
          } else T2 = { x: tgt.x, y: tgt.y };
        }
        let dist = 0, dx = 0, dy = 0;
        if (T2) { dx = T2.x - a.x; dy = T2.y - a.y; dist = Math.hypot(dx, dy) || 1; dx /= dist; dy /= dist; }
        const inRange = T2 && dist < reachMax * 0.9, rootZone = depth + 3 * scale;
        if (this.onButton) t.faceFree = true;
        else if (t.faceFree) {
          const seg = t.len / (ch.n - 1); let over = false;
          for (let i = 2; i < ch.n && !over; i++) if (i * seg >= rootZone && sdPill(this.pill, ch.x[i], ch.y[i]) < 0) over = true;
          if (!over) t.faceFree = false;
        }
        if (t.attached) this.setMode(t, 'hold');
        else if (t.mode === 'strike') {
          if (t.len < t.shotLen - 0.5) t.extendedAt = this.time;
          if (!live || this.time - t.extendedAt > 0.08 || t.modeT > 0.35) { t.spent = true; this.setMode(t, 'retreat'); }
        } else if (t.spent) this.setMode(t, t.mode === 'recoil' && t.modeT < 0.12 ? 'recoil' : 'retreat');
        else if (!T2 || !live || t.dE > 95 * scale) this.setMode(t, 'retreat');
        else if (!inRange && t.wait === 0 && t.rank >= 2) this.setMode(t, 'retreat');
        else if (t.wait > 0 || !inRange || !canGrab || t.cooldown > 0 || !this.mayGrab(t) || this.time < this.strikeGate) this.setMode(t, 'aware');
        else {
          this.chooseGrip(t, cursor2);
          T2 = onCursor(cursor2, outlinePoint(t.gripPref));
          dx = T2.x - a.x; dy = T2.y - a.y; dist = Math.hypot(dx, dy) || 1; dx /= dist; dy /= dist;
          this.setMode(t, 'strike'); t.extendedAt = this.time;
          this.strikeGate = this.time + (0.04 + t.rng() * 0.08) / Math.max(0.35, P.attraction);
          this.layStraight(t, root, T2);
        }
        const maxLen = reachMax; let want = 0, goal = null, gain = 1;
        if (t.mode === 'aware') { want = (4 + 14 * this.prox) * scale * (0.55 + 0.45 * t.vigor) + depth; goal = T2; gain = 0.25; }
        else if (t.mode === 'strike') {
          const ahead = canGrab ? Math.min(dist / ((1200 + 900 * P.speed) * scale), 0.12) : 0;
          let ox = cursor2.vx * ahead, oy = cursor2.vy * ahead, ol = Math.hypot(ox, oy);
          if (ol > dist * 0.5) { ox *= (dist * 0.5) / ol; oy *= (dist * 0.5) / ol; }
          goal = { x: T2.x + ox, y: T2.y + oy };
          t.shotLen = Math.min(Math.hypot(goal.x - a.x, goal.y - a.y) * 1.12 + 8 * scale, maxLen) + depth;
          gain = 4;
        } else if (t.mode === 'hold') goal = grip;
        let rx = a.nx, ry = a.ny;
        const aimAt = grip ?? (t.mode === 'strike' ? goal : null);
        if (aimAt || (t.faceFree && T2)) {
          const tx = aimAt ? aimAt.x - root.x : dx, ty = aimAt ? aimAt.y - root.y : dy, tl = Math.hypot(tx, ty) || 1, w = aimAt ? 4 : 2;
          rx += (w * tx) / tl; ry += (w * ty) / tl;
          const rl = Math.hypot(rx, ry) || 1; rx /= rl; ry /= rl;
        }
        const ease = 1 - Math.exp(-dt * 20);
        t.rdx += (rx - t.rdx) * ease; t.rdy += (ry - t.rdy) * ease;
        const rdl = Math.hypot(t.rdx, t.rdy) || 1, rnx = t.rdx / rdl, rny = t.rdy / rdl;
        t.strike += ((t.mode === 'strike' ? 1 : 0) - t.strike) * (1 - Math.exp(-dt * 12));
        t.retract += ((t.mode === 'retreat' ? 1 : 0) - t.retract) * (1 - Math.exp(-dt * 4));
        if (t.attached && grip) {
          const need = Math.hypot(grip.x - root.x, grip.y - root.y);
          const target = Math.min(need * 0.93, maxLen + depth);
          const grow = ((40 + 90 * P.speed) * (1.3 - P.viscosity) * scale * (0.5 + 0.5 * t.vigor)) / Math.max(0.7, t.thick);
          const dl = target - t.len;
          t.len += dl > 0 ? Math.min(dl, grow * dt) : Math.max(dl, -900 * scale * dt);
          t.lenVel = 0;
          t.stretch += (Math.max(1, need / Math.max(t.len, 1)) - t.stretch) * (1 - Math.exp(-dt * 20));
          if (Math.hypot(grip.x - a.x, grip.y - a.y) > reachMax * t.tearMul) { this.release(t); grip = null; }
        } else if (t.mode === 'strike') {
          const v = (1200 + 900 * P.speed) * scale; t.lenVel = v;
          if (t.len < t.shotLen) t.len = Math.min(t.shotLen, t.len + v * dt);
          t.stretch += (1 - t.stretch) * (1 - Math.exp(-dt * 10));
        } else if (t.mode === 'retreat' || t.mode === 'recoil') {
          const v = (900 + 700 * P.speed) * scale; t.lenVel = -v; t.len = Math.max(0, t.len - v * dt);
          t.stretch += (1 - t.stretch) * (1 - Math.exp(-dt * 10));
        } else {
          t.stretch += (1 - t.stretch) * (1 - Math.exp(-dt * 10));
          const k = 60 + 120 * P.speed * t.speed, c = 2 * Math.sqrt(k) * (0.45 + 0.4 * P.damping);
          t.lenVel += ((want - t.len) * k - t.lenVel * c) * dt; t.len += t.lenVel * dt;
        }
        if (t.len <= 0.3) {
          t.len = 0; t.lenVel = Math.max(0, t.lenVel); t.attached = false;
          if (t.mode === 'retreat' && t.modeT > 0.1) { this.resetTendril(t); return; }
          this.resetChain(ch, root.x, root.y, rnx, rny); return;
        }
        let drape = null;
        if (grip) {
          const p1 = onCursor(cursor2, outlinePoint(t.gripS + 7)), p2 = onCursor(cursor2, outlinePoint(t.gripS - 7));
          const bx = ch.x[tip - 2], by = ch.y[tip - 2];
          drape = Math.hypot(p1.x - bx, p1.y - by) < Math.hypot(p2.x - bx, p2.y - by) ? p1 : p2;
        }
        if (t.mode === 'strike') {
          const gx = goal.x - root.x, gy = goal.y - root.y, gl = Math.hypot(gx, gy) || 1, k = 1 - Math.exp(-dt * 30);
          t.sdx += (gx / gl - t.sdx) * k; t.sdy += (gy / gl - t.sdy) * k;
          const sl = Math.hypot(t.sdx, t.sdy) || 1; t.sdx /= sl; t.sdy /= sl;
          t.rdx = t.sdx; t.rdy = t.sdy; this.layAlong(t, root);
        } else this.integrate(t, dt, root, rnx, rny, goal, gain, grip, drape, rootZone);
        const ex = grip ? grip.x : ch.x[tip], ey = grip ? grip.y : ch.y[tip];
        t.reach = Math.hypot(ex - a.x, ey - a.y);
        const grabbing = t.mode === 'strike' || t.mode === 'aware';
        if (!t.attached && canGrab && grabbing && t.cooldown === 0 && this.mayGrab(t)) {
          const { x: lx, y: ly } = toCursor(cursor2, ch.x[tip], ch.y[tip]);
          if (sdArrow(lx, ly) < this.radiusAt(t, 1) + 2.5) {
            let gs = closestOutlineS(lx, ly);
            if (t.gripPref >= 0) {
              const d = Math.abs(((gs - t.gripPref + OUTLINE_LENGTH * 1.5) % OUTLINE_LENGTH) - OUTLINE_LENGTH / 2);
              if (d < 15) gs = t.gripPref;
            }
            t.gripS = gs; const p = outlinePoint(t.gripS); t.grip = { x: p.x, y: p.y };
            t.attached = true; t.pinBlend = 0; t.stretch = 1; this.setMode(t, 'hold'); this.spawnHairs(t);
            let old = null, holders = 0;
            for (const h of this.tendrils) { if (!h.attached) continue; holders++; if (h !== t && (!old || h.dE > old.dE)) old = h; }
            if (holders > MAX_HOLD && old) this.release(old);
          }
        }
      }
      stepHairs(dt, cursor2) {
        const P = this.params, pill = this.pill, scale = this.scale, reachMax = P.length * scale;
        const shotSpeed = (1200 + 900 * P.speed) * scale;
        for (let k = this.hairs.length - 1; k >= 0; k--) {
          const h = this.hairs[k], ch = h.chain, n = ch.n, a = pointAt(pill, h.s);
          const rx = a.x - a.nx * h.depth, ry = a.y - a.ny * h.depth;
          if (h.state !== 'snap' && (!cursor2.on || !h.owner.attached)) h.state = 'snap';
          let pin = false;
          if (h.state !== 'snap') {
            const { x: gx, y: gy } = onCursor(cursor2, outlinePoint(h.gripS));
            if (h.state === 'shoot') {
              const d = Math.hypot(gx - h.ex, gy - h.ey), step = shotSpeed * dt;
              if (d <= step) { h.ex = gx; h.ey = gy; h.state = 'hold'; }
              else { h.ex += ((gx - h.ex) / d) * step; h.ey += ((gy - h.ey) / d) * step; }
            } else { h.ex = gx; h.ey = gy; }
            h.reach = Math.hypot(h.ex - a.x, h.ey - a.y);
            if (h.reach > reachMax * h.owner.tearMul) h.state = 'snap';
            else { pin = true; h.seg = (Math.hypot(h.ex - rx, h.ey - ry) * h.slack) / (n - 1); }
          }
          if (h.state === 'snap') {
            h.seg *= Math.exp(-dt * 6); h.alpha -= dt / 0.4;
            if (h.alpha <= 0 || h.seg * (n - 1) < 1.5) { this.hairs.splice(k, 1); continue; }
          }
          const damp = h.state === 'snap' ? 0.86 : 0.7, fall = h.state === 'snap' ? 300 * scale : 0;
          for (let i = 1; i < n; i++) {
            const vx = (ch.x[i] - ch.px[i]) * damp, vy = (ch.y[i] - ch.py[i]) * damp;
            ch.px[i] = ch.x[i]; ch.py[i] = ch.y[i]; ch.x[i] += vx; ch.y[i] += vy + fall * dt * dt;
          }
          ch.x[0] = ch.px[0] = rx; ch.y[0] = ch.py[0] = ry;
          if (pin) { ch.x[n - 1] = h.ex; ch.y[n - 1] = h.ey; }
          const seg = Math.max(0.01, h.seg);
          for (let it = 0; it < 10; it++) {
            for (let i = 0; i < n - 1; i++) {
              const dx = ch.x[i + 1] - ch.x[i], dy = ch.y[i + 1] - ch.y[i], d = Math.hypot(dx, dy) || 1e-4, diff = (d - seg) / d;
              const wa = i === 0 ? 0 : 0.5, wb = pin && i + 1 === n - 1 ? 0 : i === 0 ? 1 : 0.5, m = wa + wb || 1;
              ch.x[i] += dx * diff * (wa / m); ch.y[i] += dy * diff * (wa / m);
              ch.x[i + 1] -= dx * diff * (wb / m); ch.y[i + 1] -= dy * diff * (wb / m);
            }
          }
          for (let pass = 0; pass < 2; pass++) {
            for (let i = 1; i < n - 1; i++) {
              ch.x[i] += ((ch.x[i - 1] + ch.x[i + 1]) / 2 - ch.x[i]) * 0.22;
              ch.y[i] += ((ch.y[i - 1] + ch.y[i + 1]) / 2 - ch.y[i]) * 0.22;
            }
          }
          if (!Number.isFinite(ch.x[n - 1])) this.hairs.splice(k, 1);
        }
      }
      stepWebs(dt) {
        const P = this.params, pill = this.pill, scale = this.scale, holders = [];
        if (P.webbing > 0 && this.sC !== null) {
          for (const t of this.tendrils) if (t.spawned && t.attached) holders.push({ key: 't' + t.uid, s: t.s, chain: t.chain });
          for (const h of this.hairs) if (h.state === 'hold') holders.push({ key: 'h' + h.uid, s: h.s, chain: h.chain });
          holders.sort((p, q) => perimeterDelta(pill, this.sC, p.s) - perimeterDelta(pill, this.sC, q.s));
        }
        for (const w of this.webs.values()) w.alive = false;
        for (let i = 0; i + 1 < holders.length; i++) {
          const A = holders[i], B = holders[i + 1];
          if (Math.abs(perimeterDelta(pill, A.s, B.s)) > 80 * scale) continue;
          const key = A.key + '|' + B.key;
          let w = this.webs.get(key);
          if (!w) {
            const links = [], count = 1 + (this.webRnd() < P.webbing * 0.6 ? 1 : 0);
            for (let c = 0; c < count; c++) {
              const fa = 0.35 + this.webRnd() * 0.4;
              links.push({ fa, fb: clamp(fa + (this.webRnd() - 0.5) * 0.24, 0.3, 0.85), kink: (this.webRnd() - 0.5) * 5 * scale });
            }
            w = { links, alpha: 0, a: A.chain, b: B.chain, alive: true, frozen: null };
            this.webs.set(key, w);
          }
          w.alive = true; w.frozen = null;
        }
        for (const [key, w] of this.webs) {
          if (!w.alive && !w.frozen) w.frozen = w.links.map((l) => [chainPoint(w.a, l.fa), chainPoint(w.b, l.fb)]);
          w.alpha = clamp(w.alpha + (w.alive ? dt / 0.2 : -dt / 0.12), 0, 1);
          if (!w.alive && w.alpha === 0) this.webs.delete(key);
        }
      }
      mayGrab(t) {
        if (t.vigor < 0.72) return false;
        const holders = this.tendrils.reduce((n, h) => n + (h.attached ? 1 : 0), 0);
        return holders < MAX_HOLD || t.dE < this.farHold - 25 * this.scale;
      }
      stepBranch(b, dt, cursor2, tgt) {
        const P = this.params, parent = b.parent, pc = parent.chain;
        const active = b.enabled && P.branching > 0 && b.threshold <= P.branching * 1.3;
        const k0 = Math.round(b.at * (pc.n - 1)), rx = pc.x[k0], ry = pc.y[k0], k1 = Math.min(k0 + 1, pc.n - 1);
        let dx = pc.x[k1] - rx, dy = pc.y[k1] - ry, dl = Math.hypot(dx, dy) || 1;
        dx /= dl; dy /= dl;
        const ang = b.angle * b.side, ca = Math.cos(ang), sa = Math.sin(ang);
        const nx = dx * ca - dy * sa, ny = dx * sa + dy * ca;
        let goal = null;
        if (tgt) {
          if (cursor2.on && cursor2.show) {
            const p = outlinePoint(b.phase * 9 + Math.sin(this.time * 1.4 * b.speed + b.phase) * 12);
            goal = onCursor(cursor2, { x: p.x * 1.15, y: p.y * 1.15 });
          } else {
            const th = b.phase + this.time * 1.7 * b.curl, off = (14 + 18 * (1 - this.prox)) * this.scale;
            goal = { x: tgt.x + Math.cos(th) * off, y: tgt.y + Math.sin(th) * off };
          }
        }
        const grown = smooth(30, 90, parent.len / this.scale);
        const engaged = parent.mode === 'strike' || parent.mode === 'hold' ? 1 : 0;
        const room = Math.max(0, P.length * this.scale - Math.max(0, sdPill(this.pill, rx, ry)));
        const toGoal = goal ? Math.hypot(goal.x - rx, goal.y - ry) * 1.05 : Infinity;
        let want = active && tgt ? Math.min(parent.len * b.lenFrac * grown * engaged, room * 0.8, toGoal) : 0;
        const bc = b.chain, span = Math.hypot(bc.x[bc.n - 1] - rx, bc.y[bc.n - 1] - ry);
        if (b.len > 3 && span < 0.75 * b.len) want = Math.min(want, span * 1.2);
        b.retract += ((want > 1 ? 0 : 1) - b.retract) * (1 - Math.exp(-dt * 5));
        const growing = want > b.len, k = (20 + 70 * P.speed * b.speed) * (growing ? 1 : 1.3), c = 2 * Math.sqrt(k) * (0.5 + 0.4 * P.damping);
        b.lenVel += ((want - b.len) * k - b.lenVel * c) * dt;
        b.len = Math.max(0, b.len + b.lenVel * dt);
        if (b.len <= 0.3 || parent.len <= 0.3) {
          b.len = Math.min(b.len, parent.len);
          this.resetChain(b.chain, rx, ry, nx, ny); b.rootX = rx; b.rootY = ry; return;
        }
        const mx = rx - (b.rootX ?? rx), my = ry - (b.rootY ?? ry);
        if (mx || my) {
          for (let i = 1; i < bc.n; i++) {
            const w = Math.pow(1 - i / (bc.n - 1), 1.5);
            bc.x[i] += mx * w; bc.y[i] += my * w; bc.px[i] += mx * w; bc.py[i] += my * w;
          }
        }
        b.rootX = rx; b.rootY = ry;
        this.integrate(b, dt, { x: rx, y: ry }, nx, ny, goal, 0.6, null, null, 0);
      }
      resetChain(ch, x, y, nx, ny) {
        for (let i = 0; i < ch.n; i++) { ch.x[i] = ch.px[i] = x + nx * 2e-3 * i; ch.y[i] = ch.py[i] = y + ny * 2e-3 * i; }
      }
      integrate(t, dt, root, nx, ny, goal, gain, pin, drape, rootZone) {
        const P = this.params, pill = this.pill, ch = t.chain, n = ch.n, seg = t.len / (n - 1);
        const damp = Math.pow(1 - (0.03 + 0.2 * P.damping), dt * 60), time = this.time, mode = t.mode, scale = this.scale;
        if (!t.placed) {
          for (let i = 0; i < n; i++) { ch.x[i] = ch.px[i] = root.x + nx * seg * i; ch.y[i] = ch.py[i] = root.y + ny * seg * i; }
          t.placed = true;
        }
        if (!pin) {
          let L = 0;
          for (let i = 1; i < n; i++) L += Math.hypot(ch.x[i] - ch.x[i - 1], ch.y[i] - ch.y[i - 1]);
          if (L > 1e-6 && t.len > L * 1.05) {
            const k = t.len / L, sx = ch.x[0], sy = ch.y[0];
            for (let i = 0; i < n; i++) {
              const vx = ch.x[i] - ch.px[i], vy = ch.y[i] - ch.py[i];
              ch.x[i] = root.x + (ch.x[i] - sx) * k; ch.y[i] = root.y + (ch.y[i] - sy) * k;
              ch.px[i] = ch.x[i] - vx; ch.py[i] = ch.y[i] - vy;
            }
          }
        }
        const hes = mode === 'strike' ? 1 : 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(time * (0.7 + t.speed) * 2 * Math.PI + t.phase));
        const pull = (30 + 150 * P.attraction * (t.aggr || 1) * hes) * gain;
        const lenFactor = clamp(t.len / (120 * scale), 0, 1);
        const taut = t.stretch > 1.05 || (t.main && t.reach > P.length * scale * 0.67) ? 0.25 : 1;
        const host = t.main ? mode : t.parent.mode, faceFree = t.main ? t.faceFree : t.parent.faceFree;
        const calm = (host === 'strike' ? 0.1 : host === 'hold' ? (t.main ? 0.06 : 0.15) : 1) * taut;
        const fine = t.main ? (t.build === 'hair' ? 1.1 : 1) : 0.6;
        const wander = (90 + 170 * P.speed) * scale * fine * lenFactor * calm;
        const straight = mode === 'strike' || mode === 'hold';
        const bow = t.main && !straight ? 220 * scale * t.bias * clamp(t.len / (150 * scale), 0, 1) * taut : 0;
        const curlForce = host === 'retreat' ? 1300 * scale * t.retract : 0;
        let backX = 0, backY = 0;
        if (goal) {
          const ax0 = goal.x - ch.x[n - 3], ay0 = goal.y - ch.y[n - 3], al = Math.hypot(ax0, ay0) || 1;
          backX = goal.x - (ax0 / al) * seg; backY = goal.y - (ay0 / al) * seg;
        }
        let ex = ch.x[n - 1] - root.x, ey = ch.y[n - 1] - root.y, el = Math.hypot(ex, ey) || 1;
        ex /= el; ey /= el;
        for (let i = 1; i < n; i++) {
          const vx = (ch.x[i] - ch.px[i]) * damp, vy = (ch.y[i] - ch.py[i]) * damp;
          ch.px[i] = ch.x[i]; ch.py[i] = ch.y[i];
          let ax = 0, ay = 0; const u = i / (n - 1);
          if (goal && i >= n - 2) {
            const w = i === n - 1 ? 1 : 0.45;
            let gx = (i === n - 1 ? goal.x : backX) - ch.x[i], gy = (i === n - 1 ? goal.y : backY) - ch.y[i];
            const gl = Math.hypot(gx, gy), cap = 1.5 * t.len + 2 * scale;
            if (gl > cap) { gx *= cap / gl; gy *= cap / gl; }
            const along = gx * ex + gy * ey;
            if (along < 0) { gx -= along * ex * 0.85; gy -= along * ey * 0.85; }
            ax += gx * pull * w; ay += gy * pull * w;
          }
          let dx = ch.x[i] - ch.x[i - 1], dy = ch.y[i] - ch.y[i - 1], dl = Math.hypot(dx, dy) || 1;
          dx /= dl; dy /= dl; const px = -dy, py = dx, arc = Math.sin(Math.PI * u);
          ax += px * bow * arc; ay += py * bow * arc;
          const wv = Math.sin(time * (2.1 + t.speed) - i * 0.32 + t.phase) + 0.5 * Math.sin(time * (3.7 + t.speed * 1.3) + i * 0.5 + t.phase * 1.7);
          ax += px * wv * wander * u; ay += py * wv * wander * u;
          if (curlForce > 0) { ax += px * curlForce * t.curl * u * u; ay += py * curlForce * t.curl * u * u; }
          ch.x[i] += vx + ax * dt * dt; ch.y[i] += vy + ay * dt * dt;
        }
        const bend = 0.68 + 0.3 * P.stiffness, rootHold = faceFree ? 0.25 : 0.6;
        for (let it = 0; it < 4; it++) {
          ch.x[0] = root.x; ch.y[0] = root.y;
          ch.x[1] += (root.x + nx * seg - ch.x[1]) * rootHold;
          ch.y[1] += (root.y + ny * seg - ch.y[1]) * rootHold;
          for (let i = 0; i < n - 1; i++) {
            const dx = ch.x[i + 1] - ch.x[i], dy = ch.y[i + 1] - ch.y[i], d = Math.hypot(dx, dy) || 1e-6, diff = (d - seg) / d;
            if (i === 0) { ch.x[1] -= dx * diff; ch.y[1] -= dy * diff; }
            else { ch.x[i] += dx * diff * 0.5; ch.y[i] += dy * diff * 0.5; ch.x[i + 1] -= dx * diff * 0.5; ch.y[i + 1] -= dy * diff * 0.5; }
          }
          const minD = seg * 2 * bend;
          for (let i = 0; i < n - 2; i++) {
            const dx = ch.x[i + 2] - ch.x[i], dy = ch.y[i + 2] - ch.y[i], d = Math.hypot(dx, dy) || 1e-6;
            if (d < minD) {
              const diff = ((minD - d) / d) * 0.5;
              if (i === 0) { ch.x[2] += dx * diff * 2; ch.y[2] += dy * diff * 2; }
              else { ch.x[i] -= dx * diff; ch.y[i] -= dy * diff; ch.x[i + 2] += dx * diff; ch.y[i + 2] += dy * diff; }
            }
          }
          for (let i = 2; i < n && !faceFree; i++) {
            if (i * seg < rootZone) continue;
            const sd = sdPill(pill, ch.x[i], ch.y[i]), clear = 1.5 + this.radiusAt(t, i / (n - 1));
            if (sd < clear) { const g = pillNormal(pill, ch.x[i], ch.y[i]); ch.x[i] += g.x * (clear - sd); ch.y[i] += g.y * (clear - sd); }
          }
          if (pin) {
            const k = t.pinBlend ?? 1;
            ch.x[n - 1] += (pin.x - ch.x[n - 1]) * k; ch.y[n - 1] += (pin.y - ch.y[n - 1]) * k;
            if (drape) { ch.x[n - 2] += (drape.x - ch.x[n - 2]) * 0.3 * k; ch.y[n - 2] += (drape.y - ch.y[n - 2]) * 0.3 * k; }
          }
        }
      }
      swells() {
        const out = [], pill = this.pill; if (!pill) return out;
        const scale = this.scale;
        for (const t of this.tendrils) {
          if (!t.spawned || t.len <= 0.3) continue;
          const a = pointAt(pill, t.s);
          const pulled = Math.min(1, Math.max(0, t.stretch - 1) + smooth(this.params.length * scale * 0.5, this.params.length * scale, t.reach) * 0.6);
          out.push({ x: a.x - a.nx * 3, y: a.y - a.ny * 3, size: (16 + this.params.thickness * Math.max(t.thick, 0.35) * 3.5) * Math.sqrt(scale), amp: Math.min(1, t.len / (30 * scale)) * 0.3 * Math.max(t.thick * t.vigor, 0.4) + 0.5 * pulled });
        }
        for (const h of this.hairs) {
          const a = pointAt(pill, h.s);
          out.push({ x: a.x - a.nx * 2, y: a.y - a.ny * 2, size: 9 * Math.sqrt(scale), amp: 0.22 * Math.max(0, h.alpha) });
        }
        if (this.memory && this.prox > 0.01) {
          const a = pointAt(pill, closestS(pill, this.memory.x, this.memory.y));
          out.push({ x: a.x - a.nx * 4, y: a.y - a.ny * 4, size: 26 * Math.sqrt(scale), amp: this.prox * 0.7 });
          if (this.onButton) out.push({ x: this.memory.x, y: this.memory.y, size: pill.radius * 0.8, amp: 0.55 });
        }
        return out;
      }
    }

    const VS_STRIP = `#version 300 es
in vec2 aPos; in vec4 aSeg; in vec2 aRad;
uniform vec2 uView;
out vec2 vP; flat out vec4 vSeg; flat out vec2 vRad;
void main() {
  vP = aPos; vSeg = aSeg; vRad = aRad;
  vec2 c = aPos / uView * 2.0 - 1.0;
  gl_Position = vec4(c.x, -c.y, 0.0, 1.0);
}`;
    const FS_STRIP = `#version 300 es
precision highp float;
in vec2 vP; flat in vec4 vSeg; flat in vec2 vRad;
uniform float uT; uniform float uTail; uniform float uScale; uniform float uRound;
out vec4 o;
void main() {
  vec2 a = vSeg.xy, b = vSeg.zw;
  vec2 pa = vP - a, ba = b - a;
  float t = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  float d = length(pa - ba * t);
  float r = mix(vRad.x, vRad.y, t);
  float h = d < r ? uT + r * uRound * sqrt(max(1.0 - (d * d) / (r * r), 0.0)) : uT * (1.0 - smoothstep(r, r + uTail, d));
  o = vec4(h * uScale, 0.0, 0.0, 0.0);
}`;
    const VS_SWELL = `#version 300 es
in vec2 aPos; in vec2 aCenter; in vec2 aSizeAmp;
uniform vec2 uView;
out vec2 vD; out float vAmp;
void main() {
  vD = (aPos - aCenter) / aSizeAmp.x; vAmp = aSizeAmp.y;
  vec2 c = aPos / uView * 2.0 - 1.0;
  gl_Position = vec4(c.x, -c.y, 0.0, 1.0);
}`;
    const FS_SWELL = `#version 300 es
precision highp float;
in vec2 vD; in float vAmp;
uniform float uScale;
out vec4 o;
void main() {
  float g = exp(-dot(vD, vD) * 2.6);
  o = vec4(0.0, 0.0, 0.0, vAmp * g * uScale);
}`;
    const VS_FULL = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
    const FS_COMPOSITE = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uField;
uniform vec2 uView; uniform vec2 uTexel; uniform float uPxPerTexel; uniform float uScale;
uniform vec2 uCenter; uniform float uHalf, uRadius, uBevel, uBevelH, uSkirt, uT, uK, uSwellH;
uniform vec2 uCursor; uniform float uCursorOn, uProx, uTime, uRefl, uDistort; uniform vec2 uParallax;
uniform vec2 uArrow[7]; uniform vec2 uTilt; uniform vec2 uPivot; uniform float uCursorShow;
float sdArrow(vec2 p) {
  float d = dot(p - uArrow[0], p - uArrow[0]); float s = 1.0;
  for (int i = 0, j = 6; i < 7; j = i, i++) {
    vec2 e = uArrow[j] - uArrow[i], w = p - uArrow[i];
    vec2 b = w - e * clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
    d = min(d, dot(b, b));
    bvec3 c = bvec3(p.y >= uArrow[i].y, p.y < uArrow[j].y, e.x * w.y > e.y * w.x);
    if (all(c) || all(not(c))) s *= -1.0;
  }
  return s * sqrt(d);
}
vec2 toArrow(vec2 p) {
  vec2 d = p - uCursor - uPivot;
  return uPivot + vec2(d.x * uTilt.x + d.y * uTilt.y, -d.x * uTilt.y + d.y * uTilt.x);
}
float sdPill(vec2 p) { vec2 q = p - uCenter; q.x = max(abs(q.x) - uHalf, 0.0); return length(q) - uRadius; }
float smax(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (a - b) / k, 0.0, 1.0); return mix(b, a, h) + k * h * (1.0 - h); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float bodyH(vec2 p, float swell) {
  float s = -sdPill(p), h;
  if (s >= 0.0) {
    float t = min(s / uBevel, 1.0);
    h = uT + uBevelH * sqrt(max(1.0 - (1.0 - t) * (1.0 - t), 0.0));
    float near = exp(-length(p - uCursor) / (uRadius * 4.0)) * uProx;
    float rip = vnoise(p / uRadius * 1.6 + vec2(uTime * 0.35, -uTime * 0.27)) - 0.5;
    h += rip * (0.35 + 2.0 * near) * uDistort * uRadius * 0.04 * smoothstep(0.0, uBevel * 0.8, s);
    h += swell * uSwellH;
  } else {
    h = uT * exp(s / uSkirt) + swell * uSwellH * exp(s / (uSkirt * 0.6));
  }
  return h;
}
vec4 fieldSmooth(vec2 uv) {
  vec2 size = 1.0 / uTexel, st = uv * size - 0.5, i = floor(st), f = fract(st), f2 = f * f, f3 = f2 * f;
  vec2 w0 = (-f3 + 3.0 * f2 - 3.0 * f + 1.0) / 6.0, w1 = (3.0 * f3 - 6.0 * f2 + 4.0) / 6.0;
  vec2 w2 = (-3.0 * f3 + 3.0 * f2 + 3.0 * f + 1.0) / 6.0, w3 = f3 / 6.0;
  vec2 g0 = w0 + w1, g1 = w2 + w3, h0 = (i - 0.5 + w1 / g0) * uTexel, h1 = (i + 1.5 + w3 / g1) * uTexel;
  return g0.y * (g0.x * textureLod(uField, vec2(h0.x, h0.y), 0.0) + g1.x * textureLod(uField, vec2(h1.x, h0.y), 0.0))
       + g1.y * (g0.x * textureLod(uField, vec2(h0.x, h1.y), 0.0) + g1.x * textureLod(uField, vec2(h1.x, h1.y), 0.0));
}
vec2 H(vec2 p, vec2 uv, bool smoothField) {
  vec4 f = (smoothField ? fieldSmooth(uv) : textureLod(uField, uv, 0.0)) / uScale;
  float b = bodyH(p, f.a);
  float k = uK * smoothstep(0.0, uT, min(b, f.r));
  float joined = smax(b, f.r, max(k, 1e-4));
  float ridge = max(f.r - uT, 0.0);
  float w = smoothstep(uT, uT + 2.5, b);
  return vec2(mix(joined, b + ridge, w), ridge * w);
}
vec3 env(vec3 r, float rim) {
  float up = -r.y, front = smoothstep(0.0, 0.2, r.z);
  vec3 c = vec3(0.0);
  float sx = 1.0 - smoothstep(0.78, 0.82, abs(r.x));
  float sy = smoothstep(0.48, 0.51, up) * (1.0 - smoothstep(0.83, 0.86, up));
  float grad = mix(0.35, 1.0, smoothstep(0.5, 0.84, up)) * (1.0 - 0.35 * smoothstep(0.2, 0.5, abs(r.x)));
  c += vec3(32.0, 38.0, 44.0) * sx * sy * grad * front;
  c += vec3(80.0, 92.0, 105.0) * pow(max(dot(r, normalize(vec3(-0.5, -0.66, 0.56))), 0.0), 700.0);
  c += vec3(28.0, 40.0, 48.0) * rim * smoothstep(0.83, 0.86, up) * smoothstep(-0.8, 0.4, r.z) * sx * (1.0 - 0.35 * smoothstep(0.2, 0.5, abs(r.x)));
  // Electric Cyan (#38BDF8) lower-rim bounce for obsidian dark surface contrast
  c += vec3(0.22, 0.74, 0.97) * 2.2 * smoothstep(0.55, 0.95, -up) * front;
  return c;
}
void main() {
  vec2 p = vec2(vUv.x, 1.0 - vUv.y) * uView;
  float e = uPxPerTexel; vec2 du = vec2(uTexel.x, 0.0), dv = vec2(0.0, uTexel.y);
  vec2 h0 = H(p, vUv, false); float h = h0.x;
  vec2 hx1 = H(p + vec2(e, 0.0), vUv + du, true), hx0 = H(p - vec2(e, 0.0), vUv - du, true);
  vec2 hy1 = H(p + vec2(0.0, e), vUv - dv, true), hy0 = H(p - vec2(0.0, e), vUv + dv, true);
  vec2 g = vec2(hx1.x - hx0.x, hy1.x - hy0.x) / (2.0 * e);
  vec2 gr = vec2(hx1.y - hx0.y, hy1.y - hy0.y) / (2.0 * e);
  float onBody = smoothstep(0.1, 0.6, max(max(hx1.y, hx0.y), max(hy1.y, hy0.y)));
  vec2 gs = mix(g, gr + (g - gr) * 0.25, onBody);
  float aa = clamp(length(g) * e * 0.75, 0.02, 4.0);
  float cov = smoothstep(uT - aa, uT + aa, h);
  // Subtle Electric Cyan rim halo outside the pill so it reads crisply on #050608 obsidian
  float rimGlow = exp(-max(sdPill(p), 0.0) / 6.0) * (1.0 - cov) * 0.28;
  vec3 col = vec3(0.0);
  if (cov > 0.0) {
    vec3 n = normalize(vec3(-gs.x, -gs.y, 1.0));
    vec2 w = vec2(vnoise(p / uRadius * 1.2 + uTime * 0.5), vnoise(p / uRadius * 1.2 - uTime * 0.4 + 7.0)) - 0.5;
    n = normalize(n + vec3(w * uDistort * 0.12 * (0.4 + uProx), 0.0));
    vec3 V = vec3(0.0, 0.0, 1.0), R = normalize(reflect(-V, n) + vec3(uParallax, 0.0));
    float F = 0.06 + 0.94 * pow(1.0 - clamp(n.z, 0.0, 1.0), 4.5);
    col = vec3(0.0022, 0.0028, 0.0042);
    float rimOn = (1.0 - smoothstep(-1.5, 0.5, sdPill(p))) * (1.0 - onBody);
    col += env(R, rimOn) * F * uRefl;
    // Crisp cyan Fresnel rim edge
    col += vec3(0.22, 0.74, 0.97) * pow(1.0 - clamp(n.z, 0.0, 1.0), 3.0) * 0.45;
    vec3 L = normalize(vec3(uCursor - p, 140.0));
    float nh = max(dot(n, normalize(L + V)), 0.0);
    col += uCursorOn * uProx * uRefl * vec3(1.8, 2.8, 3.4) * pow(nh, 700.0);
    col = col / (1.0 + col);
    col = pow(col, vec3(1.0 / 2.2));
  }
  vec4 under = vec4(vec3(0.22, 0.74, 0.97) * rimGlow, rimGlow);
  o = vec4(col * cov, cov) + under * (1.0 - cov);
}`;

    function compile(gl, type, src) {
      const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(sh); gl.deleteShader(sh); throw new Error(log); }
      return sh;
    }
    function program(gl, vs, fs) {
      const p = gl.createProgram(), v = compile(gl, gl.VERTEX_SHADER, vs), f = compile(gl, gl.FRAGMENT_SHADER, fs);
      gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p); gl.deleteShader(v); gl.deleteShader(f);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {}, count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < count; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
      return { p, u };
    }
    const ARROW_FLAT = new Float32Array(ARROW.flat()), T = 1, TAIL = 2.5;
    class Renderer {
      constructor(canvas2) {
        const gl = canvas2.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
        if (!gl) throw new Error('WebGL2 unavailable');
        this.gl = gl; this.canvas = canvas2;
        this.floatField = !!gl.getExtension('EXT_color_buffer_float');
        this.hScale = this.floatField ? 1 : 1 / 12;
        this.strip = program(gl, VS_STRIP, FS_STRIP);
        this.swell = program(gl, VS_SWELL, FS_SWELL);
        this.comp = program(gl, VS_FULL, FS_COMPOSITE);
        this.stripVao = gl.createVertexArray(); this.stripBuf = gl.createBuffer();
        gl.bindVertexArray(this.stripVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.stripBuf);
        const sp = this.strip.p, aPos = gl.getAttribLocation(sp, 'aPos'), aSeg = gl.getAttribLocation(sp, 'aSeg'), aRad = gl.getAttribLocation(sp, 'aRad');
        gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 32, 0);
        gl.enableVertexAttribArray(aSeg); gl.vertexAttribPointer(aSeg, 4, gl.FLOAT, false, 32, 8);
        gl.enableVertexAttribArray(aRad); gl.vertexAttribPointer(aRad, 2, gl.FLOAT, false, 32, 24);
        this.swellVao = gl.createVertexArray(); this.swellBuf = gl.createBuffer();
        gl.bindVertexArray(this.swellVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.swellBuf);
        const wp = this.swell.p, bPos = gl.getAttribLocation(wp, 'aPos'), bCenter = gl.getAttribLocation(wp, 'aCenter'), bSA = gl.getAttribLocation(wp, 'aSizeAmp');
        gl.enableVertexAttribArray(bPos); gl.vertexAttribPointer(bPos, 2, gl.FLOAT, false, 24, 0);
        gl.enableVertexAttribArray(bCenter); gl.vertexAttribPointer(bCenter, 2, gl.FLOAT, false, 24, 8);
        gl.enableVertexAttribArray(bSA); gl.vertexAttribPointer(bSA, 2, gl.FLOAT, false, 24, 16);
        this.emptyVao = gl.createVertexArray(); gl.bindVertexArray(null);
        this.stripData = new Float32Array(8 * 8192); this.swellData = new Float32Array(6 * 6 * 64);
        this.fieldTex = null; this.fbo = null;
        this.size = { cssW: 0, cssH: 0, dpr: 1, fieldScale: 1, cw: 0, ch: 0, fw: 0, fh: 0 };
      }
      resize(cssW, cssH, dpr, fieldScale) {
        const gl = this.gl, cw = Math.max(1, Math.round(cssW * dpr)), ch = Math.max(1, Math.round(cssH * dpr));
        const fw = Math.max(1, Math.round(cw * fieldScale)), fh = Math.max(1, Math.round(ch * fieldScale));
        this.canvas.width = cw; this.canvas.height = ch;
        if (!this.fieldTex || fw !== this.size.fw || fh !== this.size.fh) {
          if (this.fieldTex) gl.deleteTexture(this.fieldTex);
          if (this.fbo) gl.deleteFramebuffer(this.fbo);
          this.fieldTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.fieldTex);
          const levels = Math.floor(Math.log2(Math.max(fw, fh))) + 1;
          gl.texStorage2D(gl.TEXTURE_2D, levels, this.floatField ? gl.RGBA16F : gl.RGBA8, fw, fh);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          this.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.fieldTex, 0);
          const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          if (!ok && this.floatField) { this.floatField = false; this.hScale = 1 / 12; this.size.fw = 0; return this.resize(cssW, cssH, dpr, fieldScale); }
        }
        this.size = { cssW, cssH, dpr, fieldScale, cw, ch, fw, fh };
      }
      buildStrips(sim2, subdiv) {
        let data = this.stripData, v = 0, minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        const xs = [], ys = [], rs = [], minR = this.size.fw ? (0.6 * this.size.cssW) / this.size.fw : 0.6;
        const ensure = (extra) => {
          if ((v + extra) * 8 > data.length) {
            const next = new Float32Array(Math.max(data.length * 2, (v + extra) * 8)); next.set(data); data = this.stripData = next;
          }
        };
        const push = (x, y, ax, ay, bx, by, ra, rb) => {
          const o = v * 8; data[o] = x; data[o+1] = y; data[o+2] = ax; data[o+3] = ay; data[o+4] = bx; data[o+5] = by; data[o+6] = ra; data[o+7] = rb; v++;
        };
        const emit = (t) => {
          if (t.len <= 0.3) return;
          const ch = t.chain, n = ch.n, m = (n - 1) * subdiv + 1;
          xs.length = ys.length = rs.length = 0;
          for (let k = 0; k < m; k++) {
            const i = Math.min(Math.floor(k / subdiv), n - 2), f = k / subdiv - i;
            const i0 = Math.max(i - 1, 0), i3 = Math.min(i + 2, n - 1), f2 = f * f, f3 = f2 * f;
            const cr = (a0, a1, a2, a3) => 0.5 * (2 * a1 + (-a0 + a2) * f + (2 * a0 - 5 * a1 + 4 * a2 - a3) * f2 + (-a0 + 3 * a1 - 3 * a2 + a3) * f3);
            xs.push(cr(ch.x[i0], ch.x[i], ch.x[i+1], ch.x[i3])); ys.push(cr(ch.y[i0], ch.y[i], ch.y[i+1], ch.y[i3]));
            rs.push(Math.max(sim2.radiusAt(t, k / (m - 1)), minR));
          }
          ensure((m - 1) * 6);
          for (let k = 0; k < m - 1; k++) {
            const ax = xs[k], ay = ys[k], bx = xs[k+1], by = ys[k+1], ra = rs[k], rb = rs[k+1];
            let tx = bx - ax, ty = by - ay, tl = Math.hypot(tx, ty);
            if (tl < 1e-4) { tx = 1; ty = 0; } else { tx /= tl; ty /= tl; }
            const w = Math.max(ra, rb) + TAIL + 0.5, nx = -ty * w, ny = tx * w;
            const x0 = ax - tx * w, y0 = ay - ty * w, x1 = bx + tx * w, y1 = by + ty * w;
            push(x0+nx, y0+ny, ax, ay, bx, by, ra, rb); push(x1+nx, y1+ny, ax, ay, bx, by, ra, rb); push(x1-nx, y1-ny, ax, ay, bx, by, ra, rb);
            push(x0+nx, y0+ny, ax, ay, bx, by, ra, rb); push(x1-nx, y1-ny, ax, ay, bx, by, ra, rb); push(x0-nx, y0-ny, ax, ay, bx, by, ra, rb);
            minX = Math.min(minX, ax - w, bx - w); maxX = Math.max(maxX, ax + w, bx + w);
            minY = Math.min(minY, ay - w, by - w); maxY = Math.max(maxY, ay + w, by + w);
          }
        };
        for (const t of sim2.tendrils) { if (t.line) continue; emit(t); for (const b of t.branches) emit(b); }
        return { count: v, minX, minY, maxX, maxY };
      }
      buildSwells(list) {
        const need = list.length * 36;
        if (need > this.swellData.length) this.swellData = new Float32Array(need * 2);
        const d = this.swellData; let o = 0;
        for (const s of list) {
          const r = s.size * 1.6;
          for (const [cx, cy] of [[-r,-r],[r,-r],[r,r],[-r,-r],[r,r],[-r,r]]) {
            d[o++] = s.x + cx; d[o++] = s.y + cy; d[o++] = s.x; d[o++] = s.y; d[o++] = s.size; d[o++] = s.amp;
          }
        }
        return list.length * 6;
      }
      render(sim2, view) {
        const gl = this.gl, { cssW, cssH, dpr, cw, ch, fw, fh } = this.size, pill = sim2.pill;
        if (!pill || !this.fieldTex) return;
        const strips = this.buildStrips(sim2, view.subdiv), swellCount = this.buildSwells(sim2.swells());
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, fw, fh); gl.disable(gl.SCISSOR_TEST);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND); gl.blendEquationSeparate(gl.MAX, gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE);
        if (strips.count > 0) {
          gl.useProgram(this.strip.p); gl.uniform2f(this.strip.u.uView, cssW, cssH);
          gl.uniform1f(this.strip.u.uT, T); gl.uniform1f(this.strip.u.uTail, TAIL);
          gl.uniform1f(this.strip.u.uRound, 0.6); gl.uniform1f(this.strip.u.uScale, this.hScale);
          gl.bindVertexArray(this.stripVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.stripBuf);
          gl.bufferData(gl.ARRAY_BUFFER, this.stripData.subarray(0, strips.count * 8), gl.DYNAMIC_DRAW);
          gl.drawArrays(gl.TRIANGLES, 0, strips.count);
        }
        if (swellCount > 0) {
          gl.useProgram(this.swell.p); gl.uniform2f(this.swell.u.uView, cssW, cssH); gl.uniform1f(this.swell.u.uScale, this.hScale);
          gl.bindVertexArray(this.swellVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.swellBuf);
          gl.bufferData(gl.ARRAY_BUFFER, this.swellData.subarray(0, swellCount * 6), gl.DYNAMIC_DRAW);
          gl.drawArrays(gl.TRIANGLES, 0, swellCount);
        }
        gl.disable(gl.BLEND); gl.bindTexture(gl.TEXTURE_2D, this.fieldTex); gl.generateMipmap(gl.TEXTURE_2D);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cw, ch);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        const pad = pill.radius * 1.4;
        let x0 = pill.cx - pill.width / 2 - pad, x1 = pill.cx + pill.width / 2 + pad;
        let y0 = pill.cy - pill.radius - pad, y1 = pill.cy + pill.radius + pad * 1.4;
        if (strips.count > 0) {
          x0 = Math.min(x0, strips.minX - 20); x1 = Math.max(x1, strips.maxX + 20);
          y0 = Math.min(y0, strips.minY - 20); y1 = Math.max(y1, strips.maxY + 28);
        }
        const u = this.comp.u; gl.useProgram(this.comp.p);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.fieldTex);
        gl.uniform1i(u.uField, 0); gl.uniform2f(u.uView, cssW, cssH);
        gl.uniform2f(u.uTexel, 1 / fw, 1 / fh); gl.uniform1f(u.uPxPerTexel, cssW / fw);
        gl.uniform1f(u.uScale, this.hScale); gl.uniform2f(u.uCenter, pill.cx, pill.cy);
        gl.uniform1f(u.uHalf, pill.half); gl.uniform1f(u.uRadius, pill.radius);
        gl.uniform1f(u.uBevel, pill.radius); gl.uniform1f(u.uBevelH, pill.radius * 0.55);
        gl.uniform1f(u.uSkirt, 5); gl.uniform1f(u.uT, T);
        gl.uniform1f(u.uK, Math.min(8, Math.max(1.6, (view.thickness ?? 3) * 0.75)));
        gl.uniform1f(u.uSwellH, 3.2); gl.uniform2f(u.uCursor, view.cursor.x, view.cursor.y);
        const ang = view.cursor.ang ?? 0;
        gl.uniform2f(u.uTilt, Math.cos(ang), Math.sin(ang));
        gl.uniform2f(u.uPivot, view.cursor.pvx ?? 0, view.cursor.pvy ?? 0);
        gl.uniform1f(u.uCursorOn, view.cursor.on ? 1 : 0); gl.uniform1f(u.uProx, sim2.prox);
        gl.uniform1f(u.uTime, view.time); gl.uniform1f(u.uRefl, view.reflection);
        gl.uniform1f(u.uDistort, view.distortion); gl.uniform2f(u.uParallax, view.parallax.x, view.parallax.y);
        gl.uniform2fv(u['uArrow[0]'], ARROW_FLAT); gl.uniform1f(u.uCursorShow, 0.0);
        gl.bindVertexArray(this.emptyVao); gl.enable(gl.SCISSOR_TEST);
        const sx = Math.max(0, Math.floor(x0 * dpr)), sy = Math.max(0, Math.floor((cssH - y1) * dpr));
        const sw = Math.min(cw, Math.ceil(x1 * dpr)) - sx, sh = Math.min(ch, Math.ceil((cssH - y0) * dpr)) - sy;
        if (sw > 0 && sh > 0) { gl.scissor(sx, sy, sw, sh); gl.drawArrays(gl.TRIANGLES, 0, 3); }
        gl.disable(gl.SCISSOR_TEST);
      }
      destroy() {
        const gl = this.gl;
        gl.deleteTexture(this.fieldTex); gl.deleteFramebuffer(this.fbo);
        gl.deleteBuffer(this.stripBuf); gl.deleteBuffer(this.swellBuf);
        gl.deleteVertexArray(this.stripVao); gl.deleteVertexArray(this.swellVao); gl.deleteVertexArray(this.emptyVao);
        gl.deleteProgram(this.strip.p); gl.deleteProgram(this.swell.p); gl.deleteProgram(this.comp.p);
      }
    }

    const INK = '56, 189, 248';
    const WEB_INK = '186, 230, 253';
    function strokeChain(ctx, ch, from, w0, w1, alpha) {
      const n = ch.n; if (from > n - 2) return;
      ctx.strokeStyle = 'rgba(' + INK + ', ' + alpha + ')';
      for (let i = from; i < n - 1; i++) {
        const u = (i - from) / Math.max(1, n - 2 - from);
        ctx.lineWidth = w0 + (w1 - w0) * u;
        const x0 = i === from ? ch.x[i] : (ch.x[i - 1] + ch.x[i]) / 2;
        const y0 = i === from ? ch.y[i] : (ch.y[i - 1] + ch.y[i]) / 2;
        const last2 = i === n - 2;
        ctx.beginPath(); ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(ch.x[i], ch.y[i], last2 ? ch.x[n - 1] : (ch.x[i] + ch.x[i + 1]) / 2, last2 ? ch.y[n - 1] : (ch.y[i] + ch.y[i + 1]) / 2);
        ctx.stroke();
      }
    }
    function drawThreads(ctx, sim2, dpr) {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      const pill = sim2.pill; if (!pill) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const reachMax = sim2.params.length * sim2.scale;
      for (const t of sim2.tendrils) {
        if (!t.spawned || !t.line || t.len <= 0.3) continue;
        const ch = t.chain, depth = t.rootDepth * sim2.scale;
        if (t.len <= depth && !t.faceFree) continue;
        let from = t.faceFree ? 1 : Math.ceil((depth / t.len) * (ch.n - 1));
        while (!t.faceFree && from < ch.n - 2 && sdPill(pill, ch.x[from], ch.y[from]) < -0.5) from++;
        const w0 = Math.max(0.7, Math.min(1.6, 2 * sim2.radiusAt(t, from / (ch.n - 1))));
        const w1 = Math.max(0.55, 2 * sim2.radiusAt(t, 1));
        strokeChain(ctx, ch, from, w0, w1, 0.72);
      }
      for (const h of sim2.hairs) {
        const thin = 1 - 0.45 * smooth(reachMax * 0.667, reachMax, h.reach);
        strokeChain(ctx, h.chain, 0, h.width * 1.3 * thin, h.width * 0.75 * thin, 0.68 * Math.max(0, h.alpha));
      }
      ctx.lineWidth = 0.55;
      for (const w of sim2.webs.values()) {
        if (w.alpha <= 0) continue;
        ctx.strokeStyle = 'rgba(' + WEB_INK + ', ' + (0.45 * w.alpha).toFixed(3) + ')';
        w.links.forEach((l, i) => {
          const [A, B] = w.frozen ? w.frozen[i] : [chainPoint(w.a, l.fa), chainPoint(w.b, l.fb)];
          const mx = (A.x + B.x) / 2 + l.kink, my = (A.y + B.y) / 2 + Math.abs(l.kink) * 0.4;
          ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(mx, my); ctx.lineTo(B.x, B.y); ctx.stroke();
        });
      }
    }

    const QUALITY = { low: { dpr: 1, field: 0.5, subdiv: 2 }, medium: { dpr: 1.5, field: 0.75, subdiv: 3 }, high: { dpr: 2, field: 1, subdiv: 4 } };
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const params = { ...DEFAULTS };
    const sim = new VenomSim(params);
    const cursor = { x: -1e4, y: -1e4, on: false, show: false, vx: 0, vy: 0, t: 0 };
    const noCursor = { x: -1e4, y: -1e4, on: false, show: false, vx: 0, vy: 0 };
    const state = { time: 0, autoLevel: 'medium', parallax: { x: 0, y: 0 }, dpr: 1, inView: true };
    let renderer = null;
    try {
      renderer = new Renderer(canvas);
      document.documentElement.classList.add('venom-webgl-active');
    } catch (err) {
      renderer = null;
    }
    if (!renderer) return;

    function syncPill() {
      const r = button.getBoundingClientRect();
      state.inView = r.bottom > -260 && r.top < window.innerHeight + 260 && r.width > 1 && r.height > 1;
      if (r.width > 1 && r.height > 1) {
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        sim.setPill(makePill(cx, cy, r.width, r.height));
        if (labelOverlay) {
          labelOverlay.style.display = state.inView ? 'inline-flex' : 'none';
          labelOverlay.style.transform = 'translate3d(' + cx.toFixed(1) + 'px, ' + cy.toFixed(1) + 'px, 0) translate(-50%, -50%)';
        }
      } else if (labelOverlay) {
        labelOverlay.style.display = 'none';
      }
    }
    function layout() {
      syncPill();
      const q = QUALITY[state.autoLevel];
      state.dpr = Math.min(window.devicePixelRatio || 1, q.dpr);
      renderer.resize(window.innerWidth, window.innerHeight, state.dpr, q.field);
      threadsCanvas.width = Math.round(window.innerWidth * state.dpr);
      threadsCanvas.height = Math.round(window.innerHeight * state.dpr);
    }
    function onPointer(e) {
      const now = performance.now();
      const dt = Math.max((now - cursor.t) / 1e3, 1 / 240);
      if (cursor.on && dt < 0.2) {
        const vx = (e.clientX - cursor.x) / dt, vy = (e.clientY - cursor.y) / dt;
        cursor.vx += (vx - cursor.vx) * 0.35; cursor.vy += (vy - cursor.vy) * 0.35;
      } else { cursor.vx = cursor.vy = 0; }
      cursor.x = e.clientX; cursor.y = e.clientY; cursor.t = now; cursor.on = true;
      cursor.show = e.pointerType !== 'touch';
    }
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('pointerdown', onPointer, { passive: true });
    window.addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') cursor.on = false; });
    window.addEventListener('pointercancel', () => { cursor.on = false; });
    document.addEventListener('mouseout', (e) => { if (!e.relatedTarget) cursor.on = false; });
    window.addEventListener('blur', () => { cursor.on = false; });
    window.addEventListener('scroll', syncPill, { passive: true });
    new ResizeObserver(layout).observe(button);
    window.addEventListener('resize', layout);

    let raf = 0, last = performance.now();
    function frame(now) {
      raf = requestAnimationFrame(frame);
      let dt = (now - last) / 1e3; last = now;
      if (!(dt > 0)) dt = 0; if (dt > 0.1) dt = 0.1;
      syncPill();
      if (!state.inView) {
        threadsCtx.setTransform(1, 0, 0, 1, 0, 0);
        threadsCtx.clearRect(0, 0, threadsCanvas.width, threadsCanvas.height);
        return;
      }
      state.time += dt;
      const decay = Math.exp(-dt * 6); cursor.vx *= decay; cursor.vy *= decay;
      sim.update(dt, reducedMotion ? noCursor : cursor);
      if (reducedMotion) {
        const d = cursor.on && sim.pill ? sdPill(sim.pill, cursor.x, cursor.y) : Infinity;
        sim.prox = Math.max(0, Math.min(1, 1 - d / params.radius));
      }
      const pill = sim.pill;
      let tx = 0, ty = 0;
      if (pill && cursor.on) {
        tx = ((cursor.x - pill.cx) / window.innerWidth) * 0.35;
        ty = ((cursor.y - pill.cy) / window.innerHeight) * 0.25;
      }
      state.parallax.x += (tx - state.parallax.x) * (1 - Math.exp(-dt * 5));
      state.parallax.y += (ty - state.parallax.y) * (1 - Math.exp(-dt * 5));
      const obj = reducedMotion || !sim.cur.ready ? cursor : sim.cur;
      const shown = { x: obj.x, y: obj.y, on: cursor.on, ang: obj === sim.cur ? sim.cur.ang : 0, pvx: sim.cur.pvx, pvy: sim.cur.pvy };
      renderer.render(sim, {
        cursor: shown, cursorShow: false, time: state.time, reflection: params.reflection,
        thickness: params.thickness, distortion: reducedMotion ? 0 : params.distortion,
        parallax: state.parallax, subdiv: QUALITY[state.autoLevel].subdiv
      });
      drawThreads(threadsCtx, sim, state.dpr);
    }
    function start() { if (raf) return; last = performance.now(); raf = requestAnimationFrame(frame); }
    function stop() { cancelAnimationFrame(raf); raf = 0; }
    let buttonVisible = false;
    const motionQuery = window.matchMedia('(min-width: 1180px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
    function syncPlayback() {
      const canPlay = buttonVisible && !document.hidden && motionQuery.matches;
      document.documentElement.classList.toggle('venom-webgl-active', canPlay);
      canvas.hidden = threadsCanvas.hidden = !canPlay;
      if (!canPlay && labelOverlay) labelOverlay.style.display = 'none';
      if (canPlay) start();
      else stop();
    }
    const observer = new IntersectionObserver(([entry]) => {
      buttonVisible = entry.isIntersecting;
      syncPlayback();
    });
    observer.observe(button);
    document.addEventListener('visibilitychange', syncPlayback);
    motionQuery.addEventListener('change', syncPlayback);
    window.addEventListener('pagehide', stop);
    window.addEventListener('pageshow', syncPlayback);
    layout();
    window.zmeetVenom = { sim, params, state, cursor, layout };
  })();
