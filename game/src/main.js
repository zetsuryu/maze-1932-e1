// Lanternwick Hollow — game state, rules and the main loop.
// You are the keeper of a moonlit hedge garden: hunt the brass keys,
// mind your lantern oil, mark dead ends with chalk, and reach the
// glowing gate before par time runs away from you. Five hedges grow
// larger, loopier and more key-hungry as you go.

import { LEVELS, MAZE_BOX, PANEL_BOX, SCORE, TUNING, VIEW } from "./config.js";
import { bfsPath, cellIndex, circleHitsRects, generateMaze, layoutLevel, wallRects } from "./maze.js";
import { hashSeed, makeRng } from "./random.js";
import { LanternAudio } from "./audio.js";
import { InputTracker } from "./input.js";
import { cellCenter, computeLayout, drawScene, pointToCell } from "./render.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(window.location.search);

export class LanternwickGame {
  constructor() {
    this.audio = new LanternAudio();
    this.baseSeed = params.get("seed") || "lanternwick";
    this.frozenTime = params.has("t") ? Number(params.get("t")) : null;
    this.state = "title";
    this.helpOpen = false;
    this.muted = false;
    this.score = 0;
    this.totalTime = 0;
    this.totalSteps = 0;
    this.totalFireflies = 0;
    this.hintsUsed = 0;
    this.levelIndex = 0;
    this.particles = [];
    this.popups = [];
    this.toast = null;
    this.pointer = { x: -100, y: -100 };
    this.lastTimestamp = null;
    this.animTime = 0;
    this.combo = 0;
    this.comboUntil = 0;
    this.bumpCooldown = 0;
    this.lockedToastAt = -10;
    this.loadLevel(0, true);
    this.input = new InputTracker(canvas, VIEW, {
      onAction: (action) => this.handleAction(action),
      onPointerDown: (x, y, button) => this.handlePointer(x, y, button),
      onBlur: () => {
        if (this.state === "playing") this.setState("paused");
      },
      onAnyGesture: () => this.audio.ensureStarted(),
    });
    this.pointer = this.input.pointer;
    this.applySceneParam();
    this.refreshButtons();
    requestAnimationFrame((ts) => this.frame(ts));
  }

  // ---- level setup -------------------------------------------------------

  loadLevel(index, keepScore = false) {
    this.levelIndex = Math.max(0, Math.min(index, LEVELS.length - 1));
    this.level = LEVELS[this.levelIndex];
    const rng = makeRng(hashSeed(this.baseSeed + ":level:" + this.levelIndex));
    this.maze = generateMaze(this.level.cols, this.level.rows, rng, this.level.braid);
    this.items = layoutLevel(this.maze, this.level, rng);
    this.layout = computeLayout(this.maze);
    this.walls = wallRects(this.maze, TUNING.wallThickness);
    this.player = {
      x: this.items.start.col + 0.5,
      y: this.items.start.row + 0.5,
      face: 1,
      moving: false,
      squash: 0,
    };
    this.explored = new Set();
    this.revealed = new Set();
    this.trail = [{ x: this.player.x, y: this.player.y }];
    this.chalk = [];
    this.routePath = null;
    this.routeTarget = null;
    this.hintPath = null;
    this.hintUntil = 0;
    this.keysHeld = 0;
    this.firefliesGot = 0;
    this.oil = TUNING.oilStart;
    this.steps = 0;
    this.levelTime = 0;
    this.currentCell = { col: this.items.start.col, row: this.items.start.row };
    this.stepDistance = 0;
    this.gateAnnounced = false;
    if (!keepScore) {
      // Restarting a level keeps the run score; a fresh game zeroes it
      // in startGame(). Nothing to do here, kept for clarity.
    }
    this.revealAround(this.currentCell.col, this.currentCell.row);
    this.refreshButtons();
  }

  startGame() {
    this.score = 0;
    this.totalTime = 0;
    this.totalSteps = 0;
    this.totalFireflies = 0;
    this.hintsUsed = 0;
    this.loadLevel(0);
    this.setState("playing");
    this.showToast("Find the brass key, then the EXIT gate");
  }

  setState(next) {
    this.state = next;
    this.refreshButtons();
  }

  // ---- buttons -----------------------------------------------------------

  refreshButtons() {
    // Side panel: a clean 2x2 grid under the legend (hint, chalk,
    // pause, restart). Help and mute live on the ? and M keys and in
    // the HUD, so the panel stays uncluttered.
    const panelBtnY = PANEL_BOX.y + 302;
    const bw = (PANEL_BOX.width - 44) / 2;
    this.buttons = [
      { id: "hint", text: "💡 Hint (H) −75", x: PANEL_BOX.x + 16, y: panelBtnY, w: bw, h: 30 },
      { id: "chalk", text: "✕ Chalk (Space)", x: PANEL_BOX.x + 28 + bw, y: panelBtnY, w: bw, h: 30 },
      { id: "pause", text: this.state === "paused" ? "▶ Resume (P)" : "⏸ Pause (P)", x: PANEL_BOX.x + 16, y: panelBtnY + 38, w: bw, h: 30 },
      { id: "restart", text: "↻ Restart (R)", x: PANEL_BOX.x + 28 + bw, y: panelBtnY + 38, w: bw, h: 30 },
    ];
    const cx = MAZE_BOX.x + MAZE_BOX.width / 2;
    if (this.state === "title") {
      this.buttons.push({ id: "start", text: "▶  START THE HUNT", x: MAZE_BOX.x + MAZE_BOX.width - 282, y: MAZE_BOX.y + MAZE_BOX.height - 72, w: 252, h: 46, primary: true });
    }
    if (this.state === "paused") {
      this.buttons.push({ id: "resume", text: "▶ RESUME", x: cx - 110, y: MAZE_BOX.y + MAZE_BOX.height / 2 + 44, w: 220, h: 42, primary: true });
    }
    if (this.state === "levelComplete") {
      const last = this.levelIndex >= LEVELS.length - 1;
      this.buttons.push({
        id: "next",
        text: last ? "🏆 FINISH" : "NEXT HEDGE ▸",
        x: cx - 130, y: MAZE_BOX.y + MAZE_BOX.height / 2 + 104, w: 260, h: 44, primary: true,
      });
    }
    if (this.state === "won") {
      this.buttons.push({ id: "again", text: "↻ PLAY AGAIN", x: cx - 130, y: MAZE_BOX.y + MAZE_BOX.height / 2 + 122, w: 260, h: 44, primary: true });
    }
  }

  buttonAt(x, y) {
    // Overlay buttons win over side-panel buttons.
    for (let i = this.buttons.length - 1; i >= 0; i--) {
      const b = this.buttons[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
    }
    return null;
  }

  // ---- input -------------------------------------------------------------

  handleAction(action) {
    this.audio.ensureStarted();
    if (action === "mute") {
      this.muted = this.audio.toggleMute();
      this.refreshButtons();
      return;
    }
    if (action === "help") {
      this.helpOpen = !this.helpOpen;
      return;
    }
    if (this.helpOpen && action !== "pause") return;
    if (action === "confirm") {
      if (this.state === "title") this.startGame();
      else if (this.state === "levelComplete") this.advanceLevel();
      else if (this.state === "won") this.startGame();
      else if (this.state === "paused") this.setState("playing");
      return;
    }
    if (action === "pause") {
      if (this.helpOpen) this.helpOpen = false;
      else if (this.state === "playing") this.setState("paused");
      else if (this.state === "paused") this.setState("playing");
      return;
    }
    if (this.state !== "playing") return;
    if (action === "restart") this.restartLevel();
    if (action === "chalk") this.dropChalk();
    if (action === "hint") this.useHint();
  }

  handlePointer(x, y, button) {
    this.audio.ensureStarted();
    const hit = this.buttonAt(x, y);
    if (hit) {
      this.audio.uiClick();
      this.pressButton(hit.id);
      return;
    }
    if (this.helpOpen) {
      this.helpOpen = false;
      return;
    }
    if (this.state === "title") {
      this.startGame();
      return;
    }
    if (this.state !== "playing" || button !== 0) return;
    const cell = pointToCell(this.layout, this.maze, x, y);
    if (!cell) return;
    const from = { col: Math.floor(this.player.x), row: Math.floor(this.player.y) };
    const path = bfsPath(this.maze, from.col, from.row, cell.col, cell.row);
    if (path && path.length > 1) {
      this.routePath = path;
      this.routeTarget = cell;
      this.burst(x, y, "#e8f4ff", 6, 60);
    }
  }

  pressButton(id) {
    if (id === "start" || id === "again") this.startGame();
    else if (id === "resume") this.setState("playing");
    else if (id === "next") this.advanceLevel();
    else if (id === "pause") this.handleAction("pause");
    else if (id === "restart" && (this.state === "playing" || this.state === "paused")) this.restartLevel();
    else if (id === "hint" && this.state === "playing") this.useHint();
    else if (id === "chalk" && this.state === "playing") this.dropChalk();
    else if (id === "help") this.helpOpen = !this.helpOpen;
    else if (id === "mute") this.handleAction("mute");
  }

  restartLevel() {
    // Refund this level's pickups from the score so restarting is a
    // clean retry, not a farming loop.
    this.score = Math.max(0, this.score - this.levelScoreEarned());
    this.loadLevel(this.levelIndex);
    this.setState("playing");
    this.showToast("Hedge reset — fresh lantern, fresh map");
  }

  levelScoreEarned() {
    return (
      this.firefliesGot * SCORE.firefly +
      this.keysHeld * SCORE.brassKey +
      this.items.flasks.filter((f) => f.taken).length * SCORE.oilFlask
    );
  }

  advanceLevel() {
    if (this.levelIndex >= LEVELS.length - 1) {
      this.setState("won");
      this.audio.gameWon();
      return;
    }
    this.loadLevel(this.levelIndex + 1);
    this.setState("playing");
    this.showToast("Level " + (this.levelIndex + 1) + ": " + this.level.name);
  }

  // ---- mechanics ---------------------------------------------------------

  revealAround(col, row) {
    this.explored.add(cellIndex(this.maze, col, row));
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const c = col + dc;
        const r = row + dr;
        if (c >= 0 && r >= 0 && c < this.maze.cols && r < this.maze.rows) {
          this.revealed.add(cellIndex(this.maze, c, r));
        }
      }
    }
  }

  showToast(text, seconds = 2.6) {
    this.toast = { text, since: this.animTime, until: this.animTime + seconds };
  }

  popup(x, y, text, color) {
    this.popups.push({ x, y, text, color, since: this.animTime });
    if (this.popups.length > 8) this.popups.shift();
  }

  burst(x, y, color, count = 12, speed = 90) {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const v = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - 30,
        size: 2 + Math.random() * 3,
        color,
        life: 0.55 + Math.random() * 0.4,
        maxLife: 0.95,
      });
    }
  }

  dropChalk() {
    const col = Math.floor(this.player.x);
    const row = Math.floor(this.player.y);
    const existing = this.chalk.findIndex((m) => m.col === col && m.row === row);
    if (existing >= 0) {
      this.chalk.splice(existing, 1);
      this.showToast("Chalk mark rubbed out", 1.4);
      return;
    }
    if (this.chalk.length >= TUNING.maxChalkMarks) this.chalk.shift();
    this.chalk.push({ col, row });
    this.audio.chalkMark();
    const p = cellCenter(this.layout, col, row);
    this.burst(p.x, p.y, "#e8f4ff", 5, 50);
  }

  useHint() {
    const from = { col: Math.floor(this.player.x), row: Math.floor(this.player.y) };
    let target = null;
    if (this.keysHeld < this.level.keys) {
      let bestDist = Infinity;
      for (const key of this.items.keys) {
        if (key.taken) continue;
        const path = bfsPath(this.maze, from.col, from.row, key.col, key.row);
        if (path && path.length < bestDist) {
          bestDist = path.length;
          target = { col: key.col, row: key.row, what: "the nearest brass key" };
        }
      }
    } else {
      target = { col: this.items.exit.col, row: this.items.exit.row, what: "the EXIT gate" };
    }
    if (!target) return;
    this.hintPath = bfsPath(this.maze, from.col, from.row, target.col, target.row);
    this.hintUntil = this.animTime + TUNING.hintSeconds;
    this.score = Math.max(0, this.score - TUNING.hintCost);
    this.hintsUsed++;
    this.audio.hintChime();
    this.showToast("Compass hint: route to " + target.what + " (−" + TUNING.hintCost + ")", 2.2);
  }

  collectAt(col, row) {
    const p = cellCenter(this.layout, col, row);
    for (const key of this.items.keys) {
      if (!key.taken && key.col === col && key.row === row) {
        key.taken = true;
        this.keysHeld++;
        this.score += SCORE.brassKey;
        this.audio.brassKey();
        this.burst(p.x, p.y, "#f2c14e", 18, 120);
        this.popup(p.x, p.y - 14, "KEY " + this.keysHeld + "/" + this.level.keys + "  +" + SCORE.brassKey, "#ffd98a");
        if (this.keysHeld >= this.level.keys && !this.gateAnnounced) {
          this.gateAnnounced = true;
          this.audio.gateUnlocked();
          const gate = cellCenter(this.layout, this.items.exit.col, this.items.exit.row);
          this.burst(gate.x, gate.y, "#ffb84d", 30, 150);
          this.showToast("✨ The EXIT gate is open — follow the glow!", 3.2);
        } else {
          this.showToast("Brass key found (" + this.keysHeld + "/" + this.level.keys + ")", 2);
        }
      }
    }
    for (const fly of this.items.fireflies) {
      if (!fly.taken && fly.col === col && fly.row === row) {
        fly.taken = true;
        this.firefliesGot++;
        this.combo = this.animTime < this.comboUntil ? this.combo + 1 : 0;
        this.comboUntil = this.animTime + 4;
        this.score += SCORE.firefly;
        this.audio.firefly(this.combo);
        this.burst(p.x, p.y, "#ffe98a", 12, 90);
        this.popup(p.x, p.y - 12, "+" + SCORE.firefly, "#ffe98a");
      }
    }
    for (const flask of this.items.flasks) {
      if (!flask.taken && flask.col === col && flask.row === row) {
        flask.taken = true;
        this.oil = Math.min(100, this.oil + TUNING.oilFlaskRefill);
        this.score += SCORE.oilFlask;
        this.audio.oilFlask();
        this.burst(p.x, p.y, "#ffab5e", 12, 90);
        this.popup(p.x, p.y - 12, "OIL +" + TUNING.oilFlaskRefill + "%", "#ffcf7d");
      }
    }
  }

  completeLevel() {
    const parBonus = Math.max(0, Math.floor((this.level.par - this.levelTime) * SCORE.parBonusPerSecond));
    const exploredPct = this.revealed.size / (this.maze.cols * this.maze.rows);
    const mapBonus = exploredPct >= 0.9 ? SCORE.fullMapBonus : 0;
    this.score += SCORE.levelClear + parBonus + mapBonus;
    this.totalTime += this.levelTime;
    this.totalSteps += this.steps;
    this.totalFireflies += this.firefliesGot;
    this.audio.levelClear();
    const gate = cellCenter(this.layout, this.items.exit.col, this.items.exit.row);
    this.burst(gate.x, gate.y, "#ffd98a", 42, 180);
    this.burst(gate.x, gate.y, "#57a67e", 26, 130);
    if (parBonus > 0 || mapBonus > 0) {
      this.showToast("Bonuses: par +" + parBonus + (mapBonus ? " · full map +" + mapBonus : ""), 3);
    }
    this.setState("levelComplete");
  }

  // ---- simulation --------------------------------------------------------

  update(dt) {
    // Particles and popups always drift, even behind overlays.
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 130 * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    this.popups = this.popups.filter((p) => this.animTime - p.since < 1.2);
    if (this.state !== "playing" || this.helpOpen) {
      this.player.moving = false;
      return;
    }

    this.levelTime += dt;
    const vector = this.input.moveVector();
    const sprinting = this.input.sprintHeld && vector.active;
    this.oil = Math.max(
      0,
      this.oil - dt * (TUNING.oilDrainPerSecond + (sprinting ? TUNING.oilSprintExtra : 0)),
    );

    let vx = 0;
    let vy = 0;
    if (vector.active) {
      this.routePath = null;
      this.routeTarget = null;
      const speed = (sprinting ? TUNING.sprintSpeed : TUNING.walkSpeed) *
        (this.oil <= 0 ? 0.72 : 1);
      vx = vector.x * speed;
      vy = vector.y * speed;
    } else if (this.routePath && this.routePath.length > 1) {
      const next = this.routePath[1];
      const tx = next.col + 0.5;
      const ty = next.row + 0.5;
      const dx = tx - this.player.x;
      const dy = ty - this.player.y;
      const dist = Math.hypot(dx, dy);
      const speed = TUNING.walkSpeed * 1.06 * (this.oil <= 0 ? 0.72 : 1);
      if (dist < 0.08) {
        this.routePath.shift();
        if (this.routePath.length <= 1) {
          this.routePath = null;
          this.routeTarget = null;
        }
      } else {
        vx = (dx / dist) * speed;
        vy = (dy / dist) * speed;
      }
    }

    const wasMoving = this.player.moving;
    this.player.moving = vx !== 0 || vy !== 0;
    if (vx !== 0) this.player.face = vx > 0 ? 1 : -1;
    if (this.player.moving && !wasMoving) this.player.squash = -0.14;
    this.player.squash += (0 - this.player.squash) * Math.min(1, dt * 10);

    // Axis-separated movement with circle-vs-hedge collision: sliding
    // along a wall feels right and never tunnels at these speeds.
    const radius = TUNING.playerRadius;
    const beforeX = this.player.x;
    const beforeY = this.player.y;
    const tryX = this.player.x + vx * dt;
    if (!circleHitsRects(tryX, this.player.y, radius, this.walls)) this.player.x = tryX;
    const tryY = this.player.y + vy * dt;
    if (!circleHitsRects(this.player.x, tryY, radius, this.walls)) this.player.y = tryY;
    this.player.x = Math.max(radius, Math.min(this.maze.cols - radius, this.player.x));
    this.player.y = Math.max(radius, Math.min(this.maze.rows - radius, this.player.y));

    const moved = Math.hypot(this.player.x - beforeX, this.player.y - beforeY);
    if (this.player.moving && moved < 0.001 && this.animTime > this.bumpCooldown) {
      this.bumpCooldown = this.animTime + 0.45;
      this.player.squash = 0.16;
      this.audio.bump();
    }
    this.stepDistance += moved;
    if (this.stepDistance >= 1) {
      this.stepDistance -= 1;
      if (this.player.moving) this.audio.footstep();
    }

    const col = Math.floor(this.player.x);
    const row = Math.floor(this.player.y);
    if (col !== this.currentCell.col || row !== this.currentCell.row) {
      this.currentCell = { col, row };
      this.steps++;
      this.revealAround(col, row);
      this.trail.push({ x: col + 0.5, y: row + 0.5 });
      if (this.trail.length > 900) this.trail.shift();
      this.collectAt(col, row);
    }

    // Exit gate.
    const exit = this.items.exit;
    const distToExit = Math.hypot(this.player.x - (exit.col + 0.5), this.player.y - (exit.row + 0.5));
    if (distToExit < TUNING.exitRadius) {
      if (this.keysHeld >= this.level.keys) {
        this.completeLevel();
      } else if (this.animTime - this.lockedToastAt > 2.4) {
        this.lockedToastAt = this.animTime;
        this.audio.gateLocked();
        this.showToast(
          "🔒 Locked — " + (this.level.keys - this.keysHeld) + " brass key" +
            (this.level.keys - this.keysHeld === 1 ? "" : "s") + " still hidden in the hedge",
          2.4,
        );
      }
    }
  }

  frame(timestamp) {
    if (this.lastTimestamp === null) this.lastTimestamp = timestamp;
    const dt = Math.min(0.05, Math.max(0, (timestamp - this.lastTimestamp) / 1000));
    this.lastTimestamp = timestamp;
    if (this.frozenTime === null) {
      this.animTime += dt;
      this.update(dt);
    } else {
      this.animTime = this.frozenTime;
    }
    drawScene(ctx, this, this.animTime);
    requestAnimationFrame((ts) => this.frame(ts));
  }

  // ---- deterministic screenshot / playtest staging ------------------------
  // ?scene=title|play|key|win stages a real mid-run state by actually
  // walking the keeper along BFS routes and collecting what is there.
  // Normal play never passes these params.

  applySceneParam() {
    const scene = params.get("scene");
    if (!scene) return;
    const levelParam = Number(params.get("level") || 0);
    if (scene === "title") {
      this.loadLevel(0);
      this.walkRouteTo(this.items.keys[0], 0.62);
      this.state = "title";
      this.levelTime = 12.6;
      this.oil = 92;
    } else if (scene === "play") {
      this.loadLevel(levelParam || 1);
      this.state = "playing";
      this.score = 350;
      const key = this.items.keys.find((k) => !k.taken);
      this.walkRouteTo(key, 0.72);
      this.detourForFireflies(2);
      this.levelTime = 47.4;
      this.oil = 71;
      this.dropChalkAt(this.currentCell.col, this.currentCell.row);
      this.showToast("Brass key ahead — mind the dead ends", 99);
      this.toast.since = this.animTime - 0.5;
    } else if (scene === "key") {
      this.loadLevel(levelParam || 2);
      this.state = "playing";
      this.score = 1250;
      for (const key of this.items.keys) this.walkRouteTo(key, 1);
      this.walkRouteTo(this.items.exit, 0.86);
      this.detourForFireflies(2);
      this.levelTime = 96.2;
      this.oil = 54;
      this.useHintStaged();
      this.showToast("✨ The EXIT gate is open — follow the glow!", 99);
      this.toast.since = this.animTime - 0.5;
    } else if (scene === "win") {
      this.loadLevel(LEVELS.length - 1);
      this.state = "playing";
      this.score = 6850;
      for (const key of this.items.keys) this.walkRouteTo(key, 1);
      this.detourForFireflies(3);
      this.walkRouteTo(this.items.exit, 1);
      this.levelTime = 183.5;
      this.oil = 38;
      this.totalTime = 612;
      this.totalSteps = this.steps + 1480;
      this.totalFireflies = this.firefliesGot + 41;
      this.hintsUsed = 3;
      this.state = "won";
      this.toast = null;
    }
    // Staging collects items instantly; clear the transient effects so
    // screenshots show a clean, settled frame.
    this.popups = [];
    this.particles = [];
    this.refreshButtons();
  }

  useHintStaged() {
    const from = { col: Math.floor(this.player.x), row: Math.floor(this.player.y) };
    this.hintPath = bfsPath(this.maze, from.col, from.row, this.items.exit.col, this.items.exit.row);
    this.hintUntil = this.animTime + 999;
  }

  dropChalkAt(col, row) {
    if (!this.chalk.some((m) => m.col === col && m.row === row)) {
      this.chalk.push({ col, row });
    }
  }

  walkRouteTo(target, fraction) {
    if (!target) return;
    const from = { col: Math.floor(this.player.x), row: Math.floor(this.player.y) };
    const path = bfsPath(this.maze, from.col, from.row, target.col, target.row);
    if (!path) return;
    const count = Math.max(1, Math.floor((path.length - 1) * fraction));
    for (let i = 1; i <= count && i < path.length; i++) {
      const cell = path[i];
      this.player.x = cell.col + 0.5;
      this.player.y = cell.row + 0.5;
      this.currentCell = { col: cell.col, row: cell.row };
      this.steps++;
      this.revealAround(cell.col, cell.row);
      this.trail.push({ x: cell.col + 0.5, y: cell.row + 0.5 });
      const before = this.keysHeld;
      this.collectAt(cell.col, cell.row);
      if (this.keysHeld > before) this.gateAnnounced = this.keysHeld >= this.level.keys;
    }
    const prev = path[Math.max(0, count - 1)];
    const here = path[Math.min(count, path.length - 1)];
    if (here && prev && here.col !== prev.col) this.player.face = here.col > prev.col ? 1 : -1;
    this.player.moving = true;
  }

  detourForFireflies(maxDetours) {
    let done = 0;
    for (const fly of this.items.fireflies) {
      if (done >= maxDetours) break;
      if (fly.taken) continue;
      const from = { col: Math.floor(this.player.x), row: Math.floor(this.player.y) };
      const path = bfsPath(this.maze, from.col, from.row, fly.col, fly.row);
      if (path && path.length <= 9) {
        this.walkRouteTo(fly, 1);
        done++;
      }
    }
  }

  // Read-only snapshot for automated playtests.
  snapshot() {
    return {
      state: this.state,
      levelIndex: this.levelIndex,
      player: { x: this.player.x, y: this.player.y },
      cell: { ...this.currentCell },
      keysHeld: this.keysHeld,
      keysNeeded: this.level.keys,
      firefliesGot: this.firefliesGot,
      steps: this.steps,
      score: this.score,
      oil: this.oil,
      explored: this.explored.size,
      exit: { ...this.items.exit },
      keys: this.items.keys.map((k) => ({ col: k.col, row: k.row, taken: k.taken })),
    };
  }
}

const game = new LanternwickGame();
window.__lanternwick = game;
