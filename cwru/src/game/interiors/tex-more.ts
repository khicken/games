// Extra interior textures: floors (plank carpet, terrazzo, concrete), brick, wood slats, the daylight view behind
// curtain walls, and the "art" atlas (murals, screens, doors). Drawn once, like everything in interiors-tex.ts.
import { face } from "../type";

type G = CanvasRenderingContext2D;
type R = () => number;

/** Charcoal and tan plank carpet (Kelvin Smith Library, and any carpet-tile floor). Tinted by vertex colour. */
export function drawStripe(g: G, s: number, r: R) {
  const n = 8, h = s / n;
  const tones = ["#6f6a66", "#837c74", "#5c5956", "#8f8578", "#767069", "#a3988a"];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < 2; j++) {
      g.fillStyle = tones[Math.floor(r() * tones.length)];
      const x = ((j + (i % 2) * 0.5) * s) / 2;
      g.fillRect(x, i * h, s / 2, h);
      if (x + s / 2 > s) g.fillRect(x - s, i * h, s / 2, h);
      for (let k = 0; k < 7; k++) {
        g.fillStyle = r() < 0.5 ? "rgba(255,245,225,0.10)" : "rgba(0,0,0,0.12)";
        g.fillRect(x, i * h + r() * h, s / 2, 1 + r() * 3);
      }
    }
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = r() < 0.5 ? "rgba(0,0,0,0.10)" : "rgba(255,255,255,0.07)";
    g.fillRect(r() * s, r() * s, 2, 2);
  }
}

// terrazzo: marble chips in a cement matrix, zinc divider strips on a 1.5 m grid, and duller worn patches
export function drawTerrazzo(g: G, s: number, r: R) {
  g.fillStyle = "#e6e2da";
  g.fillRect(0, 0, s, s);
  const cs = ["#cfc9be", "#f6f3ee", "#b9b2a6", "#a8a39b", "#d8d0c2", "#8f8a82"];
  for (let i = 0; i < 5200; i++) {
    g.fillStyle = cs[(r() * cs.length) | 0];
    const w = 1 + r() * 4;
    g.fillRect(r() * s, r() * s, w, w * (0.6 + r() * 0.7));
  }
  // polish is uneven: soft light and dull blotches that tile
  for (let i = 0; i < 14; i++) {
    const x = r() * s, y = r() * s, q = s * (0.1 + r() * 0.25);
    for (const ox of [-s, 0, s])
      for (const oy of [-s, 0, s]) {
        const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, q);
        gr.addColorStop(0, i % 3 ? "rgba(90,84,74,0.07)" : "rgba(255,255,255,0.09)");
        gr.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = gr;
        g.fillRect(x + ox - q, y + oy - q, q * 2, q * 2);
      }
  }
  g.fillStyle = "#9c9890";
  g.fillRect(0, 0, s, 1.5);
  g.fillRect(0, 0, 1.5, s);
}

export function drawConcrete(g: G, s: number, r: R) {
  g.fillStyle = "#c9c7c2";
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 60; i++) {
    const x = r() * s, y = r() * s, q = s * (0.06 + r() * 0.16);
    for (const ox of [-s, 0, s])
      for (const oy of [-s, 0, s]) {
        const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, q);
        gr.addColorStop(0, i % 2 ? "rgba(255,255,255,0.05)" : "rgba(70,66,60,0.035)");
        gr.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = gr;
        g.fillRect(x + ox - q, y + oy - q, q * 2, q * 2);
      }
  }
  for (let i = 0; i < 2500; i++) {
    g.fillStyle = `rgba(0,0,0,${0.08 * r()})`;
    g.fillRect(r() * s, r() * s, 2, 2);
  }
  g.fillStyle = "rgba(60,58,54,0.35)"; // saw-cut joint
  g.fillRect(0, 0, s, 2);
  g.fillRect(0, 0, 2, s);
}

export function drawBrick(g: G, s: number, r: R) {
  g.fillStyle = "#f2efe9";
  g.fillRect(0, 0, s, s);
  const rows = 16, h = s / rows, w = s / 5;
  for (let i = 0; i < rows; i++)
    for (let j = -1; j < 5; j++) {
      const v = 0.82 + r() * 0.3;
      g.fillStyle = `rgb(${Math.round(205 * v)},${Math.round(198 * v)},${Math.round(194 * v)})`;
      const x = (j + (i % 2) * 0.5) * w;
      g.fillRect(x + 2, i * h + 2, w - 4, h - 4);
      if (x + w > s) g.fillRect(x - s + 2, i * h + 2, w - 4, h - 4);
    }
}

export function drawSlat(g: G, s: number, r: R) {
  const n = 12, w = s / n;
  for (let i = 0; i < n; i++) {
    const v = 0.9 + r() * 0.2;
    g.fillStyle = `rgb(${Math.round(214 * v)},${Math.round(206 * v)},${Math.round(198 * v)})`;
    g.fillRect(i * w, 0, w, s);
    g.strokeStyle = "rgba(90,50,20,0.16)";
    for (let k = 0; k < 4; k++) {
      const x = i * w + r() * w;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + (r() - 0.5) * 6, s);
      g.stroke();
    }
    g.fillStyle = "rgba(40,20,8,0.5)";
    g.fillRect(i * w, 0, 3, s);
  }
}

/** Daylight over campus: lawn, trees, brick, sky. Wraps in u; the horizon sits at v = VIEW_HORIZON. */
export const VIEW_HORIZON = 0.3;
export function drawView(g: G, s: number, r: R) {
  const hy = s * (1 - VIEW_HORIZON);
  const sky = g.createLinearGradient(0, 0, 0, hy);
  sky.addColorStop(0, "#8fbfe8");
  sky.addColorStop(1, "#dcebf4");
  g.fillStyle = sky;
  g.fillRect(0, 0, s, hy);
  g.fillStyle = "rgba(255,255,255,0.5)";
  for (let i = 0; i < 26; i++) {
    const x = r() * s, y = s * (0.05 + r() * 0.4), w = s * (0.04 + r() * 0.07);
    for (const o of [-s, 0, s]) {
      g.beginPath();
      g.ellipse(x + o, y, w, w * 0.22, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  // buildings
  const walls = ["#b98a6c", "#a9765a", "#cbb9a0", "#c4a284"];
  for (let i = 0; i < 6; i++) {
    const x = ((i + 0.2) * s) / 6, w = s * (0.08 + r() * 0.05), h = s * (0.11 + r() * 0.12);
    g.fillStyle = walls[i % 4];
    g.fillRect(x, hy - h, w, h + 6);
    g.fillStyle = "rgba(60,60,66,0.8)";
    g.fillRect(x - 4, hy - h - 8, w + 8, 9);
    g.fillStyle = "rgba(48,60,74,0.75)";
    for (let a = 0; a < 5; a++) for (let b = 0; b < 4; b++) g.fillRect(x + (w * (a + 0.25)) / 5, hy - h + (h * (b + 0.2)) / 4, w / 11, h / 8);
  }
  for (let i = 0; i < 80; i++) {
    const x = r() * s, q = s * (0.02 + r() * 0.035), y = hy - q * (0.6 + r() * 1.4);
    g.fillStyle = ["#6d9656", "#7ea563", "#5c8549", "#8bb06c"][i % 4];
    for (const o of [-s, 0, s]) {
      g.beginPath();
      g.arc(x + o, y, q, 0, Math.PI * 2);
      g.fill();
    }
  }
  const lawn = g.createLinearGradient(0, hy, 0, s);
  lawn.addColorStop(0, "#86ab63");
  lawn.addColorStop(0.5, "#9dbb78");
  lawn.addColorStop(0.62, "#cfc9bd");
  lawn.addColorStop(1, "#d8d3c8");
  g.fillStyle = lawn;
  g.fillRect(0, hy, s, s - hy);
}

// ---- 4x4 atlas: 0 zigzag mural, 1 video wall, 2 photo banner, 3 menu screens, 4 triangles, 5 lancet glass,
// 6 poster, 7 CAD screen, 8 scope, 9 wood door, 10 lift doors, 11 pennant, 12 portrait, 13 wide screen, 14 clock,
// 15 lattice (perforated gold)
export function drawArt(g: G, s: number, r: R) {
  const c = s / 4;
  const cell = (i: number, f: (w: number) => void) => {
    g.save();
    g.translate((i % 4) * c, Math.floor(i / 4) * c);
    g.beginPath();
    g.rect(0, 0, c, c);
    g.clip();
    f(c);
    g.restore();
  };
  cell(0, (w) => {
    const cs = ["#c8352c", "#f4f1ea", "#22375f", "#e8b53a", "#f4f1ea", "#c8352c", "#1d2d52", "#e2912e"];
    const n = 16;
    for (let k = -4; k < n + 6; k++) {
      g.fillStyle = cs[((k % cs.length) + cs.length) % cs.length];
      const y = (k * w) / n, h = w / n + 1, dy = w * 0.2;
      g.beginPath();
      for (let i = 0; i <= 4; i++) g.lineTo((i * w) / 4, y + (i % 2 ? dy : 0));
      for (let i = 4; i >= 0; i--) g.lineTo((i * w) / 4, y + h + (i % 2 ? dy : 0));
      g.fill();
    }
  });
  cell(1, (w) => {
    const gr = g.createLinearGradient(0, 0, w, w);
    gr.addColorStop(0, "#1c5f9e");
    gr.addColorStop(1, "#0a304e");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, w);
    g.fillStyle = "#ffffff";
    g.textAlign = "center";
    g.font = `bold ${w * 0.13}px ${face("head")}`;
    g.fillText("WELCOME", w / 2, w * 0.42);
    g.font = `${w * 0.075}px ${face("ui")}`;
    g.fillText("to Tinkham Veale", w / 2, w * 0.56);
    g.fillStyle = "#f2c14e";
    g.fillRect(w * 0.3, w * 0.64, w * 0.4, w * 0.015);
    g.fillStyle = "rgba(0,0,0,0.75)";
    for (let k = 1; k < 4; k++) {
      g.fillRect((k * w) / 4 - 1, 0, 2, w);
      g.fillRect(0, (k * w) / 4 - 1, w, 2);
    }
  });
  cell(2, (w) => {
    const gr = g.createLinearGradient(0, 0, 0, w);
    gr.addColorStop(0, "#c4552b");
    gr.addColorStop(1, "#8d3a1f");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, w);
    g.fillStyle = "#55504c";
    g.fillRect(0, w * 0.58, w, w * 0.42);
    g.fillStyle = "rgba(255,255,255,0.16)";
    for (let k = 0; k < 6; k++) g.fillRect(r() * w, 0, w * 0.04, w);
    g.fillStyle = "#ffffff";
    g.textAlign = "center";
    g.font = `bold ${w * 0.16}px ${face("ui")}`;
    g.fillText("create", w / 2, w * 0.34);
    g.font = `bold ${w * 0.11}px ${face("ui")}`;
    g.fillText("collaborate", w / 2, w * 0.78);
  });
  cell(3, (w) => {
    g.fillStyle = "#15181c";
    g.fillRect(0, 0, w, w);
    for (let k = 0; k < 2; k++) {
      const x = (k * w) / 2 + 6;
      g.fillStyle = k ? "#f5f2ea" : "#23303a";
      g.fillRect(x, w * 0.12, w / 2 - 12, w * 0.76);
      g.fillStyle = k ? "#b23a2a" : "#f2c14e";
      g.fillRect(x + 8, w * 0.17, w * 0.3, w * 0.06);
      g.fillStyle = k ? "#54504a" : "#dfe6ea";
      for (let i = 0; i < 7; i++) g.fillRect(x + 8, w * (0.29 + i * 0.08), w * (0.2 + r() * 0.18), w * 0.025);
    }
  });
  cell(4, (w) => {
    g.fillStyle = "#f4f2ec";
    g.fillRect(0, 0, w, w);
    const cs = ["#13294b", "#e3b23c", "#f4f2ec", "#2d5a8c", "#13294b"];
    const n = 4, q = w / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        g.fillStyle = cs[(r() * cs.length) | 0];
        g.beginPath();
        if ((i + j) % 2) { g.moveTo(i * q, j * q); g.lineTo((i + 1) * q, j * q); g.lineTo(i * q, (j + 1) * q); }
        else { g.moveTo((i + 1) * q, j * q); g.lineTo((i + 1) * q, (j + 1) * q); g.lineTo(i * q, (j + 1) * q); }
        g.fill();
      }
  });
  cell(5, (w) => {
    // two-light traceried window, deep blues and reds with figures
    g.fillStyle = "#151313";
    g.fillRect(0, 0, w, w);
    const pane = (x: number, pw: number) => {
      const cols = ["#1d3f8a", "#24509c", "#a32330", "#d7a437", "#2f7a4e", "#5a2a7a", "#e9dcb4"];
      for (let j = 0; j < 22; j++)
        for (let i = 0; i < 4; i++) {
          g.fillStyle = cols[(r() * (j % 7 === 3 ? 7 : 3)) | 0];
          g.fillRect(x + (i * pw) / 4 + 1, (j * w) / 22 + 1, pw / 4 - 2, w / 22 - 2);
        }
      for (const cy of [0.3, 0.62]) {
        g.fillStyle = "#e6c9a0";
        g.beginPath();
        g.arc(x + pw / 2, w * cy, pw * 0.13, 0, 7);
        g.fill();
        g.fillStyle = "#a32330";
        g.beginPath();
        g.moveTo(x + pw * 0.5, w * (cy + 0.03));
        g.lineTo(x + pw * 0.75, w * (cy + 0.22));
        g.lineTo(x + pw * 0.25, w * (cy + 0.22));
        g.fill();
      }
    };
    pane(w * 0.03, w * 0.45);
    pane(w * 0.52, w * 0.45);
  });
  cell(6, (w) => {
    g.fillStyle = "#f3efe6";
    g.fillRect(0, 0, w, w);
    const cs = ["#0a304e", "#c4552b", "#2f7a4e", "#e3b23c"];
    for (let k = 0; k < 4; k++) {
      const x = (k % 2) * (w / 2), y = (k >> 1) * (w / 2);
      g.fillStyle = cs[k];
      g.fillRect(x + 8, y + 8, w / 2 - 16, w / 2 - 16);
      g.fillStyle = "#ffffff";
      g.textAlign = "center";
      g.font = `bold ${w * 0.055}px ${face("head")}`;
      g.fillText(["UPB MOVIE", "HACKATHON", "SPRINGFEST", "CLUB FAIR"][k], x + w / 4, y + w * 0.17);
      g.font = `${w * 0.04}px ${face("ui")}`;
      g.fillText(["Friday 8 PM", "48 hours", "Free food", "KSL Oval"][k], x + w / 4, y + w * 0.27);
      g.fillRect(x + w * 0.1, y + w * 0.33, w * 0.3, 3);
    }
  });
  cell(7, (w) => {
    g.fillStyle = "#1d2126";
    g.fillRect(0, 0, w, w);
    g.fillStyle = "#e9edf0";
    g.fillRect(w * 0.18, w * 0.08, w * 0.8, w * 0.84);
    g.fillStyle = "#39414a";
    for (let i = 0; i < 9; i++) g.fillRect(w * 0.03, w * (0.1 + i * 0.09), w * 0.12, w * 0.03);
    g.strokeStyle = "#1c5f9e";
    g.lineWidth = 3;
    g.strokeRect(w * 0.36, w * 0.34, w * 0.34, w * 0.34);
    g.strokeRect(w * 0.46, w * 0.24, w * 0.34, w * 0.34);
    g.beginPath();
    for (const [x, y] of [[0.36, 0.34], [0.7, 0.34], [0.36, 0.68], [0.7, 0.68]]) { g.moveTo(w * x, w * y); g.lineTo(w * (x + 0.1), w * (y - 0.1)); }
    g.stroke();
    g.strokeStyle = "#c4552b";
    g.beginPath();
    g.arc(w * 0.53, w * 0.51, w * 0.1, 0, 7);
    g.stroke();
  });
  cell(8, (w) => {
    g.fillStyle = "#d9d6cd";
    g.fillRect(0, 0, w, w);
    g.fillStyle = "#0d1f16";
    g.fillRect(w * 0.06, w * 0.1, w * 0.58, w * 0.8);
    g.strokeStyle = "#50e08a";
    g.lineWidth = 4;
    g.beginPath();
    for (let i = 0; i <= 40; i++) g.lineTo(w * (0.08 + (i / 40) * 0.54), w * (0.5 - Math.sin(i * 0.55) * 0.22));
    g.stroke();
    g.fillStyle = "#4a4d52";
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.beginPath(); g.arc(w * (0.71 + (i % 2) * 0.16), w * (0.2 + j * 0.2), w * 0.045, 0, 7); g.fill(); }
  });
  cell(9, (w) => {
    g.fillStyle = "#5b4330";
    g.fillRect(0, 0, w, w);
    g.fillStyle = "#b5814c";
    g.fillRect(w * 0.06, w * 0.04, w * 0.88, w * 0.96);
    // rotary-cut oak veneer: fine wavy grain, a few cathedral arches, darker streaks
    for (let k = 0; k < 70; k++) {
      const x = w * (0.07 + r() * 0.86), a = 1 + r() * 2.5;
      g.strokeStyle = `rgba(${80 + ((r() * 40) | 0)},45,15,${0.12 + 0.2 * r()})`;
      g.lineWidth = 0.5 + r() * 1.2;
      g.beginPath();
      g.moveTo(x, w * 0.04);
      for (let y = w * 0.04; y <= w; y += 6) g.lineTo(x + Math.sin(y * 0.03 + k) * a, y);
      g.stroke();
    }
    for (let k = 0; k < 3; k++) {
      const cx = w * (0.25 + r() * 0.5), top = w * (0.2 + r() * 0.5);
      g.strokeStyle = "rgba(90,50,18,0.3)";
      g.lineWidth = 1;
      for (let q = 0; q < 5; q++) {
        const ww = 6 + q * 5;
        g.beginPath();
        g.moveTo(cx - ww, w);
        g.quadraticCurveTo(cx - ww, top + q * 9, cx, top + q * 9 - 6);
        g.quadraticCurveTo(cx + ww, top + q * 9, cx + ww, w);
        g.stroke();
      }
    }
    g.fillStyle = "#33404c";
    g.fillRect(w * 0.66, w * 0.12, w * 0.18, w * 0.4);
    g.fillStyle = "#9fb9c8";
    g.fillRect(w * 0.68, w * 0.135, w * 0.14, w * 0.37);
    g.fillStyle = "#d7d9db";
    g.fillRect(w * 0.1, w * 0.56, w * 0.16, w * 0.03);
  });
  cell(10, (w) => {
    g.fillStyle = "#3e4348";
    g.fillRect(0, 0, w, w);
    for (const x of [0.05, 0.505]) {
      const gr = g.createLinearGradient(w * x, 0, w * (x + 0.445), 0);
      gr.addColorStop(0, "#aeb4ba");
      gr.addColorStop(0.4, "#dfe3e6");
      gr.addColorStop(1, "#a3a9af");
      g.fillStyle = gr;
      g.fillRect(w * x, w * 0.04, w * 0.445, w * 0.96);
    }
  });
  cell(11, (w) => {
    g.fillStyle = "#0a304e";
    g.fillRect(0, 0, w, w);
    g.fillStyle = "#ffffff";
    g.textAlign = "center";
    g.font = `bold ${w * 0.2}px ${face("head")}`;
    g.fillText("CWRU", w / 2, w * 0.48);
    g.font = `bold ${w * 0.1}px ${face("head")}`;
    g.fillText("SPARTANS", w / 2, w * 0.68);
  });
  cell(12, (w) => {
    g.fillStyle = "#b8913a";
    g.fillRect(0, 0, w, w);
    g.fillStyle = "#2e2319";
    g.fillRect(w * 0.08, w * 0.06, w * 0.84, w * 0.88);
    g.fillStyle = "#1c1a1a";
    g.beginPath();
    g.ellipse(w * 0.5, w * 0.95, w * 0.3, w * 0.36, 0, 0, 7);
    g.fill();
    g.fillStyle = "#d9b48e";
    g.beginPath();
    g.ellipse(w * 0.5, w * 0.42, w * 0.11, w * 0.15, 0, 0, 7);
    g.fill();
    g.fillStyle = "#e8e4dc";
    g.fillRect(w * 0.46, w * 0.58, w * 0.08, w * 0.12);
  });
  cell(13, (w) => {
    g.fillStyle = "#f4f6f8";
    g.fillRect(0, 0, w, w);
    g.fillStyle = "#1c5f9e";
    g.fillRect(0, 0, w, w * 0.2);
    g.fillStyle = "#ffffff";
    g.font = `bold ${w * 0.09}px ${face("ui")}`;
    g.fillText("Week 14 review", w * 0.05, w * 0.13);
    g.fillStyle = "#3c4650";
    for (let k = 0; k < 4; k++) g.fillRect(w * 0.08, w * (0.33 + k * 0.13), w * (0.3 + r() * 0.2), w * 0.035);
    g.strokeStyle = "#c4552b";
    g.lineWidth = 4;
    g.beginPath();
    for (let k = 0; k < 7; k++) g.lineTo(w * 0.77 + Math.cos((k * Math.PI) / 3) * w * 0.12, w * 0.55 + Math.sin((k * Math.PI) / 3) * w * 0.12);
    g.stroke();
  });
  cell(14, (w) => {
    g.fillStyle = "#efece4";
    g.fillRect(0, 0, w, w);
    g.fillStyle = "#222";
    g.beginPath();
    g.arc(w / 2, w / 2, w * 0.46, 0, 7);
    g.fill();
    g.fillStyle = "#fff";
    g.beginPath();
    g.arc(w / 2, w / 2, w * 0.42, 0, 7);
    g.fill();
    g.strokeStyle = "#222";
    g.lineWidth = w * 0.03;
    g.beginPath();
    g.moveTo(w / 2, w * 0.2);
    g.lineTo(w / 2, w / 2);
    g.lineTo(w * 0.7, w * 0.6);
    g.stroke();
  });
  cell(15, (w) => {
    g.fillStyle = "#a98a52";
    g.fillRect(0, 0, w, w);
    g.strokeStyle = "#e2cf9a";
    g.lineWidth = w * 0.02;
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const x = ((i + 0.5) * w) / 4, y = ((j + 0.5) * w) / 4;
        for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(x, y, w * 0.11, w * 0.04, (k * Math.PI) / 3, 0, 7); g.stroke(); }
      }
  });
}

// ---- 4x4 decal atlas, drawn with alpha over walls, floors and ceilings (one extra draw call per room):
// 0 soft contact shadow, 1 shadow along the foot of a wall, 2 ceiling supply diffuser, 3 return grille,
// 4 and 5 flyers, 6 fire extinguisher cabinet, 7 pull station and horn strobe, 8 floor wear, 9 daylight pool,
// 10 smoke detector, 11 light switch and thermostat, 12 ceiling stain, 13 sprinkler head, 14 recycling label,
// 15 scuffs at the foot of a wall
export function drawDecal(g: G, s: number, r: R) {
  const c = s / 4;
  g.clearRect(0, 0, s, s);
  const cell = (i: number, f: (w: number) => void) => {
    g.save();
    g.translate((i % 4) * c, Math.floor(i / 4) * c);
    g.beginPath();
    g.rect(0, 0, c, c);
    g.clip();
    f(c);
    g.restore();
  };
  const alpha = (i: number, a: (u: number, v: number) => number, rgb = [0, 0, 0]) => {
    const n = Math.round(c), im = g.createImageData(n, n);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const k = (y * n + x) * 4;
        im.data[k] = rgb[0];
        im.data[k + 1] = rgb[1];
        im.data[k + 2] = rgb[2];
        im.data[k + 3] = Math.max(0, Math.min(255, 255 * a((x + 0.5) / n, 1 - (y + 0.5) / n)));
      }
    g.putImageData(im, (i % 4) * c, Math.floor(i / 4) * c);
  };
  const ss = (a: number, b: number, t: number) => { const x = Math.max(0, Math.min(1, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
  alpha(0, (u, v) => 0.6 * ss(0, 0.3, Math.min(u, 1 - u)) * ss(0, 0.3, Math.min(v, 1 - v)));
  alpha(1, (u, v) => 0.62 * (1 - v) ** 1.6 * ss(0, 0.03, Math.min(u, 1 - u)));
  alpha(8, (u, v) => { const d = Math.hypot(u - 0.5, (v - 0.5) * 1.3); return 0.22 * ss(0.5, 0.15, d) * (0.7 + 0.3 * Math.sin(u * 40 + v * 13) * Math.sin(v * 31)); }, [40, 34, 28]);
  alpha(9, (u, v) => 0.3 * ss(0, 0.3, Math.min(u, 1 - u)) * ss(0, 0.05, v) * ss(1, 0.2, v), [255, 247, 226]);
  alpha(12, (u, v) => { const d = Math.hypot(u - 0.48, v - 0.52); return 0.3 * ss(0.34, 0.1, d) * (0.6 + 0.4 * Math.sin(d * 60)); }, [150, 118, 60]);
  cell(2, (w) => {
    for (let k = 0; k < 5; k++) {
      const m = w * (0.06 + k * 0.085);
      g.fillStyle = k % 2 ? "#c9ccd0" : "#eef0f2";
      g.fillRect(m, m, w - 2 * m, w - 2 * m);
      g.strokeStyle = "rgba(0,0,0,0.25)";
      g.lineWidth = 2;
      g.strokeRect(m, m, w - 2 * m, w - 2 * m);
    }
    g.fillStyle = "#3b3f44";
    g.fillRect(w * 0.44, w * 0.44, w * 0.12, w * 0.12);
  });
  cell(3, (w) => {
    g.fillStyle = "#e8eaec";
    g.fillRect(w * 0.04, w * 0.04, w * 0.92, w * 0.92);
    g.fillStyle = "#3a3d41";
    for (let k = 0; k < 14; k++) g.fillRect(w * 0.1, w * (0.1 + k * 0.058), w * 0.8, w * 0.03);
  });
  for (const i of [4, 5])
    cell(i, (w) => {
      const cols = ["#ffffff", "#fff3a8", "#ffd1dc", "#cfe8ff", "#d9f5c9", "#ffe0b8", "#f2f2f2"];
      const n = 5 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) {
        const fw = w * (0.22 + r() * 0.16), fh = fw * (1.25 + r() * 0.2);
        const x = w * 0.05 + r() * (w * 0.9 - fw), y = w * 0.05 + r() * (w * 0.9 - fh);
        g.save();
        g.translate(x + fw / 2, y + fh / 2);
        g.rotate((r() - 0.5) * 0.18);
        g.fillStyle = "rgba(0,0,0,0.25)";
        g.fillRect(-fw / 2 + 2, -fh / 2 + 3, fw, fh);
        g.fillStyle = cols[Math.floor(r() * cols.length)];
        g.fillRect(-fw / 2, -fh / 2, fw, fh);
        const hue = ["#0a304e", "#b3261e", "#2f6b4a", "#6a3d8f", "#e07a1f", "#222"][Math.floor(r() * 6)];
        g.fillStyle = hue;
        g.fillRect(-fw / 2 + fw * 0.08, -fh / 2 + fh * 0.08, fw * 0.84, fh * (0.12 + r() * 0.12));
        if (r() < 0.5) { g.globalAlpha = 0.75; g.fillRect(-fw / 2 + fw * 0.15, -fh * 0.1, fw * 0.7, fh * 0.28); g.globalAlpha = 1; }
        g.fillStyle = "rgba(40,40,40,0.55)";
        for (let l = 0; l < 4; l++) g.fillRect(-fw / 2 + fw * 0.1, fh * (0.22 + l * 0.06), fw * (0.5 + r() * 0.3), 2);
        if (r() < 0.5) for (let t = 0; t < 6; t++) g.fillRect(-fw / 2 + (t + 0.3) * (fw / 6), fh / 2 - fh * 0.14, 3, fh * 0.12); // tear-off tabs
        g.fillStyle = "rgba(220,220,210,0.8)";
        g.fillRect(-fw * 0.12, -fh / 2 - 4, fw * 0.24, 8); // tape
        g.restore();
      }
    });
  cell(6, (w) => {
    g.fillStyle = "#e9e9e6";
    g.fillRect(w * 0.18, w * 0.02, w * 0.64, w * 0.96);
    g.fillStyle = "#c2c4c6";
    g.fillRect(w * 0.24, w * 0.08, w * 0.52, w * 0.84);
    g.fillStyle = "#b3261e";
    g.beginPath();
    g.roundRect(w * 0.38, w * 0.3, w * 0.24, w * 0.58, w * 0.08);
    g.fill();
    g.fillStyle = "#222";
    g.fillRect(w * 0.44, w * 0.2, w * 0.12, w * 0.12);
    g.fillStyle = "rgba(255,255,255,0.35)";
    g.fillRect(w * 0.26, w * 0.1, w * 0.1, w * 0.8);
    g.fillStyle = "#b3261e";
    g.font = `bold ${w * 0.075}px sans-serif`;
    g.textAlign = "center";
    g.fillText("FIRE", w / 2, w * 0.18);
  });
  cell(7, (w) => {
    g.fillStyle = "#c62a20";
    g.beginPath();
    g.roundRect(w * 0.3, w * 0.5, w * 0.4, w * 0.46, w * 0.04);
    g.fill();
    g.fillStyle = "#fff";
    g.font = `bold ${w * 0.07}px sans-serif`;
    g.textAlign = "center";
    g.fillText("FIRE", w / 2, w * 0.62);
    g.fillRect(w * 0.42, w * 0.7, w * 0.16, w * 0.12);
    g.fillStyle = "#c62a20";
    g.fillRect(w * 0.32, w * 0.04, w * 0.36, w * 0.26);
    g.fillStyle = "#f4f4f4";
    g.fillRect(w * 0.37, w * 0.08, w * 0.26, w * 0.1);
    g.fillStyle = "#fff";
    g.fillText("FIRE", w / 2, w * 0.27);
  });
  cell(10, (w) => {
    g.fillStyle = "rgba(0,0,0,0.12)";
    g.beginPath(); g.arc(w / 2, w / 2, w * 0.4, 0, 7); g.fill();
    g.fillStyle = "#f3f2ee";
    g.beginPath(); g.arc(w / 2, w / 2, w * 0.36, 0, 7); g.fill();
    g.strokeStyle = "#c9c8c2"; g.lineWidth = w * 0.02;
    for (const k of [0.26, 0.16]) { g.beginPath(); g.arc(w / 2, w / 2, w * k, 0, 7); g.stroke(); }
    g.fillStyle = "#3fbf4f"; g.beginPath(); g.arc(w * 0.62, w * 0.5, w * 0.025, 0, 7); g.fill();
  });
  cell(11, (w) => {
    g.fillStyle = "#f4f2ec";
    g.fillRect(w * 0.08, w * 0.3, w * 0.22, w * 0.36);
    g.strokeStyle = "rgba(0,0,0,0.25)"; g.lineWidth = 2; g.strokeRect(w * 0.08, w * 0.3, w * 0.22, w * 0.36);
    g.fillStyle = "#e4e1d8"; g.fillRect(w * 0.16, w * 0.4, w * 0.06, w * 0.16);
    g.fillStyle = "#f6f5f1"; g.fillRect(w * 0.55, w * 0.32, w * 0.36, w * 0.3);
    g.strokeRect(w * 0.55, w * 0.32, w * 0.36, w * 0.3);
    g.fillStyle = "#2a3a48"; g.fillRect(w * 0.6, w * 0.37, w * 0.26, w * 0.1);
    g.fillStyle = "#9fe0ff"; g.font = `${w * 0.07}px sans-serif`; g.fillText("71", w * 0.65, w * 0.45);
  });
  cell(13, (w) => {
    g.fillStyle = "#d9d9d6"; g.beginPath(); g.arc(w / 2, w / 2, w * 0.3, 0, 7); g.fill();
    g.fillStyle = "#b9b3a6"; g.beginPath(); g.arc(w / 2, w / 2, w * 0.14, 0, 7); g.fill();
    g.fillStyle = "#c0392b"; g.beginPath(); g.arc(w / 2, w / 2, w * 0.05, 0, 7); g.fill();
  });
  cell(14, (w) => {
    g.fillStyle = "#1f6fb5"; g.fillRect(0, w * 0.25, w, w * 0.5);
    g.fillStyle = "#fff"; g.font = `bold ${w * 0.16}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText("RECYCLE", w / 2, w / 2);
  });
  alpha(15, (u, v) => { const t = Math.sin(u * 53) * Math.sin(u * 17 + 2) * Math.sin(u * 7 + 1); return 0.35 * Math.max(0, t) * ss(0.45, 0.05, v) * (0.5 + 0.5 * Math.sin(u * 300 + v * 40)); }, [30, 26, 22]);
}
