(function () {
  "use strict";

  const CELL = 28;
  const PLAYER_SIZE = 14;
  const PLAYER_SPEED = 195;
  const VIEW_PADDING = 5;
  const EXPAND_AHEAD = 16;
  const EXPAND_WAVES = 6;
  const BRANCHES_PER_WAVE = 5;

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const exploredEl = document.getElementById("explored");
  const overlay = document.getElementById("overlay");
  const startScreen = document.getElementById("start-screen");
  const restartBtn = document.getElementById("restart");
  const startBtn = document.getElementById("start-btn");

  let width, height, dpr;
  let running = false;
  let gameOver = false;
  let lastTime = 0;
  let score = 0;
  let explored = new Set();
  let startX = 0;
  let startY = 0;

  const player = { x: 0, y: 0 };
  const keys = {};
  const maze = new Map();

  const DIRS = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];

  function cellKey(gx, gy) {
    return gx + "," + gy;
  }

  function setCell(gx, gy, value) {
    maze.set(cellKey(gx, gy), value);
  }

  function hasCell(gx, gy) {
    return maze.has(cellKey(gx, gy));
  }

  function isPath(gx, gy) {
    return hasCell(gx, gy) && maze.get(cellKey(gx, gy)) === 0;
  }

  function setPath(gx, gy) {
    setCell(gx, gy, 0);
  }

  function setWall(gx, gy) {
    if (!isPath(gx, gy)) setCell(gx, gy, 1);
  }

  function sealPerpendicular(gx, gy, cdx, cdy) {
    for (const [dx, dy] of DIRS) {
      if (dx === cdx && dy === cdy) continue;
      if (dx === -cdx && dy === -cdy) continue;
      const wx = gx + dx;
      const wy = gy + dy;
      if (!isPath(wx, wy)) setWall(wx, wy);
    }
  }

  function neighbors4(gx, gy) {
    return DIRS.map(([dx, dy]) => [gx + dx, gy + dy]);
  }

  function rand() {
    return Math.random();
  }

  function randInt(a, b) {
    return a + Math.floor(rand() * (b - a + 1));
  }

  function pick(arr) {
    return arr[Math.floor(rand() * arr.length)];
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function worldToCell(wx, wy) {
    return {
      gx: Math.floor(wx / CELL),
      gy: Math.floor(wy / CELL),
    };
  }

  function cellToWorld(gx, gy) {
    return { x: gx * CELL + CELL / 2, y: gy * CELL + CELL / 2 };
  }

  function buildStarterHub() {
    setPath(0, 0);
    const arms = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    for (const [dx, dy] of arms) {
      const len = randInt(5, 9);
      let x = 0;
      let y = 0;
      for (let i = 0; i < len; i++) {
        x += dx;
        y += dy;
        setPath(x, y);
        sealPerpendicular(x, y, dx, dy);
        if (i > 1 && rand() < 0.35) {
          const side = pick(DIRS.filter(([sdx, sdy]) => sdx !== -dx || sdy !== -dy));
          const branchLen = randInt(2, 5);
          let bx = x;
          let by = y;
          for (let j = 0; j < branchLen; j++) {
            bx += side[0];
            by += side[1];
            if (!isPath(bx, by)) {
              setPath(bx, by);
              sealPerpendicular(bx, by, side[0], side[1]);
            }
          }
        }
      }
    }
    for (let n = 0; n < 6; n++) {
      const keys = [...maze.keys()].filter((k) => maze.get(k) === 0);
      const start = pick(keys).split(",").map(Number);
      carveBranch(start[0], start[1], randInt(3, 7));
    }
  }

  function carveBranch(gx, gy, maxLen) {
    let x = gx;
    let y = gy;
    let dir = pick(DIRS);
    let len = maxLen;

    while (len-- > 0) {
      if (rand() < 0.28) {
        const turns = DIRS.filter(([dx, dy]) => dx !== -dir[0] || dy !== -dir[1]);
        dir = pick(turns);
      }
      const nx = x + dir[0];
      const ny = y + dir[1];
      if (isPath(nx, ny)) break;
      sealPerpendicular(x, y, dir[0], dir[1]);
      x = nx;
      y = ny;
      setPath(x, y);
      if (rand() < 0.18) {
        const fork = pick(DIRS);
        let fx = x;
        let fy = y;
        for (let f = 0; f < randInt(2, 4); f++) {
          const fdx = fork[0];
          const fdy = fork[1];
          const tx = fx + fdx;
          const ty = fy + fdy;
          if (isPath(tx, ty)) break;
          sealPerpendicular(fx, fy, fdx, fdy);
          fx = tx;
          fy = ty;
          setPath(fx, fy);
        }
      }
    }
    sealPerpendicular(x, y, dir[0], dir[1]);
  }

  function findOpenEdgesNear(pgx, pgy, radius) {
    const edges = [];
    for (const key of maze.keys()) {
      if (maze.get(key) !== 0) continue;
      const [gx, gy] = key.split(",").map(Number);
      if (Math.abs(gx - pgx) + Math.abs(gy - pgy) > radius) continue;

      for (const [nx, ny] of neighbors4(gx, gy)) {
        if (!hasCell(nx, ny)) {
          edges.push({ gx, gy, nx, ny, dist: Math.hypot(nx - pgx, ny - pgy) });
        }
      }
    }
    return edges;
  }

  function expandFromEdge(edge) {
    const { gx, gy, nx, ny } = edge;
    const dx = Math.sign(nx - gx);
    const dy = Math.sign(ny - gy);
    let x = gx;
    let y = gy;
    const len = randInt(5, 14);
    let cdx = dx;
    let cdy = dy;

    for (let i = 0; i < len; i++) {
      const nx = x + cdx;
      const ny = y + cdy;
      if (isPath(nx, ny)) break;
      sealPerpendicular(x, y, cdx, cdy);
      x = nx;
      y = ny;
      setPath(x, y);
      if (rand() < 0.32) {
        const turn = pick(DIRS.filter(([tdx, tdy]) => tdx !== -cdx || tdy !== -cdy));
        cdx = turn[0];
        cdy = turn[1];
      }
      if (rand() < 0.22) carveBranch(x, y, randInt(2, 5));
    }
    sealPerpendicular(x, y, cdx, cdy);
  }

  function expandMaze(pgx, pgy) {
    for (let wave = 0; wave < EXPAND_WAVES; wave++) {
      let edges = findOpenEdgesNear(pgx, pgy, EXPAND_AHEAD + 4);
      if (!edges.length) {
        edges = findOpenEdgesNear(pgx, pgy, EXPAND_AHEAD + 20);
      }
      if (!edges.length) return;

      edges.sort((a, b) => a.dist - b.dist);
      const near = edges.filter((e) => e.dist <= EXPAND_AHEAD);
      const pool = near.length ? near : edges;

      const usedDirs = new Set();
      let carved = 0;

      for (let i = 0; i < BRANCHES_PER_WAVE && pool.length; i++) {
        const pickIdx = Math.min(Math.floor(rand() * rand() * pool.length), pool.length - 1);
        const edge = pool.splice(pickIdx, 1)[0];
        const dirTag = Math.sign(edge.nx - edge.gx) + "," + Math.sign(edge.ny - edge.gy);
        if (usedDirs.has(dirTag) && pool.length > 2 && rand() < 0.55) continue;
        usedDirs.add(dirTag);
        expandFromEdge(edge);
        carved++;
      }

      if (!carved) expandFromEdge(pick(pool.length ? pool : edges));
    }
  }

  function ensureMazeAround(pgx, pgy) {
    let edges = findOpenEdgesNear(pgx, pgy, EXPAND_AHEAD);
    let safety = 0;
    while (edges.length > 0 && safety++ < 12) {
      expandMaze(pgx, pgy);
      edges = findOpenEdgesNear(pgx, pgy, EXPAND_AHEAD);
    }
  }

  function isWall(gx, gy) {
    if (!hasCell(gx, gy)) return true;
    return maze.get(cellKey(gx, gy)) === 1;
  }

  function findSpawn() {
    let best = null;
    let bestScore = -1;
    for (const key of maze.keys()) {
      if (maze.get(key) !== 0) continue;
      const [gx, gy] = key.split(",").map(Number);
      let openings = 0;
      for (const [nx, ny] of neighbors4(gx, gy)) {
        if (isPath(nx, ny)) openings++;
      }
      if (openings > bestScore) {
        bestScore = openings;
        best = cellToWorld(gx, gy);
      }
    }
    return best || { x: 0, y: 0 };
  }

  function resetGame() {
    maze.clear();
    explored.clear();
    score = 0;
    gameOver = false;
    buildStarterHub();
    const spawn = findSpawn();
    player.x = spawn.x;
    player.y = spawn.y;
    startX = player.x;
    startY = player.y;
    scoreEl.textContent = "0";
    exploredEl.textContent = "0";
    overlay.classList.add("hidden");
    const { gx, gy } = worldToCell(player.x, player.y);
    ensureMazeAround(gx, gy);
  }

  function pointInWall(px, py) {
    const half = PLAYER_SIZE / 2;
    const samples = [
      [px - half, py - half],
      [px + half, py - half],
      [px - half, py + half],
      [px + half, py + half],
      [px, py - half],
      [px, py + half],
      [px - half, py],
      [px + half, py],
    ];
    for (const [sx, sy] of samples) {
      const { gx, gy } = worldToCell(sx, sy);
      if (isWall(gx, gy)) return true;
    }
    return false;
  }

  function tryMove(dx, dy) {
    const nx = player.x + dx;
    const ny = player.y + dy;
    if (!pointInWall(nx, ny)) {
      player.x = nx;
      player.y = ny;
      return true;
    }
    if (!pointInWall(nx, player.y)) {
      player.x = nx;
      return true;
    }
    if (!pointInWall(player.x, ny)) {
      player.y = ny;
      return true;
    }
    return false;
  }

  function updateExplored() {
    const { gx, gy } = worldToCell(player.x, player.y);
    const key = cellKey(gx, gy);
    if (!explored.has(key)) {
      explored.add(key);
      exploredEl.textContent = String(explored.size);
    }
    score = Math.floor(Math.hypot(player.x - startX, player.y - startY) / CELL);
    scoreEl.textContent = String(score);
  }

  function update(dt) {
    if (!running || gameOver) return;

    let ix = 0;
    let iy = 0;
    if (keys["ArrowUp"] || keys["w"] || keys["W"]) iy -= 1;
    if (keys["ArrowDown"] || keys["s"] || keys["S"]) iy += 1;
    if (keys["ArrowLeft"] || keys["a"] || keys["A"]) ix -= 1;
    if (keys["ArrowRight"] || keys["d"] || keys["D"]) ix += 1;

    const len = Math.hypot(ix, iy);
    if (len > 0) {
      ix /= len;
      iy /= len;
    }

    const dx = ix * PLAYER_SPEED * dt;
    const dy = iy * PLAYER_SPEED * dt;

    if (dx !== 0 || dy !== 0) {
      tryMove(dx, dy);
      if (pointInWall(player.x, player.y)) {
        endGame();
        return;
      }
    }

    const { gx, gy } = worldToCell(player.x, player.y);
    ensureMazeAround(gx, gy);
    updateExplored();

    if (pointInWall(player.x, player.y)) endGame();
  }

  function endGame() {
    gameOver = true;
    overlay.classList.remove("hidden");
  }

  function drawCell(gx, gy, camX, camY) {
    const wx = gx * CELL;
    const wy = gy * CELL;
    const sx = wx - camX + width / 2;
    const sy = wy - camY + height / 2;

    if (sx < -CELL || sy < -CELL || sx > width + CELL || sy > height + CELL) return;

    const wall = isWall(gx, gy);
    if (wall) {
      ctx.fillStyle = "#1a2d4a";
      ctx.fillRect(sx, sy, CELL, CELL);
      ctx.strokeStyle = "rgba(45, 90, 138, 0.5)";
      ctx.lineWidth = 1;
      ctx.strokeRect(sx + 0.5, sy + 0.5, CELL - 1, CELL - 1);
    } else {
      const key = cellKey(gx, gy);
      const seen = explored.has(key);
      ctx.fillStyle = seen ? "#0f1828" : "#0a101c";
      ctx.fillRect(sx, sy, CELL, CELL);
      if (seen) {
        ctx.fillStyle = "rgba(0, 229, 160, 0.04)";
        ctx.fillRect(sx, sy, CELL, CELL);
      }
    }
  }

  function draw() {
    ctx.fillStyle = "#0a0e17";
    ctx.fillRect(0, 0, width, height);

    const camX = player.x;
    const camY = player.y;
    const { gx: pgx, gy: pgy } = worldToCell(player.x, player.y);
    const viewCellsX = Math.ceil(width / CELL / 2) + VIEW_PADDING + 2;
    const viewCellsY = Math.ceil(height / CELL / 2) + VIEW_PADDING + 2;

    for (let gy = pgy - viewCellsY; gy <= pgy + viewCellsY; gy++) {
      for (let gx = pgx - viewCellsX; gx <= pgx + viewCellsX; gx++) {
        drawCell(gx, gy, camX, camY);
      }
    }

    const px = width / 2;
    const py = height / 2;
    const half = PLAYER_SIZE / 2;

    ctx.shadowColor = "rgba(0, 229, 160, 0.6)";
    ctx.shadowBlur = 16;
    ctx.fillStyle = "#00e5a0";
    ctx.fillRect(px - half, py - half, PLAYER_SIZE, PLAYER_SIZE);
    ctx.shadowBlur = 0;

    ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
    ctx.lineWidth = 2;
    ctx.strokeRect(px - half + 1, py - half + 1, PLAYER_SIZE - 2, PLAYER_SIZE - 2);
  }

  function loop(time) {
    const dt = Math.min((time - lastTime) / 1000, 0.05);
    lastTime = time;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  window.addEventListener("keydown", (e) => {
    keys[e.key] = true;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) {
      e.preventDefault();
    }
  });

  window.addEventListener("keyup", (e) => {
    keys[e.key] = false;
  });

  window.addEventListener("resize", resize);

  restartBtn.addEventListener("click", () => {
    resetGame();
    running = true;
  });

  startBtn.addEventListener("click", () => {
    startScreen.classList.add("hidden");
    resetGame();
    running = true;
  });

  resize();
  requestAnimationFrame(loop);
})();
