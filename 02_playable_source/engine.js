// LumenBounce 棱光弹珠 - Deterministic Casual Optical Reflection Puzzle Engine (Pure ES2022, Zero External Dependencies)
export const ENGINE_VERSION = "v1.0.0";
export const COLS = 6;
export const ROWS = 5;

export const RUN_SCENARIOS = [
  { run_id: "run_01", name: "新手折射通关", scenario_type: "onboarding_clear", seed: 1669501, shots: 56, target_waves: 7, boost_avail: false },
  { run_id: "run_02", name: "多镜连射高分", scenario_type: "multi_mirror_combo", seed: 1669502, shots: 58, target_waves: 7, boost_avail: false },
  { run_id: "run_03", name: "弹珠耗尽失败", scenario_type: "shots_depleted_fail", seed: 1669503, shots: 18, target_waves: 7, boost_avail: false },
  { run_id: "run_04", name: "边界误射恢复", scenario_type: "invalid_shot_recovery", seed: 1669504, shots: 56, target_waves: 7, boost_avail: false },
  { run_id: "run_05", name: "棱镜加倍冲刺", scenario_type: "prism_boost_rush", seed: 1669505, shots: 56, target_waves: 7, boost_avail: true },
  { run_id: "run_06", name: "镜面预调连击", scenario_type: "mirror_setup_combo", seed: 1669506, shots: 56, target_waves: 7, boost_avail: false },
  { run_id: "run_07", name: "残弹绝杀翻盘", scenario_type: "last_shot_clutch", seed: 1669507, shots: 45, target_waves: 7, boost_avail: true },
  { run_id: "run_08", name: "撤回重排探索", scenario_type: "undo_replan_clear", seed: 1669508, shots: 56, target_waves: 7, boost_avail: false },
  { run_id: "run_09", name: "对角镜像清屏", scenario_type: "diagonal_sweep", seed: 1669509, shots: 58, target_waves: 7, boost_avail: false },
  { run_id: "run_10", name: "三星最优速通", scenario_type: "optimal_speedrun", seed: 1669510, shots: 60, target_waves: 7, boost_avail: true },
];

function fnv1aHex(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class LumenBounceEngine {
  constructor(scenario = RUN_SCENARIOS[0]) {
    this.reset(scenario);
  }

  reset(scenario) {
    this.scenario = typeof scenario === "string"
      ? RUN_SCENARIOS.find((s) => s.run_id === scenario) || RUN_SCENARIOS[0]
      : scenario;
    this.rng = mulberry32(this.scenario.seed);
    this.shotsLeft = this.scenario.shots;
    this.wave = 1;
    this.targetWaves = this.scenario.target_waves;
    this.score = 0;
    this.combo = 0;
    this.boostLeft = 0;
    this.status = "playing";
    this.stepCount = 0;
    this.lastOutcomeFlag = "init";
    this.lastRayPath = [];
    this.mirrorUndoStack = [];
    this._spawnWave();
    return this.getSnapshot();
  }

  _spawnWave() {
    this.grid = Array(COLS * ROWS).fill(null);
    // Place 2 mirrors on row 2 and 6-7 crystals across rows 0-1
    this.grid[2 * COLS + 1] = { kind: "mirror", dir: "/" };
    this.grid[2 * COLS + 4] = { kind: "mirror", dir: "\\" };
    const colors = ["R", "B", "G"];
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < COLS; c++) {
        if ((r + c + this.wave) % 2 === 0 || (r === 0 && c % 3 === 1)) {
          const color = colors[Math.floor(this.rng() * colors.length)];
          this.grid[r * COLS + c] = { kind: "crystal", color, hp: 1 };
        }
      }
    }
  }

  _crystalsLeft() {
    return this.grid.filter((x) => x && x.kind === "crystal").length;
  }

  applyInput(ev) {
    const scoreBefore = this.score;
    this.stepCount += 1;
    this.lastRayPath = [];
    let flag = "noop";

    if (this.status !== "playing") {
      this.lastOutcomeFlag = this.status;
      return this._res(scoreBefore, this.status);
    }

    const a = ev || {};
    const boost = this.boostLeft > 0 ? 2 : 1;

    switch (a.type) {
      case "rotate_mirror": {
        const idx = a.cell;
        if (!Number.isInteger(idx) || idx < 0 || idx >= this.grid.length || !this.grid[idx] || this.grid[idx].kind !== "mirror") {
          flag = "invalid_mirror_cell";
          break;
        }
        this.mirrorUndoStack.push({ cell: idx, prevDir: this.grid[idx].dir });
        this.grid[idx].dir = this.grid[idx].dir === "/" ? "\\" : "/";
        this.score += 10;
        flag = `mirror_rotated_${this.grid[idx].dir === "/" ? "slash" : "backslash"}`;
        break;
      }

      case "undo_mirror": {
        if (this.mirrorUndoStack.length === 0) {
          flag = "undo_empty_noop";
          break;
        }
        const prev = this.mirrorUndoStack.pop();
        if (this.grid[prev.cell] && this.grid[prev.cell].kind === "mirror") {
          this.grid[prev.cell].dir = prev.prevDir;
        }
        flag = "mirror_undone";
        break;
      }

      case "use_prism_boost": {
        if (!this.scenario.boost_avail) { flag = "boost_unavailable"; break; }
        this.boostLeft = 6;
        flag = "prism_boost_active";
        break;
      }

      case "fire_orb": {
        const col = a.col;
        const dxInit = a.dx ?? 0;
        if (!Number.isInteger(col) || col < 0 || col >= COLS || ![-1, 0, 1].includes(dxInit)) {
          flag = "invalid_aim_blocked";
          break;
        }
        if (this.shotsLeft <= 0) {
          flag = "no_shots_left";
          break;
        }
        this.shotsLeft -= 1;
        let x = col;
        let y = ROWS - 1;
        let dx = dxInit;
        let dy = -1;
        let hits = 0;

        for (let step = 0; step < 18; step++) {
          this.lastRayPath.push([x, y]);
          const idx = y * COLS + x;
          const cell = this.grid[idx];
          if (cell && cell.kind === "crystal") {
            this.grid[idx] = null;
            hits += 1;
          } else if (cell && cell.kind === "mirror") {
            if (cell.dir === "/") { const ndx = -dy; const ndy = -dx; dx = ndx; dy = ndy; }
            else { const ndx = dy; const ndy = dx; dx = ndx; dy = ndy; }
          }
          let nx = x + dx;
          let ny = y + dy;
          if (nx < 0 || nx >= COLS) { dx = -dx; nx = x + dx; }
          if (ny < 0 || ny >= ROWS) break;
          x = nx; y = ny;
        }

        if (hits > 0) {
          this.combo += 1;
          this.score += hits * 120 * Math.min(4, this.combo) * boost;
          if (this.boostLeft > 0) this.boostLeft -= 1;
          flag = `hit_${hits}_crystals`;
        } else {
          this.combo = 0;
          flag = "shot_missed";
        }

        if (this._crystalsLeft() === 0) {
          if (this.wave >= this.targetWaves) {
            this.status = "victory";
            this.score += 500 + this.shotsLeft * 30;
            flag = "victory";
          } else {
            this.wave += 1;
            this.score += 300;
            this._spawnWave();
            flag = `wave_${this.wave}_started`;
          }
        } else if (this.shotsLeft <= 0) {
          this.status = "defeat";
          flag = "shots_depleted_defeat";
        }
        break;
      }

      default:
        flag = "unknown_input";
        break;
    }

    this.lastOutcomeFlag = flag;
    return this._res(scoreBefore, flag);
  }

  _res(scoreBefore, flag) {
    const snap = this.getSnapshot();
    return {
      score_before: scoreBefore,
      score_after: snap.score,
      reward_delta: snap.score - scoreBefore,
      outcome_flag: flag,
      state_hash: snap.state_hash,
      shots_left: snap.shots_left,
      wave: snap.wave,
      crystals_left: snap.crystals_left,
      combo: snap.combo,
      status: snap.status,
      snapshot: snap,
    };
  }

  getSnapshot() {
    const sig = JSON.stringify({
      g: this.grid, sh: this.shotsLeft, w: this.wave, sc: this.score,
      cb: this.combo, bl: this.boostLeft, st: this.status,
    });
    return {
      run_id: this.scenario.run_id,
      seed: this.scenario.seed,
      step: this.stepCount,
      shots_left: this.shotsLeft,
      wave: this.wave,
      target_waves: this.targetWaves,
      crystals_left: this._crystalsLeft(),
      score: this.score,
      combo: this.combo,
      boost_left: this.boostLeft,
      status: this.status,
      last_outcome_flag: this.lastOutcomeFlag,
      last_ray_path: this.lastRayPath,
      grid: this.grid.map((x) => (x ? { ...x } : null)),
      state_hash: fnv1aHex(sig),
    };
  }
}
