(function (global) {
  "use strict";

  const CANVAS_W = 1200;
  const CANVAS_H = 680;
  const WEIGHT_RADIUS = 14;

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function closestPointOnSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return { x: x1, y: y1, t: 0 };
    const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
    return { x: x1 + t * dx, y: y1 + t * dy, t };
  }

  class HydraEngine {
    constructor(canvas, callbacks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.cb = callbacks;

      this.mode = "menu"; // menu | playing | paused | gate_open | level_clear | gameover
      this.currentLevelIndex = 0;
      this.levelDef = null;

      this.time = 0;
      this.levelTime = 0;
      this.energy = 100;
      this.score = 0;

      this.tempoIndex = 0;
      this.tempoTimer = 0;
      this.currentBpm = 68;
      this.beatAccumulator = 0;
      this.beatCount = 0;
      this.metronomeFlash = 0;
      this.metronomeSwingPhase = 0;

      this.weights = [];
      this.bumpers = [];
      this.walls = [];
      this.floodgates = [];
      this.actuators = [];
      this.platforms = [];
      this.particles = [];
      this.ripples = [];
      this.siltMotes = [];

      this.draggingWeightId = null;
      this.gateOpenAnim = 0;
      this.gateClearDelay = 0;
      this.screenShake = 0;

      this.initAmbient();
    }

    initAmbient() {
      this.ripples = [];
      for (let i = 0; i < 28; i++) {
        this.ripples.push({
          x: Math.random() * CANVAS_W,
          y: Math.random() * CANVAS_H,
          len: 24 + Math.random() * 48,
          speed: 22 + Math.random() * 28,
          alpha: 0.12 + Math.random() * 0.2
        });
      }
    }

    loadLevel(index) {
      const def = global.HYDRA_LEVELS[index];
      if (!def) return;

      this.currentLevelIndex = index;
      this.levelDef = def;
      this.levelTime = 0;
      this.energy = def.startEnergy;
      this.score = 0;

      this.tempoIndex = 0;
      this.tempoTimer = 0;
      this.currentBpm = def.tempoStages[0].bpm;
      this.beatAccumulator = 0;
      this.beatCount = 0;
      this.metronomeFlash = 0;
      this.metronomeSwingPhase = 0;

      this.draggingWeightId = null;
      this.gateOpenAnim = 0;
      this.gateClearDelay = 0;
      this.screenShake = 0;
      this.particles = [];
      this.siltMotes = [];

      this.weights = def.weights.map((w) => {
        const x = lerp(w.x1, w.x2, w.initialU);
        const y = lerp(w.y1, w.y2, w.initialU);
        return {
          ...w,
          r: WEIGHT_RADIUS,
          u: w.initialU,
          x,
          y,
          vx: 0,
          vy: 0,
          state: "ready", // ready | dragging | flying | returning | locked
          bounces: 0,
          flightTime: 0,
          trail: []
        };
      });

      this.bumpers = def.bumpers.map((b) => ({ ...b, hitFlash: 0 }));
      this.walls = def.walls.map((w) => ({ ...w }));

      this.floodgates = def.floodgates.map((fg) => ({
        ...fg,
        clock: fg.phaseOffset || 0,
        state: "open", // open | warning | closed
        warned: false
      }));

      this.actuators = def.actuators.map((a) => ({ ...a, missFlash: 0 }));

      this.platforms = def.platforms.map((p) => ({
        ...p,
        phase: p.phaseOffset || 0,
        u: 0.5,
        x: lerp(p.x1, p.x2, 0.5),
        y: lerp(p.y1, p.y2, 0.5),
        synced: false,
        inSyncWindow: true
      }));

      this.mode = "playing";
      this.cb.onLevelLoaded(this);
      this.updateTutorialHint();
    }

    updateTutorialHint() {
      if (!this.levelDef || !this.levelDef.tutorials) return;
      const syncedCount = this.platforms.filter((p) => p.synced).length;
      const idx = Math.min(syncedCount, this.levelDef.tutorials.length - 1);
      this.cb.onTutorial(this.levelDef.tutorials[idx]);
    }

    canvasPointFromEvent(e) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * CANVAS_W,
        y: ((e.clientY - rect.top) / rect.height) * CANVAS_H
      };
    }

    handlePointerDown(e) {
      if (this.mode !== "playing" || e.button !== 0) return;
      const pt = this.canvasPointFromEvent(e);

      for (const w of this.weights) {
        if (w.state !== "ready") continue;
        if (Math.hypot(pt.x - w.x, pt.y - w.y) <= w.r + 18) {
          if (this.energy < this.levelDef.launchCost) {
            this.cb.onToast("Not enough energy to launch!", "warn");
            return;
          }
          w.state = "dragging";
          this.draggingWeightId = w.id;
          this.projectWeightToTrack(pt, w);
          this.canvas.classList.add("dragging");
          this.cb.onHUDUpdate(this);
          return;
        }
      }
    }

    handlePointerMove(e) {
      if (this.mode !== "playing" || !this.draggingWeightId) return;
      const w = this.weights.find((item) => item.id === this.draggingWeightId);
      if (!w) return;
      const pt = this.canvasPointFromEvent(e);
      this.projectWeightToTrack(pt, w);
      global.HydraAudio.playSlideTick();
      this.cb.onHUDUpdate(this);
    }

    handlePointerUp() {
      if (this.mode !== "playing" || !this.draggingWeightId) return;
      const w = this.weights.find((item) => item.id === this.draggingWeightId);
      this.draggingWeightId = null;
      this.canvas.classList.remove("dragging");
      if (!w) return;

      this.launchWeight(w);
    }

    cancelDrag() {
      if (!this.draggingWeightId) return;
      const w = this.weights.find((item) => item.id === this.draggingWeightId);
      if (w && w.state === "dragging") {
        w.state = "ready";
      }
      this.draggingWeightId = null;
      this.canvas.classList.remove("dragging");
    }

    projectWeightToTrack(pt, w) {
      const cp = closestPointOnSegment(pt.x, pt.y, w.x1, w.y1, w.x2, w.y2);
      w.u = cp.t;
      w.x = cp.x;
      w.y = cp.y;
    }

    launchWeight(w) {
      if (this.energy < this.levelDef.launchCost) {
        w.state = "ready";
        this.cb.onToast("Insufficient hydraulic energy!", "warn");
        return;
      }

      this.energy = Math.max(0, this.energy - this.levelDef.launchCost);
      w.state = "flying";
      w.vx = w.launchDir.x * w.speed;
      w.vy = w.launchDir.y * w.speed;
      w.bounces = 0;
      w.flightTime = 0;
      w.trail = [];
      global.HydraAudio.playLaunch();
      this.cb.onHUDUpdate(this);
    }

    spawnParticles(x, y, color, count = 16, speed = 150) {
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
        const spd = speed * (0.4 + Math.random() * 0.7);
        this.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 2 + Math.random() * 3,
          life: 0.45 + Math.random() * 0.35,
          maxLife: 0.8,
          color
        });
      }
    }

    update(dt) {
      const clampedDt = Math.min(dt, 0.04);
      this.time += clampedDt;
      this.updateRipples(clampedDt);
      this.updateParticles(clampedDt);

      if (this.screenShake > 0) {
        this.screenShake = Math.max(0, this.screenShake - clampedDt * 25);
      }

      if (this.mode === "gate_open") {
        this.gateOpenAnim = Math.min(1, this.gateOpenAnim + clampedDt * 1.4);
        this.gateClearDelay += clampedDt;
        if (this.gateClearDelay >= 1.35) {
          this.mode = "level_clear";
          this.cb.onLevelClear(this);
        }
        return;
      }

      if (this.mode !== "playing") return;

      this.levelTime += clampedDt;
      this.updateTempoAndMetronome(clampedDt);
      this.updatePlatforms(clampedDt);
      this.updateFloodgates(clampedDt);
      this.updateBumpersAndActuators(clampedDt);
      this.updateWeights(clampedDt);
      this.checkFailureCondition();

      this.cb.onHUDUpdate(this);
    }

    updateRipples(dt) {
      for (const r of this.ripples) {
        r.x += r.speed * dt;
        if (r.x > CANVAS_W + 40) {
          r.x = -r.len - 20;
          r.y = Math.random() * CANVAS_H;
        }
      }
    }

    updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }
    }

    updateTempoAndMetronome(dt) {
      const stages = this.levelDef.tempoStages;
      if (stages.length > 1) {
        this.tempoTimer += dt;
        if (this.tempoTimer >= stages[this.tempoIndex].duration) {
          this.tempoTimer = 0;
          this.tempoIndex = (this.tempoIndex + 1) % stages.length;
          this.currentBpm = stages[this.tempoIndex].bpm;
          this.cb.onToast(`Tempo Shifted to ${this.currentBpm} BPM!`, "warn");
        }
      } else {
        this.currentBpm = stages[0].bpm;
      }

      const beatInterval = 60 / this.currentBpm;
      this.beatAccumulator += dt;
      this.metronomeSwingPhase += (dt / beatInterval) * Math.PI;
      if (this.metronomeFlash > 0) {
        this.metronomeFlash = Math.max(0, this.metronomeFlash - dt * 4);
      }

      if (this.beatAccumulator >= beatInterval) {
        this.beatAccumulator -= beatInterval;
        this.beatCount += 1;
        this.metronomeFlash = 1;
        global.HydraAudio.playMetronomeTick(this.beatCount % 4 === 0);
      }
    }

    updatePlatforms(dt) {
      const baseOmega = (this.currentBpm / 60) * Math.PI;
      for (const p of this.platforms) {
        if (p.synced) {
          p.u = lerp(p.u, 0.5, Math.min(1, dt * 10));
          p.inSyncWindow = true;
        } else {
          p.phase += dt * baseOmega * p.cadenceMult;
          const wave = Math.sin(p.phase);
          p.u = 0.5 + 0.5 * wave;
          p.inSyncWindow = Math.abs(p.u - 0.5) <= p.syncHalfWindow;
        }
        p.x = lerp(p.x1, p.x2, p.u);
        p.y = lerp(p.y1, p.y2, p.u);
      }
    }

    updateFloodgates(dt) {
      for (const fg of this.floodgates) {
        const [openDur, warnDur, closedDur] = fg.cycle;
        const total = openDur + warnDur + closedDur;
        fg.clock = (fg.clock + dt) % total;

        if (fg.clock < openDur) {
          fg.state = "open";
          fg.warned = false;
        } else if (fg.clock < openDur + warnDur) {
          fg.state = "warning";
          if (!fg.warned) {
            fg.warned = true;
            global.HydraAudio.playFloodgateWarn();
          }
        } else {
          fg.state = "closed";
        }
      }
    }

    updateBumpersAndActuators(dt) {
      for (const b of this.bumpers) {
        if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 4);
      }
      for (const a of this.actuators) {
        if (a.missFlash > 0) a.missFlash = Math.max(0, a.missFlash - dt * 2.5);
      }
    }

    updateWeights(dt) {
      for (const w of this.weights) {
        if (w.state === "returning") {
          const tx = lerp(w.x1, w.x2, w.u);
          const ty = lerp(w.y1, w.y2, w.u);
          w.x = lerp(w.x, tx, Math.min(1, dt * 11));
          w.y = lerp(w.y, ty, Math.min(1, dt * 11));
          if (Math.hypot(w.x - tx, w.y - ty) < 2) {
            w.x = tx;
            w.y = ty;
            w.state = "ready";
            w.trail = [];
          }
          continue;
        }

        if (w.state !== "flying") continue;

        w.flightTime += dt;
        w.trail.push({ x: w.x, y: w.y });
        if (w.trail.length > 18) w.trail.shift();

        const substeps = 4;
        const subDt = dt / substeps;
        for (let s = 0; s < substeps; s++) {
          if (w.state !== "flying") break;
          w.x += w.vx * subDt;
          w.y += w.vy * subDt;

          // 1. Bumper Rebounds
          for (const b of this.bumpers) {
            const cp = closestPointOnSegment(w.x, w.y, b.x1, b.y1, b.x2, b.y2);
            const dx = w.x - cp.x;
            const dy = w.y - cp.y;
            const dist = Math.hypot(dx, dy);
            if (dist < w.r + 3 && dist > 0.0001) {
              const nx = dx / dist;
              const ny = dy / dist;
              w.x = cp.x + nx * (w.r + 3.2);
              w.y = cp.y + ny * (w.r + 3.2);
              const dot = w.vx * nx + w.vy * ny;
              if (dot < 0) {
                w.vx -= 2 * dot * nx;
                w.vy -= 2 * dot * ny;
                w.bounces += 1;
                b.hitFlash = 1;
                global.HydraAudio.playMetallicRebound();
                this.spawnParticles(cp.x, cp.y, "#f2c14e", 14, 170);
              }
            }
          }

          // 2. Silted Floodgate Hazards
          for (const fg of this.floodgates) {
            if (fg.state !== "closed") continue;
            const cp = closestPointOnSegment(w.x, w.y, fg.x1, fg.y1, fg.x2, fg.y2);
            if (Math.hypot(w.x - cp.x, w.y - cp.y) < w.r + 6) {
              this.energy = Math.max(0, this.energy - this.levelDef.siltPenalty);
              this.screenShake = 7;
              global.HydraAudio.playSiltHit();
              this.spawnParticles(cp.x, cp.y, "#b07d4f", 20, 180);
              this.cb.onToast(`Silted Floodgate Hit! -${this.levelDef.siltPenalty} Energy`, "warn");
              w.state = "returning";
              break;
            }
          }
          if (w.state !== "flying") break;

          // 3. Stone Bulkhead Walls
          for (const wall of this.walls) {
            const cp = closestPointOnSegment(w.x, w.y, wall.x1, wall.y1, wall.x2, wall.y2);
            if (Math.hypot(w.x - cp.x, w.y - cp.y) < w.r + 4) {
              global.HydraAudio.playOffBeat();
              this.spawnParticles(cp.x, cp.y, "#96b8cb", 12, 130);
              this.cb.onToast("Blocked by stone bulkhead! Aim via golden bumpers.", "warn");
              w.state = "returning";
              break;
            }
          }
          if (w.state !== "flying") break;

          // 4. Actuators
          for (const act of this.actuators) {
            if (Math.hypot(w.x - act.x, w.y - act.y) <= act.r + w.r * 0.5) {
              this.handleActuatorImpact(w, act);
              break;
            }
          }
          if (w.state !== "flying") break;

          // 5. Out of bounds or timeout
          if (
            w.x < 18 ||
            w.x > CANVAS_W - 18 ||
            w.y < 18 ||
            w.y > CANVAS_H - 18 ||
            w.flightTime > 4.2
          ) {
            global.HydraAudio.playOffBeat();
            this.spawnParticles(w.x, w.y, "#96b8cb", 10, 120);
            this.cb.onToast("Rebound missed actuator — Energy spent!", "warn");
            w.state = "returning";
            break;
          }
        }
      }
    }

    handleActuatorImpact(w, act) {
      const plat = this.platforms.find((p) => p.id === act.platformId);
      if (!plat) return;

      if (plat.synced) {
        this.cb.onToast(`${plat.label} is already synchronized!`, "success");
        w.state = "returning";
        return;
      }

      if (w.bounces === 0) {
        global.HydraAudio.playOffBeat();
        act.missFlash = 1;
        this.cb.onToast("Direct hit invalid! Must rebound off an angled bumper.", "warn");
        w.state = "returning";
        return;
      }

      if (this.levelDef.requireSequence) {
        const prevUnsynced = this.actuators.find((other) => {
          if (other.order >= act.order) return false;
          const op = this.platforms.find((p) => p.id === other.platformId);
          return op && !op.synced;
        });
        if (prevUnsynced) {
          global.HydraAudio.playOffBeat();
          act.missFlash = 1;
          this.cb.onToast(`Sequence Locked! Sync ${prevUnsynced.label} first.`, "warn");
          w.state = "returning";
          return;
        }
      }

      if (plat.inSyncWindow) {
        plat.synced = true;
        plat.u = 0.5;
        w.state = "locked";
        w.x = act.x;
        w.y = act.y;
        w.vx = 0;
        w.vy = 0;

        this.energy = Math.min(this.levelDef.maxEnergy, this.energy + this.levelDef.syncBonus);
        this.score += 1000 + this.energy * 6;
        global.HydraAudio.playSyncSuccess();
        this.spawnParticles(act.x, act.y, "#3ef0a8", 28, 220);
        this.cb.onToast(`${plat.label} Synchronized! +${this.levelDef.syncBonus} Energy`, "success");
        this.updateTutorialHint();

        if (this.platforms.every((p) => p.synced)) {
          this.mode = "gate_open";
          this.gateOpenAnim = 0;
          this.gateClearDelay = 0;
          global.HydraAudio.playLevelWin();
          this.cb.onToast("All Platforms Synchronized! Aqueduct Gate Opening!", "success");
        }
      } else {
        global.HydraAudio.playOffBeat();
        act.missFlash = 1;
        this.spawnParticles(act.x, act.y, "#ff5964", 16, 150);
        this.cb.onToast(`Off-Beat! Strike while ${plat.label} glows in its Sync Zone.`, "warn");
        w.state = "returning";
      }
    }

    checkFailureCondition() {
      if (this.platforms.every((p) => p.synced)) return;
      const activeFlights = this.weights.some((w) => w.state === "flying" || w.state === "returning");
      if (!activeFlights && this.energy < this.levelDef.launchCost) {
        this.mode = "gameover";
        global.HydraAudio.playGameOver();
        this.cb.onGameOver("Hydraulic energy depleted before all platforms could synchronize.");
      }
    }

    // ==================== RENDERING ====================
    render() {
      const ctx = this.ctx;
      const theme = this.levelDef ? this.levelDef.theme : global.HYDRA_LEVELS[0].theme;

      ctx.save();
      if (this.screenShake > 0) {
        ctx.translate(
          (Math.random() - 0.5) * this.screenShake * 1.5,
          (Math.random() - 0.5) * this.screenShake * 1.5
        );
      }

      this.drawAqueductBackground(ctx, theme);
      if (this.levelDef) {
        this.drawGate(ctx, theme);
        this.drawConduits(ctx);
        this.drawStoneWalls(ctx, theme);
        this.drawPlatforms(ctx, theme);
        this.drawFloodgates(ctx);
        this.drawBumpers(ctx);
        this.drawActuators(ctx);
        this.drawTracksAndWeights(ctx);
        this.drawMetronomeWidget(ctx);
      }
      this.drawParticles(ctx);

      ctx.restore();
    }

    drawAqueductBackground(ctx, theme) {
      const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
      grad.addColorStop(0, theme.bgTop);
      grad.addColorStop(1, theme.bgBottom);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Subtle aqueduct masonry grid
      ctx.strokeStyle = "rgba(255, 255, 255, 0.035)";
      ctx.lineWidth = 1;
      for (let x = 0; x < CANVAS_W; x += 80) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, CANVAS_H);
        ctx.stroke();
      }
      for (let y = 0; y < CANVAS_H; y += 80) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(CANVAS_W, y);
        ctx.stroke();
      }

      // Flowing water ripples
      for (const r of this.ripples) {
        ctx.strokeStyle = `rgba(56, 214, 255, ${r.alpha})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(r.x, r.y);
        ctx.quadraticCurveTo(r.x + r.len * 0.5, r.y + Math.sin(this.time * 3 + r.x * 0.02) * 4, r.x + r.len, r.y);
        ctx.stroke();
      }

      // Outer stone chamber frame
      ctx.strokeStyle = theme.stoneTrim;
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, CANVAS_W - 10, CANVAS_H - 10);
    }

    drawConduits(ctx) {
      for (const act of this.actuators) {
        const plat = this.platforms.find((p) => p.id === act.platformId);
        if (!plat) continue;
        const midX = (plat.x1 + plat.x2) * 0.5;
        const midY = (plat.y1 + plat.y2) * 0.5;

        ctx.save();
        ctx.strokeStyle = plat.synced ? "#3ef0a8" : "rgba(56, 214, 255, 0.22)";
        ctx.lineWidth = plat.synced ? 3 : 2;
        ctx.setLineDash([7, 7]);
        ctx.lineDashOffset = -this.time * 28;
        ctx.beginPath();
        ctx.moveTo(act.x, act.y);
        ctx.lineTo(midX, midY);
        ctx.stroke();
        ctx.restore();
      }
    }

    drawStoneWalls(ctx, theme) {
      for (const wall of this.walls) {
        ctx.save();
        ctx.strokeStyle = theme.stone;
        ctx.lineWidth = 16;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(wall.x1, wall.y1);
        ctx.lineTo(wall.x2, wall.y2);
        ctx.stroke();

        ctx.strokeStyle = theme.stoneTrim;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(wall.x1, wall.y1);
        ctx.lineTo(wall.x2, wall.y2);
        ctx.stroke();
        ctx.restore();
      }
    }

    drawPlatforms(ctx, theme) {
      for (const p of this.platforms) {
        // Water channel rail
        ctx.save();
        ctx.strokeStyle = theme.water;
        ctx.lineWidth = 18;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(p.x1 - 24, p.y1);
        ctx.lineTo(p.x2 + 24, p.y2);
        ctx.stroke();

        // Central Sync Zone target bracket
        const midX = (p.x1 + p.x2) * 0.5;
        const midY = (p.y1 + p.y2) * 0.5;
        const syncWidth = Math.abs(p.x2 - p.x1) * p.syncHalfWindow * 2;
        ctx.fillStyle = p.synced
          ? "rgba(62, 240, 168, 0.35)"
          : p.inSyncWindow
          ? "rgba(242, 193, 78, 0.36)"
          : "rgba(255, 255, 255, 0.08)";
        ctx.fillRect(midX - syncWidth * 0.5, midY - 16, syncWidth, 32);
        ctx.strokeStyle = p.synced ? "#3ef0a8" : p.inSyncWindow ? "#f2c14e" : "rgba(255,255,255,0.25)";
        ctx.lineWidth = 1.8;
        ctx.strokeRect(midX - syncWidth * 0.5, midY - 16, syncWidth, 32);

        // Moving Platform block
        ctx.fillStyle = p.synced ? "#226b54" : "#5e4630";
        if (p.inSyncWindow || p.synced) {
          ctx.shadowColor = p.synced ? "#3ef0a8" : "#f2c14e";
          ctx.shadowBlur = 16;
        }
        ctx.beginPath();
        ctx.roundRect(p.x - p.w * 0.5, p.y - p.h * 0.5, p.w, p.h, 6);
        ctx.fill();

        ctx.strokeStyle = p.synced ? "#3ef0a8" : p.inSyncWindow ? "#f2c14e" : "#b8926a";
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Label
        ctx.shadowBlur = 0;
        ctx.font = "700 11.5px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = p.synced ? "#3ef0a8" : p.inSyncWindow ? "#f2c14e" : "#edf9ff";
        const statusStr = p.synced ? `${p.label} · SYNCED ✓` : p.inSyncWindow ? `${p.label} · BEAT NOW!` : p.label;
        ctx.fillText(statusStr, midX, midY - 24);
        ctx.restore();
      }
    }

    drawFloodgates(ctx) {
      for (const fg of this.floodgates) {
        ctx.save();
        if (fg.state === "open") {
          ctx.strokeStyle = "rgba(56, 214, 255, 0.25)";
          ctx.setLineDash([5, 6]);
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(fg.x1, fg.y1);
          ctx.lineTo(fg.x2, fg.y2);
          ctx.stroke();
        } else if (fg.state === "warning") {
          ctx.strokeStyle = "#f2c14e";
          ctx.setLineDash([6, 4]);
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.moveTo(fg.x1, fg.y1);
          ctx.lineTo(fg.x2, fg.y2);
          ctx.stroke();
          ctx.fillStyle = "#f2c14e";
          ctx.font = "700 11px Segoe UI, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("⚠ SILT CLOSING", (fg.x1 + fg.x2) * 0.5, Math.min(fg.y1, fg.y2) - 10);
        } else {
          ctx.strokeStyle = "#8a5a36";
          ctx.lineWidth = 14;
          ctx.lineCap = "round";
          ctx.shadowColor = "#ff5964";
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.moveTo(fg.x1, fg.y1);
          ctx.lineTo(fg.x2, fg.y2);
          ctx.stroke();

          ctx.strokeStyle = "#ff5964";
          ctx.lineWidth = 3;
          ctx.stroke();

          ctx.fillStyle = "#ffb3b8";
          ctx.font = "700 11px Segoe UI, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("SILT LOCKED", (fg.x1 + fg.x2) * 0.5, Math.min(fg.y1, fg.y2) - 12);
        }
        ctx.restore();
      }
    }

    drawBumpers(ctx) {
      for (const b of this.bumpers) {
        ctx.save();
        const glow = b.hitFlash > 0 ? 22 : 10;
        ctx.shadowColor = "#f2c14e";
        ctx.shadowBlur = glow;
        ctx.strokeStyle = b.hitFlash > 0 ? "#ffffff" : "#f2c14e";
        ctx.lineWidth = 10;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();

        ctx.strokeStyle = "#fff1b8";
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();
      }
    }

    drawActuators(ctx) {
      for (const act of this.actuators) {
        const plat = this.platforms.find((p) => p.id === act.platformId);
        const synced = plat && plat.synced;
        const inBeat = plat && plat.inSyncWindow;

        ctx.save();
        ctx.translate(act.x, act.y);

        const col = act.missFlash > 0 ? "#ff5964" : synced ? "#3ef0a8" : inBeat ? "#f2c14e" : "#38d6ff";
        ctx.shadowColor = col;
        ctx.shadowBlur = synced || inBeat ? 18 : 8;
        ctx.fillStyle = "rgba(8, 22, 32, 0.85)";
        ctx.strokeStyle = col;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, act.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Inner resonance core
        ctx.fillStyle = col;
        ctx.globalAlpha = synced ? 0.85 : inBeat ? 0.55 : 0.25;
        ctx.beginPath();
        ctx.arc(0, 0, act.r * 0.56, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        ctx.fillStyle = "#ffffff";
        ctx.font = "800 13px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const roman = ["I", "II", "III"][act.order - 1] || act.order;
        ctx.fillText(synced ? "✓" : roman, 0, 1);

        ctx.font = "600 11px Segoe UI, sans-serif";
        ctx.fillStyle = "#edf9ff";
        ctx.fillText(act.label, 0, act.r + 14);
        ctx.restore();
      }
    }

    drawTracksAndWeights(ctx) {
      for (const w of this.weights) {
        // Track rail
        ctx.save();
        ctx.strokeStyle = "#1a3b4f";
        ctx.lineWidth = 14;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(w.x1, w.y1);
        ctx.lineTo(w.x2, w.y2);
        ctx.stroke();

        ctx.strokeStyle = "#527c8e";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(w.x1, w.y1);
        ctx.lineTo(w.x2, w.y2);
        ctx.stroke();

        // Aiming sightline when ready/dragging
        if (w.state === "ready" || w.state === "dragging") {
          ctx.strokeStyle = w.color;
          ctx.globalAlpha = w.state === "dragging" ? 0.9 : 0.45;
          ctx.setLineDash([6, 6]);
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(w.x, w.y);
          ctx.lineTo(w.x + w.launchDir.x * 115, w.y + w.launchDir.y * 115);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = 1;
        }

        // Flight trail
        if (w.trail.length > 1) {
          ctx.strokeStyle = w.color;
          ctx.lineWidth = 4;
          ctx.globalAlpha = 0.35;
          ctx.beginPath();
          w.trail.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        // Pendulum Weight orb
        ctx.shadowColor = w.color;
        ctx.shadowBlur = w.state === "dragging" ? 20 : 12;
        const grad = ctx.createRadialGradient(w.x - 4, w.y - 4, 2, w.x, w.y, w.r);
        grad.addColorStop(0, "#ffffff");
        grad.addColorStop(0.5, w.color);
        grad.addColorStop(1, "#132938");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.8;
        ctx.stroke();

        if (w.state === "ready" || w.state === "dragging") {
          ctx.shadowBlur = 0;
          ctx.fillStyle = "#edf9ff";
          ctx.font = "700 11px Segoe UI, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(w.label, (w.x1 + w.x2) * 0.5, Math.max(w.y1, w.y2) + 22);
        }
        ctx.restore();
      }
    }

    drawGate(ctx, theme) {
      const g = theme.gatePos;
      if (!g) return;
      const open = this.platforms.every((p) => p.synced);
      const lift = this.gateOpenAnim * (g.h - 10);

      ctx.save();
      ctx.strokeStyle = open ? "#3ef0a8" : "#527c8e";
      ctx.lineWidth = 4;
      ctx.strokeRect(g.x, g.y, g.w, g.h);

      if (open) {
        const glow = ctx.createRadialGradient(g.x + g.w * 0.5, g.y + g.h * 0.5, 4, g.x + g.w * 0.5, g.y + g.h * 0.5, 58);
        glow.addColorStop(0, "rgba(62, 240, 168, 0.85)");
        glow.addColorStop(1, "rgba(62, 240, 168, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(g.x - 20, g.y - 20, g.w + 40, g.h + 40);
      }

      // Sliding gate slab
      ctx.fillStyle = open ? "#276953" : "#2e3d49";
      ctx.fillRect(g.x + 3, g.y + 3, g.w - 6, Math.max(4, g.h - 6 - lift));

      ctx.fillStyle = open ? "#3ef0a8" : "#96b8cb";
      ctx.font = "700 10.5px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(g.label, g.x + g.w * 0.5, g.y - 8);
      ctx.restore();
    }

    drawMetronomeWidget(ctx) {
      const cx = 600;
      const cy = 62;
      ctx.save();

      // Backing plate
      ctx.fillStyle = "rgba(8, 22, 32, 0.85)";
      ctx.strokeStyle = this.metronomeFlash > 0.2 ? "#f2c14e" : "rgba(242, 193, 78, 0.45)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Swinging pendulum arm
      const swingAng = Math.sin(this.metronomeSwingPhase) * 0.58;
      ctx.save();
      ctx.translate(cx, cy + 22);
      ctx.rotate(swingAng);
      ctx.strokeStyle = "#f2c14e";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -44);
      ctx.stroke();
      ctx.fillStyle = "#38d6ff";
      ctx.beginPath();
      ctx.arc(0, -34, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = "#edf9ff";
      ctx.font = "800 11px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText(`${this.currentBpm} BPM`, cx, cy + 36);
      ctx.restore();
    }

    drawParticles(ctx) {
      for (const p of this.particles) {
        ctx.save();
        ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  global.HydraEngine = HydraEngine;
})(window);
