import { LumenBounceEngine, RUN_SCENARIOS, COLS, ROWS } from "./engine.js";

const canvas = document.getElementById("stage");
const ctx = canvas.getContext("2d");
const runSelect = document.getElementById("run-select");
const info = document.getElementById("info");
const engine = new LumenBounceEngine(RUN_SCENARIOS[0]);

const CRYST = { R: "#f43f5e", B: "#38bdf8", G: "#34d399" };

function render(meta = {}) {
  const st = engine.getSnapshot();
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Header telemetry
  ctx.fillStyle = "#141c34";
  ctx.fillRect(0, 0, canvas.width, 60);
  ctx.fillStyle = "#d8b4fe";
  ctx.font = "bold 15px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`LumenBounce | ${st.run_id} (${engine.scenario.name})`, 16, 24);
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "12px monospace";
  const tsTxt = meta.timestamp_ms !== undefined ? `t=${meta.timestamp_ms}ms` : `step=${st.step}`;
  ctx.fillText(`${tsTxt} | Score:${st.score} | Wave:${st.wave}/${st.target_waves} | Shots:${st.shots_left} | Crystals:${st.crystals_left} | Hash:${st.state_hash}`, 16, 46);

  const sx = 64, sy = 76, cw = 84, ch = 58, gap = 6;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const x = sx + c * (cw + gap);
      const y = sy + r * (ch + gap);
      const cell = st.grid[r * COLS + c];
      ctx.fillStyle = "#111930";
      ctx.fillRect(x, y, cw, ch);
      ctx.strokeStyle = "#26365e";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, cw, ch);

      if (cell && cell.kind === "crystal") {
        ctx.fillStyle = CRYST[cell.color] || "#f43f5e";
        ctx.beginPath();
        ctx.moveTo(x + cw / 2, y + 8);
        ctx.lineTo(x + cw - 14, y + ch / 2);
        ctx.lineTo(x + cw / 2, y + ch - 8);
        ctx.lineTo(x + 14, y + ch / 2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#090d1a";
        ctx.font = "bold 12px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(cell.color, x + cw / 2, y + ch / 2 + 4);
      } else if (cell && cell.kind === "mirror") {
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 4;
        ctx.beginPath();
        if (cell.dir === "/") { ctx.moveTo(x + 18, y + ch - 12); ctx.lineTo(x + cw - 18, y + 12); }
        else { ctx.moveTo(x + 18, y + 12); ctx.lineTo(x + cw - 18, y + ch - 12); }
        ctx.stroke();
      }
    }
  }

  // Draw laser ray path if fired
  if (st.last_ray_path && st.last_ray_path.length >= 2) {
    ctx.strokeStyle = "#f0abfc";
    ctx.lineWidth = 3;
    ctx.beginPath();
    st.last_ray_path.forEach(([cx, cy], idx) => {
      const px = sx + cx * (cw + gap) + cw / 2;
      const py = sy + cy * (ch + gap) + ch / 2;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }

  if (st.status === "victory" || st.status === "defeat") {
    ctx.fillStyle = st.status === "victory" ? "rgba(6,78,59,0.9)" : "rgba(127,29,29,0.9)";
    ctx.fillRect(145, 195, 350, 68);
    ctx.strokeStyle = st.status === "victory" ? "#34d399" : "#f87171";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(145, 195, 350, 68);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 20px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(st.status === "victory" ? `VICTORY · Score ${st.score}` : `DEFEAT · Out of Orbs`, 320, 236);
  }

  document.getElementById("hud-run").textContent = st.run_id;
  document.getElementById("hud-score").textContent = String(st.score);
  document.getElementById("hud-wave").textContent = `${st.wave}/${st.target_waves}`;
  document.getElementById("hud-shots").textContent = String(st.shots_left);
  document.getElementById("hud-combo").textContent = `x${Math.max(1, st.combo)}`;
  document.getElementById("hud-status").textContent = st.status;
  info.textContent = `状态=${st.status} | 哈希=${st.state_hash} | 结果=${st.last_outcome_flag}`;
}

for (const sc of RUN_SCENARIOS) {
  const opt = document.createElement("option");
  opt.value = sc.run_id;
  opt.textContent = `${sc.run_id} · ${sc.name}`;
  runSelect.appendChild(opt);
}
runSelect.addEventListener("change", () => { engine.reset(runSelect.value); render(); });
document.getElementById("btn-fire").addEventListener("click", () => { engine.applyInput({ type: "fire_orb", col: 2, dx: 0 }); render(); });
document.getElementById("btn-rot1").addEventListener("click", () => { engine.applyInput({ type: "rotate_mirror", cell: 13 }); render(); });
document.getElementById("btn-rot2").addEventListener("click", () => { engine.applyInput({ type: "rotate_mirror", cell: 16 }); render(); });
document.getElementById("btn-undo").addEventListener("click", () => { engine.applyInput({ type: "undo_mirror" }); render(); });
document.getElementById("btn-boost").addEventListener("click", () => { engine.applyInput({ type: "use_prism_boost" }); render(); });

window.__LUMEN__ = {
  reset: (runId) => { const s = engine.reset(runId); runSelect.value = s.run_id; render({ timestamp_ms: 0 }); return s; },
  step: (ev, ts) => { const r = engine.applyInput(ev); render({ timestamp_ms: ts }); return r; },
  capturePngDataUrl: () => canvas.toDataURL("image/png"),
  getSnapshot: () => engine.getSnapshot(),
};
render({ timestamp_ms: 0 });
