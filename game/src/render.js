// All drawing for Lanternwick Hollow, on one 1280x480 canvas.
// Layout: a HUD strip on top, the hedge filling the left two thirds,
// and a side panel holding the explored map, objective and buttons.
// Everything is vector-drawn at runtime — no image files at all.

import { FONT_DISPLAY, FONT_UI, MAZE_BOX, PALETTE, PANEL_BOX, TOP_BAR, VIEW } from "./config.js";
import { cellIndex } from "./maze.js";

export function computeLayout(maze) {
  const cell = Math.min(MAZE_BOX.width / maze.cols, MAZE_BOX.height / maze.rows);
  const width = cell * maze.cols;
  const height = cell * maze.rows;
  return {
    cell,
    originX: MAZE_BOX.x + (MAZE_BOX.width - width) / 2,
    originY: MAZE_BOX.y + (MAZE_BOX.height - height) / 2,
    width,
    height,
  };
}

export function cellCenter(layout, col, row) {
  return {
    x: layout.originX + (col + 0.5) * layout.cell,
    y: layout.originY + (row + 0.5) * layout.cell,
  };
}

export function pointToCell(layout, maze, x, y) {
  const col = Math.floor((x - layout.originX) / layout.cell);
  const row = Math.floor((y - layout.originY) / layout.cell);
  if (col < 0 || row < 0 || col >= maze.cols || row >= maze.rows) return null;
  return { col, row };
}

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m + ":" + String(s).padStart(2, "0");
}

function hash2(a, b, salt) {
  let h = (a * 374761393 + b * 668265263 + salt * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = PALETTE.panel) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
  roundRect(ctx, x, y, w, h, 12);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function label(ctx, text, x, y, size, color, align = "left", weight = 700, font = FONT_UI) {
  ctx.fillStyle = color;
  ctx.font = weight + " " + size + "px " + font;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
}

export function drawScene(ctx, game, t) {
  drawNightSky(ctx, game, t);
  drawMazeFloor(ctx, game, t);
  drawTrailAndHint(ctx, game, t);
  drawItems(ctx, game, t);
  drawHedgeWalls(ctx, game);
  drawExitGate(ctx, game, t);
  drawChalkMarks(ctx, game);
  drawKeeper(ctx, game, t);
  drawParticles(ctx, game);
  drawTopHud(ctx, game);
  drawSidePanel(ctx, game, t);
  drawToast(ctx, game, t);
  drawPopups(ctx, game, t);
  if (game.state === "title") drawTitle(ctx, game, t);
  if (game.state === "paused") drawPaused(ctx, game);
  if (game.state === "levelComplete") drawLevelComplete(ctx, game);
  if (game.state === "won") drawWon(ctx, game, t);
  if (game.helpOpen) drawHelp(ctx, game);
}

function drawNightSky(ctx, game, t) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, PALETTE.nightTop);
  grad.addColorStop(1, PALETTE.nightBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Deterministic stars and drifting motes behind the hedge.
  for (let i = 0; i < 90; i++) {
    const x = hash2(i, 7, 1) * VIEW.width;
    const y = hash2(i, 13, 2) * VIEW.height;
    const twinkle = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.4 + i * 1.7));
    ctx.fillStyle = "rgba(255,240,200," + (twinkle * 0.5).toFixed(3) + ")";
    ctx.beginPath();
    ctx.arc(x, y, hash2(i, 3, 3) * 1.4 + 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Moon, top right corner.
  const moon = ctx.createRadialGradient(1246, 26, 2, 1246, 26, 30);
  moon.addColorStop(0, "rgba(255,243,207,0.9)");
  moon.addColorStop(0.35, "rgba(255,243,207,0.35)");
  moon.addColorStop(1, "rgba(255,243,207,0)");
  ctx.fillStyle = moon;
  ctx.fillRect(1206, -14, 80, 80);
  ctx.fillStyle = "#f7ecd2";
  ctx.beginPath();
  ctx.arc(1246, 26, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.nightTop;
  ctx.beginPath();
  ctx.arc(1252, 22, 9, 0, Math.PI * 2);
  ctx.fill();
  void game;
}

function drawMazeFloor(ctx, game, t) {
  const { maze, layout } = game;
  panel(ctx, MAZE_BOX.x - 8, MAZE_BOX.y - 8, MAZE_BOX.width + 16, MAZE_BOX.height + 16, "#0e2029");
  for (const cell of maze.cells) {
    const idx = cellIndex(maze, cell.col, cell.row);
    const explored = game.explored.has(idx);
    const revealed = game.revealed.has(idx);
    const x = layout.originX + cell.col * layout.cell;
    const y = layout.originY + cell.row * layout.cell;
    const checker = (cell.col + cell.row) % 2 === 0;
    ctx.fillStyle = explored
      ? (checker ? "#316355" : "#2b584c")
      : revealed
        ? (checker ? "#234650" : "#203f49")
        : (checker ? "#1a3944" : "#17323d");
    ctx.fillRect(x, y, layout.cell + 0.5, layout.cell + 0.5);
    // Moss speckles, seeded by cell so they never crawl.
    for (let i = 0; i < 3; i++) {
      const sx = x + hash2(cell.col, cell.row, i * 3 + 11) * layout.cell;
      const sy = y + hash2(cell.col, cell.row, i * 5 + 17) * layout.cell;
      ctx.fillStyle = explored ? "rgba(140,220,170,0.16)" : "rgba(120,180,190,0.10)";
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(0.8, layout.cell * 0.035), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Start stone.
  const start = cellCenter(layout, game.items.start.col, game.items.start.row);
  ctx.strokeStyle = "rgba(243,229,195,0.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(start.x, start.y, layout.cell * 0.34, 0, Math.PI * 2);
  ctx.stroke();
  label(ctx, "START", start.x, start.y + layout.cell * 0.52, 9, PALETTE.parchmentDim, "center", 800);
  void t;
}

function drawTrailAndHint(ctx, game, t) {
  const { layout } = game;
  // Walked trail: a warm dotted ribbon showing where you have been.
  if (game.trail.length > 1) {
    ctx.save();
    ctx.strokeStyle = "rgba(255,207,125,0.5)";
    ctx.lineWidth = Math.max(2, layout.cell * 0.13);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.setLineDash([0.1, layout.cell * 0.34]);
    ctx.beginPath();
    game.trail.forEach((p, i) => {
      const x = layout.originX + p.x * layout.cell;
      const y = layout.originY + p.y * layout.cell;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.restore();
  }
  // Click-to-walk route.
  if (game.routePath && game.routePath.length > 1) {
    ctx.save();
    ctx.strokeStyle = "rgba(232,244,255,0.65)";
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    game.routePath.forEach((c, i) => {
      const p = cellCenter(layout, c.col, c.row);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
    const end = cellCenter(layout, game.routePath[game.routePath.length - 1].col, game.routePath[game.routePath.length - 1].row);
    ctx.setLineDash([]);
    ctx.strokeStyle = PALETTE.chalk;
    ctx.beginPath();
    ctx.arc(end.x, end.y, 5 + Math.sin(t * 6) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  // Compass hint: a bright dashed route that fades out.
  if (game.hintPath && game.hintPath.length > 1 && t < game.hintUntil) {
    const fade = Math.min(1, (game.hintUntil - t) / 0.8);
    ctx.save();
    ctx.globalAlpha = 0.9 * fade;
    ctx.strokeStyle = PALETTE.amberBright;
    ctx.lineWidth = Math.max(2.5, layout.cell * 0.11);
    ctx.lineCap = "round";
    ctx.setLineDash([layout.cell * 0.3, layout.cell * 0.22]);
    ctx.lineDashOffset = -t * 46;
    ctx.beginPath();
    game.hintPath.forEach((c, i) => {
      const p = cellCenter(layout, c.col, c.row);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
    ctx.restore();
  }
}

function glowDot(ctx, x, y, radius, color) {
  const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
  grad.addColorStop(0, color);
  grad.addColorStop(1, "rgba(255,200,90,0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

export function drawKeyIcon(ctx, x, y, size, color = PALETTE.keyBrass) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.6);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, size * 0.16);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(-size * 0.34, 0, size * 0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-size * 0.06, 0);
  ctx.lineTo(size * 0.62, 0);
  ctx.moveTo(size * 0.38, 0);
  ctx.lineTo(size * 0.38, size * 0.3);
  ctx.moveTo(size * 0.62, 0);
  ctx.lineTo(size * 0.62, size * 0.38);
  ctx.stroke();
  ctx.restore();
}

function drawItems(ctx, game, t) {
  const { layout } = game;
  const cell = layout.cell;
  for (const fly of game.items.fireflies) {
    if (fly.taken) continue;
    const p = cellCenter(layout, fly.col, fly.row);
    const bob = Math.sin(t * 2.6 + fly.phase) * cell * 0.09;
    const sway = Math.cos(t * 1.9 + fly.phase) * cell * 0.07;
    glowDot(ctx, p.x + sway, p.y + bob, cell * 0.55, "rgba(255,233,138,0.55)");
    ctx.fillStyle = PALETTE.firefly;
    ctx.beginPath();
    ctx.arc(p.x + sway, p.y + bob, Math.max(2.4, cell * 0.11), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,240,0.8)";
    ctx.lineWidth = 1.4;
    const flap = Math.sin(t * 18 + fly.phase) * cell * 0.08;
    ctx.beginPath();
    ctx.moveTo(p.x + sway, p.y + bob);
    ctx.lineTo(p.x + sway - cell * 0.2, p.y + bob - cell * 0.14 - flap);
    ctx.moveTo(p.x + sway, p.y + bob);
    ctx.lineTo(p.x + sway + cell * 0.2, p.y + bob - cell * 0.14 - flap);
    ctx.stroke();
  }
  for (const flask of game.items.flasks) {
    if (flask.taken) continue;
    const p = cellCenter(layout, flask.col, flask.row);
    const bob = Math.sin(t * 2.2 + flask.col) * cell * 0.04;
    glowDot(ctx, p.x, p.y + bob, cell * 0.5, "rgba(255,160,80,0.4)");
    const w = cell * 0.3;
    const h = cell * 0.44;
    roundRect(ctx, p.x - w / 2, p.y - h / 2 + bob, w, h, w * 0.35);
    ctx.fillStyle = "#c96a2e";
    ctx.fill();
    ctx.strokeStyle = "#8a4218";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = "#f7d9a8";
    ctx.fillRect(p.x - w * 0.18, p.y - h / 2 - cell * 0.1 + bob, w * 0.36, cell * 0.12);
    ctx.fillStyle = "rgba(255,243,207,0.85)";
    ctx.beginPath();
    ctx.arc(p.x, p.y + bob, cell * 0.07, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const key of game.items.keys) {
    if (key.taken) continue;
    const p = cellCenter(layout, key.col, key.row);
    const bob = Math.sin(t * 2.4 + key.col * 1.3) * cell * 0.07;
    glowDot(ctx, p.x, p.y + bob, cell * 0.72, "rgba(242,193,78,0.55)");
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    drawKeyIcon(ctx, p.x, p.y + bob, cell * 0.62);
    ctx.restore();
    ctx.strokeStyle = "rgba(255,217,138," + (0.5 + 0.3 * Math.sin(t * 3.4)).toFixed(3) + ")";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(p.x, p.y + bob, cell * (0.4 + 0.05 * Math.sin(t * 3.4)), 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawExitGate(ctx, game, t) {
  const { layout } = game;
  const cell = layout.cell;
  const exit = game.items.exit;
  const p = cellCenter(layout, exit.col, exit.row);
  const unlocked = game.keysHeld >= game.level.keys;
  const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
  glowDot(ctx, p.x, p.y, cell * (1.15 + pulse * 0.25), unlocked ? "rgba(255,205,100,0.75)" : "rgba(255,170,80,0.42)");
  // Stone arch.
  const w = cell * 0.86;
  const h = cell * 0.96;
  ctx.fillStyle = unlocked ? "#ffe9b8" : "#24383f";
  roundRect(ctx, p.x - w / 2, p.y - h / 2, w, h, w * 0.42);
  ctx.fill();
  ctx.strokeStyle = PALETTE.stoneLight;
  ctx.lineWidth = Math.max(2, cell * 0.09);
  ctx.stroke();
  if (unlocked) {
    const grad = ctx.createLinearGradient(p.x, p.y - h / 2, p.x, p.y + h / 2);
    grad.addColorStop(0, "#fff8e2");
    grad.addColorStop(1, "#ffb84d");
    ctx.fillStyle = grad;
    roundRect(ctx, p.x - w / 2 + 3, p.y - h / 2 + 3, w - 6, h - 6, w * 0.38);
    ctx.fill();
    // Rising chevrons: the way out, unmistakable.
    ctx.strokeStyle = "#7a4a12";
    ctx.lineWidth = Math.max(2, cell * 0.09);
    ctx.lineCap = "round";
    for (let i = 0; i < 2; i++) {
      const cy = p.y + h * 0.22 - i * h * 0.3 - pulse * 2;
      ctx.beginPath();
      ctx.moveTo(p.x - w * 0.22, cy);
      ctx.lineTo(p.x, cy - h * 0.16);
      ctx.lineTo(p.x + w * 0.22, cy);
      ctx.stroke();
    }
  } else {
    // Iron bars and a padlock while keys are missing.
    ctx.strokeStyle = "#9fb8ba";
    ctx.lineWidth = Math.max(2, cell * 0.07);
    for (const fx of [-0.26, 0, 0.26]) {
      ctx.beginPath();
      ctx.moveTo(p.x + w * fx, p.y - h * 0.36);
      ctx.lineTo(p.x + w * fx, p.y + h * 0.42);
      ctx.stroke();
    }
    ctx.fillStyle = PALETTE.keyBrass;
    roundRect(ctx, p.x - cell * 0.16, p.y - cell * 0.02, cell * 0.32, cell * 0.3, 4);
    ctx.fill();
    ctx.strokeStyle = PALETTE.keyBrass;
    ctx.lineWidth = Math.max(2, cell * 0.06);
    ctx.beginPath();
    ctx.arc(p.x, p.y - cell * 0.04, cell * 0.13, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = "#5c3d08";
    ctx.beginPath();
    ctx.arc(p.x, p.y + cell * 0.12, cell * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }
  // EXIT pill above the gate (below it when the gate hugs the top edge,
  // and clamped sideways so it never slides under the side panel).
  const labelW = Math.max(44, cell * 1.5);
  const labelX = Math.max(MAZE_BOX.x + labelW / 2 + 2, Math.min(MAZE_BOX.x + MAZE_BOX.width - labelW / 2 - 2, p.x));
  const labelY = p.y - h / 2 - 13 < MAZE_BOX.y + 12 ? p.y + h / 2 + 13 : p.y - h / 2 - 13;
  roundRect(ctx, labelX - labelW / 2, labelY - 10, labelW, 20, 10);
  ctx.fillStyle = unlocked ? PALETTE.amber : "#31494f";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,243,207,0.7)";
  ctx.lineWidth = 1;
  ctx.stroke();
  label(ctx, unlocked ? "EXIT ▸" : "EXIT", labelX, labelY + 0.5, 12, unlocked ? "#4a2c05" : PALETTE.parchment, "center", 900);
  if (!unlocked) {
    const keysY = labelY > p.y ? labelY + 22 : p.y + h / 2 + 11;
    label(ctx, game.keysHeld + "/" + game.level.keys + " keys", labelX, keysY, 10, PALETTE.amberBright, "center", 800);
  }
}

function wallSegments(game) {
  const { maze, layout } = game;
  const segments = [];
  const px = (gx) => layout.originX + gx * layout.cell;
  const py = (gy) => layout.originY + gy * layout.cell;
  for (const cell of maze.cells) {
    if (cell.walls.n) segments.push([px(cell.col), py(cell.row), px(cell.col + 1), py(cell.row), cell.col, cell.row, 1]);
    if (cell.walls.w) segments.push([px(cell.col), py(cell.row), px(cell.col), py(cell.row + 1), cell.col, cell.row, 2]);
    if (cell.row === maze.rows - 1 && cell.walls.s) {
      segments.push([px(cell.col), py(cell.row + 1), px(cell.col + 1), py(cell.row + 1), cell.col, cell.row, 3]);
    }
    if (cell.col === maze.cols - 1 && cell.walls.e) {
      segments.push([px(cell.col + 1), py(cell.row), px(cell.col + 1), py(cell.row + 1), cell.col, cell.row, 4]);
    }
  }
  return segments;
}

function drawHedgeWalls(ctx, game) {
  const { layout } = game;
  const segments = wallSegments(game);
  const width = Math.max(5, layout.cell * 0.3);
  ctx.save();
  ctx.lineCap = "round";
  const passes = [
    { dy: 3.5, w: width, color: "rgba(4,14,12,0.55)" },
    { dy: 0, w: width, color: PALETTE.hedgeDark },
    { dy: -1.2, w: width * 0.8, color: PALETTE.hedge },
    { dy: -width * 0.22, w: width * 0.36, color: PALETTE.hedgeLight },
  ];
  for (const pass of passes) {
    ctx.strokeStyle = pass.color;
    ctx.lineWidth = pass.w;
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of segments) {
      ctx.moveTo(x1, y1 + pass.dy);
      ctx.lineTo(x2, y2 + pass.dy);
    }
    ctx.stroke();
  }
  // Leaf speckles along each hedge segment.
  for (const [x1, y1, x2, y2, col, row, salt] of segments) {
    for (let i = 0; i < 3; i++) {
      const f = 0.18 + hash2(col, row, salt * 10 + i) * 0.64;
      const jitter = (hash2(col, row, salt * 20 + i) - 0.5) * width * 0.5;
      const horizontal = y1 === y2;
      const x = x1 + (x2 - x1) * f + (horizontal ? 0 : jitter);
      const y = y1 + (y2 - y1) * f + (horizontal ? jitter - width * 0.12 : -width * 0.12);
      ctx.fillStyle = i === 0 ? "rgba(140,230,180,0.5)" : "rgba(87,166,126,0.55)";
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1, width * 0.09), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawChalkMarks(ctx, game) {
  const { layout } = game;
  ctx.save();
  ctx.strokeStyle = PALETTE.chalk;
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  ctx.globalAlpha = 0.9;
  for (const mark of game.chalk) {
    const p = cellCenter(layout, mark.col, mark.row);
    const r = layout.cell * 0.2;
    ctx.beginPath();
    ctx.moveTo(p.x - r, p.y - r);
    ctx.lineTo(p.x + r, p.y + r);
    ctx.moveTo(p.x + r, p.y - r);
    ctx.lineTo(p.x - r, p.y + r);
    ctx.stroke();
  }
  ctx.restore();
}

function drawKeeper(ctx, game, t) {
  const { layout, player } = game;
  const cell = layout.cell;
  const x = layout.originX + player.x * cell;
  const y = layout.originY + player.y * cell;
  const oilFactor = 0.45 + 0.55 * (game.oil / 100);
  // Lantern light pool.
  const lightR = cell * 3.4 * oilFactor;
  const grad = ctx.createRadialGradient(x, y, 0, x, y, lightR);
  grad.addColorStop(0, "rgba(255,214,130,0.34)");
  grad.addColorStop(0.55, "rgba(255,190,100,0.13)");
  grad.addColorStop(1, "rgba(255,190,100,0)");
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, lightR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const bob = player.moving ? Math.abs(Math.sin(t * 11)) * cell * 0.07 : Math.sin(t * 2.2) * cell * 0.02;
  const squash = 1 + (player.squash || 0);
  const face = player.face || 1;
  const bodyH = cell * 1.02;
  const bodyW = cell * 0.7;
  ctx.save();
  ctx.translate(x, y - bob);
  ctx.scale(face, 1);
  // Shadow.
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.beginPath();
  ctx.ellipse(0, cell * 0.4 + bob, bodyW * 0.52, cell * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  ctx.scale(2 - squash > 0 ? 1 / Math.sqrt(squash) : 1, squash);
  const cloak = ctx.createLinearGradient(0, -bodyH / 2, 0, bodyH / 2);
  cloak.addColorStop(0, "#2f8f7a");
  cloak.addColorStop(1, "#175c4c");
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(0, -bodyH * 0.52);
  ctx.quadraticCurveTo(bodyW * 0.62, -bodyH * 0.3, bodyW * 0.5, bodyH * 0.46);
  ctx.quadraticCurveTo(0, bodyH * 0.58, -bodyW * 0.5, bodyH * 0.46);
  ctx.quadraticCurveTo(-bodyW * 0.62, -bodyH * 0.3, 0, -bodyH * 0.52);
  ctx.fill();
  ctx.strokeStyle = "rgba(8,30,26,0.65)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Scarf.
  ctx.fillStyle = "#e8a13c";
  roundRect(ctx, -bodyW * 0.34, -bodyH * 0.2, bodyW * 0.68, bodyH * 0.16, 4);
  ctx.fill();
  const scarfWave = Math.sin(t * 7) * cell * 0.05;
  ctx.beginPath();
  ctx.moveTo(-bodyW * 0.3, -bodyH * 0.08);
  ctx.quadraticCurveTo(-bodyW * 0.72, bodyH * 0.05 + scarfWave, -bodyW * 0.58, bodyH * 0.3 + scarfWave);
  ctx.quadraticCurveTo(-bodyW * 0.34, bodyH * 0.22, -bodyW * 0.24, bodyH * 0.02);
  ctx.closePath();
  ctx.fill();
  // Face in the hood.
  ctx.fillStyle = "#f6d9ae";
  ctx.beginPath();
  ctx.arc(bodyW * 0.08, -bodyH * 0.32, bodyW * 0.27, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#20303a";
  ctx.beginPath();
  ctx.arc(bodyW * 0.2, -bodyH * 0.34, Math.max(1.3, cell * 0.035), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(32,48,58,0.8)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(bodyW * 0.16, -bodyH * 0.26, bodyW * 0.1, 0.15 * Math.PI, 0.75 * Math.PI);
  ctx.stroke();
  // Hood point.
  ctx.fillStyle = "#1d6b58";
  ctx.beginPath();
  ctx.moveTo(-bodyW * 0.34, -bodyH * 0.4);
  ctx.quadraticCurveTo(0, -bodyH * 0.78, bodyW * 0.42, -bodyH * 0.46);
  ctx.quadraticCurveTo(bodyW * 0.1, -bodyH * 0.52, -bodyW * 0.34, -bodyH * 0.4);
  ctx.fill();
  ctx.restore();

  // Lantern in hand (drawn unflipped so the light stays put).
  const lx = x + face * cell * 0.42;
  const ly = y + cell * 0.08 - bob + Math.sin(t * 5.2) * cell * 0.03;
  glowDot(ctx, lx, ly, cell * 1.0 * oilFactor, "rgba(255,205,110,0.8)");
  ctx.strokeStyle = "#3a2c14";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x + face * cell * 0.24, y - cell * 0.05 - bob);
  ctx.lineTo(lx, ly - cell * 0.3);
  ctx.stroke();
  roundRect(ctx, lx - cell * 0.18, ly - cell * 0.28, cell * 0.36, cell * 0.52, 5);
  ctx.fillStyle = "#8a5a1e";
  ctx.fill();
  ctx.strokeStyle = PALETTE.keyBrass;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  const flame = 0.85 + 0.15 * Math.sin(t * 13);
  ctx.fillStyle = PALETTE.lanternCore;
  ctx.beginPath();
  ctx.ellipse(lx, ly, cell * 0.075 * flame, cell * 0.13 * flame, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.amber;
  ctx.beginPath();
  ctx.ellipse(lx, ly + cell * 0.04, cell * 0.045, cell * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawParticles(ctx, game) {
  for (const p of game.particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * alpha + 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function statBlock(ctx, x, title, value, color = PALETTE.parchment) {
  label(ctx, title, x, 15, 10, PALETTE.parchmentDim, "left", 800);
  label(ctx, value, x, 36, 21, color, "left", 800);
}

function drawTopHud(ctx, game) {
  ctx.fillStyle = "rgba(10,24,32,0.92)";
  ctx.fillRect(TOP_BAR.x, TOP_BAR.y, TOP_BAR.width, TOP_BAR.height);
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(0, TOP_BAR.height - 1, TOP_BAR.width, 1);
  label(ctx, "🏮 LANTERNWICK HOLLOW", 18, 17, 15, PALETTE.amberBright, "left", 800, FONT_DISPLAY);
  label(
    ctx,
    "Level " + (game.levelIndex + 1) + " of 5 · " + game.level.name,
    18, 38, 12, PALETTE.parchmentDim, "left", 600,
  );
  const par = game.level.par;
  const timeColor = game.levelTime > par ? PALETTE.danger : PALETTE.parchment;
  statBlock(ctx, 330, "TIME (PAR " + formatTime(par) + ")", formatTime(game.levelTime), timeColor);
  statBlock(ctx, 470, "STEPS", String(game.steps));
  statBlock(ctx, 560, "SCORE", String(game.score), PALETTE.amberBright);
  // Keys.
  label(ctx, "BRASS KEYS", 680, 15, 10, PALETTE.parchmentDim, "left", 800);
  for (let i = 0; i < game.level.keys; i++) {
    const held = i < game.keysHeld;
    drawKeyIcon(ctx, 694 + i * 34, 37, 20, held ? PALETTE.keyBrass : "rgba(160,170,170,0.35)");
  }
  label(ctx, game.keysHeld + "/" + game.level.keys, 694 + game.level.keys * 34, 37, 16, PALETTE.parchment, "left", 800);
  // Fireflies.
  label(ctx, "FIREFLIES", 852, 15, 10, PALETTE.parchmentDim, "left", 800);
  glowDot(ctx, 862, 37, 14, "rgba(255,233,138,0.7)");
  ctx.fillStyle = PALETTE.firefly;
  ctx.beginPath();
  ctx.arc(862, 37, 4, 0, Math.PI * 2);
  ctx.fill();
  label(ctx, game.firefliesGot + "/" + game.level.fireflies, 878, 37, 16, PALETTE.parchment, "left", 800);
  // Lantern oil bar.
  label(ctx, "LANTERN OIL", 972, 15, 10, PALETTE.parchmentDim, "left", 800);
  roundRect(ctx, 972, 28, 150, 14, 7);
  ctx.fillStyle = "#1c333c";
  ctx.fill();
  const oilW = Math.max(0, Math.min(1, game.oil / 100)) * 150;
  if (oilW > 2) {
    const grad = ctx.createLinearGradient(972, 0, 1122, 0);
    grad.addColorStop(0, "#ff8a3c");
    grad.addColorStop(1, PALETTE.amberBright);
    roundRect(ctx, 972, 28, oilW, 14, 7);
    ctx.fillStyle = game.oil < 22 ? PALETTE.danger : grad;
    ctx.fill();
  }
  label(ctx, Math.round(game.oil) + "%", 1132, 36, 14, PALETTE.parchment, "left", 800);
  label(ctx, game.muted ? "🔇 M" : "🔊 M", 1218, 27, 14, PALETTE.parchmentDim, "center", 700);
}

function drawMinimap(ctx, game, t) {
  const { maze } = game;
  const boxX = PANEL_BOX.x + 16;
  const boxY = PANEL_BOX.y + 44;
  const boxW = PANEL_BOX.width - 32;
  const boxH = 168;
  const cell = Math.min(boxW / maze.cols, boxH / maze.rows);
  const mapW = cell * maze.cols;
  const mapH = cell * maze.rows;
  const ox = boxX + (boxW - mapW) / 2;
  const oy = boxY + (boxH - mapH) / 2;
  roundRect(ctx, boxX - 6, boxY - 6, boxW + 12, boxH + 12, 10);
  ctx.fillStyle = "#0a1a22";
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();

  for (const c of maze.cells) {
    const idx = cellIndex(maze, c.col, c.row);
    const revealed = game.revealed.has(idx);
    const explored = game.explored.has(idx);
    const x = ox + c.col * cell;
    const y = oy + c.row * cell;
    ctx.fillStyle = explored ? "#3d7a63" : revealed ? "#22444c" : "#0e212b";
    ctx.fillRect(x, y, cell + 0.4, cell + 0.4);
    if (!revealed) {
      ctx.fillStyle = "rgba(140,180,190,0.14)";
      ctx.beginPath();
      ctx.arc(x + cell / 2, y + cell / 2, Math.max(0.7, cell * 0.07), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Walls only where the map has been revealed: the map fills as you go.
  ctx.strokeStyle = "#0b1c16";
  ctx.lineWidth = Math.max(1.2, cell * 0.22);
  ctx.lineCap = "round";
  ctx.beginPath();
  for (const c of maze.cells) {
    if (!game.revealed.has(cellIndex(maze, c.col, c.row))) continue;
    const x = ox + c.col * cell;
    const y = oy + c.row * cell;
    if (c.walls.n) { ctx.moveTo(x, y); ctx.lineTo(x + cell, y); }
    if (c.walls.w) { ctx.moveTo(x, y); ctx.lineTo(x, y + cell); }
    if (c.walls.s) { ctx.moveTo(x, y + cell); ctx.lineTo(x + cell, y + cell); }
    if (c.walls.e) { ctx.moveTo(x + cell, y); ctx.lineTo(x + cell, y + cell); }
  }
  ctx.stroke();
  // Trail on the map.
  ctx.fillStyle = "rgba(255,207,125,0.85)";
  for (const p of game.trail) {
    ctx.beginPath();
    ctx.arc(ox + p.x * cell, oy + p.y * cell, Math.max(1, cell * 0.12), 0, Math.PI * 2);
    ctx.fill();
  }
  // Chalk marks.
  ctx.strokeStyle = PALETTE.chalk;
  ctx.lineWidth = 1.6;
  for (const mark of game.chalk) {
    const x = ox + (mark.col + 0.5) * cell;
    const y = oy + (mark.row + 0.5) * cell;
    const r = Math.max(2.5, cell * 0.3);
    ctx.beginPath();
    ctx.moveTo(x - r, y - r);
    ctx.lineTo(x + r, y + r);
    ctx.moveTo(x + r, y - r);
    ctx.lineTo(x - r, y + r);
    ctx.stroke();
  }
  // Known keys (only once revealed), exit always beaconed.
  for (const key of game.items.keys) {
    if (key.taken || !game.revealed.has(cellIndex(maze, key.col, key.row))) continue;
    drawKeyIcon(ctx, ox + (key.col + 0.5) * cell, oy + (key.row + 0.5) * cell, Math.max(9, cell * 0.9));
  }
  const exit = game.items.exit;
  const ex = ox + (exit.col + 0.5) * cell;
  const ey = oy + (exit.row + 0.5) * cell;
  const unlocked = game.keysHeld >= game.level.keys;
  glowDot(ctx, ex, ey, 16 + Math.sin(t * 3.2) * 3, unlocked ? "rgba(255,205,100,0.8)" : "rgba(255,170,80,0.45)");
  ctx.fillStyle = unlocked ? PALETTE.amber : "#c98a3c";
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(Math.PI / 4);
  const s = Math.max(4.5, cell * 0.42);
  ctx.fillRect(-s / 2, -s / 2, s, s);
  ctx.restore();
  label(ctx, "EXIT", Math.max(boxX + 16, Math.min(boxX + boxW - 16, ex)), Math.max(boxY + 8, ey - 14), 9, PALETTE.amberBright, "center", 900);
  // Player dot with a white ring.
  const px = ox + game.player.x * cell;
  const py = oy + game.player.y * cell;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(px, py, Math.max(3.4, cell * 0.34), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1d6b58";
  ctx.beginPath();
  ctx.arc(px, py, Math.max(2.2, cell * 0.22), 0, Math.PI * 2);
  ctx.fill();
  return { boxX, boxY, boxW, boxH };
}

function drawSidePanel(ctx, game, t) {
  panel(ctx, PANEL_BOX.x, PANEL_BOX.y, PANEL_BOX.width, PANEL_BOX.height);
  const exploredPct = Math.round((game.revealed.size / (game.maze.cols * game.maze.rows)) * 100);
  label(ctx, "◎  MAP THAT FILLS AS YOU GO", PANEL_BOX.x + 16, PANEL_BOX.y + 20, 13, PALETTE.amberBright, "left", 900);
  label(ctx, exploredPct + "% explored", PANEL_BOX.x + PANEL_BOX.width - 16, PANEL_BOX.y + 20, 13, PALETTE.parchment, "right", 800);
  drawMinimap(ctx, game, t);

  const objY = PANEL_BOX.y + 238;
  const unlocked = game.keysHeld >= game.level.keys;
  const objective = unlocked
    ? "Gate open — reach the EXIT!"
    : "Find " + (game.level.keys - game.keysHeld) + " more brass key" + (game.level.keys - game.keysHeld === 1 ? "" : "s") + ", then the gate";
  roundRect(ctx, PANEL_BOX.x + 16, objY - 15, PANEL_BOX.width - 32, 30, 8);
  ctx.fillStyle = unlocked ? "rgba(255,184,77,0.2)" : "rgba(46,125,99,0.25)";
  ctx.fill();
  ctx.strokeStyle = unlocked ? PALETTE.amber : PALETTE.hedgeLight;
  ctx.lineWidth = 1;
  ctx.stroke();
  label(ctx, "◎ " + objective, PANEL_BOX.x + PANEL_BOX.width / 2, objY, 13.5, PALETTE.parchment, "center", 800);

  // Legend.
  const legendY = objY + 32;
  const legend = [
    ["key", "Brass key opens gate"],
    ["fly", "Firefly +50"],
    ["oil", "Oil flask refills lantern"],
    ["chalk", "Chalk mark (Space)"],
  ];
  legend.forEach(([kind, text], i) => {
    const x = PANEL_BOX.x + 24 + (i % 2) * 158;
    const y = legendY + Math.floor(i / 2) * 24;
    if (kind === "key") drawKeyIcon(ctx, x + 8, y, 16);
    if (kind === "fly") {
      glowDot(ctx, x + 8, y, 11, "rgba(255,233,138,0.7)");
      ctx.fillStyle = PALETTE.firefly;
      ctx.beginPath();
      ctx.arc(x + 8, y, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
    if (kind === "oil") {
      roundRect(ctx, x + 2, y - 8, 12, 16, 4);
      ctx.fillStyle = "#c96a2e";
      ctx.fill();
    }
    if (kind === "chalk") {
      ctx.strokeStyle = PALETTE.chalk;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x + 2, y - 6);
      ctx.lineTo(x + 14, y + 6);
      ctx.moveTo(x + 14, y - 6);
      ctx.lineTo(x + 2, y + 6);
      ctx.stroke();
    }
    label(ctx, text, x + 22, y, 11, PALETTE.parchmentDim, "left", 600);
  });

  drawButtons(ctx, game);
  label(
    ctx,
    "WASD/arrows move · Shift sprint · Click to walk",
    PANEL_BOX.x + PANEL_BOX.width / 2, PANEL_BOX.y + PANEL_BOX.height - 12, 10.5, PALETTE.parchmentDim, "center", 600,
  );
}

function drawButtons(ctx, game) {
  for (const button of game.buttons) {
    const hover = game.pointer.x >= button.x && game.pointer.x <= button.x + button.w &&
      game.pointer.y >= button.y && game.pointer.y <= button.y + button.h;
    roundRect(ctx, button.x, button.y, button.w, button.h, 8);
    ctx.fillStyle = button.primary
      ? (hover ? "#ffc266" : PALETTE.amber)
      : (hover ? "#1d3d47" : "#17303a");
    ctx.fill();
    ctx.strokeStyle = button.primary ? "#ffe0a3" : PALETTE.panelEdge;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    label(
      ctx, button.text, button.x + button.w / 2, button.y + button.h / 2 + 0.5,
      button.primary ? 15 : 12.5, button.primary ? "#4a2c05" : PALETTE.parchment, "center", 800,
    );
  }
}

function drawToast(ctx, game, t) {
  if (!game.toast || t > game.toast.until) return;
  const fade = Math.min(1, (game.toast.until - t) / 0.4, (t - game.toast.since) / 0.2 + 0.2);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, fade));
  ctx.font = "800 16px " + FONT_UI;
  const w = ctx.measureText(game.toast.text).width + 44;
  const x = MAZE_BOX.x + (MAZE_BOX.width - w) / 2;
  const y = MAZE_BOX.y + 14;
  roundRect(ctx, x, y, w, 36, 18);
  ctx.fillStyle = "rgba(14,32,41,0.94)";
  ctx.fill();
  ctx.strokeStyle = PALETTE.amber;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  label(ctx, game.toast.text, x + w / 2, y + 18.5, 16, PALETTE.amberBright, "center", 800);
  ctx.restore();
}

function drawPopups(ctx, game, t) {
  for (const pop of game.popups) {
    const age = t - pop.since;
    if (age < 0 || age > 1.15) continue;
    const rise = age * 42;
    ctx.save();
    ctx.globalAlpha = 1 - age / 1.15;
    ctx.shadowColor = "rgba(0,0,0,0.7)";
    ctx.shadowBlur = 5;
    label(ctx, pop.text, pop.x, pop.y - rise, 17, pop.color, "center", 900);
    ctx.restore();
  }
}

function overlayPanel(ctx, w, h) {
  const x = MAZE_BOX.x + (MAZE_BOX.width - w) / 2;
  const y = MAZE_BOX.y + (MAZE_BOX.height - h) / 2;
  ctx.fillStyle = "rgba(5,13,18,0.42)";
  ctx.fillRect(MAZE_BOX.x - 8, MAZE_BOX.y - 8, MAZE_BOX.width + 16, MAZE_BOX.height + 16);
  panel(ctx, x, y, w, h, "rgba(13,30,39,0.97)");
  return { x, y, w, h };
}

function drawTitle(ctx, game, t) {
  // Banner over the top of the hedge and a feature bar along the bottom,
  // so the whole maze — keeper, keys, gate, trail — stays on show.
  const cx = MAZE_BOX.x + MAZE_BOX.width / 2;
  panel(ctx, cx - 330, MAZE_BOX.y + 10, 660, 96, "rgba(11,26,34,0.94)");
  label(ctx, "🏮", cx - 282, MAZE_BOX.y + 58, 34, PALETTE.amberBright, "center", 400);
  label(ctx, "LANTERNWICK HOLLOW", cx + 18, MAZE_BOX.y + 44, 38, PALETTE.parchment, "center", 800, FONT_DISPLAY);
  label(ctx, "Five moonlit hedges. One small keeper. Every key counts.", cx + 18, MAZE_BOX.y + 78, 14.5, PALETTE.parchmentDim, "center", 600);
  const barY = MAZE_BOX.y + MAZE_BOX.height - 88;
  panel(ctx, MAZE_BOX.x + 14, barY, MAZE_BOX.width - 28, 78, "rgba(11,26,34,0.94)");
  const features = [
    "🗝 Hunt brass keys, unlock the EXIT gate",
    "◎ Your map fills in as you explore",
    "⏱ Timed, step-counted runs, 5 mazes",
    "✨ Fireflies, oil, chalk & compass hint",
  ];
  features.forEach((line, i) => {
    const fx = MAZE_BOX.x + 38 + (i % 2) * 292;
    const fy = barY + 24 + Math.floor(i / 2) * 30;
    label(ctx, line, fx, fy, 13.5, PALETTE.parchment, "left", 650);
  });
  // Pulsing start button (also in game.buttons for clicks).
  const pulse = 0.5 + 0.5 * Math.sin(t * 3.4);
  ctx.save();
  ctx.shadowColor = "rgba(255,184,77," + (0.35 + pulse * 0.4).toFixed(3) + ")";
  ctx.shadowBlur = 18 + pulse * 12;
  drawButtons(ctx, game);
  ctx.restore();
  void game;
}

function drawPaused(ctx, game) {
  const { x, y, w } = overlayPanel(ctx, 420, 210);
  const cx = x + w / 2;
  label(ctx, "⏸  PAUSED", cx, y + 52, 32, PALETTE.parchment, "center", 800, FONT_DISPLAY);
  label(ctx, "The hedge waits. Your lantern is safe here.", cx, y + 90, 14, PALETTE.parchmentDim, "center", 600);
  label(ctx, "Time " + formatTime(game.levelTime) + " · Steps " + game.steps + " · Score " + game.score, cx, y + 122, 15, PALETTE.amberBright, "center", 800);
  drawButtons(ctx, game);
}

function starsFor(game) {
  let stars = 1;
  if (game.levelTime <= game.level.par) stars++;
  if (game.firefliesGot >= Math.ceil(game.level.fireflies * 0.7)) stars++;
  return stars;
}

function drawLevelComplete(ctx, game) {
  const { x, y, w } = overlayPanel(ctx, 500, 300);
  const cx = x + w / 2;
  label(ctx, "✨ LEVEL COMPLETE ✨", cx, y + 44, 30, PALETTE.amberBright, "center", 800, FONT_DISPLAY);
  label(ctx, game.level.name + " cleared", cx, y + 76, 15, PALETTE.parchmentDim, "center", 600);
  const stars = starsFor(game);
  label(ctx, "★".repeat(stars) + "☆".repeat(3 - stars), cx, y + 112, 34, PALETTE.keyBrass, "center", 800);
  const rows = [
    ["Time", formatTime(game.levelTime) + "  (par " + formatTime(game.level.par) + ")"],
    ["Steps", String(game.steps) + "  (shortest route " + game.items.solutionLength + ")"],
    ["Fireflies", game.firefliesGot + " / " + game.level.fireflies],
    ["Map explored", Math.round((game.revealed.size / (game.maze.cols * game.maze.rows)) * 100) + "%"],
    ["Score", String(game.score)],
  ];
  rows.forEach(([k, v], i) => {
    label(ctx, k, cx - 150, y + 146 + i * 24, 14, PALETTE.parchmentDim, "left", 700);
    label(ctx, v, cx + 150, y + 146 + i * 24, 14, PALETTE.parchment, "right", 800);
  });
  drawButtons(ctx, game);
}

function drawWon(ctx, game, t) {
  const { x, y, w } = overlayPanel(ctx, 540, 330);
  const cx = x + w / 2;
  label(ctx, "🏆 THE HOLLOW IS LIT 🏆", cx, y + 46, 32, PALETTE.amberBright, "center", 800, FONT_DISPLAY);
  label(ctx, "All five hedges crossed. The keeper can rest.", cx, y + 80, 15, PALETTE.parchmentDim, "center", 600);
  const pulse = 0.5 + 0.5 * Math.sin(t * 3);
  label(ctx, "✨ ★ ✨", cx, y + 116, 26 + pulse * 3, PALETTE.keyBrass, "center", 800);
  const rows = [
    ["Total time", formatTime(game.totalTime)],
    ["Total steps", String(game.totalSteps)],
    ["Fireflies gathered", String(game.totalFireflies)],
    ["Hints used", String(game.hintsUsed)],
    ["Final score", String(game.score)],
  ];
  rows.forEach(([k, v], i) => {
    label(ctx, k, cx - 160, y + 150 + i * 25, 15, PALETTE.parchmentDim, "left", 700);
    label(ctx, v, cx + 160, y + 150 + i * 25, 15, i === rows.length - 1 ? PALETTE.amberBright : PALETTE.parchment, "right", 900);
  });
  drawButtons(ctx, game);
}

function drawHelp(ctx, game) {
  const { x, y, w } = overlayPanel(ctx, 560, 340);
  const cx = x + w / 2;
  label(ctx, "HOW TO PLAY", cx, y + 36, 26, PALETTE.parchment, "center", 800, FONT_DISPLAY);
  const lines = [
    ["Move", "WASD / arrow keys, or click a corridor to walk there"],
    ["Sprint", "Hold Shift — faster, but burns lantern oil"],
    ["Goal", "Collect every brass key, then reach the EXIT gate"],
    ["Fireflies", "+50 each, hidden down dead ends worth exploring"],
    ["Oil", "Your light shrinks as oil drains; flasks refill it"],
    ["Chalk", "Space drops a mark (shown on maze and map)"],
    ["Hint", "H shows the route for a few seconds, costs 75"],
    ["Pause / Restart", "P or Esc pauses · R restarts the level · M mutes"],
    ["Score", "Beat par time and fill the map for bonus points"],
  ];
  lines.forEach(([k, v], i) => {
    label(ctx, k, x + 36, y + 74 + i * 27, 13.5, PALETTE.amberBright, "left", 800);
    label(ctx, v, x + 150, y + 74 + i * 27, 13.5, PALETTE.parchment, "left", 600);
  });
  label(ctx, "Press ? or the Help button to close", cx, y + 322, 12, PALETTE.parchmentDim, "center", 600);
  void game;
}
