(function () {
  "use strict";

  const STORAGE_KEY = "hydra_metronome_g1552_unlocked";
  const LEVELS = window.HYDRA_LEVELS;

  const canvas = document.getElementById("game-canvas");
  const hud = document.getElementById("hud");
  const hudLevel = document.getElementById("hud-level");
  const hudObjective = document.getElementById("hud-objective");
  const hudEnergyFill = document.getElementById("hud-energy-fill");
  const hudEnergyVal = document.getElementById("hud-energy-val");
  const hudTempo = document.getElementById("hud-tempo");
  const hudProgress = document.getElementById("hud-progress");
  const hudSyncIndicators = document.getElementById("hud-sync-indicators");
  const hudWeightStatus = document.getElementById("hud-weight-status");
  const hudFloodgateAlert = document.getElementById("hud-floodgate-alert");
  const hudTempoCountdown = document.getElementById("hud-tempo-countdown");

  const tutorialBanner = document.getElementById("tutorial-banner");
  const tutorialText = document.getElementById("tutorial-text");
  const feedbackToast = document.getElementById("feedback-toast");

  const screenMenu = document.getElementById("screen-menu");
  const screenInstructions = document.getElementById("screen-instructions");
  const screenPause = document.getElementById("screen-pause");
  const screenLevelClear = document.getElementById("screen-level-clear");
  const screenGameOver = document.getElementById("screen-gameover");

  const levelGrid = document.getElementById("level-grid");
  const pauseLevelLabel = document.getElementById("pause-level-label");
  const clearTitle = document.getElementById("clear-title");
  const clearStats = document.getElementById("clear-stats");
  const btnNextLevel = document.getElementById("btn-next-level");
  const gameoverReason = document.getElementById("gameover-reason");
  const btnMute = document.getElementById("btn-mute");

  let unlockedLevel = loadUnlockedLevel();
  let toastTimeout = null;

  function loadUnlockedLevel() {
    try {
      const val = parseInt(localStorage.getItem(STORAGE_KEY) || "1", 10);
      return Number.isFinite(val) ? Math.max(1, Math.min(LEVELS.length, val)) : 1;
    } catch {
      return 1;
    }
  }

  function saveUnlockedLevel(lvlNum) {
    unlockedLevel = Math.max(unlockedLevel, Math.min(LEVELS.length, lvlNum));
    try {
      localStorage.setItem(STORAGE_KEY, String(unlockedLevel));
    } catch {
      // Ignore restricted storage
    }
  }

  function hideAllScreens() {
    [screenMenu, screenInstructions, screenPause, screenLevelClear, screenGameOver].forEach((el) =>
      el.classList.add("hidden")
    );
  }

  function showToast(msg, kind) {
    feedbackToast.textContent = msg;
    feedbackToast.className = `feedback-toast ${kind || "success"}`;
    feedbackToast.classList.remove("hidden");
    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      feedbackToast.classList.add("hidden");
    }, 2200);
  }

  function renderLevelGrid() {
    levelGrid.innerHTML = "";
    LEVELS.forEach((lvl, idx) => {
      const locked = lvl.id > unlockedLevel;
      const btn = document.createElement("button");
      btn.className = `level-tile${locked ? " locked" : ""}`;
      btn.disabled = locked;
      btn.innerHTML = `
        <div class="lvl-num">CHAMBER ${lvl.id} ${locked ? "🔒" : "★"}</div>
        <div class="lvl-name">${lvl.name}</div>
        <div class="lvl-diff">${lvl.difficulty}</div>
      `;
      btn.addEventListener("click", () => {
        if (!locked) startLevel(idx);
      });
      levelGrid.appendChild(btn);
    });
  }

  function updateHUD(eng) {
    if (!eng.levelDef) return;
    hudLevel.textContent = `Level ${eng.levelDef.id}/${LEVELS.length} · ${eng.levelDef.name}`;
    hudObjective.textContent = eng.levelDef.objective;

    // Energy Meter
    const pct = Math.max(0, Math.min(100, (eng.energy / eng.levelDef.maxEnergy) * 100));
    hudEnergyFill.style.width = `${pct.toFixed(1)}%`;
    hudEnergyFill.classList.toggle("low", eng.energy < eng.levelDef.launchCost * 2);
    hudEnergyVal.textContent = `${eng.energy} / ${eng.levelDef.maxEnergy}`;

    // Tempo & Progress
    hudTempo.textContent = `♪ ${eng.currentBpm} BPM`;
    const syncedCount = eng.platforms.filter((p) => p.synced).length;
    hudProgress.textContent = `Sync: ${syncedCount} / ${eng.platforms.length}`;

    // Three-slot Platform Synchronization Indicators
    let chipsHtml = "";
    for (let i = 0; i < 3; i++) {
      const p = eng.platforms[i];
      if (!p) {
        chipsHtml += `<div class="sync-chip" style="opacity:0.3"><span class="sync-dot"></span>Slot ${i + 1}: —</div>`;
      } else {
        const cls = p.synced ? "synced" : p.inSyncWindow ? "in-beat" : "";
        const txt = p.synced ? "SYNCED ✓" : p.inSyncWindow ? "BEAT!" : "WAIT";
        chipsHtml += `<div class="sync-chip ${cls}"><span class="sync-dot"></span>${p.label}: ${txt}</div>`;
      }
    }
    hudSyncIndicators.innerHTML = chipsHtml;

    // Weight Status
    const flying = eng.weights.filter((w) => w.state === "flying").length;
    const dragging = eng.weights.find((w) => w.state === "dragging");
    if (dragging) {
      hudWeightStatus.textContent = `Sliding ${dragging.label} — Release to Launch`;
    } else if (flying > 0) {
      hudWeightStatus.textContent = `Weight in Transit (${flying} active)`;
    } else {
      const ready = eng.weights.filter((w) => w.state === "ready").length;
      hudWeightStatus.textContent = `Weights Ready: ${ready} / ${eng.weights.length}`;
    }

    // Floodgate Warning
    const fgWarn = eng.floodgates.some((fg) => fg.state === "warning");
    const fgClosed = eng.floodgates.some((fg) => fg.state === "closed");
    if (fgClosed || fgWarn) {
      hudFloodgateAlert.textContent = fgClosed ? "⚠ Silted Floodgate Locked" : "⚠ Floodgate Closing!";
      hudFloodgateAlert.classList.remove("hidden");
    } else {
      hudFloodgateAlert.classList.add("hidden");
    }

    // Tempo Shift Countdown
    const stages = eng.levelDef.tempoStages;
    if (stages.length > 1) {
      const rem = Math.max(0, stages[eng.tempoIndex].duration - eng.tempoTimer);
      hudTempoCountdown.textContent = `Tempo Shift: ${rem.toFixed(1)}s`;
      hudTempoCountdown.classList.remove("hidden");
    } else {
      hudTempoCountdown.classList.add("hidden");
    }
  }

  const engine = new window.HydraEngine(canvas, {
    onLevelLoaded: (eng) => updateHUD(eng),
    onHUDUpdate: (eng) => updateHUD(eng),
    onTutorial: (msg) => {
      if (msg) {
        tutorialText.textContent = msg;
        tutorialBanner.classList.remove("hidden");
      } else {
        tutorialBanner.classList.add("hidden");
      }
    },
    onToast: (msg, kind) => showToast(msg, kind),
    onLevelClear: (eng) => {
      const isFinal = eng.currentLevelIndex === LEVELS.length - 1;
      saveUnlockedLevel(eng.levelDef.id + 1);
      renderLevelGrid();
      clearTitle.textContent = isFinal
        ? "Hydra Metronome Mastered!"
        : `Level ${eng.levelDef.id}: ${eng.levelDef.name} Cleared!`;
      clearStats.textContent = `Score: ${eng.score} · Remaining Energy: ${eng.energy} · Time: ${eng.levelTime.toFixed(1)}s`;
      btnNextLevel.classList.toggle("hidden", isFinal);
      hideAllScreens();
      screenLevelClear.classList.remove("hidden");
      tutorialBanner.classList.add("hidden");
    },
    onGameOver: (reason) => {
      gameoverReason.textContent = reason;
      hideAllScreens();
      screenGameOver.classList.remove("hidden");
      tutorialBanner.classList.add("hidden");
    }
  });

  function startLevel(index) {
    window.HydraAudio.ensureContext();
    engine.cancelDrag();
    hideAllScreens();
    hud.classList.remove("hidden");
    engine.loadLevel(index);
  }

  function showMenu() {
    engine.cancelDrag();
    engine.mode = "menu";
    hud.classList.add("hidden");
    tutorialBanner.classList.add("hidden");
    feedbackToast.classList.add("hidden");
    hideAllScreens();
    renderLevelGrid();
    screenMenu.classList.remove("hidden");
  }

  function togglePause() {
    if (engine.mode === "playing") {
      engine.cancelDrag();
      engine.mode = "paused";
      pauseLevelLabel.textContent = `Level ${engine.levelDef.id} · ${engine.levelDef.name}`;
      hideAllScreens();
      screenPause.classList.remove("hidden");
    } else if (engine.mode === "paused") {
      hideAllScreens();
      engine.mode = "playing";
    }
  }

  function toggleMute() {
    const muted = window.HydraAudio.toggleMute();
    btnMute.textContent = muted ? "🔇" : "🔊";
  }

  // Buttons
  document.getElementById("btn-play").addEventListener("click", () => startLevel(0));
  document.getElementById("btn-instructions").addEventListener("click", () => {
    hideAllScreens();
    screenInstructions.classList.remove("hidden");
  });
  document.getElementById("btn-instructions-back").addEventListener("click", showMenu);

  document.getElementById("btn-pause").addEventListener("click", togglePause);
  document.getElementById("btn-restart").addEventListener("click", () => {
    if (engine.mode === "playing" || engine.mode === "paused") {
      startLevel(engine.currentLevelIndex);
    }
  });
  btnMute.addEventListener("click", toggleMute);

  document.getElementById("btn-resume").addEventListener("click", togglePause);
  document.getElementById("btn-pause-restart").addEventListener("click", () => startLevel(engine.currentLevelIndex));
  document.getElementById("btn-pause-menu").addEventListener("click", showMenu);

  btnNextLevel.addEventListener("click", () => {
    const nextIdx = Math.min(LEVELS.length - 1, engine.currentLevelIndex + 1);
    startLevel(nextIdx);
  });
  document.getElementById("btn-clear-replay").addEventListener("click", () => startLevel(engine.currentLevelIndex));
  document.getElementById("btn-clear-menu").addEventListener("click", showMenu);

  document.getElementById("btn-gameover-retry").addEventListener("click", () => startLevel(engine.currentLevelIndex));
  document.getElementById("btn-gameover-menu").addEventListener("click", showMenu);

  // Keyboard Controls
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      if (engine.mode === "playing" || engine.mode === "paused") {
        togglePause();
      }
      return;
    }
    if (e.code === "KeyR") {
      if (engine.mode === "playing" || engine.mode === "paused" || engine.mode === "gameover") {
        startLevel(engine.currentLevelIndex);
      }
      return;
    }
    if (e.code === "Escape") {
      if (engine.mode !== "menu" || !screenInstructions.classList.contains("hidden")) {
        showMenu();
      }
      return;
    }
    if (e.code === "KeyM") {
      toggleMute();
    }
  });

  // Mouse / Pointer Controls
  canvas.addEventListener("pointerdown", (e) => {
    window.HydraAudio.ensureContext();
    canvas.setPointerCapture(e.pointerId);
    engine.handlePointerDown(e);
  });

  canvas.addEventListener("pointermove", (e) => {
    engine.handlePointerMove(e);
  });

  canvas.addEventListener("pointerup", (e) => {
    if (canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    engine.handlePointerUp();
  });

  canvas.addEventListener("pointercancel", () => {
    engine.cancelDrag();
  });

  // Main Animation Loop
  let lastTs = performance.now();
  function frame(ts) {
    const dt = (ts - lastTs) / 1000;
    lastTs = ts;
    engine.update(dt);
    engine.render();
    requestAnimationFrame(frame);
  }

  renderLevelGrid();
  requestAnimationFrame(frame);
})();
