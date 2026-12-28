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

// Supported car color palette
const CAR_COLORS = [
  "#ef4444", "#3b82f6", "#10b981", "#f59e0b", "#8b5cf6",
  "#ec4899", "#06b6d4", "#f97316", "#84cc16"
];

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

let selectedColor = CAR_COLORS[0];
let playerName = "Racer";
let running = false;
let cameraX = 0;
let collectedPickups = new Set();
let lastTime = performance.now();

const input = { gas: false, brake: false };

// Show network transport/fallback status
network.onStatusChange = ({ message }) => {
  if (statusMsg && message) statusMsg.textContent = message;
};

// Color picker
swatches.forEach((btn) => {
  btn.addEventListener("click", () => {
    swatches.forEach((s) => s.classList.remove("active"));
    btn.classList.add("active");
    selectedColor = btn.dataset.color || CAR_COLORS[0];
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
      if (item.type === "fuel") car.fuel = Math.min(100, car.fuel + 55); // Increased fuel refill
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

  // Tire tread
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#0f172a";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#334155";
  ctx.stroke();

  // Inner alloy rim
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.58, 0, Math.PI * 2);
  ctx.fillStyle = "#94a3b8";
  ctx.fill();

  // Spokes
  ctx.strokeStyle = "#f8fafc";
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * -(radius * 0.55), Math.sin(a) * -(radius * 0.55));
    ctx.lineTo(Math.cos(a) * (radius * 0.55), Math.sin(a) * (radius * 0.55));
    ctx.stroke();
  }

  // Center hubcap
  ctx.beginPath();
  ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
  ctx.fillStyle = "#0f172a";
  ctx.fill();
  ctx.restore();
}

function drawFreeForTalkLogo(x, y) {
  ctx.save();
  ctx.translate(x, y);

  // Logo badge background
  ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(-24, -7, 48, 14, 4);
  ctx.fill();
  ctx.stroke();

  // Mini speech bubble icon
  ctx.fillStyle = "#0ea5e9";
  ctx.beginPath();
  ctx.arc(-18, -0.5, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-20, 2.5);
  ctx.lineTo(-21, 5);
  ctx.lineTo(-17, 3);
  ctx.closePath();
  ctx.fill();

  // Brand text
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 6.5px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("FreeForTalk", -12, 0.5);

  ctx.restore();
}

function drawCar(state, isGhost = false) {
  const sx = state.x - cameraX;
  const sy = state.y;
  const bodyColor = state.color || "#ef4444";

  ctx.save();
  if (isGhost) ctx.globalAlpha = 0.65;
  ctx.translate(sx, sy);
  ctx.rotate(state.angle);

  // Exhaust pipe
  ctx.fillStyle = "#475569";
  ctx.fillRect(-46, -2, 10, 5);

  // Rear sporty spoiler
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(-38, -28, 6, 12);
  ctx.beginPath();
  ctx.roundRect(-44, -31, 16, 4, 2);
  ctx.fill();

  // Soft headlight beam
  if (!isGhost) {
    const beam = ctx.createLinearGradient(40, -10, 105, -10);
    beam.addColorStop(0, "rgba(254, 240, 138, 0.35)");
    beam.addColorStop(1, "rgba(254, 240, 138, 0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(40, -14);
    ctx.lineTo(105, -26);
    ctx.lineTo(105, 4);
    ctx.lineTo(40, -5);
    ctx.closePath();
    ctx.fill();
  }

  // Main chassis (metallic sporty silhouette)
  const bodyGrad = ctx.createLinearGradient(0, -24, 0, 10);
  bodyGrad.addColorStop(0, bodyColor);
  bodyGrad.addColorStop(1, "#0f172a");
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-40, 6);
  ctx.lineTo(-40, -14);
  ctx.quadraticCurveTo(-36, -22, -22, -22);
  ctx.lineTo(18, -20);
  ctx.quadraticCurveTo(38, -18, 42, -6);
  ctx.lineTo(42, 6);
  ctx.closePath();
  ctx.fill();

  // Glossy racing stripe
  ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
  ctx.fillRect(-36, -15, 74, 3);

  // Tinted cabin / windshield
  ctx.fillStyle = "#1e293b";
  ctx.beginPath();
  ctx.moveTo(-22, -20);
  ctx.lineTo(-10, -35);
  ctx.lineTo(14, -35);
  ctx.lineTo(24, -20);
  ctx.closePath();
  ctx.fill();

  // Glass reflection highlight
  ctx.fillStyle = "rgba(186, 230, 253, 0.45)";
  ctx.beginPath();
  ctx.moveTo(-8, -32);
  ctx.lineTo(12, -32);
  ctx.lineTo(19, -22);
  ctx.lineTo(-16, -22);
  ctx.closePath();
  ctx.fill();

  // Headlight & tail light
  ctx.fillStyle = "#fef08a";
  ctx.beginPath();
  ctx.roundRect(36, -12, 6, 5, 2);
  ctx.fill();

  ctx.fillStyle = "#ef4444";
  ctx.beginPath();
  ctx.roundRect(-41, -13, 4, 6, 2);
  ctx.fill();

  // FreeForTalk logo on car door
  drawFreeForTalkLogo(0, -6);

  // Wheels
  drawWheel(-26, 11, 15.5, state.wheelRotation || 0);
  drawWheel(26, 11, 15.5, state.wheelRotation || 0);

  ctx.restore();

  // Name tag
  if (state.name) {
    ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(state.name, sx, sy - 48);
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
