import { Corridor, shouldEnter, drawCorridor } from './corridor.js';
// Simulation, input and presentation for 寶島風情畫 3D
import { drawStructures, terrainTile } from "./scene.js";
import { Combat } from "./combat.js";
import { flyThrough } from "./bossScene.js";
import { view, lighting, cinematic, backgroundOffset, flightSceneRoll } from "./world.js";
import { setView, setHitFlash } from "./mesh.js";
import { LEVEL_DATA, LEVELS, LEVEL_1_DATA, LEVEL_2_DATA } from "./levelData.js";
import { sounds } from "./audio.js?v=5";
import { fullscreenButtonLabel, resetInputState, touchMovement } from "./mobileExperience.js";
import { findRespawnY, isEntityVisible, playerViewportBounds } from "./gameplayRules.js?v=9";
import { chooseWeather, drawWeather } from "./weather.js";
import {
  TILE_SIZE,
  RESPAWN_ENTRY_SECONDS,
  checkAABB,
  Player,
  Bullet,
  EnemyX,
  SneakEnemyS,
  Turret,
  FallingTrap,
  Boss,
  BobaBoss,
  IronEggBoss,
  createBoss,
  DropItem,
  Particle,
  Shard,
  Shockwave,
  FloatingText,
} from "./entities.js";

class Game {
  constructor() {
    this.canvas = document.getElementById("gameCanvas");
    this.ctx = this.canvas.getContext("2d");
    this.hudFields = ["score", "high-score", "lives", "shield", "bombs", "weapon"]
      .map(field => document.getElementById(`hud-${field}`));
    this.viewW = 800;
    this.viewH = 480;

    // Fixed internal resolution
    this.canvas.width = this.viewW;
    this.canvas.height = this.viewH;

    this.currentLevelIndex = 0; // 0 = Level 1 (Taipei), 1 = Level 2 (Tamsui)
    this.currentLevelData = LEVELS[this.currentLevelIndex];

    this.worldCols = this.currentLevelData.cols; // 99
    this.worldRows = this.currentLevelData.rows; // 8
    this.worldWidth = this.worldCols * TILE_SIZE; // 5940 px
    this.worldHeight = this.worldRows * TILE_SIZE; // 480 px

    this.state = "TITLE"; // TITLE, PLAYING, PAUSED, STAGE_CLEAR, GAMEOVER, VICTORY
    this.cameraX = 0;
    this.scrollSpeed = 50; // px/sec
    this.cameraLocked = false;
    this.bossWarnTimer = 0;
    this.bossActive = false;

    // Inputs
    this.input = {
      up: false,
      down: false,
      left: false,
      right: false,
      shoot: false,
      bomb: false,
    };

    // Game stats
    this.score = 0;
    this.highScore = parseInt(
      localStorage.getItem("baodao_hi_score") || "0",
      10,
    );
    this.enemiesDefeated = 0;
    this.screenShake = 0;

    // Parallax Stars
    this.stars = [];
    for (let i = 0; i < 70; i++) {
      this.stars.push({
        x: Math.random() * this.viewW,
        y: Math.random() * (this.viewH * 0.7),
        size: Math.random() * 2 + 0.5,
        speed: Math.random() * 15 + 5,
        alpha: Math.random() * 0.7 + 0.3,
      });
    }

    // Background Photo per Level (每關一張專屬實景空照圖)
    this.stageBackgrounds = [
      "assets/taipei_101_panorama.jpg", // 第一關：台北市遠景 (台北101與台北盆地全景)
      "assets/tamsui_guandu_sunset.jpg", // 第二關：淡水的夕陽與關渡大橋
      "assets/hsinchu_science_park.jpg", // 第三關：新竹科學園區 (晶圓科技廠空照景觀)
      "assets/taichung_greenway.jpg", // 第四關：台中綠園道 (草悟道與市民廣場景觀)
      "assets/taoyuan_aerotropolis.jpg", // 第五關：桃園航空城 (桃園國際機場與跑道景觀)
      "assets/new_taipei_christmas.jpg", // 第六關：新北耶誕城 (市民廣場光雕夜景)
      "assets/kaohsiung_85_tower.jpg", // 第七關：高雄八五大樓 (高雄港與港都天際線)
    ];
    this.stageThemes = [
      {
        top: "rgba(15, 34, 88, 0.42)",
        bottom: "rgba(5, 8, 28, 0.68)",
        glow: "#00d2d3",
      },
      {
        top: "rgba(112, 38, 48, 0.32)",
        bottom: "rgba(12, 16, 48, 0.64)",
        glow: "#ff9f43",
      },
      {
        top: "rgba(10, 54, 88, 0.40)",
        bottom: "rgba(3, 12, 32, 0.70)",
        glow: "#00f2fe",
      },
      {
        top: "rgba(20, 72, 56, 0.34)",
        bottom: "rgba(7, 19, 31, 0.66)",
        glow: "#7bed9f",
      },
      {
        top: "rgba(22, 54, 92, 0.38)",
        bottom: "rgba(4, 11, 30, 0.70)",
        glow: "#81ecec",
      },
      {
        top: "rgba(92, 26, 92, 0.38)",
        bottom: "rgba(14, 8, 42, 0.70)",
        glow: "#e84393",
      },
      {
        top: "rgba(10, 62, 86, 0.40)",
        bottom: "rgba(3, 18, 32, 0.70)",
        glow: "#fbc531",
      },
    ];
    this.stageBackgroundCache = new Map();
    this.weather = null;
    this.weatherTime = 0;

    this.setupInputs();
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) sounds.resume?.();
    });
    window.addEventListener("pageshow", () => sounds.resume?.());
    this.initLevel(false);

    this.lastTime = performance.now();
    this.simulationTime = 0;
    requestAnimationFrame((t) => this.loop(t));
  }

  initLevel(keepPlayerStats = false) {
    this.currentLevelData = LEVELS[this.currentLevelIndex];
    this.prepareStageBackground(this.currentLevelIndex);

    this.worldCols = this.currentLevelData.cols;
    this.worldRows = this.currentLevelData.rows;
    this.worldWidth = this.worldCols * TILE_SIZE;
    this.worldHeight = this.worldRows * TILE_SIZE;

    // Reset terrain grid
    this.terrainGrid = Array.from({ length: this.worldRows }, () =>
      Array(this.worldCols).fill(false),
    );
    for (const t of this.currentLevelData.terrain) {
      if (t.r < this.worldRows && t.c < this.worldCols) {
        this.terrainGrid[t.r][t.c] = true;
      }
    }

    // Spawn Player
    const startR = this.currentLevelData.playerStart.r;
    const startC = this.currentLevelData.playerStart.c;
    if (keepPlayerStats && this.player) {
      this.player.x = startC * TILE_SIZE + 10;
      this.player.y = startR * TILE_SIZE + 15;
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.shield = this.player.maxShield;
      this.player.invulnerableTimer = 3.0;
      this.player.respawnProgress = null;
      this.player.respawnRoute = null;
    } else {
      this.player = new Player(
        startC * TILE_SIZE + 10,
        startR * TILE_SIZE + 15,
        (x, y, power, bombs) => this.dropPlayerLoadout(x, y, power, bombs),
      );
    }

    // Spawn entities
    const columns = new Map();
    for (const spawn of this.currentLevelData.enemiesX) {
      if (!columns.has(spawn.c)) columns.set(spawn.c, []);
      columns.get(spawn.c).push(spawn);
    }
    this.enemiesX = this.currentLevelData.enemiesX.map(e => {
      const group = columns.get(e.c);
      const slot = group.indexOf(e);
      return new EnemyX(e.r, e.c, group.length >= 5 && slot < 5 ? slot - 2 : null);
    });
    this.enemiesS = this.currentLevelData.enemiesS.map(
      (e) => new SneakEnemyS(e.r, e.c),
    );
    this.turrets = this.currentLevelData.turrets.map(
      (t) => new Turret(t.r, t.c),
    );
    this.traps = this.currentLevelData.traps.map(
      (tr) => new FallingTrap(tr.r, tr.c),
    );

    this.bosses = createBoss(
      this.currentLevelIndex,
      this.currentLevelData.boss.r,
      this.currentLevelData.boss.c,
    );
    this.boss = this.bosses[0];

    this.bullets = [];
    this.combat = new Combat();
    this.particles = [];
    this.items = (this.currentLevelData.items || []).map(
      (it) =>
        new DropItem(
          it.c * TILE_SIZE + 18,
          it.r * TILE_SIZE + 18,
          it.type,
          true,
        ),
    );
    this.floatingTexts = [];

    this.cameraX = 0;
    this.cameraLocked = false;
    this.corridor = null;
    this.visitedCorridor = false;
    this.sequenceTime = 0;
    this.sequence = null;
    this.climb = 0;
    this.speedView = 0;
    this.bossWarnTimer = 0;
    this.bossActive = false;
    this.screenShake = 0;
    this.stageIntroTimer = 3.5;
    this.bombLight = null;

    this.updateLevelUI();
  }

  updateLevelUI() {
    const lvlBtn = document.getElementById("lvl-toggle-btn");
    if (lvlBtn) {
      if (this.currentLevelIndex === 0) lvlBtn.textContent = "🗺️ 第一關：台北";
      else if (this.currentLevelIndex === 1)
        lvlBtn.textContent = "🗺️ 第二關：淡水";
      else if (this.currentLevelIndex === 2)
        lvlBtn.textContent = "🗺️ 第三關：新竹";
      else if (this.currentLevelIndex === 3)
        lvlBtn.textContent = "🗺️ 第四關：台中";
      else if (this.currentLevelIndex === 4)
        lvlBtn.textContent = "🗺️ 第五關：桃園";
      else if (this.currentLevelIndex === 5)
        lvlBtn.textContent = "🗺️ 第六關：新北";
      else lvlBtn.textContent = "🗺️ 第七關：高雄";
    }
  }

  prepareStageBackground(levelIndex) {
    if (this.stageBackgroundCache.has(levelIndex)) return;
    this.stageBackgroundCache.set(levelIndex, null);
    const photo = new Image();
    photo.decoding = "async";
    photo.onerror = () => this.stageBackgroundCache.delete(levelIndex);
    photo.onload = () => {
      const background = document.createElement("canvas");
      const aspect = photo.naturalWidth / photo.naturalHeight;
      background.width = Math.ceil(Math.max(this.viewW * 1.35, this.viewH * aspect));
      background.height = Math.ceil(background.width / aspect);
      const ctx = background.getContext("2d");
      ctx.drawImage(photo, 0, 0, background.width, background.height);
      ctx.save();
      ctx.globalCompositeOperation = "saturation";
      ctx.fillStyle = "rgba(128, 128, 128, 0.55)";
      ctx.fillRect(0, 0, background.width, background.height);
      ctx.restore();
      this.stageBackgroundCache.set(levelIndex, background);
    };
    photo.src = this.stageBackgrounds[levelIndex];
  }

  startNewGame() {
    sounds.ensureContext();
    sounds.resume();
    this.score = 0;
    this.enemiesDefeated = 0;
    this.initLevel(false);
    this.state = "PLAYING";
    this.startStageWeather();
    this.stageIntroTimer = 3.5;
    sounds.startBgm(this.currentLevelIndex);
    this.lastTime = performance.now();
    this.simulationTime = 0;
  }

  nextStage() {
    sounds.ensureContext();
    this.currentLevelIndex = (this.currentLevelIndex + 1) % LEVELS.length;
    this.initLevel(true); // Keep score, lives, weapon level, bombs!
    this.state = "PLAYING";
    this.startStageWeather();
    sounds.startBgm(this.currentLevelIndex);
    this.lastTime = performance.now();
    this.simulationTime = 0;
  }

  switchLevel(index) {
    sounds.stopBgm();
    this.currentLevelIndex = index;
    this.initLevel(false);
    this.state = "TITLE";
  }

  startStageWeather() {
    this.weather = chooseWeather(this.weather?.name);
    this.weatherTime = 0;
  }

  getPlayerViewportBounds() {
    const isMobileLandscape = window.matchMedia?.(
      "(orientation: landscape) and (max-width: 900px)",
    ).matches;
    return playerViewportBounds(
      this.cameraX,
      this.viewW,
      this.viewH,
      isMobileLandscape,
    );
  }

  findPlayerRespawnRoute(bounds, bossStopX) {
    const { w, h, y } = this.player;
    const startX = this.cameraX - w - 16;
    const scrollDistance = this.cameraLocked ? 0 :
      Math.min(bossStopX - this.cameraX, this.scrollSpeed * RESPAWN_ENTRY_SECONDS);
    const endX = bounds.minX + 56 + scrollDistance;
    const safeY = findRespawnY(this.terrainGrid, TILE_SIZE, startX, endX + w,
      h, bounds.minY, bounds.maxY, y);
    if (safeY !== null) return { startX, endX, y: safeY };

    // A wall can seal the left route, even after the camera stops for a boss.
    // Find a short clear approach inside the viewport in that case.
    const advance = 28;
    for (let x = bounds.minX + scrollDistance; x + advance + w <= bounds.maxX; x += TILE_SIZE / 2) {
      const laneY = findRespawnY(this.terrainGrid, TILE_SIZE, x, x + advance + w,
        h, bounds.minY, bounds.maxY, y);
      if (laneY !== null) return { startX: x, endX: x + advance, y: laneY, fadeIn: true };
    }
    return null;
  }

  setupInputs() {
    window.addEventListener("keydown", (e) => {
      const code = e.code;
      if (e.target instanceof HTMLButtonElement && this.state !== "PLAYING"
          && ["Space", "Enter"].includes(code)) return;
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(code)) {
        e.preventDefault();
      }
      if (e.repeat) return;
      if (code === "ArrowUp" || code === "KeyW") this.input.up = true;
      if (code === "ArrowDown" || code === "KeyS") this.input.down = true;
      if (code === "ArrowLeft" || code === "KeyA") this.input.left = true;
      if (code === "ArrowRight" || code === "KeyD") this.input.right = true;
      if (code === "Space" || code === "KeyJ" || code === "KeyZ")
        this.input.shoot = true;
      if (code === "KeyK" || code === "KeyX" || code === "KeyB")
        this.triggerBomb();

      if (code === "KeyP") {
        if (this.state === "PLAYING") this.state = "PAUSED";
        else if (this.state === "PAUSED") this.state = "PLAYING";
      }

      if (code === "KeyM") {
        sounds.toggleMute();
      }

      if (
        code === "KeyR" &&
        (this.state === "GAMEOVER" || this.state === "VICTORY")
      ) {
        this.currentLevelIndex = 0;
        this.startNewGame();
      }

      if ((code === "Enter" || code === "Space") && this.state === "TITLE") {
        this.startNewGame();
      } else if (
        (code === "Enter" || code === "Space") &&
        this.state === "STAGE_CLEAR"
      ) {
        this.nextStage();
      }
    });

    window.addEventListener("keyup", (e) => {
      const code = e.code;
      if (code === "ArrowUp" || code === "KeyW") this.input.up = false;
      if (code === "ArrowDown" || code === "KeyS") this.input.down = false;
      if (code === "ArrowLeft" || code === "KeyA") this.input.left = false;
      if (code === "ArrowRight" || code === "KeyD") this.input.right = false;
      if (code === "Space" || code === "KeyJ" || code === "KeyZ")
        this.input.shoot = false;
    });

    const focusGame = () => this.canvas.focus({ preventScroll: true });
    document.querySelector(".header-actions").addEventListener("click", event => {
      if (event.detail > 0 && event.target.closest("button")) focusGame();
    });

    const fullscreenBtn = document.getElementById("fullscreen-btn");
    const updateFullscreenButton = () => {
      if (fullscreenBtn) {
        fullscreenBtn.textContent = fullscreenButtonLabel(
          Boolean(document.fullscreenElement),
        );
      }
    };
    if (fullscreenBtn) {
      fullscreenBtn.addEventListener("click", async event => {
        try {
          if (document.fullscreenElement) {
            await document.exitFullscreen();
          } else {
            await document.getElementById("arcade-cabinet").requestFullscreen();
          }
        } catch {
          // Fullscreen can be rejected by browser policy; the normal layout remains usable.
        }
        updateFullscreenButton();
        if (event.detail > 0 &&
          (document.activeElement === document.body || document.activeElement === fullscreenBtn)) {
          focusGame();
        }
      });
      document.addEventListener("fullscreenchange", updateFullscreenButton);
    }

    // Mobile / Touch controls binding
    const bindBtn = (id, onDown, onUp) => {
      const el = document.getElementById(id);
      if (!el) return;
      const start = (ev) => {
        ev.preventDefault();
        sounds.ensureContext();
        el.setPointerCapture?.(ev.pointerId);
        onDown();
      };
      const end = (ev) => {
        ev.preventDefault();
        if (onUp) onUp();
      };
      el.addEventListener("pointerdown", start, { passive: false });
      el.addEventListener("pointerup", end, { passive: false });
      el.addEventListener("pointercancel", end, { passive: false });
      el.addEventListener("lostpointercapture", end, { passive: false });
    };

    const moveZone = document.getElementById("move-zone");
    let movePointer = null;
    let originX = 0;
    let originY = 0;
    const stopMoving = () => {
      const pointer = movePointer;
      movePointer = null;
      this.input.touchMove = null;
      moveZone.classList.remove("dragging");
      if (pointer !== null && moveZone.hasPointerCapture(pointer)) {
        moveZone.releasePointerCapture(pointer);
      }
    };
    const setStick = (x, y) => {
      moveZone.style.setProperty("--stick-dx", `${x * 24}px`);
      moveZone.style.setProperty("--stick-dy", `${y * 24}px`);
    };

    moveZone.addEventListener("pointerdown", (event) => {
      if (movePointer !== null || this.state !== "PLAYING" || event.button !== 0) return;
      event.preventDefault();
      movePointer = event.pointerId;
      originX = event.clientX;
      originY = event.clientY;
      const rect = moveZone.getBoundingClientRect();
      moveZone.style.setProperty("--stick-x", `${originX - rect.left}px`);
      moveZone.style.setProperty("--stick-y", `${originY - rect.top}px`);
      setStick(0, 0);
      moveZone.classList.add("dragging");
      moveZone.setPointerCapture(movePointer);
    });

    moveZone.addEventListener("pointermove", (event) => {
      if (event.pointerId !== movePointer) return;
      const direction = touchMovement(event.clientX - originX, event.clientY - originY);
      this.input.touchMove = direction;
      setStick(direction.x, direction.y);
    });

    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
      moveZone.addEventListener(type, (event) => {
        if (event.pointerId === movePointer) stopMoving();
      });
    }

    bindBtn(
      "btn-fire",
      () => (this.input.shoot = true),
      () => (this.input.shoot = false),
    );
    bindBtn("btn-bomb", () => this.triggerBomb());

    const clearInputs = () => {
      resetInputState(this.input);
      stopMoving();
    };
    window.addEventListener("resize", stopMoving);
    window.addEventListener("blur", clearInputs);
    document.addEventListener("visibilitychange", clearInputs);

    const startBtn = document.getElementById("start-btn");
    if (startBtn) {
      const unlockAudio = () => {
        sounds.ensureContext();
        sounds.resume?.();
      };
      startBtn.addEventListener("pointerdown", unlockAudio, { passive: true });
      startBtn.addEventListener("touchstart", unlockAudio, { passive: true });
      startBtn.addEventListener("click", () => {
        unlockAudio();
        if (
          this.state === "TITLE" ||
          this.state === "GAMEOVER" ||
          this.state === "VICTORY"
        ) {
          this.startNewGame();
        } else if (this.state === "STAGE_CLEAR") {
          this.nextStage();
        }
      });
    }

    const soundBtn = document.getElementById("sound-toggle-btn");
    if (soundBtn) {
      soundBtn.addEventListener(
        "pointerdown",
        () => {
          sounds.ensureContext();
          sounds.resume?.();
        },
        { passive: true },
      );
      soundBtn.addEventListener("click", () => {
        sounds.ensureContext();
        const isMuted = sounds.toggleMute();
        soundBtn.textContent = isMuted ? "🔇 靜音" : "🔊 音效";
      });
    }

    const lvlBtn = document.getElementById("lvl-toggle-btn");
    if (lvlBtn) {
      lvlBtn.addEventListener("click", () => {
        const nextLvl = (this.currentLevelIndex + 1) % LEVELS.length;
        this.switchLevel(nextLvl);
      });
    }
  }

  triggerBomb() {
    if (this.corridor || this.sequence || this.state !== "PLAYING" || !this.player.alive || this.player.respawning) return;
    if (this.player.bombs <= 0) return;

    this.player.bombs--;
    sounds.playBomb();
    this.screenShake = 18;
    const x = this.player.x + this.player.w / 2;
    const y = this.player.y + this.player.h / 2;
    this.bombLight = { x, y, time: .48 };
    this.particles.push(new Shockwave(x, y, 0, 0, '#b1f9ff', 920, .55));
    for (let i = 0; i < 20; i++) {
      const angle = i * Math.PI / 10;
      this.particles.push(new Shard(x, y, Math.cos(angle) * 620, Math.sin(angle) * 620,
        i % 2 ? '#fff4bb' : '#80e7ff', 8, .35, .98));
    }

    // Clear all enemy bullets and convert to score sparks
    for (const b of this.bullets) {
      if (b.isEnemy && b.alive) {
        b.alive = false;
        this.score += 50;
        this.particles.push(
          new Particle(
            b.x,
            b.y,
            (Math.random() - 0.5) * 80,
            (Math.random() - 0.5) * 80,
            "#00f2fe",
            3.5,
            0.3,
          ),
        );
      }
    }

    // Damage all visible enemies
    const allEnemies = [...this.enemiesX, ...this.enemiesS, ...this.turrets];
    for (const e of allEnemies) {
      if (
        e.alive && e.engaged !== false &&
        e.x >= this.cameraX - 50 &&
        e.x <= this.cameraX + this.viewW + 50
      ) {
        if (this.combat.hit(e, 5, this.particles, e instanceof Turret)) {
          this.score += e.scoreValue;
          this.enemiesDefeated++;
        }
      }
    }

    // Damage Bosses if active
    for (const b of this.bosses) {
      if (b.alive && b.active) {
        this.combat.hit(b, 15, this.particles, true);
      }
    }
  }

  spawnDrop(x, y) {
    const roll = Math.random();
    const extraLifeChance = 0.0075;
    const barrageChance = 0.005;
    const regularDropChance = 0.14;
    if (roll < extraLifeChance) {
      this.items.push(new DropItem(x, y, "1UP"));
    } else if (roll < extraLifeChance + barrageChance) {
      this.items.push(new DropItem(x, y, "W"));
    } else if (roll < extraLifeChance + barrageChance + regularDropChance) {
      const types = ["P", "P", "S", "B", "H"];
      const chosen = types[Math.floor(Math.random() * types.length)];
      this.items.push(new DropItem(x, y, chosen));
    }
  }

  dropPlayerLoadout(x, y, power, bombs) {
    const types = [...Array(power).fill("P"), ...Array(bombs).fill("B")];
    const bounds = this.getPlayerViewportBounds();
    const columns = Math.min(types.length, 5);
    const rows = Math.ceil(types.length / 5);
    const left = Math.max(bounds.minX + 56, Math.min(
      x - columns * 28 / 2,
      bounds.maxX - columns * 28,
    ));
    const top = Math.max(bounds.minY + 12, Math.min(
      y - rows * 30 / 2,
      bounds.maxY - rows * 30 - 12,
    ));
    for (const [index, type] of types.entries()) {
      const item = new DropItem(left + (index % 5) * 28, top + Math.floor(index / 5) * 30, type, true);
      item.isRecoveredLoadout = true;
      this.items.push(item);
    }
  }

  update(dt) {
    if (this.state === "GAMEOVER") {
      this.particles = this.particles.filter(particle => particle.update(dt));
    }
    if (this.state !== "PLAYING") return;

    if (!this.player.respawning && shouldEnter(this.currentLevelIndex, this.cameraX, this.visitedCorridor)) {
      this.visitedCorridor = true;
      this.corridor = new Corridor();
    }
    if (this.corridor) {
      const p = this.player;
      p.invulnerableTimer = Math.max(0, p.invulnerableTimer - dt);
      if (this.corridor.update(dt, this.input, p.speed)) {
        p.takeDamage(1, this.particles);
      }
      if (!p.alive || p.respawning || this.corridor.phase === "done") {
        this.corridor = null;
        p.invulnerableTimer = Math.max(1.2, p.invulnerableTimer);
      }
      return;
    }
    const sequence = cinematic(this.bosses);
    this.sequenceTime = sequence && sequence === this.sequence ? this.sequenceTime + dt : 0;
    this.sequence = sequence;
    if (sequence) {
      this.player.invulnerableTimer = Math.max(.5, this.player.invulnerableTimer);
      if (sequence === "break" && this.sequenceTime < .4) dt *= .45;
    }
    dt = this.combat.advance(dt);
    if (!dt) return;
    sounds.listener = { left: this.cameraX, width: this.viewW, player: this.player };
    this.weatherTime += dt;
    if (this.bombLight) {
      this.bombLight.time -= dt;
      if (this.bombLight.time <= 0) this.bombLight = null;
    }

    // Screen Shake Decay
    if (this.screenShake > 0) {
      this.screenShake = Math.max(0, this.screenShake - dt * 30);
    }

    if (sequence) {
      this.updateBosses(dt);
      this.particles = this.particles.filter(p => p.update(dt));
      this.floatingTexts = this.floatingTexts.filter(text => text.update(dt));
      return;
    }

    // Auto-scroll Camera
    const bossStopX = (this.currentLevelData.boss.c - 10) * TILE_SIZE; // Stop at ~4800px before boss
    if (!this.cameraLocked) {
      this.cameraX += this.scrollSpeed * dt;
      if (this.cameraX >= bossStopX) {
        this.cameraX = bossStopX;
        this.cameraLocked = true;
        this.bossWarnTimer = 3.0;
        sounds.playWarning();
      }
    }

    // Boss Warning & Trigger
    if (this.cameraLocked && !this.bossActive) {
      this.bossWarnTimer -= dt;
      if (this.bossWarnTimer <= 0) {
        this.bossActive = true;
        for (const b of this.bosses) {
          b.activate(this.cameraX);
        }
      }
    }

    if (this.stageIntroTimer > 0) {
      this.stageIntroTimer -= dt;
      if (this.stageIntroTimer <= 0 && this.currentLevelIndex + 1 < LEVELS.length) {
        this.prepareStageBackground(this.currentLevelIndex + 1);
      }
    }

    // All active enemies list for collision and targeting
    const activeEnemies = [
      ...this.enemiesX.filter((e) => e.engaged),
      ...this.enemiesS.filter((e) => e.alive && e.state === "RUSHING"),
      ...this.turrets.filter((e) => e.alive),
    ];
    for (const b of this.bosses) {
      if (b.alive && b.active && !b.dying && !b.entering) {
        activeEnemies.push(b);
      }
    }

    const playerBounds = this.getPlayerViewportBounds();
    const respawnRoute = this.player.respawnProgress === 0
      ? this.findPlayerRespawnRoute(playerBounds, bossStopX)
      : null;

    // Update Player
    this.player.update(
      dt,
      this.input,
      this.cameraX,
      this.viewW,
      this.viewH,
      this.particles,
      this.bullets,
      activeEnemies,
      playerBounds,
      respawnRoute,
    );

    // Player Terrain Collision (e blocks)
    this.checkPlayerTerrainCollision();

    const follow = 1 - Math.exp(-4 * dt);
    const p = this.player;
    const column = Math.floor((p.x + p.w / 2) / TILE_SIZE);
    const row = Math.floor((p.y + p.h / 2) / TILE_SIZE);
    const narrow = this.terrainGrid[row - 1]?.[column] && this.terrainGrid[row + 1]?.[column];
    this.climb += (-p.vy / p.speed - this.climb) * follow;
    this.speedView += ((narrow ? -1 : Math.abs(p.vx) / p.speed) - this.speedView) * follow;

    // Check if player died
    if (!this.player.alive) {
      this.state = "GAMEOVER";
      sounds.stopBgm();
      if (this.score > this.highScore) {
        this.highScore = this.score;
        localStorage.setItem("baodao_hi_score", this.highScore.toString());
      }
      return;
    }

    // Update Bullets
    for (const b of this.bullets) {
      b.update(dt, this.particles);

      // Despawn bullets out of bounds
      if (
        b.x < this.cameraX - 100 ||
        b.x > this.cameraX + this.viewW + 100 ||
        b.y < -50 ||
        b.y > this.viewH + 50
      ) {
        b.alive = false;
        continue;
      }

      // Bullets hitting terrain (e blocks)
      const tileCol = Math.floor(b.x / TILE_SIZE);
      const tileRow = Math.floor(b.y / TILE_SIZE);
      if (
        tileRow >= 0 &&
        tileRow < this.worldRows &&
        tileCol >= 0 &&
        tileCol < this.worldCols
      ) {
        if (this.terrainGrid[tileRow][tileCol]) {
          b.alive = false;
          // Spark
          for (let i = 0; i < 4; i++) {
            this.particles.push(
              new Particle(
                b.x,
                b.y,
                (Math.random() - 0.5) * 60,
                (Math.random() - 0.5) * 60,
                "#fbc531",
                2,
                0.15,
              ),
            );
          }
          continue;
        }
      }

      // Player Bullets hitting enemies
      if (!b.isEnemy && b.alive) {
        for (const e of activeEnemies) {
          if (!e.alive || e.engaged === false || e.dying || !isEntityVisible(e, this.cameraX, this.viewW)) continue;
          const eBox = { x: e.x, y: e.y, w: e.w, h: e.h };
          const bBox = { x: b.x - b.w / 2, y: b.y - b.h / 2, w: b.w, h: b.h };
          if (checkAABB(bBox, eBox)) {
            b.alive = false;
            if (this.combat.hit(e, b.damage, this.particles, e instanceof Turret || this.bosses.includes(e), b)) {
              if (e.dying) break; // Boss rewards settle in the defeat callback.
              this.score += e.scoreValue;
              this.enemiesDefeated++;
              this.floatingTexts.push(
                new FloatingText(
                  e.x + e.w / 2,
                  e.y,
                  `+${e.scoreValue}`,
                  "#fbc531",
                ),
              );
              this.spawnDrop(e.x + e.w / 2, e.y + e.h / 2);
            }
            break;
          }
        }
      }

      // Enemy Bullets hitting Player
      if (b.isEnemy && b.alive && !this.player.respawning) {
        const bBox = { x: b.x - 4, y: b.y - 4, w: 8, h: 8 };
        if (checkAABB(bBox, this.player.getHitbox())) {
          b.alive = false;
          this.player.takeDamage(b.damage, this.particles);
        }
      }
    }
    this.bullets = this.bullets.filter((b) => b.alive);

    // Update Enemies X
    for (const ex of this.enemiesX) {
      ex.update(dt, this.cameraX, this.player, this.bullets, this.particles, this.terrainGrid);
      if (
        ex.engaged &&
        !this.player.respawning &&
        checkAABB(this.player.getHitbox(), {
          x: ex.x,
          y: ex.y,
          w: ex.w,
          h: ex.h,
        })
      ) {
        this.player.takeDamage(1, this.particles);
        this.combat.hit(ex, 2, this.particles, false);
      }
    }

    // Update Sneak Enemies S
    for (const es of this.enemiesS) {
      es.update(dt, this.cameraX, this.player, this.bullets, this.particles);
      if (
        es.alive &&
        !this.player.respawning &&
        es.state === "RUSHING" &&
        checkAABB(this.player.getHitbox(), {
          x: es.x,
          y: es.y,
          w: es.w,
          h: es.h,
        })
      ) {
        this.player.takeDamage(1, this.particles);
        this.combat.hit(es, 2, this.particles, false);
      }
    }

    // Update Turrets
    for (const tu of this.turrets) {
      tu.update(dt, this.cameraX, this.player, this.bullets, this.particles);
      if (
        tu.alive &&
        !this.player.respawning &&
        checkAABB(this.player.getHitbox(), {
          x: tu.x,
          y: tu.y,
          w: tu.w,
          h: tu.h,
        })
      ) {
        this.player.takeDamage(1, this.particles);
      }
    }

    // Update Traps
    for (const tr of this.traps) {
      tr.update(
        dt,
        this.cameraX,
        this.player,
        this.terrainGrid,
        this.particles,
      );
    }

    this.updateBosses(dt);

    // Update Drop Items
    for (const item of this.items) {
      item.update(dt, this.terrainGrid, TILE_SIZE);
      if (
        this.player.alive &&
        !this.player.respawning &&
        checkAABB(this.player.getHitbox(), {
          x: item.x,
          y: item.y,
          w: item.w,
          h: item.h,
        })
      ) {
        item.alive = false;
        sounds.playPowerup();
        if (item.type === "P") {
          this.player.weaponLevel = Math.min(
            this.player.maxWeaponLevel,
            this.player.weaponLevel + 1,
          );
          if (!item.isRecoveredLoadout) this.score += 500;
          this.floatingTexts.push(
            new FloatingText(item.x, item.y, "WEAPON UP!", "#ffbe76", 15),
          );
        } else if (item.type === "S") {
          this.player.speed = Math.min(360, this.player.speed + 30);
          this.score += 200;
          this.floatingTexts.push(
            new FloatingText(item.x, item.y, "SPEED UP!", "#22a6b3", 15),
          );
        } else if (item.type === "B") {
          this.player.bombs = Math.min(6, this.player.bombs + 1);
          if (!item.isRecoveredLoadout) this.score += 300;
          this.floatingTexts.push(
            new FloatingText(item.x, item.y, "BOMB +1", "#eb4d4b", 15),
          );
        } else if (item.type === "1UP") {
          this.player.lives++;
          this.floatingTexts.push(
            new FloatingText(item.x, item.y, "1UP!", "#b8f96c", 18),
          );
        } else if (item.type === "W") {
          this.player.startBarrage();
          this.floatingTexts.push(
            new FloatingText(item.x, item.y, "掃射 8 秒", "#ffa4ed", 18),
          );
        } else if (item.type === "H") {
          this.player.shield = Math.min(
            this.player.maxShield,
            this.player.shield + 1,
          );
          this.score += 300;
          this.floatingTexts.push(
            new FloatingText(item.x, item.y, "SHIELD +1", "#6ab04c", 15),
          );
        }
        for (let i = 0; i < 12; i++) {
          this.particles.push(
            new Particle(
              item.x + 12,
              item.y + 12,
              (Math.random() - 0.5) * 100,
              (Math.random() - 0.5) * 100,
              "#e056fd",
              3,
              0.3,
            ),
          );
        }
      }
      if (item.x < this.cameraX - 50) item.alive = false;
    }
    this.items = this.items.filter((i) => i.alive);

    // Update Floating Texts
    this.floatingTexts = this.floatingTexts.filter((ft) => ft.update(dt));

    // Update Particles
    this.particles = this.particles.filter((p) => p.update(dt));

    // Update Stars
    for (const s of this.stars) {
      s.x -= s.speed * dt;
      if (s.x < 0) s.x = this.viewW;
    }
  }

  updateBosses(dt) {
    // Update Bosses
    let allBossesDefeated = true;
    for (const b of this.bosses) {
      b.update(
        dt,
        this.cameraX,
        this.player,
        this.bullets,
        this.particles,
        () => {
          // Individual Boss Defeated callback
          this.enemiesDefeated++;
          this.score += b.scoreValue;
          if (this.score > this.highScore) {
            this.highScore = this.score;
            localStorage.setItem("baodao_hi_score", this.highScore.toString());
          }
          this.floatingTexts.push(
            new FloatingText(
              b.x + b.w / 2,
              b.y + 40,
              `+${b.scoreValue}`,
              "#fbc531",
              18,
            ),
          );
        },
      );
      if (b.alive && !b.dying && b.hp < b.maxHp * .25 && Math.random() < dt * 9) {
        this.particles.push(new Particle(b.x + b.w * .45, b.y + b.h * .3, -30, -60, "#4e4352", 9, .52));
        this.particles.push(new Shard(b.x + b.w * .4, b.y + b.h * .3, 62, -90, "#ffbd51", 4, .25));
      }
      if (b.alive) {
        allBossesDefeated = false;
      }
    }

    if (this.bossActive && allBossesDefeated) {
      this.bossActive = false;
      sounds.stopBgm();
      sounds.playVictory();
      this.score += this.player.lives * 1000;
      this.score += this.player.bombs * 500;
      if (this.score > this.highScore) {
        this.highScore = this.score;
        localStorage.setItem("baodao_hi_score", this.highScore.toString());
      }
      if (this.currentLevelIndex === 0) {
        this.floatingTexts.push(
          new FloatingText(
            this.cameraX + this.viewW / 2,
            180,
            "STAGE 1 CLEAR!",
            "#fbc531",
            20,
          ),
        );
        this.state = "STAGE_CLEAR";
      } else if (this.currentLevelIndex === 1) {
        this.floatingTexts.push(
          new FloatingText(
            this.cameraX + this.viewW / 2,
            180,
            "STAGE 2 CLEAR!",
            "#fbc531",
            20,
          ),
        );
        this.state = "STAGE_CLEAR";
      } else if (this.currentLevelIndex === 2) {
        this.floatingTexts.push(
          new FloatingText(
            this.cameraX + this.viewW / 2,
            180,
            "STAGE 3 CLEAR!",
            "#fbc531",
            20,
          ),
        );
        this.state = "STAGE_CLEAR";
      } else if (this.currentLevelIndex === 3) {
        this.floatingTexts.push(
          new FloatingText(
            this.cameraX + this.viewW / 2,
            180,
            "STAGE 4 CLEAR!",
            "#fbc531",
            20,
          ),
        );
        this.state = "STAGE_CLEAR";
      } else if (this.currentLevelIndex === 4) {
        this.floatingTexts.push(
          new FloatingText(
            this.cameraX + this.viewW / 2,
            180,
            "STAGE 5 CLEAR!",
            "#fbc531",
            20,
          ),
        );
        this.state = "STAGE_CLEAR";
      } else if (this.currentLevelIndex === 5) {
        this.floatingTexts.push(
          new FloatingText(
            this.cameraX + this.viewW / 2,
            180,
            "STAGE 6 CLEAR!",
            "#fbc531",
            20,
          ),
        );
        this.state = "STAGE_CLEAR";
      } else {
        this.floatingTexts.push(
          new FloatingText(
            this.cameraX + this.viewW / 2,
            180,
            "★★★ ALL 7 STAGES CLEAR! ★★★",
            "#fbc531",
            22,
          ),
        );
        this.state = "VICTORY";
      }
    }
  }

  checkPlayerTerrainCollision() {
    if (this.player.respawning) return;
    const hb = this.player.getHitbox();
    const minCol = Math.floor(hb.x / TILE_SIZE);
    const maxCol = Math.floor((hb.x + hb.w) / TILE_SIZE);
    const minRow = Math.floor(hb.y / TILE_SIZE);
    const maxRow = Math.floor((hb.y + hb.h) / TILE_SIZE);

    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        if (r >= 0 && r < this.worldRows && c >= 0 && c < this.worldCols) {
          if (this.terrainGrid[r][c]) {
            const tileBox = {
              x: c * TILE_SIZE,
              y: r * TILE_SIZE,
              w: TILE_SIZE,
              h: TILE_SIZE,
            };
            if (checkAABB(hb, tileBox)) {
              // Calculate penetration on all 4 sides
              const overlapLeft = hb.x + hb.w - tileBox.x;
              const overlapRight = tileBox.x + tileBox.w - hb.x;
              const overlapTop = hb.y + hb.h - tileBox.y;
              const overlapBottom = tileBox.y + tileBox.h - hb.y;
              const minOverlap = Math.min(
                overlapLeft,
                overlapRight,
                overlapTop,
                overlapBottom,
              );

              if (minOverlap === overlapLeft) {
                this.player.x -= overlapLeft;
              } else if (minOverlap === overlapRight) {
                this.player.x += overlapRight;
              } else if (minOverlap === overlapTop) {
                this.player.y -= overlapTop;
              } else {
                this.player.y += overlapBottom;
              }

              if (!this.destroyPlayerOutsideView()) {
                this.player.takeDamage(1, this.particles);
                this.screenShake = Math.max(this.screenShake, 6);
              }
              return;
            }
          }
        }
      }
    }

    this.destroyPlayerOutsideView();
  }

  destroyPlayerOutsideView() {
    const { x, y, w, h } = this.player;
    if (x >= this.cameraX && x + w <= this.cameraX + this.viewW &&
      y >= 0 && y + h <= this.viewH) return false;

    this.player.destroy(this.particles);
    this.screenShake = Math.max(this.screenShake, 14);
    return true;
  }

  draw() {
    this.ctx.save();

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const orbit = this.sequence ? Math.sin(this.sequenceTime * 2) : 0;
    const camera = view(this.climb, this.speedView, reducedMotion, orbit);
    lighting(camera, this, reducedMotion);
    if (this.corridor?.phase === "flight") {
      this.ctx.restore();
      drawCorridor(this.ctx, this.corridor, this.player, this.cameraX, reducedMotion);
      this.drawScreenTreatment();
      this.drawOverlays();
      return;
    }
    const roll = flightSceneRoll(this.climb, reducedMotion);
    this.ctx.translate(this.viewW / 2, this.viewH / 2);
    this.ctx.rotate(roll);
    this.ctx.translate(-this.viewW / 2, -this.viewH / 2);
    setView(this.ctx, camera);
    const shake = reducedMotion ? 0 : this.screenShake;
    const sx = (Math.random() - .5) * shake;
    const sy = (Math.random() - .5) * shake;

    this.ctx.save();
    this.ctx.translate(sx * .2, sy * .2);
    const bgOffset = backgroundOffset(this.player.y, this.player.h, this.viewH, this.backgroundTravel(), reducedMotion);
    this.drawBackground(bgOffset);
    drawStructures(this.ctx, this.cameraX, this.currentLevelIndex, camera, this.weatherTime);
    if (this.state !== "TITLE") {
      drawWeather(this.ctx, this.weather, this.viewW, this.viewH, this.weatherTime, reducedMotion);
    }
    if (this.currentLevelIndex === 0 && this.boss.entering) {
      const bossX = this.boss.x - this.cameraX;
      const shadowX = bossX - 300;
      this.ctx.fillStyle = "#0c101e64";
      this.ctx.beginPath();
      this.ctx.moveTo(shadowX - 100, 338);
      this.ctx.lineTo(shadowX + 86, 305);
      this.ctx.lineTo(shadowX + 154, 360);
      this.ctx.lineTo(shadowX - 57, 399);
      this.ctx.closePath();
      this.ctx.fill();
    }
    this.ctx.restore();

    this.ctx.translate(sx, sy);
    this.drawTerrain();
    if (this.bombLight) {
      const { x, y, time } = this.bombLight;
      const center = x - this.cameraX;
      const light = this.ctx.createRadialGradient(center, y, 0, center, y, 680);
      light.addColorStop(0, '#c3faff');
      light.addColorStop(.45, '#5edfff');
      light.addColorStop(1, '#5edfff00');
      this.ctx.save();
      this.ctx.globalCompositeOperation = "screen";
      this.ctx.globalAlpha = (time / .48) ** 2 * (reducedMotion ? .16 : .42);
      this.ctx.fillStyle = light;
      this.ctx.fillRect(-20, -20, this.viewW + 40, this.viewH + 40);
      this.ctx.restore();
    }

    const column = Math.floor((this.player.x + this.player.w / 2) / TILE_SIZE);
    const row = Math.floor((this.player.y + this.player.h / 2) / TILE_SIZE);
    const covered = this.terrainGrid[row - 1]?.[column] || this.terrainGrid[row - 2]?.[column];
    if (!this.corridor && this.player.alive && !this.player.respawning) {
      let ground = row + 1;
      while (ground < this.worldRows && !this.terrainGrid[ground][column]) ground++;
      this.ctx.fillStyle = '#09172a80';
      this.ctx.beginPath();
      this.ctx.ellipse(this.player.x - this.cameraX + 26, Math.min(464, ground * TILE_SIZE + 3),
        Math.max(9, 24 - (ground - row) * 2), 4, 0, 0, Math.PI * 2);
      this.ctx.fill();
    }

    // 3. Draw Traps
    for (const tr of this.traps) tr.draw(this.ctx, this.cameraX);

    for (const group of [this.turrets, this.enemiesX, this.enemiesS, this.bosses]) {
      for (const enemy of group) {
        const flash = !reducedMotion && this.combat.flashing(enemy);
        if (flash) setHitFlash(this.ctx, true);
        enemy.draw(this.ctx, this.cameraX, reducedMotion);
        if (flash) setHitFlash(this.ctx, false);
      }
    }

    // 7. Draw Drop Items
    for (const item of this.items) item.draw(this.ctx, this.cameraX);

    for (const blast of this.combat.blasts) blast.draw(this.ctx, this.cameraX, reducedMotion);
    // 8. Draw Bullets
    for (const b of this.bullets) b.draw(this.ctx, this.cameraX, reducedMotion);

    // 9. Draw Player
    if (!this.corridor && !reducedMotion && this.sequence === "break") {
      flyThrough(this.ctx, this.player, this.cameraX, Math.min(1, this.sequenceTime / 3.2));
    } else if (!this.corridor) {
      this.player.draw(this.ctx, this.cameraX, reducedMotion, covered);
    }

    // 10. Draw Particles
    for (const p of this.particles) p.draw(this.ctx, this.cameraX);

    if (this.state !== "TITLE") drawWeather(this.ctx, this.weather, this.viewW, this.viewH, this.weatherTime, reducedMotion, "foreground");
    // 11. Draw Floating Texts
    for (const ft of this.floatingTexts) ft.draw(this.ctx, this.cameraX);

    // 12. Lighting and overlays (Boss warning, HUD, States)
    setView(this.ctx, null);
    this.ctx.restore();
    if (this.corridor) drawCorridor(this.ctx, this.corridor, this.player, this.cameraX, reducedMotion);
    this.drawScreenTreatment();
    this.drawOverlays();
  }

  backgroundTravel() {
    const background = this.stageBackgroundCache.get(this.currentLevelIndex);
    if (!background) return this.viewH + 180;
    const scale = Math.max(this.viewW / background.width, this.viewH / background.height * 1.65);
    return background.height * scale;
  }

  drawBackground(verticalOffset = 0) {
    const background = this.stageBackgroundCache.get(this.currentLevelIndex);
    if (background) {
      const travel = Math.min(1, this.cameraX / this.worldWidth);
      const offset = (background.width - this.viewW) * travel;
      const scale = Math.max(this.viewW / background.width, this.viewH / background.height * 1.65);
      const width = background.width * scale, height = background.height * scale;
      this.ctx.drawImage(background, (this.viewW - width) / 2 - offset,
        (this.viewH - height) / 2 + verticalOffset, width, height);

      const theme =
        this.stageThemes[this.currentLevelIndex] || this.stageThemes[0];
      const tint = this.ctx.createLinearGradient(0, 0, 0, this.viewH);
      tint.addColorStop(0, theme.top);
      tint.addColorStop(0.48, "rgba(5, 9, 22, 0.32)");
      tint.addColorStop(1, theme.bottom);
      this.ctx.fillStyle = tint;
      this.ctx.fillRect(0, 0, this.viewW, this.viewH);

    } else {
      // Fallback procedural sky gradient
      const skyGrad = this.ctx.createLinearGradient(0, 0, 0, this.viewH);
      skyGrad.addColorStop(0, "#0a0a28");
      skyGrad.addColorStop(0.55, "#1b1b4f");
      skyGrad.addColorStop(0.85, "#481d58");
      skyGrad.addColorStop(1, "#8b2958");
      this.ctx.fillStyle = skyGrad;
      this.ctx.fillRect(0, 0, this.viewW, this.viewH);

    }
  }

  drawMountainLayer(speed, color, baseY, heightAmp) {
    this.ctx.save();
    this.ctx.fillStyle = color;
    this.ctx.beginPath();
    this.ctx.moveTo(0, this.viewH);

    const step = 40;
    const offset = this.cameraX * speed;
    for (let x = 0; x <= this.viewW + step; x += step) {
      const worldX = x + offset;
      const y =
        baseY +
        Math.sin(worldX * 0.006) * heightAmp +
        Math.cos(worldX * 0.015) * (heightAmp * 0.4);
      this.ctx.lineTo(x, y);
    }

    this.ctx.lineTo(this.viewW, this.viewH);
    this.ctx.closePath();
    this.ctx.fill();
    this.ctx.restore();
  }

  drawTerrain() {
    // Render only visible columns in the viewport
    const startCol = Math.max(
      0,
      Math.floor((this.cameraX - TILE_SIZE) / TILE_SIZE),
    );
    const endCol = Math.min(
      this.worldCols - 1,
      Math.ceil((this.cameraX + this.viewW + TILE_SIZE) / TILE_SIZE),
    );

    for (let r = 0; r < this.worldRows; r++) {
      for (let c = startCol; c <= endCol; c++) {
        if (this.terrainGrid[r][c]) {
          const sx = c * TILE_SIZE - this.cameraX;
          const sy = r * TILE_SIZE;

          terrainTile(this.ctx, sx, sy, TILE_SIZE, this.currentLevelIndex, c, r,
            !this.terrainGrid[r - 1]?.[c], !this.terrainGrid[r + 1]?.[c]);
        }
      }
    }
  }

  drawScreenTreatment() {
    const theme =
      this.stageThemes[this.currentLevelIndex] || this.stageThemes[0];
    this.ctx.save();

    const edge = this.ctx.createRadialGradient(
      this.viewW / 2,
      this.viewH / 2,
      this.viewH * 0.28,
      this.viewW / 2,
      this.viewH / 2,
      this.viewW * 0.7,
    );
    edge.addColorStop(0, "rgba(0, 0, 0, 0)");
    edge.addColorStop(0.72, "rgba(0, 0, 0, 0.05)");
    edge.addColorStop(1, "rgba(0, 0, 0, 0.52)");
    this.ctx.fillStyle = edge;
    this.ctx.fillRect(0, 0, this.viewW, this.viewH);

    this.ctx.globalAlpha = 0.16;
    this.ctx.strokeStyle = theme.glow;
    this.ctx.lineWidth = 1;
    this.ctx.beginPath();
    this.ctx.moveTo(0, this.viewH - 1);
    this.ctx.lineTo(this.viewW, this.viewH - 1);
    this.ctx.stroke();

    // Moving light bands make the scene feel alive without obscuring bullets.
    this.ctx.globalAlpha = 0.045;
    this.ctx.fillStyle = theme.glow;
    const bandY = (performance.now() * 0.018) % 18;
    for (let y = bandY; y < this.viewH; y += 18) {
      this.ctx.fillRect(0, y, this.viewW, 1);
    }
    this.ctx.restore();
  }

  drawOverlays() {
    this.updateHUD();

    const isL1 = this.currentLevelIndex === 0;

    // Stage Intro Banner
    if (this.state === "PLAYING" && this.stageIntroTimer > 0) {
      this.ctx.save();
      const alpha = Math.min(1, this.stageIntroTimer / 1.0);
      this.ctx.globalAlpha = alpha;
      this.ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
      this.ctx.fillRect(0, this.viewH / 2 - 40, this.viewW, 80);

      let introTitle = "第一關：台北上空 (LEVEL 1)";
      let introSub = "STAGE 1: TAIPEI SKYLINE & 101";
      if (this.currentLevelIndex === 1) {
        introTitle = "第二關：淡水夕照 (LEVEL 2)";
        introSub = "STAGE 2: TAMSUI SUNSET & GUANDU BRIDGE";
      } else if (this.currentLevelIndex === 2) {
        introTitle = "第三關：新竹科技園區 (LEVEL 3)";
        introSub = "STAGE 3: HSINCHU SCIENCE PARK & FABS";
      } else if (this.currentLevelIndex === 3) {
        introTitle = "第四關：台中綠園道 (LEVEL 4)";
        introSub = "STAGE 4: TAICHUNG CALLIGRAPHY GREENWAY & CIVIC SQUARE";
      } else if (this.currentLevelIndex === 4) {
        introTitle = "第五關：桃園航空城 (LEVEL 5)";
        introSub = "STAGE 5: TAOYUAN AEROTROPOLIS & RUNWAYS";
      } else if (this.currentLevelIndex === 5) {
        introTitle = "第六關：新北耶誕城 (LEVEL 6)";
        introSub = "STAGE 6: NEW TAIPEI CITY CHRISTMASLAND & PLAZA";
      } else if (this.currentLevelIndex === 6) {
        introTitle = "第七關：高雄港灣與八五大樓 (LEVEL 7)";
        introSub = "STAGE 7: KAOHSIUNG HARBOR & 85 SKY TOWER";
      }

      this.ctx.fillStyle = "#00f2fe";
      this.ctx.shadowColor = "#00f2fe";
      this.ctx.shadowBlur = 10;
      this.ctx.font = "bold 22px monospace";
      this.ctx.textAlign = "center";
      this.ctx.fillText(introTitle, this.viewW / 2, this.viewH / 2 - 6);

      this.ctx.fillStyle = "#fbc531";
      this.ctx.font = "13px monospace";
      const weatherLabel = this.weather ? ` · ${this.weather.name}` : "";
      this.ctx.fillText(introSub + weatherLabel, this.viewW / 2, this.viewH / 2 + 20);
      this.ctx.restore();
    }

    // Boss Warning Banner
    if (this.cameraLocked && !this.bossActive && this.bossWarnTimer > 0) {
      this.ctx.save();
      const flash = Math.floor(Date.now() / 150) % 2 === 0;
      this.ctx.fillStyle = flash
        ? "rgba(235, 77, 75, 0.45)"
        : "rgba(0, 0, 0, 0.45)";
      this.ctx.fillRect(0, this.viewH / 2 - 45, this.viewW, 90);

      let warnTitle = "⚠ 警報！超巨大珍珠奶茶來襲 ⚠";
      let warnSub = "WARNING: GIANT BOBA APPROACHING";
      if (this.currentLevelIndex === 1) {
        warnTitle = "⚠ 警報！超大淡水鐵蛋魔王來襲 ⚠";
        warnSub = "WARNING: GIANT TAMSUI IRON EGG APPROACHING";
      } else if (this.currentLevelIndex === 2) {
        warnTitle = "⚠ 警報！超大新竹貢丸雙子逼近中 ⚠";
        warnSub = "WARNING: TWIN GIANT HSINCHU MEATBALLS APPROACHING";
      } else if (this.currentLevelIndex === 3) {
        warnTitle = "⚠ 警報！超級大手槍魔王來襲 ⚠";
        warnSub = "WARNING: GIANT PISTOL APPROACHING";
      } else if (this.currentLevelIndex === 4) {
        warnTitle = "⚠ 警報！超大巨無霸客機來襲 ⚠";
        warnSub = "WARNING: GIANT JUMBO JET AIRLINER APPROACHING";
      } else if (this.currentLevelIndex === 5) {
        warnTitle = "⚠ 警報！超大光雕耶誕樹魔王來襲 ⚠";
        warnSub = "WARNING: GIANT GLOWING CHRISTMAS TREE APPROACHING";
      } else if (this.currentLevelIndex === 6) {
        warnTitle = "⚠ 警報！超大丹丹漢堡與麵線羹雙霸來襲 ⚠";
        warnSub = "WARNING: GIANT DANDAN BURGER & VERMICELLI DUO APPROACHING";
      }

      this.ctx.fillStyle = "#ff4757";
      this.ctx.shadowColor = "#ff4757";
      this.ctx.shadowBlur = 12;
      this.ctx.font = 'bold 22px "Press Start 2P", monospace, sans-serif';
      this.ctx.textAlign = "center";
      this.ctx.fillText(warnTitle, this.viewW / 2, this.viewH / 2 - 8);

      this.ctx.font = "14px monospace";
      this.ctx.fillStyle = "#ffffff";
      this.ctx.fillText(warnSub, this.viewW / 2, this.viewH / 2 + 24);
      this.ctx.restore();
    }

    const barFill = this.sequence === "enter" ? Math.min(1, this.sequenceTime) : 1;
    // Boss Health Bar(s)
    if (this.bosses && this.bosses.length > 1) {
      const anyActive = this.bosses.some((b) => b.active);
      if (anyActive) {
        this.ctx.save();
        const barW = 340;
        const barH = 11;
        const barX = (this.viewW - barW) / 2;

        this.bosses.forEach((b, idx) => {
          const barY = 47 + idx * 28;
          this.ctx.fillStyle = b.role === "top" ? "#ff7675" : "#74b9ff";
          this.ctx.font = "bold 11px monospace";
          this.ctx.textAlign = "left";
          this.ctx.fillText(
            `${b.bossName} ${b.alive ? `[${Math.max(0, Math.ceil(b.hp))}/${b.maxHp}]` : "[已擊破]"}`,
            barX,
            barY - 4,
          );

          // Frame
          this.ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
          this.ctx.fillRect(barX - 2, barY - 2, barW + 4, barH + 4);
          this.ctx.strokeStyle = b.enraged
            ? "#ff4757"
            : b.role === "top"
              ? "#ff7675"
              : "#74b9ff";
          this.ctx.lineWidth = 1.2;
          this.ctx.strokeRect(barX - 2, barY - 2, barW + 4, barH + 4);

          if (b.alive) {
            const ratio = Math.max(0, b.hp / b.maxHp);
            const grad = this.ctx.createLinearGradient(
              barX,
              barY,
              barX + barW,
              barY,
            );
            if (b.role === "top") {
              grad.addColorStop(0, "#ff4757");
              grad.addColorStop(0.5, "#ffa502");
              grad.addColorStop(1, "#ffbe76");
            } else {
              grad.addColorStop(0, "#0984e3");
              grad.addColorStop(0.5, "#00cec9");
              grad.addColorStop(1, "#81ecec");
            }
            this.ctx.fillStyle = grad;
            this.ctx.fillRect(barX, barY, barW * ratio * barFill, barH);
          }
        });
        this.ctx.restore();
      }
    } else if (this.boss && this.boss.alive && this.boss.active) {
      this.ctx.save();
      const barW = 380;
      const barH = 14;
      const barX = (this.viewW - barW) / 2;
      const barY = 49;

      // Label
      let bossLabel = this.boss.bossName;
      if (this.currentLevelIndex === 0)
        bossLabel =
          bossLabel || "BOSS: 巨型珍珠奶茶魔王 - 寶島波霸號 (GIANT BOBA)";
      else if (this.currentLevelIndex === 1)
        bossLabel =
          bossLabel || "BOSS: 超大淡水鐵蛋魔王 - 阿婆黑金號 (IRON EGG)";
      else if (this.currentLevelIndex === 3)
        bossLabel =
          bossLabel || "BOSS: 超級大手槍魔王 - 台中慶記號 (GIANT HANDGUN)";
      else if (this.currentLevelIndex === 4)
        bossLabel =
          bossLabel || "BOSS: 超大巨無霸客機 - 桃園之翼號 (JUMBO JET)";
      else if (this.currentLevelIndex === 5)
        bossLabel =
          bossLabel || "BOSS: 超大光雕耶誕樹魔王 - 新北竹筍號 (XMAS TREE)";

      this.ctx.fillStyle =
        this.currentLevelIndex === 5
          ? "#2ecc71"
          : this.currentLevelIndex === 4
            ? "#00f2fe"
            : this.currentLevelIndex === 3
              ? "#f1c40f"
              : isL1
                ? "#ff9f43"
                : "#f6ad55";
      this.ctx.font = "bold 12px monospace";
      this.ctx.textAlign = "center";
      this.ctx.fillText(bossLabel, this.viewW / 2, barY - 6);

      // Frame
      this.ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
      this.ctx.fillRect(barX - 2, barY - 2, barW + 4, barH + 4);
      this.ctx.strokeStyle = "#ffffff";
      this.ctx.lineWidth = 1.5;
      this.ctx.strokeRect(barX - 2, barY - 2, barW + 4, barH + 4);

      // Fill Gradient
      const ratio = Math.max(0, this.boss.hp / this.boss.maxHp);
      const grad = this.ctx.createLinearGradient(barX, barY, barX + barW, barY);
      if (this.currentLevelIndex === 5) {
        grad.addColorStop(0, "#2ecc71");
        grad.addColorStop(0.35, "#f1c40f");
        grad.addColorStop(0.7, "#e84393");
        grad.addColorStop(1, "#00cec9");
      } else if (this.currentLevelIndex === 4) {
        grad.addColorStop(0, "#0984e3");
        grad.addColorStop(0.5, "#00cec9");
        grad.addColorStop(1, "#81ecec");
      } else if (this.currentLevelIndex === 3) {
        grad.addColorStop(0, "#ff4757");
        grad.addColorStop(0.5, "#f39c12");
        grad.addColorStop(1, "#f1c40f");
      } else if (isL1) {
        grad.addColorStop(0, "#ff4757");
        grad.addColorStop(0.5, "#ffa502");
        grad.addColorStop(1, "#ffbe76");
      } else {
        grad.addColorStop(0, "#ff4757");
        grad.addColorStop(0.5, "#f39c12");
        grad.addColorStop(1, "#2d1810");
      }
      this.ctx.fillStyle = grad;
      this.ctx.fillRect(barX, barY, barW * ratio * barFill, barH);
      this.ctx.restore();
    }

    // TITLE SCREEN
    if (this.state === "TITLE") {
      this.ctx.save();
      const scrim = this.ctx.createLinearGradient(0, 0, 0, this.viewH);
      scrim.addColorStop(0, "#10212725");
      scrim.addColorStop(.47, "#10212766");
      scrim.addColorStop(1, "#0b181cf5");
      this.ctx.fillStyle = scrim;
      this.ctx.fillRect(0, 0, this.viewW, this.viewH);

      this.ctx.fillStyle = "#00f2fe";
      this.ctx.shadowColor = "#4facfe";
      this.ctx.shadowBlur = 18;
      this.ctx.font = 'bold 36px "Press Start 2P", monospace, sans-serif';
      this.ctx.textAlign = "center";
      this.ctx.fillText("寶島風情畫 3D", this.viewW / 2, 140);

      let titleLevelStr = "第一關：台北上空 (LEVEL 1)";
      if (this.currentLevelIndex === 1)
        titleLevelStr = "第二關：淡水夕照 (LEVEL 2)";
      else if (this.currentLevelIndex === 2)
        titleLevelStr = "第三關：新竹科技園區 (LEVEL 3)";
      else if (this.currentLevelIndex === 3)
        titleLevelStr = "第四關：台中綠園道 (LEVEL 4)";
      else if (this.currentLevelIndex === 4)
        titleLevelStr = "第五關：桃園航空城 (LEVEL 5)";
      else if (this.currentLevelIndex === 5)
        titleLevelStr = "第六關：新北耶誕城 (LEVEL 6)";
      else if (this.currentLevelIndex === 6)
        titleLevelStr = "第七關：高雄港灣與八五大樓 (LEVEL 7)";

      this.ctx.shadowBlur = 8;
      this.ctx.fillStyle = "#fbc531";
      this.ctx.font = "16px monospace";
      this.ctx.fillText(titleLevelStr, this.viewW / 2, 185);

      this.ctx.fillStyle = "#ffffff";
      this.ctx.font = "14px monospace";
      const blink = Math.floor(Date.now() / 400) % 2 === 0;
      if (blink) {
        this.ctx.fillStyle = "#00d2d3";
        this.ctx.font = "bold 18px monospace";
        this.ctx.fillText("▶ 按 空白鍵 或 點擊開始遊戲 ◀", this.viewW / 2, 410);
      }
      this.ctx.restore();
    }

    // PAUSED SCREEN
    if (this.state === "PAUSED") {
      this.ctx.save();
      this.ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
      this.ctx.fillRect(0, 0, this.viewW, this.viewH);

      this.ctx.fillStyle = "#fbc531";
      this.ctx.font = "bold 28px monospace";
      this.ctx.textAlign = "center";
      this.ctx.fillText("⏸ 遊戲暫停 (PAUSED)", this.viewW / 2, this.viewH / 2);
      this.ctx.font = "16px monospace";
      this.ctx.fillStyle = "#ffffff";
      this.ctx.fillText("按 P 鍵繼續作戰", this.viewW / 2, this.viewH / 2 + 40);
      this.ctx.restore();
    }

    // GAMEOVER SCREEN
    if (this.state === "GAMEOVER") {
      this.ctx.save();
      this.ctx.fillStyle = "rgba(30, 0, 0, 0.85)";
      this.ctx.fillRect(0, 0, this.viewW, this.viewH);

      this.ctx.fillStyle = "#ff4757";
      this.ctx.shadowColor = "#ff4757";
      this.ctx.shadowBlur = 18;
      this.ctx.font = "bold 36px monospace";
      this.ctx.textAlign = "center";
      this.ctx.fillText("GAME OVER", this.viewW / 2, 150);

      this.ctx.shadowBlur = 0;
      this.ctx.fillStyle = "#ffffff";
      this.ctx.font = "16px monospace";
      this.ctx.fillText(`最終得分: ${this.score}`, this.viewW / 2, 220);
      this.ctx.fillText(
        `擊墜敵機: ${this.enemiesDefeated} 機`,
        this.viewW / 2,
        255,
      );
      this.ctx.fillText(`最高紀錄: ${this.highScore}`, this.viewW / 2, 290);

      const blink = Math.floor(Date.now() / 350) % 2 === 0;
      if (blink) {
        this.ctx.fillStyle = "#fbc531";
        this.ctx.font = "bold 18px monospace";
        this.ctx.fillText("按 R 鍵 或 點擊重新出擊", this.viewW / 2, 360);
      }
      this.ctx.restore();
    }

    // STAGE CLEAR SCREEN (Stage 1 -> 2 -> 3 -> 4 -> 5 -> 6 -> 7)
    if (this.state === "STAGE_CLEAR") {
      this.ctx.save();
      this.ctx.fillStyle = "rgba(5, 25, 45, 0.88)";
      this.ctx.fillRect(0, 0, this.viewW, this.viewH);

      const clearIdx = this.currentLevelIndex;
      const stageName = `第${["一", "二", "三", "四", "五", "六", "七"][clearIdx]}關`;

      this.ctx.fillStyle = "#fbc531";
      this.ctx.shadowColor = "#fbc531";
      this.ctx.shadowBlur = 20;
      this.ctx.font = "bold 32px monospace";
      this.ctx.textAlign = "center";
      this.ctx.fillText(`★ ${stageName} 突破成功！★`, this.viewW / 2, 115);

      this.ctx.shadowBlur = 0;
      this.ctx.fillStyle = "#00d2d3";
      this.ctx.font = "16px monospace";
      this.ctx.fillText(
        `STAGE ${clearIdx + 1} CLEAR - MISSION COMPLETE`,
        this.viewW / 2,
        155,
      );

      this.ctx.fillStyle = "#ffffff";
      this.ctx.font = "15px monospace";
      this.ctx.fillText(`作戰得分: ${this.score}`, this.viewW / 2, 205);
      this.ctx.fillText(
        `擊墜敵機: ${this.enemiesDefeated} 架`,
        this.viewW / 2,
        235,
      );
      this.ctx.fillText(
        `殘存戰機獎勵: +${this.player.lives * 1000} PTS`,
        this.viewW / 2,
        265,
      );

      // Next stage teaser
      this.ctx.fillStyle = "#ff9f43";
      this.ctx.font = "bold 15px monospace";
      this.ctx.fillText("【 下一關情報 】", this.viewW / 2, 305);
      this.ctx.fillStyle = "#fbc531";
      this.ctx.font = "14px monospace";
      if (clearIdx === 0) {
        this.ctx.fillText(
          "第二關場景：淡水的夕陽與關渡大橋",
          this.viewW / 2,
          332,
        );
        this.ctx.fillText("守關魔王：超大淡水鐵蛋", this.viewW / 2, 356);
      } else if (clearIdx === 1) {
        this.ctx.fillText(
          "第三關場景：新竹科學園區科技廠房",
          this.viewW / 2,
          332,
        );
        this.ctx.fillText(
          "守關魔王：超大新竹貢丸 x2 (彈力雙子)",
          this.viewW / 2,
          356,
        );
      } else if (clearIdx === 2) {
        this.ctx.fillText(
          "第四關場景：台中綠園道 (草悟道與市民廣場)",
          this.viewW / 2,
          332,
        );
        this.ctx.fillText(
          "守關魔王：超級大手槍 (台中慶記號)",
          this.viewW / 2,
          356,
        );
      } else if (clearIdx === 3) {
        this.ctx.fillText(
          "第五關場景：桃園航空城 (國際機場跑道)",
          this.viewW / 2,
          332,
        );
        this.ctx.fillText(
          "守關魔王：超大巨無霸客機 (桃園之翼號)",
          this.viewW / 2,
          356,
        );
      } else if (clearIdx === 4) {
        this.ctx.fillText(
          "第六關場景：新北歡樂耶誕城 (市民廣場光雕夜景)",
          this.viewW / 2,
          332,
        );
        this.ctx.fillText(
          "守關魔王：超大光雕耶誕樹 (新北竹筍號)",
          this.viewW / 2,
          356,
        );
      } else if (clearIdx === 5) {
        this.ctx.fillText(
          "第七關場景：高雄港灣與八五大樓 (港都天際線)",
          this.viewW / 2,
          332,
        );
        this.ctx.fillText(
          "守關魔王：超大丹丹漢堡 x 超大丹丹麵線羹 (南部速食雙霸)",
          this.viewW / 2,
          356,
        );
      }

      const nextNum = ["二", "三", "四", "五", "六", "七"][clearIdx] || "七";
      const blink = Math.floor(Date.now() / 350) % 2 === 0;
      if (blink) {
        this.ctx.fillStyle = "#00f2fe";
        this.ctx.font = "bold 18px monospace";
        this.ctx.fillText(
          `▶ 按 空白鍵 或 點擊出擊 前往第${nextNum}關 ◀`,
          this.viewW / 2,
          415,
        );
      }
      this.ctx.restore();
    }

    // VICTORY SCREEN (All Stages Complete)
    if (this.state === "VICTORY") {
      this.ctx.save();
      this.ctx.fillStyle = "rgba(5, 25, 45, 0.92)";
      this.ctx.fillRect(0, 0, this.viewW, this.viewH);

      this.ctx.fillStyle = "#fbc531";
      this.ctx.shadowColor = "#fbc531";
      this.ctx.shadowBlur = 22;
      this.ctx.font = "bold 34px monospace";
      this.ctx.textAlign = "center";
      this.ctx.fillText(
        "★★★ 全島制霸！寶島風情畫全破！★★★",
        this.viewW / 2,
        115,
      );

      this.ctx.shadowBlur = 0;
      this.ctx.fillStyle = "#00d2d3";
      this.ctx.font = "16px monospace";
      this.ctx.fillText(
        "ALL 7 STAGES CLEARED - CONGRATULATIONS!",
        this.viewW / 2,
        155,
      );

      this.ctx.fillStyle = "#ffffff";
      this.ctx.font = "15px monospace";
      this.ctx.fillText(`最終作戰總分: ${this.score}`, this.viewW / 2, 215);
      this.ctx.fillText(
        `總擊墜敵機: ${this.enemiesDefeated} 架`,
        this.viewW / 2,
        250,
      );
      this.ctx.fillText(
        `通關殘存戰機獎勵: +${this.player.lives * 1000} PTS`,
        this.viewW / 2,
        285,
      );
      this.ctx.fillText(
        `剩餘炸彈獎勵: +${this.player.bombs * 500} PTS`,
        this.viewW / 2,
        320,
      );

      const blink = Math.floor(Date.now() / 350) % 2 === 0;
      if (blink) {
        this.ctx.fillStyle = "#fbc531";
        this.ctx.font = "bold 18px monospace";
        this.ctx.fillText("按 R 鍵 重新挑戰第一關", this.viewW / 2, 395);
      }
      this.ctx.restore();
    }
  }

  updateHUD() {
    const values = [
      `SCORE ${this.score}`,
      `HI ${Math.max(this.score, this.highScore)}`,
      `LIVES ${this.player.lives}`,
      `SHIELD ${this.player.shield}/${this.player.maxShield}`,
      `BOMB ${this.player.bombs}`,
      this.player.barrageTime > 0
        ? `掃射 ${Math.ceil(this.player.barrageTime)}s`
        : `WEAPON LV${this.player.weaponLevel}`,
    ];
    this.hudFields.forEach((field, index) => {
      if (field.textContent !== values[index]) field.textContent = values[index];
    });
  }

  loop(currentTime) {
    // Substep simulation so bullets and the ship cannot skip through collision geometry.
    const dt = Math.max(0, Math.min(0.1, (currentTime - this.lastTime) / 1000));
    this.lastTime = currentTime;

    const step = 1 / 60;
    this.simulationTime += dt;
    while (this.simulationTime >= step) {
      this.update(step);
      this.simulationTime -= step;
    }
    this.draw();

    requestAnimationFrame((t) => this.loop(t));
  }
}

window.addEventListener("DOMContentLoaded", () => {
  window.game = new Game();
});
