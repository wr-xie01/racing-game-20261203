// Render: a pre-painted world layer (grass, asphalt, curbs, finish line,
// gantry, decorations) drawn once per reset, then cars, skid marks, dust and
// a live minimap each frame. The camera chases the player with a small
// velocity look-ahead.
import { WORLD_W, WORLD_H, TRACK_WIDTH } from './config.js';

const MINIMAP_W = 220;
const MINIMAP_H = 158;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.world = null; // offscreen world layer
    this.worldKey = '';
    this.camX = WORLD_W / 2;
    this.camY = WORLD_H / 2;
  }

  // Put the camera on a world point at once (grid, shot setup, title).
  snapTo(x, y) {
    this.camX = Math.max(this.canvas.width / 2, Math.min(WORLD_W - this.canvas.width / 2, x));
    this.camY = Math.max(this.canvas.height / 2, Math.min(WORLD_H - this.canvas.height / 2, y));
  }

  resize(w, h) {
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  // Paint the static world once for a given track + decorations.
  paintWorld(race) {
    const key = `${race.track.length}|${race.decorations.length}`;
    if (this.world && this.worldKey === key) return;
    const world = document.createElement('canvas');
    world.width = WORLD_W;
    world.height = WORLD_H;
    const ctx = world.getContext('2d');
    const track = race.track;
    const samples = track.samples;

    // Grass with mowing stripes.
    ctx.fillStyle = '#2e7d32';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    for (let y = 0; y < WORLD_H; y += 300) {
      ctx.fillRect(0, y, WORLD_W, 150);
    }

    const path = () => {
      ctx.beginPath();
      ctx.moveTo(samples[0].x, samples[0].y);
      for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i].x, samples[i].y);
      ctx.closePath();
    };

    // Asphalt: a white edge under a narrower dark stroke.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    path();
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = TRACK_WIDTH + 10;
    ctx.stroke();
    path();
    ctx.strokeStyle = '#3b3b40';
    ctx.lineWidth = TRACK_WIDTH;
    ctx.stroke();
    // Dashed centre line.
    path();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 4;
    ctx.setLineDash([26, 30]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Red/white curb blocks on the outside edge of corners.
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      if (Math.abs(s.curve) <= 0.014) continue;
      // The centre of curvature sits on the +perp side when curve > 0, so
      // the outside edge is the opposite side.
      const px = -Math.sin(s.angle);
      const py = Math.cos(s.angle);
      const side = s.curve > 0 ? -1 : 1;
      const cx = s.x + px * side * (TRACK_WIDTH / 2);
      const cy = s.y + py * side * (TRACK_WIDTH / 2);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(s.angle);
      ctx.fillStyle = Math.floor(i / 3) % 2 === 0 ? '#d92b2b' : '#f2f2f2';
      ctx.fillRect(-7, -7, 14, 14);
      ctx.restore();
    }

    // Checkered finish band, 8 columns by 2 rows, centred on sample 0.
    {
      const s = samples[0];
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      const cell = TRACK_WIDTH / 8;
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 8; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#ffffff';
          ctx.fillRect(-TRACK_WIDTH / 2 + c * cell, -8 + r * 8, cell, 8);
        }
      }
      ctx.restore();
    }

    // Start gantry: posts either side of the road, a red banner across it.
    {
      const s = samples[0];
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(-74, -34, 10, 18);
      ctx.fillRect(64, -34, 10, 18);
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(-72, -32, 144, 20);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CRIMSON APEX', 0, -21);
      ctx.restore();
    }

    // Trackside decorations, kept off the road by the race builder.
    for (const d of race.decorations) {
      if (d.type === 'tree') {
        ctx.fillStyle = '#1b5e20';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2e7d32';
        ctx.beginPath();
        ctx.arc(d.x - d.r * 0.2, d.y - d.r * 0.2, d.r * 0.72, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.type === 'bush') {
        ctx.fillStyle = '#388e3c';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.type === 'tyres') {
        ctx.fillStyle = '#212121';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#616161';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r * 0.55, 0, Math.PI * 2);
        ctx.stroke();
      } else if (d.type === 'grandstand') {
        ctx.fillStyle = '#37474f';
        ctx.fillRect(d.x - d.w / 2, d.y - d.h / 2, d.w, d.h);
        const cols = ['#ef5350', '#42a5f5', '#ffee58', '#ab47bc', '#66bb6a'];
        for (let row = 0; row < 3; row++) {
          for (let i = 0; i < 28; i++) {
            ctx.fillStyle = cols[(i + row) % cols.length];
            ctx.fillRect(d.x - d.w / 2 + 10 + i * 14, d.y - d.h / 2 + 8 + row * 16, 9, 10);
          }
        }
      }
    }

    this.world = world;
    this.worldKey = key;
  }

  drawCar(ctx, car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Body: 34x18 rounded slab, nose to the right.
    ctx.fillStyle = car.dark;
    roundRect(ctx, -18, -10, 36, 20, 6);
    ctx.fill();
    ctx.fillStyle = car.color;
    roundRect(ctx, -17, -9, 34, 18, 5);
    ctx.fill();
    // Windshield, spoiler, headlights.
    ctx.fillStyle = 'rgba(220,235,255,0.9)';
    ctx.fillRect(2, -7, 7, 14);
    ctx.fillStyle = car.dark;
    ctx.fillRect(-19, -9, 4, 18);
    ctx.fillStyle = '#fff7cc';
    ctx.beginPath();
    ctx.arc(15, -5, 2, 0, Math.PI * 2);
    ctx.arc(15, 5, 2, 0, Math.PI * 2);
    ctx.fill();
    // Number on the roof.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.number), -6, 0);
    ctx.restore();
  }

  drawMinimap(ctx, vw, vh, race) {
    const track = race.track;
    const scale = Math.min(MINIMAP_W / WORLD_W, MINIMAP_H / WORLD_H);
    const ox = vw - MINIMAP_W - 12 + (MINIMAP_W - WORLD_W * scale) / 2;
    const oy = vh - MINIMAP_H - 12 + (MINIMAP_H - WORLD_H * scale) / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(10,10,14,0.55)';
    roundRect(ctx, vw - MINIMAP_W - 12, vh - MINIMAP_H - 12, MINIMAP_W, MINIMAP_H, 10);
    ctx.fill();
    ctx.beginPath();
    for (let i = 0; i <= track.samples.length; i++) {
      const s = track.samples[i % track.samples.length];
      const mx = ox + s.x * scale;
      const my = oy + s.y * scale;
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.stroke();
    for (const car of race.cars) {
      const mx = ox + car.x * scale;
      const my = oy + car.y * scale;
      ctx.beginPath();
      ctx.arc(mx, my, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = car.color;
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  render(race, dt) {
    const canvas = this.canvas;
    const ctx = this.ctx;
    const vw = canvas.width;
    const vh = canvas.height;
    this.paintWorld(race);

    // Camera: the player, with a 0.28x velocity look-ahead, eased in.
    const p = race.player;
    const look = 0.28;
    const tx = p.x + p.vx * look;
    const ty = p.y + p.vy * look;
    const k = 1 - Math.exp(-5 * Math.max(dt, 1 / 240));
    this.camX += (tx - this.camX) * k;
    this.camY += (ty - this.camY) * k;
    this.camX = Math.max(vw / 2, Math.min(WORLD_W - vw / 2, this.camX));
    this.camY = Math.max(vh / 2, Math.min(WORLD_H - vh / 2, this.camY));
    const ox = Math.round(vw / 2 - this.camX);
    const oy = Math.round(vh / 2 - this.camY);

    ctx.fillStyle = '#2e7d32';
    ctx.fillRect(0, 0, vw, vh);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.drawImage(this.world, 0, 0);
    // Skid marks (dark, fading) and dust puffs.
    for (const s of race.skids) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.fillStyle = `rgba(20,20,20,${0.5 * s.life})`;
      ctx.fillRect(-9, -3, 18, 6);
      ctx.restore();
    }
    for (const d of race.dust) {
      ctx.fillStyle = `rgba(210,200,170,${0.4 * d.life})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Cars, slowest first so the leader paints on top.
    const order = [...race.cars].sort((a, b) => a.distance - b.distance);
    for (const car of order) this.drawCar(ctx, car);
    ctx.restore();

    this.drawMinimap(ctx, vw, vh, race);
  }
}
