// Rendering: a pre-painted world layer (grass, track, curbs, finish line,
// decorations) plus the live cars, skid marks, dust and minimap.
import { COLORS, TRACK_WIDTH, TRACK_HALF, CAR_LENGTH, CAR_WIDTH, WORLD_W, WORLD_H } from './config.js';

function checker(ctx, x, y, w, h, cols, rows, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const cw = w / cols;
  const ch = h / rows;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#f5f5f5';
      ctx.fillRect(-w / 2 + c * cw, -h / 2 + r * ch, cw, ch);
    }
  }
  ctx.restore();
}

/** Paint the static world once per reset into an offscreen canvas. */
export function buildWorldLayer(race) {
  const track = race.track;
  const layer = document.createElement('canvas');
  layer.width = WORLD_W;
  layer.height = WORLD_H;
  const ctx = layer.getContext('2d');
  // Grass with mowing stripes.
  ctx.fillStyle = COLORS.grass;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  ctx.fillStyle = COLORS.grassDark;
  for (let y = 0; y < WORLD_H; y += 240) ctx.fillRect(0, y, WORLD_W, 120);
  // Dirt patches in the infield.
  for (const t of race.decorations.trees.slice(0, 8)) {
    ctx.fillStyle = 'rgba(138,111,77,0.5)';
    ctx.beginPath();
    ctx.ellipse(t.x, t.y, t.r * 2.2, t.r * 1.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Track: white edge first, then asphalt, so the edges read as lines.
  const path = new Path2D();
  track.samples.forEach((s, i) => {
    if (i === 0) path.moveTo(s.x, s.y);
    else path.lineTo(s.x, s.y);
  });
  path.closePath();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = COLORS.asphaltEdge;
  ctx.lineWidth = TRACK_WIDTH + 8;
  ctx.stroke(path);
  ctx.strokeStyle = COLORS.asphalt;
  ctx.lineWidth = TRACK_WIDTH;
  ctx.stroke(path);
  // Centre dashes.
  ctx.strokeStyle = 'rgba(232,232,232,0.55)';
  ctx.lineWidth = 4;
  ctx.setLineDash([26, 34]);
  ctx.stroke(path);
  ctx.setLineDash([]);
  // Red/white curbs through the corners, on both edges.
  for (let i = 0; i < track.count; i += 1) {
    const s = track.samples[i];
    if (s.curve < 0.014) continue;
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    ctx.fillStyle = Math.floor(i / 3) % 2 === 0 ? COLORS.curbA : COLORS.curbB;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(s.x + nx * side * (TRACK_HALF + 2), s.y + ny * side * (TRACK_HALF + 2));
      ctx.rotate(s.angle);
      ctx.fillRect(-7, -7, 14, 14);
      ctx.restore();
    }
  }
  // Start/finish: checkered band across the road at sample 0.
  const s0 = track.samples[0];
  checker(ctx, s0.x, s0.y, TRACK_WIDTH, 26, 8, 2, s0.angle);
  // Start gantry: two posts and a banner over the line.
  const nx0 = -Math.sin(s0.angle);
  const ny0 = -Math.cos(s0.angle);
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.angle);
  ctx.fillStyle = '#222';
  ctx.fillRect(-TRACK_HALF - 14, -46, 10, 46);
  ctx.fillRect(TRACK_HALF + 4, -46, 10, 46);
  ctx.fillStyle = '#e33f2e';
  ctx.fillRect(-TRACK_HALF - 14, -62, TRACK_WIDTH + 28, 18);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CRIMSON APEX', 0, -53);
  ctx.restore();
  void nx0;
  void ny0;
  // Decorations.
  for (const b of race.decorations.bushes) {
    ctx.fillStyle = '#2c5c28';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const t of race.decorations.trees) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.arc(t.x + 5, t.y + 6, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2f6b2c';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f8a3a';
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const t of race.decorations.tyres) {
    ctx.fillStyle = '#181818';
    ctx.beginPath();
    ctx.arc(t.x, t.y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ddd';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Grandstand.
  const g = race.decorations.grandstand;
  ctx.save();
  ctx.translate(g.x, g.y);
  ctx.rotate(g.angle);
  ctx.fillStyle = '#5a5f66';
  ctx.fillRect(-90, -30, 180, 60);
  ctx.fillStyle = '#c8ccd2';
  for (let r = 0; r < 4; r += 1) ctx.fillRect(-84, -24 + r * 13, 168, 7);
  ctx.fillStyle = '#e33f2e';
  ctx.fillRect(-90, -30, 180, 10);
  ctx.restore();
  return layer;
}

function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(2, 3, CAR_LENGTH / 2 + 2, CAR_WIDTH / 2 + 2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body.
  ctx.fillStyle = car.spec.color;
  ctx.beginPath();
  ctx.roundRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Windshield and rear window.
  ctx.fillStyle = '#bcd6e8';
  ctx.fillRect(2, -CAR_WIDTH / 2 + 3, 9, CAR_WIDTH - 6);
  ctx.fillStyle = '#222';
  ctx.fillRect(-CAR_LENGTH / 2 + 2, -CAR_WIDTH / 2 + 3, 4, CAR_WIDTH - 6);
  // Spoiler.
  ctx.fillStyle = '#1c1c1c';
  ctx.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 - 1, 4, CAR_WIDTH + 2);
  // Headlights.
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 + 2, 2, 3);
  ctx.fillRect(CAR_LENGTH / 2 - 2, CAR_WIDTH / 2 - 5, 2, 3);
  // Number.
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(car.spec.number, -4, 0);
  ctx.restore();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let layer = null;
  let camX = 0;
  let camY = 0;
  return {
    setWorld(newLayer) {
      layer = newLayer;
    },
    snapTo(x, y) {
      camX = x;
      camY = y;
    },
    draw(race, dt) {
      const w = canvas.width;
      const h = canvas.height;
      const player = race.cars[0];
      // Camera: follow the player with a little velocity look-ahead.
      const tx = player.x + player.vx * 0.28;
      const ty = player.y + player.vy * 0.28;
      const k = 1 - Math.exp(-5 * dt);
      camX += (tx - camX) * k;
      camY += (ty - camY) * k;
      const ox = Math.round(w / 2 - camX);
      const oy = Math.round(h / 2 - camY);
      ctx.clearRect(0, 0, w, h);
      if (layer) ctx.drawImage(layer, ox, oy);
      // Everything live is drawn in world space, under the camera offset.
      ctx.save();
      ctx.translate(ox, oy);
      // Skid marks.
      ctx.lineCap = 'round';
      for (const s of race.skids) {
        ctx.strokeStyle = `rgba(20,20,20,${0.35 * s.life})`;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(s.x - Math.cos(s.angle) * 8, s.y - Math.sin(s.angle) * 8);
        ctx.lineTo(s.x + Math.cos(s.angle) * 8, s.y + Math.sin(s.angle) * 8);
        ctx.stroke();
      }
      // Grass dust.
      for (const d of race.dust) {
        ctx.fillStyle = `rgba(200,190,160,${0.35 * d.life})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Cars: rivals first, player on top.
      drawCar(ctx, race.cars[2]);
      drawCar(ctx, race.cars[1]);
      drawCar(ctx, race.cars[0]);
      ctx.restore();
      // Minimap: the whole circuit in the bottom-right corner, cars as dots.
      const mw = 220;
      const mh = 158;
      const mx = w - mw - 16;
      const my = h - mh - 16;
      const scale = Math.min(mw / WORLD_W, mh / WORLD_H);
      ctx.fillStyle = 'rgba(10,14,10,0.55)';
      ctx.beginPath();
      ctx.roundRect(mx, my, mw, mh, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      race.track.samples.forEach((s, i) => {
        const px = mx + 8 + s.x * scale;
        const py = my + 8 + s.y * scale;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.stroke();
      for (let i = race.cars.length - 1; i >= 0; i -= 1) {
        const car = race.cars[i];
        ctx.fillStyle = i === 0 ? '#fff' : car.spec.color;
        ctx.beginPath();
        ctx.arc(mx + 8 + car.x * scale, my + 8 + car.y * scale, i === 0 ? 5 : 4, 0, Math.PI * 2);
        ctx.fill();
        if (i === 0) {
          ctx.strokeStyle = '#e33f2e';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
    },
  };
}
