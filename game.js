const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const overlay = document.getElementById("overlay");
const startBtn = document.getElementById("startBtn");
const respawnBtn = document.getElementById("respawnBtn");
const menuBtn = document.getElementById("menuBtn");
const playerNameInput = document.getElementById("playerName");
const roomInput = document.getElementById("roomInput");
const statusMsg = document.getElementById("statusMsg");

const distanceVal = document.getElementById("distanceVal");
const fuelBar = document.getElementById("fuelBar");
const coinVal = document.getElementById("coinVal");
const roomCodeDisplay = document.getElementById("roomCodeDisplay");
const playerCount = document.getElementById("playerCount");

const brakeBtn = document.getElementById("brakeBtn");
const gasBtn = document.getElementById("gasBtn");
const swatches = document.querySelectorAll(".color-swatch");

let width = 0;
let height = 0;
function resize() {
  width = canvas.width = window.innerWidth;
  height = canvas.height = window.innerHeight;
}
window.addEventListener("resize", resize);
resize();

// Game state
const terrain = new Terrain(42);
const car = new CarPhysics(terrain);
const network = new NetworkManager();

let selectedColor = "#ef4444";
let playerName = "Racer";
let running = false;
let cameraX = 0;
let collectedPickups = new Set();
let lastTime = performance.now();

const input = { gas: false, brake: false };

// Color picker
swatches.forEach((btn) => {
  btn.addEventListener("click", () => {
    swatches.forEach((s) => s.classList.remove("active"));
    btn.classList.add("active");
    selectedColor = btn.dataset.color;
  });
});

// Keyboard controls
window.addEventListener("keydown", (e) => {
  if (e.code === "ArrowRight" || e.code === "KeyD") input.gas = true;
  if (e.code === "ArrowLeft" || e.code === "KeyA") input.brake = true;
  if (e.code === "KeyR" && running) restartRace();
});

window.addEventListener("keyup", (e) => {
  if (e.code === "ArrowRight" || e.code === "KeyD") input.gas = false;
  if (e.code === "ArrowLeft" || e.code === "KeyA") input.brake = false;
});

// Touch / Mouse pedal controls
function bindPedal(btn, key) {
  const down = (e) => { e.preventDefault(); input[key] = true; btn.classList.add("active"); };
  const up = (e) => { e.preventDefault(); input[key] = false; btn.classList.remove("active"); };
  btn.addEventListener("pointerdown", down);
  btn.addEventListener("pointerup", up);
  btn.addEventListener("pointerleave", up);
  btn.addEventListener("pointercancel", up);
}
bindPedal(gasBtn, "gas");
bindPedal(brakeBtn, "brake");

function stringToSeed(str) {
  if (!str) return 42;
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) % 100000;
  }
  return hash || 42;
}

function restartRace() {
  car.reset();
  collectedPickups.clear();
  overlay.classList.add("hidden");
  running = true;
}

startBtn.addEventListener("click", () => {
  playerName = playerNameInput.value.trim() || "Racer";
  const roomCode = roomInput.value.trim().toUpperCase();

  terrain.setSeed(stringToSeed(roomCode));
  network.connect(roomCode, playerName, selectedColor);

  roomCodeDisplay.textContent = roomCode || "OFFLINE";
  respawnBtn.classList.remove("hidden");
  restartRace();
});

respawnBtn.addEventListener("click", restartRace);

menuBtn.addEventListener("click", () => {
  overlay.classList.remove("hidden");
});

window.addEventListener("beforeunload", () => network.disconnect());

function drawSky() {
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, "#38bdf8");
  grad.addColorStop(0.65, "#bae6fd");
  grad.addColorStop(1, "#e0f2fe");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Simple parallax mountains
  ctx.fillStyle = "rgba(148, 163, 184, 0.35)";
  ctx.beginPath();
  ctx.moveTo(0, height);
  for (let sx = 0; sx <= width + 40; sx += 40) {
    const worldX = sx + cameraX * 0.15;
    const y = height * 0.55 - Math.sin(worldX * 0.004) * 55 - Math.cos(worldX * 0.009) * 28;
    ctx.lineTo(sx, y);
  }
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();
}

function drawTerrain() {
  const startX = cameraX - 60;
  const endX = cameraX + width + 60;
  const step = 18;

  ctx.beginPath();
  ctx.moveTo(-60, height + 20);
  for (let x = startX; x <= endX; x += step) {
    ctx.lineTo(x - cameraX, terrain.getHeight(x));
  }
  ctx.lineTo(width + 60, height + 20);
  ctx.closePath();
  ctx.fillStyle = "#78350f";
  ctx.fill();

  // Grass top strip
  ctx.beginPath();
  for (let x = startX; x <= endX; x += step) {
    const sx = x - cameraX;
    const sy = terrain.getHeight(x);
    if (x === startX) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.lineWidth = 10;
  ctx.strokeStyle = "#16a34a";
  ctx.stroke();
}

function drawPickups() {
  const pickups = terrain.getPickupsInRange(cameraX - 80, cameraX + width + 80);
  for (const item of pickups) {
    if (collectedPickups.has(item.id)) continue;

    // Collect check
    const dx = car.x - item.x;
    const dy = car.y - item.y;
    if (running && dx * dx + dy * dy < 42 * 42) {
      collectedPickups.add(item.id);
      if (item.type === "coin") car.coins += 5;
      if (item.type === "fuel") car.fuel = Math.min(100, car.fuel + 35);
      continue;
    }

    const sx = item.x - cameraX;
    if (item.type === "coin") {
      ctx.beginPath();
      ctx.arc(sx, item.y, 12, 0, Math.PI * 2);
      ctx.fillStyle = "#facc15";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#ca8a04";
      ctx.stroke();
    } else {
      ctx.fillStyle = "#dc2626";
      ctx.fillRect(sx - 11, item.y - 14, 22, 26);
      ctx.fillStyle = "#fef08a";
      ctx.fillRect(sx - 6, item.y - 6, 12, 10);
    }
  }
}

function drawWheel(x, y, radius, rotation) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#1e293b";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#64748b";
  ctx.stroke();

  // Spokes
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-radius + 4, 0);
  ctx.lineTo(radius - 4, 0);
  ctx.moveTo(0, -radius + 4);
  ctx.lineTo(0, radius - 4);
  ctx.stroke();
  ctx.restore();
}

function drawCar(state, isGhost = false) {
  const sx = state.x - cameraX;
  const sy = state.y;

  ctx.save();
  if (isGhost) ctx.globalAlpha = 0.65;
  ctx.translate(sx, sy);
  ctx.rotate(state.angle);

  // Chassis
  ctx.fillStyle = state.color || "#ef4444";
  ctx.beginPath();
  ctx.roundRect(-38, -18, 76, 24, 8);
  ctx.fill();

  // Cabin
  ctx.fillStyle = "#e2e8f0";
  ctx.beginPath();
  ctx.roundRect(-16, -34, 34, 18, 6);
  ctx.fill();

  // Wheels
  drawWheel(-26, 12, 15, state.wheelRotation || 0);
  drawWheel(26, 12, 15, state.wheelRotation || 0);

  ctx.restore();

  // Name tag
  if (state.name) {
    ctx.fillStyle = "rgba(15, 23, 42, 0.75)";
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(state.name, sx, sy - 46);
  }
}

function updateHUD(peers) {
  distanceVal.textContent = `${car.distance} m`;
  fuelBar.style.width = `${car.fuel}%`;
  coinVal.textContent = car.coins;
  playerCount.textContent = 1 + peers.length;
}

function loop(now) {
  const dt = Math.min(0.04, (now - lastTime) / 1000);
  lastTime = now;

  if (running) {
    car.update(dt, input);
    cameraX += (car.x - width * 0.28 - cameraX) * Math.min(1, dt * 8);

    network.broadcastState({
      name: playerName,
      color: selectedColor,
      x: car.x,
      y: car.y,
      angle: car.angle,
      wheelRotation: car.wheelRotation,
      distance: car.distance,
      crashed: car.crashed
    });

    if (car.crashed && car.crashTimer > 1.2) {
      statusMsg.textContent = car.fuel <= 0 ? "Out of fuel! Click Restart to try again." : "You flipped! Click Restart to try again.";
      overlay.classList.remove("hidden");
      running = false;
    }
  }

  const peers = network.getActivePeers();
  drawSky();
  drawTerrain();
  drawPickups();

  for (const peer of peers) {
    drawCar(peer, true);
  }
  drawCar({
    name: playerName,
    color: selectedColor,
    x: car.x,
    y: car.y,
    angle: car.angle,
    wheelRotation: car.wheelRotation
  }, false);

  updateHUD(peers);
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
