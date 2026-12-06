(function (global) {
  "use strict";

  const CANVAS_W = 1200;
  const CANVAS_H = 680;
  const GRAVITY = 1450;
  const MOVE_SPEED = 278;
  const JUMP_VEL = -600;
  const CRUMBLE_DURATION = 2.0;

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function angleDiff(a, b) {
    let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  class GameEngine {
    constructor(canvas, callbacks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.cb = callbacks;

      this.mode = "menu"; // menu | playing | paused | level_clear | gameover | victory_anim | victory
      this.currentLevelIndex = 0;
      this.time = 0;
      this.levelTime = 0;
      this.totalRunTime = 0;
      this.lives = 3;
      this.maxLives = 3;

      this.keys = new Set();
      this.jumpBuffer = 0;
      this.coyoteTimer = 0;

      this.player = null;
      this.platforms = [];
      this.strings = [];
      this.predators = [];
      this.particles = [];
      this.pollen = [];
      this.decorVines = [];
      this.conduitPulses = [];

      this.selectedStringId = null;
      this.draggingStringId = null;
      this.dragStartT = 0;
      this.coupledSnapshots = {};
      this.arrowAdjusting = false;

      this.screenShake = 0;
      this.victoryAnimTimer = 0;
      this.tutorialIndex = 0;

      this.initAmbientScene();
    }

    initAmbientScene() {
      this.pollen = [];
      for (let i = 0; i < 42; i++) {
        this.pollen.push({
          x: Math.random() * CANVAS_W,
          y: Math.random() * CANVAS_H,
          r: 1.4 + Math.random() * 2.6,
          vx: -10 + Math.random() * 20,
          vy: -14 - Math.random() * 18,
          alpha: 0.25 + Math.random() * 0.55,
          phase: Math.random() * Math.PI * 2
        });
      }

      this.decorVines = [];
      for (let i = 0; i < 14; i++) {
        this.decorVines.push({
          x: (i / 13) * CANVAS_W + (Math.random() - 0.5) * 40,
          len: 95 + Math.random() * 185,
          amp: 6 + Math.random() * 12,
          freq: 0.9 + Math.random() * 0.9,
          phase: Math.random() * Math.PI * 2,
          hasFlower: Math.random() > 0.35,
          flowerIdx: i % 3
        });
      }
    }

    loadLevel(index) {
      const def = global.CHAMELEON_LEVELS[index];
      if (!def) return;

      this.currentLevelIndex = index;
      this.levelDef = def;
      this.levelTime = 0;
      this.lives = this.maxLives;
      this.tutorialIndex = 0;
      this.screenShake = 0;
      this.particles = [];
      this.conduitPulses = [];
      this.selectedStringId = null;
      this.draggingStringId = null;

      this.player = {
        x: def.spawn.x,
        y: def.spawn.y,
        w: 28,
        h: 42,
        vx: 0,
        vy: 0,
        facing: 1,
        onGround: false,
        walkCycle: 0,
        invulnTimer: 0,
        lastSafeX: def.spawn.x,
        lastSafeY: def.spawn.y
      };

      this.platforms = def.platforms.map((p) => ({
        ...p,
        triggered: false,
        timer: CRUMBLE_DURATION,
        collapsed: false,
        crackPlayed: false,
        activateAnim: p.active ? 1 : 0
      }));

      this.strings = def.strings.map((s) => ({
        ...s,
        t: s.initialT,
        targetT: s.targetA / (s.targetA + s.targetB),
        solved: false,
        warningTimer: 0,
        pluckAmp: 0,
        unlocked: !s.requires
      }));

      this.predators = def.predators.map((pr) => {
        const cycle = pr.cycle || [3.0, 1.4, 2.0];
        const totalCycle = cycle[0] + cycle[1] + cycle[2];
        const offset = (pr.phaseOffset || 0) % totalCycle;
        return {
          ...pr,
          cycle,
          cycleClock: offset,
          state: "dormant", // dormant | warning | active
          currentAngle: (pr.angleDeg * Math.PI) / 180,
          coneHalfAngle: 0.25, // ~14.3 deg half-angle
          blinkTimer: 1 + Math.random() * 2.5,
          warnedThisCycle: false
        };
      });

      this.mode = "playing";
      this.cb.onLevelLoaded(this);
      this.updateTutorialHint();
    }

    updateTutorialHint() {
      if (!this.levelDef || !this.levelDef.tutorials || !this.levelDef.tutorials.length) {
        this.cb.onTutorial("");
        return;
      }
      const solvedCount = this.strings.filter((s) => s.solved).length;
      if (this.currentLevelIndex === 0) {
        if (solvedCount === 0 && this.player.x < 420) {
          this.cb.onTutorial(this.levelDef.tutorials[0]);
        } else if (solvedCount === 0) {
          this.cb.onTutorial(this.levelDef.tutorials[1]);
        } else {
          this.cb.onTutorial("Vine Bridge extended! Leap into the glowing Exit Portal to advance.");
        }
      } else {
        const idx = Math.min(solvedCount > 0 ? 1 : 0, this.levelDef.tutorials.length - 1);
        this.cb.onTutorial(this.levelDef.tutorials[idx]);
      }
    }

    getNodePos(s) {
      return {
        x: lerp(s.x1, s.x2, s.t),
        y: lerp(s.y1, s.y2, s.t)
      };
    }

    getStringFormattedRatio(s) {
      const sum = s.targetA + s.targetB;
      const a = s.t * sum;
      const b = (1 - s.t) * sum;
      return `${a.toFixed(2)} : ${b.toFixed(2)}`;
    }

    isPortalOpen() {
      return this.strings.every((s) => s.solved);
    }

    // Input Handling
    handleKeyDown(code) {
      this.keys.add(code);
      if (this.mode !== "playing") return;

      if (code === "Space" || code === "KeyW") {
        this.jumpBuffer = 0.12;
      }

      if (code === "KeyE") {
        this.interactOrCycleString();
      }

      if (code === "Enter" && this.selectedStringId) {
        const s = this.strings.find((st) => st.id === this.selectedStringId);
        if (s && !s.solved) this.testStringRatio(s);
      }

      if (
        this.selectedStringId &&
        (code === "ArrowLeft" || code === "ArrowRight" || code === "ArrowUp" || code === "ArrowDown")
      ) {
        if (!this.arrowAdjusting) {
          const s = this.strings.find((st) => st.id === this.selectedStringId);
          if (s && !s.solved) {
            this.arrowAdjusting = true;
            this.beginCoupleSnapshot(s);
          }
        }
      }
    }

    handleKeyUp(code) {
      this.keys.delete(code);
      if (this.mode !== "playing") return;

      if (
        this.arrowAdjusting &&
        (code === "ArrowLeft" || code === "ArrowRight" || code === "ArrowUp" || code === "ArrowDown")
      ) {
        const stillHeld =
          this.keys.has("ArrowLeft") ||
          this.keys.has("ArrowRight") ||
          this.keys.has("ArrowUp") ||
          this.keys.has("ArrowDown");
        if (!stillHeld) {
          this.arrowAdjusting = false;
          const s = this.strings.find((st) => st.id === this.selectedStringId);
          if (s && !s.solved) {
            this.testStringRatio(s);
          }
        }
      }
    }

    interactOrCycleString() {
      const unsolved = this.strings.filter((s) => !s.solved);
      if (!unsolved.length) return;
      const currentIdx = unsolved.findIndex((s) => s.id === this.selectedStringId);
      const next = unsolved[(currentIdx + 1) % unsolved.length];
      this.selectedStringId = next.id;
      next.pluckAmp = 10;
      global.ChameleonAudio.playStringPluck(next.t);
      this.cb.onHUDUpdate(this);
    }

    canvasPointFromEvent(e) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * CANVAS_W,
        y: ((e.clientY - rect.top) / rect.height) * CANVAS_H
      };
    }

    handlePointerDown(e) {
      if (this.mode !== "playing") return;
      const pt = this.canvasPointFromEvent(e);

      // Find closest node or string segment
      let bestString = null;
      let bestDist = Infinity;

      for (const s of this.strings) {
        const node = this.getNodePos(s);
        const dNode = Math.hypot(pt.x - node.x, pt.y - node.y);
        if (dNode < 32 && dNode < bestDist) {
          bestDist = dNode;
          bestString = s;
        }
      }

      if (!bestString) {
        for (const s of this.strings) {
          const dSeg = this.distPointToSegment(pt.x, pt.y, s.x1, s.y1, s.x2, s.y2);
          if (dSeg < 22 && dSeg < bestDist) {
            bestDist = dSeg;
            bestString = s;
          }
        }
      }

      if (bestString) {
        this.selectedStringId = bestString.id;
        if (bestString.solved) {
          this.cb.onToast(`${bestString.label} is already synchronized!`, "success");
          this.cb.onHUDUpdate(this);
          return;
        }
        this.draggingStringId = bestString.id;
        this.beginCoupleSnapshot(bestString);
        this.projectPointerToString(pt, bestString);
        bestString.pluckAmp = 14;
        global.ChameleonAudio.playStringPluck(bestString.t);
        this.cb.onHUDUpdate(this);
      } else {
        // Click empty space to deselect node so arrows can move player freely
        this.selectedStringId = null;
        this.cb.onHUDUpdate(this);
      }
    }

    handlePointerMove(e) {
      if (this.mode !== "playing" || !this.draggingStringId) return;
      const s = this.strings.find((st) => st.id === this.draggingStringId);
      if (!s || s.solved) return;
      const pt = this.canvasPointFromEvent(e);
      this.projectPointerToString(pt, s);
      s.pluckAmp = 10;
      global.ChameleonAudio.playStringPluck(s.t);
      this.cb.onHUDUpdate(this);
    }

    handlePointerUp() {
      if (this.mode !== "playing" || !this.draggingStringId) return;
      const s = this.strings.find((st) => st.id === this.draggingStringId);
      this.draggingStringId = null;
      if (s && !s.solved) {
        this.testStringRatio(s);
      }
    }

    beginCoupleSnapshot(s) {
      this.dragStartT = s.t;
      this.coupledSnapshots = {};
      for (const st of this.strings) {
        this.coupledSnapshots[st.id] = st.t;
      }
    }

    applyStringMove(s, newT) {
      const clampedT = clamp(newT, 0.08, 0.92);
      const delta = clampedT - this.dragStartT;
      s.t = clampedT;

      if (s.couplesTo) {
        const target = this.strings.find((st) => st.id === s.couplesTo);
        if (target && !target.solved) {
          const base = this.coupledSnapshots[target.id] !== undefined ? this.coupledSnapshots[target.id] : target.t;
          target.t = clamp(base + delta * s.couplingFactor, 0.08, 0.92);
          target.pluckAmp = Math.max(target.pluckAmp, 8);
        }
      }
    }

    projectPointerToString(pt, s) {
      const dx = s.x2 - s.x1;
      const dy = s.y2 - s.y1;
      const lenSq = dx * dx + dy * dy;
      const rawT = ((pt.x - s.x1) * dx + (pt.y - s.y1) * dy) / lenSq;
      this.applyStringMove(s, rawT);
    }

    distPointToSegment(px, py, x1, y1, x2, y2) {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const lenSq = dx * dx + dy * dy;
      const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
      return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
    }

    testStringRatio(s) {
      if (s.requires) {
        const prereq = this.strings.find((st) => st.id === s.requires);
        if (prereq && !prereq.solved) {
          s.warningTimer = 0.85;
          global.ChameleonAudio.playDissonance();
          this.cb.onToast(`Synchronize ${prereq.label} before ${s.label}!`, "warn");
          return;
        }
      }

      const diff = Math.abs(s.t - s.targetT);
      if (diff <= s.tolerance) {
        s.t = s.targetT;
        s.solved = true;
        s.pluckAmp = 18;
        global.ChameleonAudio.playHarmonicLock();
        this.activateMechanismForString(s);
        this.spawnHarmonicBurst(this.getNodePos(s), s.baseColor);

        // Unlock next string and release selection so Arrow keys resume player movement
        const nextUnsolved = this.strings.find((st) => !st.solved);
        if (nextUnsolved) {
          nextUnsolved.unlocked = true;
        }
        this.selectedStringId = null;
        this.arrowAdjusting = false;
        this.updateTutorialHint();
      } else {
        s.warningTimer = 0.85;
        s.pluckAmp = 15;
        global.ChameleonAudio.playDissonance();
        const cur = this.getStringFormattedRatio(s);
        this.cb.onToast(`Dissonance! ${cur} ≠ ${s.targetA} : ${s.targetB}`, "warn");
      }
      this.cb.onHUDUpdate(this);
    }

    activateMechanismForString(s) {
      const plat = this.platforms.find((p) => p.id === s.mechanismId);
      if (plat) {
        plat.active = true;
        const node = this.getNodePos(s);
        this.conduitPulses.push({
          x1: node.x,
          y1: node.y,
          x2: plat.x + plat.w * 0.5,
          y2: plat.y + plat.h * 0.5,
          t: 0,
          color: s.baseColor
        });
        this.cb.onToast(`${s.label} Synchronized! ${plat.label} Activated`, "success");
      } else {
        this.cb.onToast(`${s.label} Synchronized!`, "success");
      }
    }

    spawnHarmonicBurst(pos, color) {
      for (let i = 0; i < 24; i++) {
        const ang = (i / 24) * Math.PI * 2 + Math.random() * 0.2;
        const spd = 70 + Math.random() * 140;
        this.particles.push({
          x: pos.x,
          y: pos.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 2.2 + Math.random() * 3.2,
          life: 0.65 + Math.random() * 0.4,
          maxLife: 1.0,
          color,
          gravity: 110
        });
      }
    }

    spawnDebris(tile) {
      for (let i = 0; i < 18; i++) {
        this.particles.push({
          x: tile.x + Math.random() * tile.w,
          y: tile.y + Math.random() * tile.h,
          vx: -65 + Math.random() * 130,
          vy: -40 + Math.random() * 60,
          r: 3 + Math.random() * 4.5,
          life: 0.8 + Math.random() * 0.45,
          maxLife: 1.2,
          color: i % 2 === 0 ? "#8a6d46" : "#ffd166",
          gravity: 680
        });
      }
    }

    // Main Update
    update(dt) {
      const clampedDt = Math.min(dt, 0.04);
      this.time += clampedDt;
      this.updatePollen(clampedDt);
      this.updateParticles(clampedDt);

      if (this.screenShake > 0) {
        this.screenShake = Math.max(0, this.screenShake - clampedDt * 24);
      }

      if (this.mode === "victory_anim") {
        this.victoryAnimTimer += clampedDt;
        if (Math.random() < 0.45) {
          const core = this.levelDef.theme.corePos || { x: 600, y: 300 };
          const colors = ["#4af2ba", "#4de3ff", "#ffd166", "#ff5ca8"];
          this.spawnHarmonicBurst(core, colors[Math.floor(Math.random() * colors.length)]);
        }
        if (this.victoryAnimTimer >= 1.75) {
          this.mode = "victory";
          this.cb.onVictory(this);
        }
        return;
      }

      if (this.mode !== "playing") return;

      this.levelTime += clampedDt;
      this.totalRunTime += clampedDt;

      this.updateStrings(clampedDt);
      this.updatePlatforms(clampedDt);
      this.updatePlayer(clampedDt);
      this.updatePredators(clampedDt);
      this.checkPortal();

      this.cb.onHUDUpdate(this);
    }

    updatePollen(dt) {
      for (const p of this.pollen) {
        p.x += (p.vx + Math.sin(this.time * 1.4 + p.phase) * 10) * dt;
        p.y += p.vy * dt;
        if (p.y < -10) {
          p.y = CANVAS_H + 10;
          p.x = Math.random() * CANVAS_W;
        }
        if (p.x < -10) p.x = CANVAS_W + 10;
        if (p.x > CANVAS_W + 10) p.x = -10;
      }
    }

    updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += (pt.gravity || 0) * dt;
        pt.life -= dt;
        if (pt.life <= 0) {
          this.particles.splice(i, 1);
        }
      }
      for (let i = this.conduitPulses.length - 1; i >= 0; i--) {
        this.conduitPulses[i].t += dt * 2.1;
        if (this.conduitPulses[i].t >= 1) {
          this.conduitPulses.splice(i, 1);
        }
      }
    }

    updateStrings(dt) {
      // Arrow fine-adjust
      if (this.selectedStringId && !this.draggingStringId) {
        const s = this.strings.find((st) => st.id === this.selectedStringId);
        if (s && !s.solved) {
          let dir = 0;
          if (this.keys.has("ArrowLeft") || this.keys.has("ArrowDown")) dir -= 1;
          if (this.keys.has("ArrowRight") || this.keys.has("ArrowUp")) dir += 1;
          if (dir !== 0) {
            const speed = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") ? 0.07 : 0.24;
            this.applyStringMove(s, s.t + dir * speed * dt);
            s.pluckAmp = 8;
            global.ChameleonAudio.playStringPluck(s.t);
          }
        }
      }

      for (const s of this.strings) {
        if (s.warningTimer > 0) s.warningTimer = Math.max(0, s.warningTimer - dt);
        if (s.pluckAmp > 0) s.pluckAmp = Math.max(0, s.pluckAmp - dt * 16);
        if (s.requires) {
          const req = this.strings.find((st) => st.id === s.requires);
          s.unlocked = Boolean(req && req.solved);
        }
      }
    }

    updatePlatforms(dt) {
      for (const p of this.platforms) {
        if (p.type === "mechanism" || p.type === "gate") {
          const targetAnim = p.active ? 1 : 0;
          p.activateAnim = lerp(p.activateAnim, targetAnim, Math.min(1, dt * 8));
        }
        if (p.type === "crumble" && p.triggered && !p.collapsed) {
          p.timer -= dt;
          if (p.timer <= 1.0 && !p.crackPlayed) {
            p.crackPlayed = true;
            global.ChameleonAudio.playTileCrack();
          }
          if (p.timer <= 0) {
            p.timer = 0;
            p.collapsed = true;
            this.screenShake = 5;
            global.ChameleonAudio.playTileCollapse();
            this.spawnDebris(p);
          }
        }
      }
    }

    getSolidRects() {
      const solids = [];
      for (const p of this.platforms) {
        if (p.type === "solid") solids.push(p);
        else if (p.type === "crumble" && !p.collapsed) solids.push(p);
        else if (p.type === "mechanism" && p.active) solids.push(p);
        else if (p.type === "gate" && !p.active) solids.push(p);
      }
      return solids;
    }

    updatePlayer(dt) {
      const pl = this.player;
      if (pl.invulnTimer > 0) pl.invulnTimer = Math.max(0, pl.invulnTimer - dt);

      let moveDir = 0;
      if (this.keys.has("KeyA") || (!this.selectedStringId && this.keys.has("ArrowLeft"))) moveDir -= 1;
      if (this.keys.has("KeyD") || (!this.selectedStringId && this.keys.has("ArrowRight"))) moveDir += 1;

      const targetVx = moveDir * MOVE_SPEED;
      const accel = pl.onGround ? 22 : 13;
      pl.vx = lerp(pl.vx, targetVx, Math.min(1, accel * dt));
      if (moveDir !== 0) {
        pl.facing = moveDir;
        if (pl.onGround) pl.walkCycle += dt * 11;
      }

      if (this.jumpBuffer > 0) this.jumpBuffer -= dt;
      if (pl.onGround) this.coyoteTimer = 0.1;
      else if (this.coyoteTimer > 0) this.coyoteTimer -= dt;

      if (this.jumpBuffer > 0 && this.coyoteTimer > 0) {
        pl.vy = JUMP_VEL;
        pl.onGround = false;
        this.jumpBuffer = 0;
        this.coyoteTimer = 0;
        global.ChameleonAudio.playJump();
      }

      pl.vy = Math.min(920, pl.vy + GRAVITY * dt);

      const solids = this.getSolidRects();

      // Horizontal Move + Collision
      pl.x += pl.vx * dt;
      pl.x = clamp(pl.x, 8, CANVAS_W - pl.w - 8);
      for (const r of solids) {
        if (this.aabbOverlap(pl.x, pl.y, pl.w, pl.h, r.x, r.y, r.w, r.h)) {
          if (pl.vx > 0) pl.x = r.x - pl.w;
          else if (pl.vx < 0) pl.x = r.x + r.w;
          pl.vx = 0;
        }
      }

      // Vertical Move + Collision
      const prevBottom = pl.y + pl.h;
      pl.y += pl.vy * dt;
      pl.onGround = false;

      for (const r of solids) {
        if (this.aabbOverlap(pl.x, pl.y, pl.w, pl.h, r.x, r.y, r.w, r.h)) {
          if (pl.vy >= 0 && prevBottom <= r.y + 14) {
            pl.y = r.y - pl.h;
            pl.vy = 0;
            pl.onGround = true;

            if (r.type === "crumble" && !r.triggered) {
              r.triggered = true;
              r.timer = CRUMBLE_DURATION;
              global.ChameleonAudio.playTileCrack();
            } else if (r.type === "solid" || r.type === "mechanism") {
              pl.lastSafeX = clamp(pl.x, r.x + 4, r.x + r.w - pl.w - 4);
              pl.lastSafeY = r.y - pl.h;
            }
          } else if (pl.vy < 0) {
            pl.y = r.y + r.h;
            pl.vy = 0;
          }
        }
      }

      // Pit Failure
      if (pl.y > CANVAS_H + 20) {
        this.lives = 0;
        this.mode = "gameover";
        global.ChameleonAudio.playDamage();
        this.cb.onGameOver("You plunged into the chromatic jungle abyss.");
      }
    }

    aabbOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
      return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
    }

    updatePredators(dt) {
      const pl = this.player;
      const px = pl.x + pl.w * 0.5;
      const py = pl.y + pl.h * 0.5;

      for (const pred of this.predators) {
        if (!pred.active) {
          pred.blinkTimer -= dt;
          if (pred.blinkTimer < 0) pred.blinkTimer = 2.5 + Math.random() * 2.5;
          continue;
        }

        const [dormantDur, warnDur, activeDur] = pred.cycle;
        const total = dormantDur + warnDur + activeDur;
        pred.cycleClock = (pred.cycleClock + dt) % total;

        const prevState = pred.state;
        if (pred.cycleClock < dormantDur) {
          pred.state = "dormant";
          pred.warnedThisCycle = false;
        } else if (pred.cycleClock < dormantDur + warnDur) {
          pred.state = "warning";
          if (!pred.warnedThisCycle) {
            pred.warnedThisCycle = true;
            global.ChameleonAudio.playPredatorWarn();
          }
        } else {
          pred.state = "active";
        }

        // Track player smoothly during dormant/warning, sweep slowly during active
        const baseRad = (pred.angleDeg * Math.PI) / 180;
        const maxSweep = (pred.sweepDeg * Math.PI) / 180;
        const rawAim = Math.atan2(py - pred.y, px - pred.x);
        const clampedAim = baseRad + clamp(angleDiff(baseRad, rawAim), -maxSweep, maxSweep);

        if (pred.state === "warning") {
          pred.currentAngle = lerp(pred.currentAngle, clampedAim, Math.min(1, dt * 4.5));
        } else if (pred.state === "active") {
          pred.currentAngle = lerp(pred.currentAngle, clampedAim, Math.min(1, dt * 1.15));

          // Check player inside detection cone
          const dx = px - pred.x;
          const dy = py - pred.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= pred.range) {
            const ang = Math.atan2(dy, dx);
            if (Math.abs(angleDiff(pred.currentAngle, ang)) <= pred.coneHalfAngle && pl.invulnTimer <= 0) {
              this.onPredatorHit(pred);
              if (this.mode !== "playing") return;
            }
          }
        } else if (prevState !== "dormant") {
          pred.currentAngle = baseRad;
        }
      }
    }

    onPredatorHit(pred) {
      this.lives -= 1;
      this.screenShake = 9;
      global.ChameleonAudio.playDamage();
      this.spawnHarmonicBurst(
        { x: this.player.x + this.player.w * 0.5, y: this.player.y + this.player.h * 0.5 },
        "#ff4d6d"
      );

      if (this.lives <= 0) {
        this.mode = "gameover";
        this.cb.onGameOver("Caught inside a Chromatic Predator's active gaze!");
        return;
      }

      this.player.invulnTimer = 1.8;
      this.player.x = this.player.lastSafeX;
      this.player.y = this.player.lastSafeY;
      this.player.vx = 0;
      this.player.vy = -120;
      this.cb.onToast(`Predator Strike! ${this.lives} ${this.lives === 1 ? "life" : "lives"} remaining`, "warn");
      this.cb.onHUDUpdate(this);
    }

    checkPortal() {
      if (!this.isPortalOpen()) return;
      const portal = this.levelDef.portal;
      const px = this.player.x + this.player.w * 0.5;
      const py = this.player.y + this.player.h * 0.5;
      if (Math.hypot(px - portal.x, py - portal.y) <= portal.r + 14) {
        global.ChameleonAudio.playPortalWin();
        if (this.currentLevelIndex === global.CHAMELEON_LEVELS.length - 1) {
          this.mode = "victory_anim";
          this.victoryAnimTimer = 0;
          this.cb.onToast("Jungle Core Stabilized! Escaping...", "success");
        } else {
          this.mode = "level_clear";
          this.cb.onLevelClear(this);
        }
      }
    }

    // ==================== RENDERING ====================
    render() {
      const ctx = this.ctx;
      const theme = this.levelDef ? this.levelDef.theme : global.CHAMELEON_LEVELS[0].theme;

      ctx.save();
      if (this.screenShake > 0) {
        ctx.translate(
          (Math.random() - 0.5) * this.screenShake * 1.6,
          (Math.random() - 0.5) * this.screenShake * 1.6
        );
      }

      this.drawBackground(ctx, theme);
      this.drawJungleVines(ctx, theme);
      if (this.levelDef) {
        this.drawJungleCore(ctx, theme);
        this.drawPredators(ctx);
        this.drawStringConduits(ctx);
        this.drawPlatforms(ctx, theme);
        this.drawPortal(ctx);
        this.drawStrings(ctx);
        if (this.player) this.drawPlayer(ctx);
      }
      this.drawParticles(ctx);
      this.drawPollen(ctx);

      ctx.restore();
    }

    drawBackground(ctx, theme) {
      const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
      grad.addColorStop(0, theme.skyTop);
      grad.addColorStop(1, theme.skyBottom);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Atmospheric canopy shafts
      ctx.save();
      ctx.fillStyle = theme.ambientGlow;
      for (let i = 0; i < 4; i++) {
        const sx = 140 + i * 280 + Math.sin(this.time * 0.3 + i) * 18;
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx + 115, 0);
        ctx.lineTo(sx + 250, CANVAS_H);
        ctx.lineTo(sx + 60, CANVAS_H);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Distant jungle silhouettes
      ctx.fillStyle = theme.canopy;
      ctx.globalAlpha = 0.5;
      for (let i = 0; i < 9; i++) {
        const px = i * 155 - 20;
        const h = 190 + (i % 3) * 75;
        ctx.beginPath();
        ctx.moveTo(px, CANVAS_H);
        ctx.lineTo(px + 25, CANVAS_H - h);
        ctx.quadraticCurveTo(px + 75, CANVAS_H - h - 35, px + 130, CANVAS_H - h + 20);
        ctx.lineTo(px + 150, CANVAS_H);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Abyssal mist at bottom
      const mist = ctx.createLinearGradient(0, CANVAS_H - 95, 0, CANVAS_H);
      mist.addColorStop(0, "rgba(0,0,0,0)");
      mist.addColorStop(1, "rgba(4, 10, 14, 0.92)");
      ctx.fillStyle = mist;
      ctx.fillRect(0, CANVAS_H - 95, CANVAS_W, 95);
    }

    drawJungleVines(ctx, theme) {
      for (const v of this.decorVines) {
        const sway = Math.sin(this.time * v.freq + v.phase) * v.amp;
        ctx.strokeStyle = theme.vinePrimary;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(v.x, 0);
        ctx.quadraticCurveTo(v.x + sway * 0.6, v.len * 0.5, v.x + sway, v.len);
        ctx.stroke();

        // Leaves along vine
        ctx.fillStyle = theme.vineAccent;
        ctx.globalAlpha = 0.35;
        for (let k = 0.35; k <= 0.85; k += 0.25) {
          const lx = v.x + sway * k;
          const ly = v.len * k;
          ctx.beginPath();
          ctx.ellipse(lx + 7, ly, 8, 3.5, 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        if (v.hasFlower) {
          const fx = v.x + sway;
          const fy = v.len;
          const fCol = theme.flowerColors[v.flowerIdx % theme.flowerColors.length];
          ctx.save();
          ctx.shadowColor = fCol;
          ctx.shadowBlur = 12;
          ctx.fillStyle = fCol;
          ctx.beginPath();
          ctx.arc(fx, fy, 4.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    drawJungleCore(ctx, theme) {
      if (!theme.hasJungleCore || !theme.corePos) return;
      const { x, y } = theme.corePos;
      const solvedCount = this.strings.filter((s) => s.solved).length;
      const total = this.strings.length || 1;
      const ratio = solvedCount / total;
      const rotSpeed = 0.5 + ratio * 2.2;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(this.time * rotSpeed);

      const glowR = 48 + ratio * 38 + Math.sin(this.time * 4) * 5;
      const radGrad = ctx.createRadialGradient(0, 0, 6, 0, 0, glowR);
      radGrad.addColorStop(0, ratio >= 1 ? "rgba(255, 255, 255, 0.95)" : "rgba(77, 227, 255, 0.7)");
      radGrad.addColorStop(0.5, ratio >= 1 ? "rgba(255, 209, 102, 0.45)" : "rgba(255, 92, 168, 0.28)");
      radGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = radGrad;
      ctx.beginPath();
      ctx.arc(0, 0, glowR, 0, Math.PI * 2);
      ctx.fill();

      // Rotating geometric ring
      ctx.strokeStyle = ratio >= 1 ? "#ffd166" : "#4de3ff";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const r = i % 2 === 0 ? 34 : 20;
        if (i === 0) ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
        else ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
      }
      ctx.closePath();
      ctx.stroke();

      ctx.restore();
    }

    drawStringConduits(ctx) {
      for (const s of this.strings) {
        const node = this.getNodePos(s);
        // Conduit to mechanism
        const plat = this.platforms.find((p) => p.id === s.mechanismId);
        if (plat) {
          ctx.save();
          ctx.strokeStyle = s.solved ? s.baseColor : "rgba(255,255,255,0.13)";
          ctx.lineWidth = s.solved ? 2.6 : 1.5;
          ctx.setLineDash([6, 6]);
          ctx.lineDashOffset = -this.time * 28;
          ctx.beginPath();
          ctx.moveTo(node.x, node.y);
          ctx.quadraticCurveTo(
            (node.x + plat.x + plat.w * 0.5) * 0.5,
            node.y + 70,
            plat.x + plat.w * 0.5,
            plat.y + plat.h * 0.5
          );
          ctx.stroke();
          ctx.restore();
        }

        // Coupled string link
        if (s.couplesTo) {
          const other = this.strings.find((st) => st.id === s.couplesTo);
          if (other) {
            const n2 = this.getNodePos(other);
            ctx.save();
            ctx.strokeStyle = "rgba(255, 209, 102, 0.35)";
            ctx.lineWidth = 2;
            ctx.setLineDash([4, 5]);
            ctx.lineDashOffset = -this.time * 20;
            ctx.beginPath();
            ctx.moveTo(node.x, node.y);
            ctx.lineTo(n2.x, n2.y);
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      for (const pulse of this.conduitPulses) {
        const px = lerp(pulse.x1, pulse.x2, pulse.t);
        const py = lerp(pulse.y1, pulse.y2, pulse.t);
        ctx.save();
        ctx.fillStyle = pulse.color;
        ctx.shadowColor = pulse.color;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(px, py, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    drawPlatforms(ctx, theme) {
      for (const p of this.platforms) {
        if (p.type === "crumble" && p.collapsed) continue;

        if (p.type === "mechanism") {
          if (!p.active) {
            ctx.save();
            ctx.strokeStyle = "rgba(74, 242, 186, 0.4)";
            ctx.fillStyle = "rgba(74, 242, 186, 0.06)";
            ctx.setLineDash([7, 5]);
            ctx.lineWidth = 2;
            ctx.fillRect(p.x, p.y, p.w, p.h);
            ctx.strokeRect(p.x, p.y, p.w, p.h);
            ctx.fillStyle = "rgba(236, 255, 248, 0.65)";
            ctx.font = "600 11px Segoe UI, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(p.label, p.x + p.w * 0.5, p.y + 15);
            ctx.restore();
          } else {
            ctx.save();
            const scaleW = p.w * p.activateAnim;
            const sx = p.x + (p.w - scaleW) * 0.5;
            ctx.shadowColor = "#4af2ba";
            ctx.shadowBlur = 14;
            ctx.fillStyle = "#1d6b52";
            ctx.fillRect(sx, p.y, scaleW, p.h);
            ctx.fillStyle = "#4af2ba";
            ctx.fillRect(sx, p.y, scaleW, 5);
            ctx.restore();
          }
          continue;
        }

        if (p.type === "gate") {
          const openRatio = p.activateAnim;
          const h = p.h * (1 - openRatio);
          if (h > 2) {
            ctx.save();
            ctx.fillStyle = "#491d34";
            ctx.strokeStyle = "#ff5ca8";
            ctx.lineWidth = 2;
            ctx.fillRect(p.x, p.y, p.w, h);
            ctx.strokeRect(p.x, p.y, p.w, h);
            ctx.restore();
          }
          continue;
        }

        if (p.type === "crumble") {
          const progress = p.triggered ? 1 - p.timer / CRUMBLE_DURATION : 0;
          const shakeX = p.triggered ? Math.sin(this.time * 58) * progress * 4.5 : 0;
          const shakeY = p.triggered ? Math.cos(this.time * 47) * progress * 2 : 0;
          const dx = p.x + shakeX;
          const dy = p.y + shakeY;

          ctx.save();
          ctx.fillStyle = p.triggered ? "#5c3e1e" : "#493b28";
          ctx.fillRect(dx, dy, p.w, p.h);
          ctx.fillStyle = p.triggered ? "#ff9f1c" : "#ffd166";
          ctx.fillRect(dx, dy, p.w, 5);

          // Spreading Cracks
          ctx.strokeStyle = p.triggered ? "#ff4d6d" : "rgba(255, 209, 102, 0.55)";
          ctx.lineWidth = 1.8;
          const crackCount = p.triggered ? Math.ceil(1 + progress * 4) : 2;
          for (let i = 0; i < crackCount; i++) {
            const cx = dx + ((i + 1) / (crackCount + 1)) * p.w;
            ctx.beginPath();
            ctx.moveTo(cx, dy + 4);
            ctx.lineTo(cx - 6, dy + 11);
            ctx.lineTo(cx + 5, dy + 17);
            ctx.lineTo(cx - 2, dy + p.h);
            ctx.stroke();
          }

          // Visible 2s countdown bar + label
          if (p.triggered) {
            const ratio = clamp(p.timer / CRUMBLE_DURATION, 0, 1);
            ctx.fillStyle = "rgba(0,0,0,0.7)";
            ctx.fillRect(dx + 6, dy - 16, p.w - 12, 6);
            ctx.fillStyle = ratio < 0.35 ? "#ff4d6d" : "#ffd166";
            ctx.fillRect(dx + 6, dy - 16, (p.w - 12) * ratio, 6);

            ctx.font = "bold 11px Consolas, monospace";
            ctx.textAlign = "center";
            ctx.fillStyle = "#fff";
            ctx.fillText(`${p.timer.toFixed(1)}s`, dx + p.w * 0.5, dy - 20);
          }
          ctx.restore();
          continue;
        }

        // Solid jungle stone platform
        ctx.save();
        ctx.fillStyle = theme.platformBody;
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.fillStyle = theme.platformTop;
        ctx.fillRect(p.x, p.y, p.w, 6);
        ctx.strokeStyle = "rgba(255,255,255,0.12)";
        ctx.strokeRect(p.x, p.y, p.w, p.h);
        ctx.restore();
      }
    }

    drawPredators(ctx) {
      for (const pred of this.predators) {
        // Detection cone
        if (pred.active && (pred.state === "warning" || pred.state === "active")) {
          ctx.save();
          const a1 = pred.currentAngle - pred.coneHalfAngle;
          const a2 = pred.currentAngle + pred.coneHalfAngle;
          ctx.beginPath();
          ctx.moveTo(pred.x, pred.y);
          ctx.arc(pred.x, pred.y, pred.range, a1, a2);
          ctx.closePath();

          if (pred.state === "warning") {
            ctx.fillStyle = "rgba(255, 209, 102, 0.12)";
            ctx.strokeStyle = "rgba(255, 209, 102, 0.55)";
            ctx.setLineDash([7, 7]);
            ctx.lineWidth = 1.8;
            ctx.fill();
            ctx.stroke();
          } else {
            const grad = ctx.createRadialGradient(pred.x, pred.y, 12, pred.x, pred.y, pred.range);
            grad.addColorStop(0, "rgba(255, 77, 109, 0.45)");
            grad.addColorStop(1, "rgba(255, 77, 109, 0.08)");
            ctx.fillStyle = grad;
            ctx.strokeStyle = "rgba(255, 77, 109, 0.8)";
            ctx.lineWidth = 2;
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
        }

        // Camouflaged vine tuft + Predator Eyes
        ctx.save();
        ctx.translate(pred.x, pred.y);

        // Vine camouflage cluster
        ctx.fillStyle = "rgba(18, 60, 44, 0.85)";
        ctx.beginPath();
        ctx.ellipse(0, 0, 28, 16, 0, 0, Math.PI * 2);
        ctx.fill();

        const isAwake = pred.active && (pred.state === "warning" || pred.state === "active");
        const eyeOpen = isAwake ? 1 : pred.blinkTimer < 0.25 ? 0.15 : 0.35;
        const eyeColor =
          pred.state === "active"
            ? "#ff4d6d"
            : pred.state === "warning"
            ? "#ffd166"
            : "rgba(110, 225, 165, 0.45)";

        for (const offsetX of [-10, 10]) {
          ctx.save();
          ctx.translate(offsetX, 0);
          ctx.fillStyle = eyeColor;
          if (isAwake) {
            ctx.shadowColor = eyeColor;
            ctx.shadowBlur = 14;
          }
          ctx.beginPath();
          ctx.ellipse(0, 0, 7, 5.5 * eyeOpen, 0, 0, Math.PI * 2);
          ctx.fill();

          // Slit pupil looking along gaze direction
          ctx.fillStyle = "#08060a";
          const px = Math.cos(pred.currentAngle) * 2.2;
          const py = Math.sin(pred.currentAngle) * 1.6;
          ctx.beginPath();
          ctx.ellipse(px, py, 1.8, 4.2 * eyeOpen, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        if (pred.state === "warning") {
          ctx.fillStyle = "#ffd166";
          ctx.font = "bold 14px Segoe UI, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("⚠", 0, -20);
        }
        ctx.restore();
      }
    }

    drawStrings(ctx) {
      for (const s of this.strings) {
        const dx = s.x2 - s.x1;
        const dy = s.y2 - s.y1;
        const len = Math.hypot(dx, dy);
        const nx = -dy / len;
        const ny = dx / len;
        const node = this.getNodePos(s);
        const isSelected = s.id === this.selectedStringId;

        // Draw vibrating string segments
        const drawSegment = (startT, endT, color, harmonicCount, baseAmp) => {
          const steps = 36;
          ctx.save();
          ctx.strokeStyle = s.warningTimer > 0 ? "#ff4d6d" : color;
          ctx.lineWidth = s.solved ? 3.5 : isSelected ? 3.0 : 2.4;
          if (s.solved || isSelected) {
            ctx.shadowColor = s.warningTimer > 0 ? "#ff4d6d" : color;
            ctx.shadowBlur = s.solved ? 14 : 9;
          }
          ctx.beginPath();
          for (let i = 0; i <= steps; i++) {
            const u = i / steps;
            const globalT = lerp(startT, endT, u);
            const bx = lerp(s.x1, s.x2, globalT);
            const by = lerp(s.y1, s.y2, globalT);
            const env = Math.sin(u * Math.PI);
            const jitter =
              s.warningTimer > 0
                ? Math.sin(u * 26 + this.time * 48) * 7
                : Math.sin(u * Math.PI * harmonicCount) *
                  Math.cos(this.time * s.waveSpeed * (1 / Math.max(0.18, endT - startT)) * 0.45) *
                  (baseAmp + s.pluckAmp);
            const px = bx + nx * env * jitter;
            const py = by + ny * env * jitter;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
          ctx.restore();
        };

        const amp = s.solved ? 7.5 : 4.2;
        const h1 = s.solved ? s.targetA : Math.max(1, Math.round(s.t * 4));
        const h2 = s.solved ? s.targetB : Math.max(1, Math.round((1 - s.t) * 4));

        drawSegment(0, s.t, s.baseColor, h1, amp);
        drawSegment(s.t, 1, s.accentColor, h2, amp);

        // Anchor pins
        for (const [ax, ay] of [
          [s.x1, s.y1],
          [s.x2, s.y2]
        ]) {
          ctx.fillStyle = "#162d26";
          ctx.strokeStyle = s.solved ? "#ffd166" : "#98c7b8";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(ax, ay, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Pigment Node
        ctx.save();
        if (isSelected && !s.solved) {
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(node.x, node.y, 17 + Math.sin(this.time * 6) * 2, 0, Math.PI * 2);
          ctx.stroke();
        }

        const nodeGrad = ctx.createRadialGradient(node.x - 3, node.y - 3, 2, node.x, node.y, 13);
        nodeGrad.addColorStop(0, "#ffffff");
        nodeGrad.addColorStop(0.45, s.solved ? "#ffd166" : s.baseColor);
        nodeGrad.addColorStop(1, s.solved ? "#4af2ba" : s.accentColor);
        ctx.fillStyle = nodeGrad;
        ctx.shadowColor = s.solved ? "#ffd166" : s.baseColor;
        ctx.shadowBlur = s.solved ? 18 : 11;
        ctx.beginPath();
        ctx.arc(node.x, node.y, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // String badge & target/current ratio
        const midX = (s.x1 + s.x2) * 0.5;
        const midY = Math.min(s.y1, s.y2) - 24;
        ctx.save();
        ctx.font = "700 12px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        const reqObj = s.requires ? this.strings.find((st) => st.id === s.requires) : null;
        const statusText = s.solved
          ? `${s.label} · ${s.targetA}:${s.targetB} ✓`
          : !s.unlocked
          ? `${s.label} 🔒 (Needs ${reqObj ? reqObj.label : s.requires})`
          : `${s.label} · Target ${s.targetA}:${s.targetB}`;
        ctx.fillStyle = s.solved ? "#4af2ba" : !s.unlocked ? "#ff9eb0" : "#ffd166";
        ctx.fillText(statusText, midX, midY);

        if (!s.solved && (isSelected || this.draggingStringId === s.id)) {
          ctx.font = "700 11.5px Consolas, monospace";
          ctx.fillStyle = "#ecfff8";
          ctx.fillText(this.getStringFormattedRatio(s), node.x, node.y + 28);
        }
        ctx.restore();
      }
    }

    drawPortal(ctx) {
      const p = this.levelDef.portal;
      const open = this.isPortalOpen();
      ctx.save();
      ctx.translate(p.x, p.y);

      // Pedestal ring
      ctx.strokeStyle = open ? "#4af2ba" : "rgba(152, 199, 184, 0.3)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, p.r, 0, Math.PI * 2);
      ctx.stroke();

      if (open) {
        const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, p.r);
        grad.addColorStop(0, "#ffffff");
        grad.addColorStop(0.4, "#4de3ff");
        grad.addColorStop(0.8, "#4af2ba");
        grad.addColorStop(1, "rgba(74, 242, 186, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, p.r - 3, 0, Math.PI * 2);
        ctx.fill();

        // Swirling arcs
        ctx.rotate(this.time * 2.5);
        ctx.strokeStyle = "#ffd166";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, p.r * 0.68, 0, Math.PI * 1.1);
        ctx.stroke();
      } else {
        ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
        ctx.beginPath();
        ctx.arc(0, 0, p.r - 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(236, 255, 248, 0.55)";
        ctx.font = "700 11px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("SEALED", 0, 4);
      }

      ctx.restore();
    }

    drawPlayer(ctx) {
      const pl = this.player;
      if (pl.invulnTimer > 0 && Math.floor(pl.invulnTimer * 14) % 2 === 0) {
        return;
      }

      const cx = pl.x + pl.w * 0.5;
      const cy = pl.y + pl.h * 0.5;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(pl.facing, 1);

      // Legs
      const legSwing = pl.onGround ? Math.sin(pl.walkCycle) * (Math.abs(pl.vx) > 20 ? 5 : 0) : 4;
      ctx.strokeStyle = "#1c3b32";
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-4, 10);
      ctx.lineTo(-4 + legSwing, 20);
      ctx.moveTo(4, 10);
      ctx.lineTo(4 - legSwing, 20);
      ctx.stroke();

      // Explorer Cloak / Body
      ctx.fillStyle = "#2b9c78";
      ctx.beginPath();
      ctx.roundRect(-11, -8, 22, 22, 6);
      ctx.fill();

      // Chromatic Satchel Strap
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-9, -6);
      ctx.lineTo(8, 11);
      ctx.stroke();

      // Hood & Head
      ctx.fillStyle = "#3dd6a5";
      ctx.beginPath();
      ctx.arc(0, -13, 10, 0, Math.PI * 2);
      ctx.fill();

      // Visor / Glowing Eye
      ctx.fillStyle = "#081c17";
      ctx.beginPath();
      ctx.roundRect(1, -17, 9, 7, 3);
      ctx.fill();
      ctx.fillStyle = "#4de3ff";
      ctx.beginPath();
      ctx.arc(6.5, -13.5, 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    drawParticles(ctx) {
      for (const pt of this.particles) {
        ctx.save();
        ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    drawPollen(ctx) {
      for (const p of this.pollen) {
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = "#b8ffe6";
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  global.GameEngine = GameEngine;
})(window);
