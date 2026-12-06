(function () {
  "use strict";

  const STORAGE_KEY = "chameleon_monochord_g0908_unlocked";
  const LEVELS = window.CHAMELEON_LEVELS;

  const canvas = document.getElementById("game-canvas");
  const hud = document.getElementById("hud");
  const hudLevel = document.getElementById("hud-level");
  const hudLives = document.getElementById("hud-lives");
  const hudRatioBox = document.getElementById("hud-ratio-box");
  const hudStringName = document.getElementById("hud-string-name");
  const hudCurrentRatio = document.getElementById("hud-current-ratio");
  const hudTargetRatio = document.getElementById("hud-target-ratio");
  const hudProgress = document.getElementById("hud-progress");
  const hudCrumbleAlert = document.getElementById("hud-crumble-alert");
  const hudCrumbleText = document.getElementById("hud-crumble-text");
  const hudPredatorAlert = document.getElementById("hud-predator-alert");
  const hudPredatorText = document.getElementById("hud-predator-text");

  const tutorialBanner = document.getElementById("tutorial-banner");
  const tutorialText = document.getElementById("tutorial-text");
  const feedbackToast = document.getElementById("feedback-toast");

  const screenMenu = document.getElementById("screen-menu");
  const screenControls = document.getElementById("screen-controls");
  const screenPause = document.getElementById("screen-pause");
  const screenLevelClear = document.getElementById("screen-level-clear");
  const screenGameOver = document.getElementById("screen-gameover");
  const screenVictory = document.getElementById("screen-victory");

  const levelGrid = document.getElementById("level-grid");
  const pauseLevelLabel = document.getElementById("pause-level-label");
  const clearTitle = document.getElementById("clear-title");
  const clearStats = document.getElementById("clear-stats");
  const gameoverReason = document.getElementById("gameover-reason");
  const victoryStats = document.getElementById("victory-stats");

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
      // Ignore storage failures in restricted contexts
    }
  }

  function hideAllScreens() {
    [screenMenu, screenControls, screenPause, screenLevelClear, screenGameOver, screenVictory].forEach((el) =>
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
        <div class="lvl-num">STAGE ${lvl.id} ${locked ? "🔒" : "★"}</div>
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

    // Lives
    let heartsHtml = "";
    for (let i = 0; i < eng.maxLives; i++) {
      heartsHtml += `<span class="heart-icon${i >= eng.lives ? " lost" : ""}">💚</span>`;
    }
    hudLives.innerHTML = heartsHtml;

    // Progress
    const solved = eng.strings.filter((s) => s.solved).length;
    hudProgress.textContent = `Mechanisms: ${solved} / ${eng.strings.length}`;

    // Selected or primary string ratio
    const selectedStr = eng.strings.find((s) => s.id === eng.selectedStringId);
    const activeStr = selectedStr || eng.strings.find((s) => !s.solved) || eng.strings[0];

    if (activeStr) {
      const prefix = selectedStr && !selectedStr.solved ? "Selected: " : "";
      hudStringName.textContent = `${prefix}${activeStr.label}`;
      hudCurrentRatio.textContent = activeStr.solved
        ? `${activeStr.targetA}.00 : ${activeStr.targetB}.00 ✓`
        : eng.getStringFormattedRatio(activeStr);
      hudTargetRatio.textContent = `Target ${activeStr.targetA} : ${activeStr.targetB}`;
      hudRatioBox.classList.toggle("matched", activeStr.solved);
    }

    // Crumble Alert
    const activeCrumbles = eng.platforms.filter((p) => p.type === "crumble" && p.triggered && !p.collapsed);
    if (activeCrumbles.length > 0) {
      const minTimer = Math.min(...activeCrumbles.map((c) => c.timer));
      hudCrumbleText.textContent = `Tile: ${minTimer.toFixed(1)}s`;
      hudCrumbleAlert.classList.remove("hidden");
    } else {
      hudCrumbleAlert.classList.add("hidden");
    }

    // Predator Alert
    const activePred = eng.predators.some((pr) => pr.active && pr.state === "active");
    const warnPred = eng.predators.some((pr) => pr.active && pr.state === "warning");
    if (activePred) {
      hudPredatorText.textContent = "PREDATOR GAZE!";
      hudPredatorAlert.classList.remove("hidden");
    } else if (warnPred) {
      hudPredatorText.textContent = "Predator Awakening";
      hudPredatorAlert.classList.remove("hidden");
    } else {
      hudPredatorAlert.classList.add("hidden");
    }
  }

  const engine = new window.GameEngine(canvas, {
    onLevelLoaded: (eng) => {
      updateHUD(eng);
    },
    onHUDUpdate: (eng) => {
      updateHUD(eng);
    },
    onTutorial: (msg) => {
      if (msg) {
        tutorialText.textContent = msg;
        tutorialBanner.classList.remove("hidden");
      } else {
        tutorialBanner.classList.add("hidden");
      }
    },
    onToast: (msg, kind) => {
      showToast(msg, kind);
    },
    onLevelClear: (eng) => {
      saveUnlockedLevel(eng.levelDef.id + 1);
      renderLevelGrid();
      clearTitle.textContent = `Level ${eng.levelDef.id}: ${eng.levelDef.name} Cleared!`;
      clearStats.textContent = `Time: ${eng.levelTime.toFixed(1)}s · Lives Remaining: ${eng.lives}/${eng.maxLives}`;
      hideAllScreens();
      screenLevelClear.classList.remove("hidden");
      tutorialBanner.classList.add("hidden");
    },
    onGameOver: (reason) => {
      gameoverReason.textContent = reason;
      hideAllScreens();
      screenGameOver.classList.remove("hidden");
      tutorialBanner.classList.add("hidden");
    },
    onVictory: (eng) => {
      saveUnlockedLevel(LEVELS.length);
      renderLevelGrid();
      victoryStats.textContent = `Final Stage Time: ${eng.levelTime.toFixed(1)}s · Total Expedition Time: ${eng.totalRunTime.toFixed(1)}s`;
      hideAllScreens();
      screenVictory.classList.remove("hidden");
      tutorialBanner.classList.add("hidden");
    }
  });

  function startLevel(index) {
    window.ChameleonAudio.ensureContext();
    hideAllScreens();
    hud.classList.remove("hidden");
    if (index === 0) engine.totalRunTime = 0;
    engine.loadLevel(index);
  }

  function showMenu() {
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
    const muted = window.ChameleonAudio.toggleMute();
    btnMute.textContent = muted ? "🔇" : "🔊";
  }

  // Button Events
  document.getElementById("btn-play").addEventListener("click", () => startLevel(0));
  document.getElementById("btn-controls").addEventListener("click", () => {
    hideAllScreens();
    screenControls.classList.remove("hidden");
  });
  document.getElementById("btn-controls-back").addEventListener("click", showMenu);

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

  document.getElementById("btn-next-level").addEventListener("click", () => {
    const nextIdx = Math.min(LEVELS.length - 1, engine.currentLevelIndex + 1);
    startLevel(nextIdx);
  });
  document.getElementById("btn-clear-replay").addEventListener("click", () => startLevel(engine.currentLevelIndex));

  document.getElementById("btn-gameover-retry").addEventListener("click", () => startLevel(engine.currentLevelIndex));
  document.getElementById("btn-gameover-menu").addEventListener("click", showMenu);

  document.getElementById("btn-victory-replay").addEventListener("click", () => startLevel(0));
  document.getElementById("btn-victory-menu").addEventListener("click", showMenu);

  // Keyboard Input
  window.addEventListener("keydown", (e) => {
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === "Escape") {
      if (engine.mode === "playing" || engine.mode === "paused") {
        togglePause();
      } else if (!screenControls.classList.contains("hidden")) {
        showMenu();
      }
      return;
    }
    if (e.code === "KeyR" && (engine.mode === "playing" || engine.mode === "paused" || engine.mode === "gameover")) {
      startLevel(engine.currentLevelIndex);
      return;
    }
    if (e.code === "KeyM") {
      toggleMute();
      return;
    }
    engine.handleKeyDown(e.code);
  });

  window.addEventListener("keyup", (e) => {
    engine.handleKeyUp(e.code);
  });

  // Pointer Input on Canvas
  canvas.addEventListener("pointerdown", (e) => {
    window.ChameleonAudio.ensureContext();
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
    engine.handlePointerUp();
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
