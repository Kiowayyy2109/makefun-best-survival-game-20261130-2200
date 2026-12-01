// Everything on screen: the tile world, the survivor, the wolves, firelight,
// the day-night dark, the HUD in the same wood-and-ember art, and the title,
// craft, pause, win and lose screens. No rules live here — only drawing.
import { CYCLE_SECONDS, DAY_SECONDS, DAYS_TO_WIN, RECIPES, WORLD } from './config.js';
import { BUILD_ORDER, objectiveLine, recipeLabel } from './craft.js';
import { cycleTime, dayFraction, isNight } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';
export const SCREEN_OVER = 'over';

const TILE = 120;

function hash(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const light = document.createElement('canvas');
  const lctx = light.getContext('2d');

  function resize() {
    canvas.width = canvas.clientWidth || 1280;
    canvas.height = canvas.clientHeight || 720;
    light.width = canvas.width;
    light.height = canvas.height;
  }

  /** How dark the world is right now: 0 in daylight, up to 0.86 at midnight. */
  function darkness(state) {
    const f = dayFraction(state);
    const dayEnd = DAY_SECONDS / CYCLE_SECONDS;
    if (f < dayEnd - 0.06) return 0;
    if (f < dayEnd) return ((f - (dayEnd - 0.06)) / 0.06) * 0.45;
    if (f < 0.78) return 0.45 + ((f - dayEnd) / (0.78 - dayEnd)) * 0.41;
    if (f < 0.94) return 0.86;
    return 0.86 - ((f - 0.94) / 0.06) * 0.86;
  }

  function drawGround(cam, state) {
    const x0 = Math.max(0, Math.floor(cam.x / TILE));
    const y0 = Math.max(0, Math.floor(cam.y / TILE));
    const x1 = Math.min(WORLD.width / TILE, Math.ceil((cam.x + canvas.width) / TILE));
    const y1 = Math.min(WORLD.height / TILE, Math.ceil((cam.y + canvas.height) / TILE));
    for (let ty = y0; ty < y1; ty += 1) {
      for (let tx = x0; tx < x1; tx += 1) {
        const h = hash(tx, ty);
        ctx.fillStyle = h < 0.5 ? '#4d7a3a' : h < 0.8 ? '#557f3e' : '#486f36';
        ctx.fillRect(tx * TILE - cam.x, ty * TILE - cam.y, TILE, TILE);
        if (h > 0.86) {
          ctx.fillStyle = 'rgba(0,0,0,0.08)';
          ctx.fillRect(tx * TILE - cam.x + 20, ty * TILE - cam.y + 30, 46, 10);
        }
      }
    }
    // World edge: darker wilds beyond the clearing.
    ctx.strokeStyle = 'rgba(20,40,16,0.9)';
    ctx.lineWidth = 6;
    ctx.strokeRect(-cam.x, -cam.y, WORLD.width, WORLD.height);
  }

  function drawPond(cam, state) {
    const p = state.pond;
    const sx = p.x - cam.x;
    const sy = p.y - cam.y;
    ctx.fillStyle = '#2f6f8f';
    ctx.beginPath();
    ctx.arc(sx, sy, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3d84a8';
    ctx.beginPath();
    ctx.arc(sx - 20, sy - 14, p.radius - 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7fb3c8';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      const t = (state.time * 0.4 + i * 2.1) % (Math.PI * 2);
      ctx.beginPath();
      ctx.arc(sx + Math.cos(t) * 60, sy + Math.sin(t * 0.7) * 40, 26 + i * 14, 0.3, 2.4);
      ctx.stroke();
    }
    ctx.fillStyle = '#c8d8a0';
    ctx.font = 'italic 13px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Stillwater Pond', sx, sy - p.radius - 10);
  }

  function drawNode(cam, node, state) {
    const sx = node.x - cam.x;
    const sy = node.y - cam.y;
    if (sx < -80 || sy < -80 || sx > canvas.width + 80 || sy > canvas.height + 80) return;
    const spent = node.hitsLeft <= 0;
    const sway = Math.sin(state.time * 1.1 + node.sway) * 2;
    if (node.kind === 'tree') {
      ctx.fillStyle = '#5d4126';
      ctx.fillRect(sx - 5, sy - 6, 10, 26);
      ctx.fillStyle = spent ? '#3f5a2e' : '#2e6b25';
      ctx.beginPath();
      ctx.arc(sx + sway, sy - 34, 26, 0, Math.PI * 2);
      ctx.arc(sx - 16 + sway, sy - 18, 18, 0, Math.PI * 2);
      ctx.arc(sx + 16 + sway, sy - 18, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = spent ? '#557a3a' : '#3d8a33';
      ctx.beginPath();
      ctx.arc(sx + sway - 6, sy - 40, 12, 0, Math.PI * 2);
      ctx.fill();
    } else if (node.kind === 'rock') {
      ctx.fillStyle = spent ? '#6a6a66' : '#8b8d88';
      ctx.beginPath();
      ctx.moveTo(sx - 22, sy + 10);
      ctx.lineTo(sx - 12, sy - 18);
      ctx.lineTo(sx + 8, sy - 22);
      ctx.lineTo(sx + 22, sy + 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.moveTo(sx - 12, sy - 18);
      ctx.lineTo(sx + 8, sy - 22);
      ctx.lineTo(sx + 2, sy - 6);
      ctx.closePath();
      ctx.fill();
    } else if (node.kind === 'bush') {
      ctx.fillStyle = spent ? '#3a5c2a' : '#2f6b2a';
      ctx.beginPath();
      ctx.arc(sx - 12, sy, 16, 0, Math.PI * 2);
      ctx.arc(sx + 12, sy, 16, 0, Math.PI * 2);
      ctx.arc(sx, sy - 12, 16, 0, Math.PI * 2);
      ctx.fill();
      if (!spent) {
        ctx.fillStyle = '#d23b3b';
        for (const [bx, by] of [[-14, -4], [10, -8], [2, 6], [-2, -12]]) {
          ctx.beginPath();
          ctx.arc(sx + bx, sy + by, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      // fiber grass tuft
      ctx.strokeStyle = spent ? '#8a7d4a' : '#d8c25a';
      ctx.lineWidth = 2.5;
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.moveTo(sx + i * 5, sy + 8);
        ctx.quadraticCurveTo(sx + i * 7, sy - 8, sx + i * 10 + sway, sy - 16);
        ctx.stroke();
      }
    }
    // Gather hint ring when the player is close and the node is fresh.
    if (!spent && Math.hypot(node.x - state.player.x, node.y - state.player.y) < 74) {
      ctx.strokeStyle = 'rgba(255,230,150,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy - 8, 30, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawStructure(cam, s, state) {
    const sx = s.x - cam.x;
    const sy = s.y - cam.y;
    if (s.kind === 'wall') {
      ctx.fillStyle = '#7a5a34';
      ctx.fillRect(sx - 26, sy - 14, 52, 28);
      ctx.fillStyle = '#8f6c40';
      ctx.fillRect(sx - 26, sy - 14, 52, 8);
      ctx.fillStyle = '#5d4126';
      for (let i = -1; i <= 1; i += 1) ctx.fillRect(sx + i * 16 - 2, sy - 14, 4, 28);
    } else if (s.kind === 'torch') {
      ctx.fillStyle = '#6b4a26';
      ctx.fillRect(sx - 3, sy - 4, 6, 26);
      drawFlame(sx, sy - 8, 10, state.time);
    } else if (s.kind === 'campfire') {
      ctx.fillStyle = '#7d7d78';
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(sx + Math.cos(a) * 24, sy + Math.sin(a) * 16, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#5d4126';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(sx - 14, sy + 6);
      ctx.lineTo(sx + 14, sy - 4);
      ctx.moveTo(sx + 14, sy + 6);
      ctx.lineTo(sx - 14, sy - 4);
      ctx.stroke();
      if (s.fuel > 0) {
        drawFlame(sx, sy - 6, 27, state.time);
        ctx.fillStyle = '#ffb347';
        ctx.font = '11px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${Math.ceil(s.fuel)}s`, sx, sy - 44);
      } else {
        ctx.fillStyle = '#aaa';
        ctx.font = '11px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText('out — press F with wood', sx, sy - 40);
      }
    }
  }

  function drawFlame(x, y, size, t) {
    const flick = Math.sin(t * 9 + x) * 0.18 + Math.sin(t * 23) * 0.1;
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath();
    ctx.moveTo(x - size * 0.55, y + size * 0.4);
    ctx.quadraticCurveTo(x - size * 0.5, y - size * (0.5 + flick), x, y - size * (1 + flick));
    ctx.quadraticCurveTo(x + size * 0.5, y - size * (0.5 + flick), x + size * 0.55, y + size * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd23b';
    ctx.beginPath();
    ctx.moveTo(x - size * 0.3, y + size * 0.35);
    ctx.quadraticCurveTo(x - size * 0.25, y - size * 0.3, x, y - size * 0.65);
    ctx.quadraticCurveTo(x + size * 0.25, y - size * 0.3, x + size * 0.3, y + size * 0.35);
    ctx.closePath();
    ctx.fill();
  }

  function drawWolf(cam, wolf, state) {
    const sx = wolf.x - cam.x;
    const sy = wolf.y - cam.y;
    const night = isNight(state);
    const bob = Math.sin(state.time * 6 + wolf.phase) * 2;
    const face = state.player.x >= wolf.x ? 1 : -1; // always turned toward the survivor
    ctx.fillStyle = '#5c5c66';
    ctx.beginPath();
    ctx.ellipse(sx, sy + bob, 22, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sx + 20 * face, sy - 4 + bob, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(sx + 14 * face, sy - 12 + bob);
    ctx.lineTo(sx + 18 * face, sy - 22 + bob);
    ctx.lineTo(sx + 22 * face, sy - 12 + bob);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(sx - 20 * face, sy - 2 + bob);
    ctx.lineTo(sx - 32 * face, sy - 8 + bob);
    ctx.lineTo(sx - 30 * face, sy + 4 + bob);
    ctx.closePath();
    ctx.fill();
    // Eyes: a faint glint by day, a lantern glow in the dark.
    const eyeGlow = night ? '#ffe14d' : '#c8c8c8';
    ctx.fillStyle = eyeGlow;
    ctx.beginPath();
    ctx.arc(sx + 23 * face, sy - 7 + bob, night ? 3.4 : 2, 0, Math.PI * 2);
    ctx.arc(sx + 17 * face, sy - 8 + bob, night ? 3.4 : 2, 0, Math.PI * 2);
    ctx.fill();
    if (wolf.mode === 'flee' || wolf.health === 1) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', sx, sy - 30);
    }
  }

  function drawPlayer(cam, state) {
    const p = state.player;
    const sx = p.x - cam.x;
    const sy = p.y - cam.y;
    const walk = p.moving ? Math.sin(state.time * 11) * 3 : 0;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 14, 15, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cloak.
    ctx.fillStyle = '#7a4a2b';
    ctx.beginPath();
    ctx.moveTo(sx - 13, sy + 12);
    ctx.quadraticCurveTo(sx - 15, sy - 8, sx, sy - 12);
    ctx.quadraticCurveTo(sx + 15, sy - 8, sx + 13, sy + 12);
    ctx.closePath();
    ctx.fill();
    // Hood and face.
    ctx.fillStyle = '#5d3a20';
    ctx.beginPath();
    ctx.arc(sx, sy - 12, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8c39a';
    ctx.beginPath();
    ctx.arc(sx + Math.cos(p.facing) * 3, sy - 11, 6, 0, Math.PI * 2);
    ctx.fill();
    // Gather channel ring.
    if (p.gatherTarget && p.gatherTimer > 0) {
      ctx.strokeStyle = '#ffe696';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(sx, sy - 4, 24, -Math.PI / 2, -Math.PI / 2 + (1 - p.gatherTimer / 0.55) * Math.PI * 2);
      ctx.stroke();
    }
    // Axe swing.
    if (p.swing > 0) {
      const progress = 1 - p.swing / 0.28;
      const ang = p.facing - 1.1 + progress * 2.2;
      ctx.strokeStyle = '#8a6a3a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(sx + Math.cos(ang) * 12, sy + Math.sin(ang) * 12 - 4);
      ctx.lineTo(sx + Math.cos(ang) * 34, sy + Math.sin(ang) * 34 - 4);
      ctx.stroke();
      ctx.fillStyle = '#c8ccd4';
      ctx.beginPath();
      ctx.arc(sx + Math.cos(ang) * 36, sy + Math.sin(ang) * 36 - 4, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    if (state.flash > 0) {
      ctx.fillStyle = `rgba(200,30,30,${Math.min(0.5, state.flash)})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }

  function applyLighting(state) {
    const d = darkness(state);
    if (d <= 0.01) return;
    lctx.clearRect(0, 0, light.width, light.height);
    lctx.fillStyle = `rgba(8,10,30,${d})`;
    lctx.fillRect(0, 0, light.width, light.height);
    lctx.globalCompositeOperation = 'destination-out';
    const cam = cameraFor(state);
    function hole(x, y, radius) {
      const g = lctx.createRadialGradient(x, y, radius * 0.15, x, y, radius);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(x, y, radius, 0, Math.PI * 2);
      lctx.fill();
    }
    hole(state.player.x - cam.x, state.player.y - cam.y, 150);
    for (const s of state.structures) {
      if (s.kind === 'campfire' && s.fuel > 0) hole(s.x - cam.x, s.y - cam.y, RECIPES.campfire.lightRadius);
      if (s.kind === 'torch') hole(s.x - cam.x, s.y - cam.y, RECIPES.torch.lightRadius);
    }
    lctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(light, 0, 0);
  }

  function cameraFor(state) {
    return {
      x: Math.max(0, Math.min(WORLD.width - canvas.width, state.player.x - canvas.width / 2)),
      y: Math.max(0, Math.min(WORLD.height - canvas.height, state.player.y - canvas.height / 2)),
    };
  }

  function bar(x, y, w, h, frac, fill, label) {
    ctx.fillStyle = 'rgba(10,12,10,0.75)';
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = '#2a2118';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 6, y + h - 4);
  }

  function drawHud(state, view) {
    const p = state.player;
    ctx.textBaseline = 'alphabetic';
    // Health and hunger, top left.
    bar(16, 16, 220, 18, p.health / 100, p.health < 30 ? '#c0392b' : '#4caf50', `♥ ${Math.ceil(p.health)}`);
    bar(16, 40, 220, 18, p.hunger / 100, p.hunger < 30 ? '#e67e22' : '#d8a13c', `🍖 ${Math.ceil(p.hunger)}`);
    // Day dial, top centre: a sun/moon dial around the day count.
    const cx = canvas.width / 2;
    const cy = 34;
    ctx.fillStyle = 'rgba(10,12,10,0.75)';
    ctx.beginPath();
    ctx.arc(cx, cy, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e8c96a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 30, 0, Math.PI * 2);
    ctx.stroke();
    const f = dayFraction(state);
    const ang = -Math.PI / 2 + f * Math.PI * 2;
    ctx.fillStyle = isNight(state) ? '#e8e8f0' : '#ffcf4d';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(ang) * 21, cy + Math.sin(ang) * 21, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Day ${state.day} / ${DAYS_TO_WIN + 1}`, cx, cy + 52);
    ctx.font = '13px Georgia, serif';
    ctx.fillStyle = isNight(state) ? '#b8c4e8' : '#ffe9a8';
    ctx.fillText(isNight(state) ? 'Night — stay by the fire' : 'Daylight — gather while you can', cx, cy + 70);
    // Inventory slots, top right.
    const slots = [['Wood', state.inventory.wood, '#8a6a3a'], ['Stone', state.inventory.stone, '#9a9a9a'], ['Berry', state.inventory.berry, '#d23b3b'], ['Fiber', state.inventory.fiber, '#d8c25a']];
    slots.forEach(([name, count, colour], i) => {
      const x = canvas.width - 16 - (slots.length - i) * 62;
      ctx.fillStyle = 'rgba(10,12,10,0.75)';
      ctx.fillRect(x, 16, 54, 46);
      ctx.fillStyle = colour;
      ctx.fillRect(x + 6, 22, 42, 8);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 14px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(count), x + 27, 52);
      ctx.font = '10px Georgia, serif';
      ctx.fillStyle = '#ddd';
      ctx.fillText(name, x + 27, 58 - 4 + 4);
    });
    // Objective line, bottom.
    ctx.fillStyle = 'rgba(10,12,10,0.72)';
    const obj = objectiveLine(state);
    ctx.font = '14px Georgia, serif';
    const w = ctx.measureText(obj).width + 24;
    ctx.fillRect((canvas.width - w) / 2, canvas.height - 34, w, 24);
    ctx.fillStyle = '#ffe9a8';
    ctx.textAlign = 'center';
    ctx.fillText(obj, canvas.width / 2, canvas.height - 17);
    // Toast message.
    if (state.messageTimer > 0 && state.message) {
      ctx.fillStyle = 'rgba(10,12,10,0.8)';
      const mw = ctx.measureText(state.message).width + 24;
      ctx.fillRect((canvas.width - mw) / 2, 96, mw, 26);
      ctx.fillStyle = '#fff';
      ctx.font = '14px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(state.message, canvas.width / 2, 114);
    }
    // Controls hint, bottom left.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '12px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('WASD move · E gather · Click/Space axe · Q eat berry · C craft · F feed fire · M mute', 16, canvas.height - 44);
    if (view.muted) {
      ctx.fillStyle = '#ffb347';
      ctx.fillText('Muted (M)', 16, canvas.height - 62);
    }
  }

  function drawCraftMenu(state, view) {
    ctx.fillStyle = 'rgba(5,8,6,0.72)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const pw = 460;
    const ph = 300;
    const px = (canvas.width - pw) / 2;
    const py = (canvas.height - ph) / 2;
    ctx.fillStyle = '#2a2118';
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = '#e8c96a';
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, pw, ph);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 22px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Craft & Build', canvas.width / 2, py + 38);
    ctx.font = '14px Georgia, serif';
    ctx.fillStyle = '#ddd';
    ctx.fillText('Click a recipe, or press 1–3. C closes.', canvas.width / 2, py + 62);
    BUILD_ORDER.forEach((kind, i) => {
      const y = py + 88 + i * 56;
      const affordable = Object.entries(RECIPES[kind].cost).every(([k, v]) => state.inventory[k] >= v);
      ctx.fillStyle = affordable ? '#3d5a2e' : '#4a4038';
      ctx.fillRect(px + 20, y, pw - 40, 46);
      ctx.fillStyle = affordable ? '#fff' : '#bbb';
      ctx.font = 'bold 15px Georgia, serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${i + 1}. ${recipeLabel(kind)}`, px + 34, y + 28);
      if (kind === 'campfire') {
        ctx.font = '12px Georgia, serif';
        ctx.fillStyle = '#ffb347';
        ctx.fillText('light + warmth · wolves keep their distance', px + 34, y + 44);
      }
      if (kind === 'wall') {
        ctx.font = '12px Georgia, serif';
        ctx.fillStyle = '#ffb347';
        ctx.fillText('a shelter wall — blocks wolves, needed to win', px + 34, y + 44);
      }
      if (kind === 'torch') {
        ctx.font = '12px Georgia, serif';
        ctx.fillStyle = '#ffb347';
        ctx.fillText('a small light to place and go', px + 34, y + 44);
      }
      view.craftRects[i] = { x: px + 20, y, w: pw - 40, h: 46, kind };
    });
  }

  function panel(title, lines, accent) {
    ctx.fillStyle = 'rgba(5,8,6,0.78)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const pw = 560;
    const ph = 120 + lines.length * 30;
    const px = (canvas.width - pw) / 2;
    const py = (canvas.height - ph) / 2;
    ctx.fillStyle = '#241c12';
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(px, py, pw, ph);
    ctx.fillStyle = accent;
    ctx.font = 'bold 34px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, canvas.width / 2, py + 56);
    ctx.fillStyle = '#f0e6cc';
    ctx.font = '16px Georgia, serif';
    lines.forEach((line, i) => ctx.fillText(line, canvas.width / 2, py + 96 + i * 30));
  }

  function drawTitle(state, best) {
    panel('EMBERFALL', [], '#e8c96a');
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'italic 18px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Survive the Long Night', canvas.width / 2, canvas.height / 2 - 52);
    const lines = [
      'Gather wood, stone, berries and fiber by day.',
      'Build a campfire and a shelter wall before dark —',
      'wolves hunt at night, and hunger never sleeps.',
      'Survive 3 days with fire and shelter to win.',
      '',
      'WASD move · E gather · Click / Space axe · Q eat · C craft · F feed fire',
      '',
      best > 0 ? `Best run: survived ${best} day${best === 1 ? '' : 's'}.` : 'Your first night awaits.',
      'Press Enter or click to begin.',
    ];
    ctx.fillStyle = '#f0e6cc';
    ctx.font = '16px Georgia, serif';
    lines.forEach((line, i) => ctx.fillText(line, canvas.width / 2, canvas.height / 2 - 18 + i * 26));
  }

  function drawWorld(state) {
    const cam = cameraFor(state);
    drawGround(cam, state);
    drawPond(cam, state);
    for (const node of state.nodes) drawNode(cam, node, state);
    for (const s of state.structures) drawStructure(cam, s, state);
    for (const wolf of state.wolves) drawWolf(cam, wolf, state);
    drawPlayer(cam, state);
    applyLighting(state);
  }

  return {
    resize,
    draw(state, screen, view) {
      resize();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#22331e';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (screen === SCREEN_TITLE) {
        drawWorld(state);
        drawTitle(state, view.best);
        return;
      }
      drawWorld(state);
      drawHud(state, view);
      if (screen === SCREEN_PAUSED) {
        panel('PAUSED', ['The night waits for no one.', 'Press P or Enter to keep going.'], '#e8c96a');
      } else if (screen === SCREEN_WIN) {
        panel('YOU SURVIVED', [
          `Three nights by the fire — the dawn is yours.`,
          `Days survived: ${state.day - 1} · Berries eaten: ${state.berriesEaten} · Wolves driven off: ${state.wolvesDrivenOff}`,
          `Gathered — wood ${state.gathered.wood}, stone ${state.gathered.stone}, berries ${state.gathered.berry}, fiber ${state.gathered.fiber}`,
          'Press R to play again.',
        ], '#7bc96a');
      } else if (screen === SCREEN_OVER) {
        panel('THE NIGHT TOOK YOU', [
          `You lasted ${state.day - 1} day${state.day - 1 === 1 ? '' : 's'} and ${Math.floor(cycleTime(state))} seconds into day ${state.day}.`,
          `Berries eaten: ${state.berriesEaten} · Wolves driven off: ${state.wolvesDrivenOff}`,
          'Gather by day. Eat. Keep the fire lit.',
          'Press R to try again.',
        ], '#c0392b');
      } else if (view.craftOpen) {
        drawCraftMenu(state, view);
      }
    },
  };
}
