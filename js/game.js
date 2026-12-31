import { generateLevel } from './levels.js';
import { getSelectedCannon } from './storage.js';
import { sound } from './audio.js';

const MAX_BLUE_ENTITIES = 240;
const MAX_RED_ENTITIES = 190;
const DEFENSE_LINE_Y = 0.855;
const CANNON_Y = 0.905;

export class MobControlGame {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.cb = callbacks;

    this.width = 360;
    this.height = 640;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.saveState = null;
    this.levelData = null;

    this.status = 'ready'; // 'ready' | 'playing' | 'paused' | 'won' | 'lost'
    this.cannonX = 0.5;
    this.targetCannonX = 0.5;
    this.isPointerDown = false;
    this.activePointerId = null;

    this.fireTimer = 0;
    this.cannonRecoil = 0;
    this.championCharge = 0; // 0..100
    this.elapsed = 0;
    this.shake = 0;

    this.blueMobs = [];
    this.redMobs = [];
    this.particles = [];
    this.floatTexts = [];
    this.bases = [];
    this.gates = [];
    this.walls = [];
    this.boosts = [];

    this._rafId = null;
    this._lastTime = 0;
    this._hudSyncTimer = 0;

    this._bindEvents();
    this.resize();
  }

  _bindEvents() {
    window.addEventListener('resize', () => this.resize());

    const toNormX = (clientX) => {
      const rect = this.canvas.getBoundingClientRect();
      return Math.max(0.08, Math.min(0.92, (clientX - rect.left) / rect.width));
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.status === 'paused' || this.status === 'won' || this.status === 'lost') return;
      sound.unlock();
      this.canvas.setPointerCapture(e.pointerId);
      this.activePointerId = e.pointerId;
      this.isPointerDown = true;
      this.targetCannonX = toNormX(e.clientX);

      if (this.status === 'ready') {
        this.status = 'playing';
        this.cb.onStartPlaying?.();
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.isPointerDown || e.pointerId !== this.activePointerId) return;
      this.targetCannonX = toNormX(e.clientX);
    });

    const endPointer = (e) => {
      if (e.pointerId !== this.activePointerId) return;
      this.isPointerDown = false;
      this.activePointerId = null;
    };

    this.canvas.addEventListener('pointerup', endPointer);
    this.canvas.addEventListener('pointercancel', endPointer);
  }

  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    this.width = Math.max(280, rect.width);
    this.height = Math.max(420, rect.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
  }

  loadLevel(saveState) {
    this.saveState = saveState;
    this.levelData = generateLevel(saveState.level);

    this.status = 'ready';
    this.cannonX = 0.5;
    this.targetCannonX = 0.5;
    this.isPointerDown = false;
    this.activePointerId = null;
    this.fireTimer = 0;
    this.cannonRecoil = 0;
    this.championCharge = 0;
    this.elapsed = 0;
    this.shake = 0;

    this.blueMobs = [];
    this.redMobs = [];
    this.particles = [];
    this.floatTexts = [];

    this.bases = this.levelData.bases.map((b) => ({
      ...b,
      spawnTimer: b.spawnInterval * 0.65,
      waveCount: 0,
      hitFlash: 0,
      destroyed: false
    }));

    this.gates = this.levelData.gates.map((g) => ({ ...g }));
    this.walls = this.levelData.walls.map((w) => ({ ...w }));
    this.boosts = this.levelData.boosts.map((b) => ({ ...b }));

    this.cb.onLevelLoaded?.(this.levelData);
    this._syncHud();
  }

  setPaused(paused) {
    if (paused && this.status === 'playing') {
      this.status = 'paused';
      this.isPointerDown = false;
    } else if (!paused && this.status === 'paused') {
      this.status = 'playing';
      this._lastTime = performance.now();
    }
  }

  updateSaveState(saveState) {
    this.saveState = saveState;
  }

  startLoop() {
    this._lastTime = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this._lastTime) / 1000));
      this._lastTime = now;
      this.update(dt);
      this.render();
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  _getPlayerStats() {
    const up = this.saveState.upgrades;
    const cannon = getSelectedCannon(this.saveState);
    const fireRate = (3.4 + (up.fireRate - 1) * 0.55) * cannon.fireRateMult;
    const mobHp = (1 + (up.mobPower - 1) * 0.22) * cannon.mobHpMult;
    const mobSpeed = (0.215 + (up.mobPower - 1) * 0.006) * cannon.mobSpeedMult;
    const champChargePerShot = (3.6 + (up.champion - 1) * 0.55) * cannon.champChargeMult;
    const champHp = 14 + (up.mobPower - 1) * 4.2;
    return { cannon, fireRate, mobHp, mobSpeed, champChargePerShot, champHp };
  }

  _spawnBlueMob(x, y, { isChampion = false, power = 1, passedGates = null } = {}) {
    const stats = this._getPlayerStats();

    // Crowd cap optimization: merge into existing nearby mob to keep 60 FPS on mobile
    if (!isChampion && this.blueMobs.length >= MAX_BLUE_ENTITIES) {
      const idx = Math.floor(Math.random() * this.blueMobs.length);
      const target = this.blueMobs[idx];
      if (target) {
        target.hp += stats.mobHp * power;
        target.damage += power;
        target.radius = Math.min(0.024, target.radius + 0.0006);
        target.elite = true;
      }
      return;
    }

    const r = isChampion ? 0.032 : 0.0155;
    this.blueMobs.push({
      x: Math.max(0.05, Math.min(0.95, x)),
      y,
      vx: (Math.random() - 0.5) * 0.03,
      vy: -stats.mobSpeed * (isChampion ? 0.86 : 1),
      radius: r,
      hp: isChampion ? stats.champHp : stats.mobHp * power,
      maxHp: isChampion ? stats.champHp : stats.mobHp * power,
      damage: isChampion ? Math.round(stats.champHp * 0.85) : power,
      isChampion,
      elite: power > 1,
      boostTimer: 0,
      animPhase: Math.random() * Math.PI * 2,
      passedGates: passedGates ? new Set(passedGates) : new Set()
    });
  }

  _spawnRedMob(x, y, isGiant = false) {
    if (this.redMobs.length >= MAX_RED_ENTITIES) return;
    const lvlScale = 1 + (this.saveState.level - 1) * 0.08;
    const hp = isGiant ? 8 * lvlScale : 1.0 * (1 + (this.saveState.level - 1) * 0.04);
    const speed = isGiant ? 0.105 : 0.145 + Math.min(0.05, this.saveState.level * 0.003);

    this.redMobs.push({
      x: Math.max(0.06, Math.min(0.94, x)),
      y,
      vx: (Math.random() - 0.5) * 0.035,
      vy: speed,
      radius: isGiant ? 0.028 : 0.0155,
      hp,
      maxHp: hp,
      damage: isGiant ? 5 : 1,
      isGiant,
      animPhase: Math.random() * Math.PI * 2
    });
  }

  _addParticles(x, y, color, count = 8, speed = 0.22) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 260) break;
      const angle = Math.random() * Math.PI * 2;
      const mag = (0.35 + Math.random() * 0.65) * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag,
        size: 2.5 + Math.random() * 3.5,
        color,
        life: 0.28 + Math.random() * 0.28,
        maxLife: 0.55
      });
    }
  }

  _addFloatText(x, y, text, color = '#fff', size = 15) {
    if (this.floatTexts.length > 40) this.floatTexts.shift();
    this.floatTexts.push({ x, y, text, color, size, life: 0.75, maxLife: 0.75 });
  }

  update(dt) {
    this.elapsed += dt;
    this.cannonRecoil = Math.max(0, this.cannonRecoil - dt * 5.5);
    this.shake = Math.max(0, this.shake - dt * 28);

    // Move gates even while ready so player can read the pattern
    for (const g of this.gates) {
      if (g.moveRange > 0) {
        g.x = g.baseX + Math.sin(this.elapsed * g.moveSpeed + g.phase) * g.moveRange;
      }
      g.pulse = Math.max(0, g.pulse - dt * 4.5);
    }

    // Smooth cannon follow
    this.cannonX += (this.targetCannonX - this.cannonX) * Math.min(1, dt * 22);

    this._updateParticlesAndText(dt);

    if (this.status !== 'playing') return;

    const stats = this._getPlayerStats();

    // Firing logic
    if (this.isPointerDown) {
      this.fireTimer -= dt;
      if (this.fireTimer <= 0) {
        this.fireTimer = 1 / stats.fireRate;
        this.cannonRecoil = 1;
        sound.playFire();

        const shots = stats.cannon.shotsPerFire;
        for (let s = 0; s < shots; s++) {
          const offset = shots === 2 ? (s === 0 ? -0.028 : 0.028) : (Math.random() - 0.5) * 0.014;
          this._spawnBlueMob(this.cannonX + offset, CANNON_Y - 0.045);
        }

        this.championCharge = Math.min(100, this.championCharge + stats.champChargePerShot);
        if (this.championCharge >= 100) {
          this.championCharge = 0;
          this._spawnBlueMob(this.cannonX, CANNON_Y - 0.055, { isChampion: true });
          this._addParticles(this.cannonX, CANNON_Y - 0.05, '#fbbf24', 18, 0.35);
          this._addFloatText(this.cannonX, CANNON_Y - 0.09, '👑 CAMPEÃO!', '#fde047', 17);
          sound.playChampion();
          if (navigator.vibrate) navigator.vibrate(35);
          this.cb.onChampionSpawn?.();
        }
      }
    }

    // Enemy base spawning
    for (const base of this.bases) {
      base.hitFlash = Math.max(0, base.hitFlash - dt * 6);
      if (base.destroyed) continue;
      base.spawnTimer -= dt;
      if (base.spawnTimer <= 0) {
        base.spawnTimer = base.spawnInterval;
        base.waveCount += 1;
        const spawnGiant = base.giantEvery > 0 && base.waveCount % base.giantEvery === 0;
        if (spawnGiant) {
          this._spawnRedMob(base.x, base.y + 0.055, true);
          this._addFloatText(base.x, base.y + 0.09, '⚠️ GIGANTE!', '#fca5a5', 14);
        }
        for (let i = 0; i < base.waveSize; i++) {
          const spreadX = (Math.random() - 0.5) * 0.14;
          const spreadY = Math.random() * 0.04;
          this._spawnRedMob(base.x + spreadX, base.y + 0.045 + spreadY, false);
        }
      }
    }

    this._updateBlueMobs(dt);
    this._updateRedMobs(dt);
    this._resolveMobCollisions();
    this._checkWinLoss();

    this._hudSyncTimer += dt;
    if (this._hudSyncTimer >= 0.08) {
      this._hudSyncTimer = 0;
      this._syncHud();
    }
  }

  _updateParticlesAndText(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const t = this.floatTexts[i];
      t.y -= 0.08 * dt;
      t.life -= dt;
      if (t.life <= 0) this.floatTexts.splice(i, 1);
    }
  }

  _steerAroundWalls(mob, dt) {
    for (const w of this.walls) {
      const halfW = w.width / 2 + mob.radius;
      const halfH = w.height / 2 + mob.radius;
      const dx = mob.x - w.x;
      const dy = mob.y - w.y;
      if (Math.abs(dx) < halfW && Math.abs(dy) < halfH) {
        const overlapX = halfW - Math.abs(dx);
        const overlapY = halfH - Math.abs(dy);
        if (overlapX < overlapY) {
          mob.x += dx >= 0 ? overlapX : -overlapX;
          mob.vx += (dx >= 0 ? 0.14 : -0.14) * dt * 10;
        } else {
          mob.y += dy >= 0 ? overlapY : -overlapY;
          // Slide sideways around horizontal walls
          const slideDir = mob.x < w.x ? -1 : 1;
          mob.x += slideDir * 0.24 * dt;
        }
      }
    }
  }

  _updateBlueMobs(dt) {
    const aliveBases = this.bases.filter((b) => !b.destroyed);
    const newlySpawned = [];

    for (let i = this.blueMobs.length - 1; i >= 0; i--) {
      const m = this.blueMobs[i];
      m.animPhase += dt * 16;

      // Speed boost pads
      m.boostTimer = Math.max(0, m.boostTimer - dt);
      for (const pad of this.boosts) {
        if (Math.abs(m.x - pad.x) < pad.width / 2 && Math.abs(m.y - pad.y) < pad.height / 2) {
          m.boostTimer = 0.55;
        }
      }
      const speedMult = m.boostTimer > 0 ? 1.55 : 1.0;

      // Gentle homing toward nearest alive enemy base once past top half
      if (aliveBases.length > 0 && m.y < 0.36) {
        let nearest = aliveBases[0];
        let bestDist = Infinity;
        for (const b of aliveBases) {
          const d = Math.hypot(b.x - m.x, b.y - m.y);
          if (d < bestDist) {
            bestDist = d;
            nearest = b;
          }
        }
        const dirX = nearest.x - m.x;
        m.vx += Math.max(-0.55, Math.min(0.55, dirX * 2.2)) * dt;
      }

      m.vx *= 0.94;
      m.x += m.vx * dt;
      m.y += m.vy * speedMult * dt;

      // Arena side bounds
      if (m.x < 0.04) { m.x = 0.04; m.vx = Math.abs(m.vx); }
      if (m.x > 0.96) { m.x = 0.96; m.vx = -Math.abs(m.vx); }

      this._steerAroundWalls(m, dt);

      // Gate crossing check
      let removed = false;
      for (const g of this.gates) {
        if (m.passedGates.has(g.id)) continue;
        if (Math.abs(m.y - g.y) < 0.022 && Math.abs(m.x - g.x) < g.width / 2) {
          m.passedGates.add(g.id);
          g.pulse = 1;

          if (g.op === 'mul') {
            sound.playGate(true);
            const clones = g.value - 1;
            for (let c = 0; c < clones; c++) {
              newlySpawned.push({
                x: m.x + (Math.random() - 0.5) * 0.055,
                y: m.y + (Math.random() - 0.5) * 0.025,
                isChampion: m.isChampion,
                power: m.damage,
                passedGates: m.passedGates
              });
            }
          } else if (g.op === 'add') {
            sound.playGate(true);
            // Add gate spawns bonus mobs on first crossings, then acts as small boost
            const bonusCount = Math.min(6, Math.max(1, Math.round(g.value / 4)));
            for (let c = 0; c < bonusCount; c++) {
              newlySpawned.push({
                x: g.x + (Math.random() - 0.5) * (g.width * 0.7),
                y: g.y - 0.015 - Math.random() * 0.02,
                isChampion: false,
                power: 1,
                passedGates: m.passedGates
              });
            }
          } else if (g.op === 'sub' || g.op === 'div') {
            sound.playGate(false);
            if (!m.isChampion && Math.random() < (g.op === 'div' ? 0.5 : 0.65)) {
              this._addParticles(m.x, m.y, '#ef4444', 5, 0.16);
              this.blueMobs.splice(i, 1);
              removed = true;
              break;
            }
          }
        }
      }
      if (removed) continue;

      // Hit enemy bases
      for (const b of aliveBases) {
        if (Math.hypot(m.x - b.x, m.y - b.y) < 0.072 + m.radius) {
          const dmg = Math.max(1, Math.round(m.damage));
          b.hp = Math.max(0, b.hp - dmg);
          b.hitFlash = 1;
          this._addParticles(m.x, m.y, m.isChampion ? '#fbbf24' : '#38bdf8', m.isChampion ? 14 : 6, 0.25);
          if (m.isChampion || dmg >= 3) {
            this._addFloatText(b.x + (Math.random() - 0.5) * 0.08, b.y + 0.02, `-${dmg}`, '#fde047', 15);
          }
          sound.playHit();

          if (b.hp <= 0 && !b.destroyed) {
            b.destroyed = true;
            this.shake = 12;
            sound.playBaseBoom();
            if (navigator.vibrate) navigator.vibrate([40, 30, 70]);
            this._addParticles(b.x, b.y, '#fbbf24', 36, 0.5);
            this._addParticles(b.x, b.y, '#ef4444', 24, 0.42);
            this._addFloatText(b.x, b.y, '💥 DESTRUÍDA!', '#fde047', 19);
          }

          this.blueMobs.splice(i, 1);
          removed = true;
          break;
        }
      }
      if (removed) continue;

      // Off top of screen safety
      if (m.y < -0.05) {
        this.blueMobs.splice(i, 1);
      }
    }

    for (const s of newlySpawned) {
      this._spawnBlueMob(s.x, s.y, s);
    }

    // Light crowd separation among blue mobs (sampled for mobile 60 FPS)
    const len = this.blueMobs.length;
    const step = len > 110 ? 2 : 1;
    for (let i = 0; i < len; i += step) {
      const a = this.blueMobs[i];
      for (let j = i + 1; j < Math.min(len, i + 12); j++) {
        const b = this.blueMobs[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = (a.radius + b.radius) * 0.85;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.000001 && d2 < minDist * minDist) {
          const d = Math.sqrt(d2);
          const push = (minDist - d) * 0.25;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  _updateRedMobs(dt) {
    for (let i = this.redMobs.length - 1; i >= 0; i--) {
      const m = this.redMobs[i];
      m.animPhase += dt * 14;
      m.vx *= 0.94;
      m.x += m.vx * dt;
      m.y += m.vy * dt;

      if (m.x < 0.04) { m.x = 0.04; m.vx = Math.abs(m.vx); }
      if (m.x > 0.96) { m.x = 0.96; m.vx = -Math.abs(m.vx); }

      this._steerAroundWalls(m, dt);
    }
  }

  _resolveMobCollisions() {
    for (let i = this.blueMobs.length - 1; i >= 0; i--) {
      const b = this.blueMobs[i];
      for (let j = this.redMobs.length - 1; j >= 0; j--) {
        const r = this.redMobs[j];
        const dx = b.x - r.x;
        const dy = b.y - r.y;
        const hitDist = b.radius + r.radius;
        if (dx * dx + dy * dy <= hitDist * hitDist) {
          const bDmg = b.hp;
          const rDmg = r.hp;
          b.hp -= rDmg;
          r.hp -= bDmg;

          this._addParticles((b.x + r.x) * 0.5, (b.y + r.y) * 0.5, '#ffffff', 4, 0.18);
          sound.playHit();

          if (r.hp <= 0) {
            this._addParticles(r.x, r.y, '#ef4444', r.isGiant ? 16 : 5, 0.22);
            this.redMobs.splice(j, 1);
          }
          if (b.hp <= 0) {
            this._addParticles(b.x, b.y, b.isChampion ? '#fbbf24' : '#38bdf8', b.isChampion ? 16 : 5, 0.22);
            this.blueMobs.splice(i, 1);
            break;
          }
        }
      }
    }
  }

  _checkWinLoss() {
    // Victory: all enemy bases destroyed
    if (this.bases.every((b) => b.destroyed)) {
      this.status = 'won';
      this.isPointerDown = false;
      const survivors = this.blueMobs.length;
      const baseReward = this.levelData.reward;
      const bonusReward = Math.min(180, Math.round(survivors * 1.5));
      sound.playVictory();
      this._syncHud();
      this.cb.onWin?.({ baseReward, bonusReward, total: baseReward + bonusReward });
      return;
    }

    // Defeat: any red mob crosses player defense line
    for (const r of this.redMobs) {
      if (r.y + r.radius >= DEFENSE_LINE_Y) {
        this.status = 'lost';
        this.isPointerDown = false;
        this.shake = 10;
        const consolation = Math.round(this.levelData.reward * 0.28);
        sound.playDefeat();
        if (navigator.vibrate) navigator.vibrate([80, 40, 80]);
        this._syncHud();
        this.cb.onLose?.({ consolation });
        return;
      }
    }
  }

  _syncHud() {
    this.cb.onHudUpdate?.({
      blueCount: this.blueMobs.length,
      redCount: this.redMobs.length,
      champPct: Math.round(this.championCharge)
    });
  }

  /* ==================== RENDERING ==================== */

  render() {
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Screen shake offset
    if (this.shake > 0.2) {
      const sx = (Math.random() - 0.5) * this.shake;
      const sy = (Math.random() - 0.5) * this.shake;
      ctx.translate(sx, sy);
    }

    // Arena floor gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#1e293b');
    bgGrad.addColorStop(0.5, '#16243d');
    bgGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle tactical grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1;
    const gridStep = W / 8;
    for (let x = gridStep; x < W; x += gridStep) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = gridStep; y < H; y += gridStep) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Speed boost pads
    for (const pad of this.boosts) {
      this._drawBoostPad(ctx, pad, W, H);
    }

    // Player defense danger line
    const defY = DEFENSE_LINE_Y * H;
    ctx.save();
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(12, defY);
    ctx.lineTo(W - 12, defY);
    ctx.stroke();
    ctx.restore();

    // Walls
    for (const w of this.walls) {
      this._drawWall(ctx, w, W, H);
    }

    // Gates
    for (const g of this.gates) {
      this._drawGate(ctx, g, W, H);
    }

    // Enemy Bases
    for (const b of this.bases) {
      this._drawBase(ctx, b, W, H);
    }

    // Red Mobs
    for (const r of this.redMobs) {
      this._drawMob(ctx, r, W, H, false);
    }

    // Blue Mobs
    for (const b of this.blueMobs) {
      this._drawMob(ctx, b, W, H, true);
    }

    // Player Cannon
    this._drawCannon(ctx, W, H);

    // Particles
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x * W, p.y * H, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating Texts
    for (const t of this.floatTexts) {
      ctx.globalAlpha = Math.max(0, t.life / t.maxLife);
      ctx.font = `900 ${t.size}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.strokeText(t.text, t.x * W, t.y * H);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x * W, t.y * H);
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  _drawBoostPad(ctx, pad, W, H) {
    const px = (pad.x - pad.width / 2) * W;
    const py = (pad.y - pad.height / 2) * H;
    const pw = pad.width * W;
    const ph = pad.height * H;

    ctx.save();
    ctx.fillStyle = 'rgba(34, 197, 94, 0.18)';
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 10);
    ctx.fill();
    ctx.stroke();

    // Animated chevrons pointing up
    const offset = ((this.elapsed * 40) % 18);
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 2.5;
    for (let cy = ph - 6 - offset; cy > 6; cy -= 18) {
      ctx.beginPath();
      ctx.moveTo(px + pw * 0.25, py + cy + 6);
      ctx.lineTo(px + pw * 0.5, py + cy);
      ctx.lineTo(px + pw * 0.75, py + cy + 6);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawWall(ctx, w, W, H) {
    const wx = (w.x - w.width / 2) * W;
    const wy = (w.y - w.height / 2) * H;
    const ww = w.width * W;
    const wh = w.height * H;

    ctx.save();
    ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
    ctx.beginPath();
    ctx.roundRect(wx + 3, wy + 5, ww, wh, 8);
    ctx.fill();

    const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
    grad.addColorStop(0, '#64748b');
    grad.addColorStop(1, '#334155');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(wx, wy, ww, wh, 8);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _drawGate(ctx, g, W, H) {
    const positive = g.op === 'mul' || g.op === 'add';
    const gw = g.width * W;
    const gh = 34;
    const gx = g.x * W - gw / 2;
    const gy = g.y * H - gh / 2;
    const scale = 1 + g.pulse * 0.08;

    ctx.save();
    ctx.translate(g.x * W, g.y * H);
    ctx.scale(scale, scale);
    ctx.translate(-g.x * W, -g.y * H);

    // Gate body glow
    ctx.fillStyle = positive ? 'rgba(56, 189, 248, 0.24)' : 'rgba(239, 68, 68, 0.26)';
    ctx.strokeStyle = positive ? '#38bdf8' : '#f87171';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(gx, gy, gw, gh, 10);
    ctx.fill();
    ctx.stroke();

    // Side pillars
    ctx.fillStyle = positive ? '#0284c7' : '#dc2626';
    ctx.beginPath();
    ctx.roundRect(gx - 4, gy - 3, 9, gh + 6, 4);
    ctx.roundRect(gx + gw - 5, gy - 3, 9, gh + 6, 4);
    ctx.fill();

    // Label
    const label =
      g.op === 'mul' ? `×${g.value}` :
      g.op === 'add' ? `+${g.value}` :
      g.op === 'div' ? `÷${g.value}` :
      `-${g.value}`;

    ctx.font = '900 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = positive ? '#0284c7' : '#dc2626';
    ctx.shadowBlur = 10;
    ctx.fillText(label, g.x * W, g.y * H + 1);
    ctx.restore();
  }

  _drawBase(ctx, b, W, H) {
    const bx = b.x * W;
    const by = b.y * H;

    if (b.destroyed) {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.6)';
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bx, by, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = '20px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('💨', bx, by);
      ctx.restore();
      return;
    }

    const r = this.levelData.boss && b.maxHp >= 200 ? 38 : 30;
    const flash = b.hitFlash > 0;

    ctx.save();
    // Shadow
    ctx.fillStyle = 'rgba(2, 6, 23, 0.5)';
    ctx.beginPath();
    ctx.ellipse(bx, by + r * 0.72, r * 1.05, r * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();

    // Fortress body
    const grad = ctx.createRadialGradient(bx - 8, by - 10, 4, bx, by, r);
    grad.addColorStop(0, flash ? '#ffffff' : '#f87171');
    grad.addColorStop(0.55, flash ? '#fca5a5' : '#dc2626');
    grad.addColorStop(1, '#7f1d1d');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#fecaca';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(bx - r, by - r * 0.85, r * 2, r * 1.7, 14);
    ctx.fill();
    ctx.stroke();

    // Battlements
    ctx.fillStyle = '#991b1b';
    for (let k = -1; k <= 1; k++) {
      ctx.fillRect(bx + k * (r * 0.62) - 6, by - r * 0.98, 12, 8);
    }

    // HP text
    ctx.font = `900 ${r > 32 ? 19 : 16}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(Math.ceil(b.hp), bx, by + 2);

    // HP bar below base
    const barW = r * 2.1;
    const barH = 7;
    const ratio = Math.max(0, b.hp / b.maxHp);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.roundRect(bx - barW / 2, by + r * 0.95, barW, barH, 4);
    ctx.fill();

    ctx.fillStyle = ratio > 0.4 ? '#ef4444' : '#fbbf24';
    ctx.beginPath();
    ctx.roundRect(bx - barW / 2, by + r * 0.95, barW * ratio, barH, 4);
    ctx.fill();
    ctx.restore();
  }

  _drawMob(ctx, m, W, H, isBlue) {
    const mx = m.x * W;
    const my = m.y * H;
    const r = m.radius * W;
    const bob = Math.sin(m.animPhase) * (r * 0.16);

    ctx.save();
    // Ground shadow
    ctx.fillStyle = 'rgba(2, 6, 23, 0.36)';
    ctx.beginPath();
    ctx.ellipse(mx, my + r * 0.72, r * 0.9, r * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Champion / Giant aura
    if (m.isChampion || m.isGiant) {
      ctx.strokeStyle = m.isChampion ? 'rgba(251, 191, 36, 0.75)' : 'rgba(248, 113, 113, 0.75)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(mx, my + bob, r * 1.25, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Body
    ctx.fillStyle = isBlue
      ? (m.isChampion ? '#f59e0b' : m.elite ? '#38bdf8' : '#2563eb')
      : (m.isGiant ? '#991b1b' : '#ef4444');
    ctx.beginPath();
    ctx.arc(mx, my + bob, r, 0, Math.PI * 2);
    ctx.fill();

    // Highlight / Head shine
    ctx.fillStyle = isBlue
      ? (m.isChampion ? '#fef08a' : '#bae6fd')
      : '#fecaca';
    ctx.beginPath();
    ctx.arc(mx - r * 0.25, my + bob - r * 0.28, r * 0.34, 0, Math.PI * 2);
    ctx.fill();

    // Crown for Champion
    if (m.isChampion) {
      ctx.font = `${Math.round(r * 1.2)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('👑', mx, my + bob - r * 1.15);
    }

    ctx.restore();
  }

  _drawCannon(ctx, W, H) {
    const cx = this.cannonX * W;
    const cy = CANNON_Y * H + this.cannonRecoil * 7;
    const cannon = getSelectedCannon(this.saveState);

    ctx.save();
    // Aim guide beam while firing
    if (this.isPointerDown && this.status === 'playing') {
      const beamGrad = ctx.createLinearGradient(cx, cy - 28, cx, cy - H * 0.35);
      beamGrad.addColorStop(0, 'rgba(56, 189, 248, 0.28)');
      beamGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(cx - 12, cy - H * 0.35, 24, H * 0.32);
    }

    // Track rail
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(W * 0.08, CANNON_Y * H + 8);
    ctx.lineTo(W * 0.92, CANNON_Y * H + 8);
    ctx.stroke();

    // Wheels
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - 32, cy - 4, 12, 24, 5);
    ctx.roundRect(cx + 20, cy - 4, 12, 24, 5);
    ctx.fill();
    ctx.stroke();

    // Barrel(s)
    ctx.fillStyle = cannon.color;
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2.5;
    if (cannon.shotsPerFire === 2) {
      ctx.beginPath();
      ctx.roundRect(cx - 20, cy - 34, 16, 36, 6);
      ctx.roundRect(cx + 4, cy - 34, 16, 36, 6);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.roundRect(cx - 14, cy - 36, 28, 38, 8);
      ctx.fill();
      ctx.stroke();
    }

    // Cannon base dome
    const domeGrad = ctx.createRadialGradient(cx - 5, cy - 2, 3, cx, cy + 4, 24);
    domeGrad.addColorStop(0, '#93c5fd');
    domeGrad.addColorStop(0.5, cannon.color);
    domeGrad.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.arc(cx, cy + 6, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}
