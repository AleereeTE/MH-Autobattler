import type { BoardScene, BoardTheme, SceneUnit } from './board-canvas.ts';
import type { Point } from './hex-layout.ts';
import { burstPose, direction } from './token-motion.ts';

/** Effets dessinés autour des jetons pendant les attaques : projectiles, étincelles d'un coup et éclatement au K.O. */

type Centers = ReadonlyMap<SceneUnit['key'], Point>;

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string, alpha: number): void {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, radius), 0, Math.PI * 2);
  ctx.fill();
}

/** Projectiles en vol : une boule de la couleur de l'élément du tireur, suivie d'une traînée. */
export function drawProjectiles(ctx: CanvasRenderingContext2D, theme: BoardTheme, scene: BoardScene, centers: Centers, tokenRadius: number): void {
  for (const strike of scene.strikes ?? []) {
    const from = centers.get(strike.from);
    const to = centers.get(strike.to);
    if (!strike.ranged || strike.phase >= 0 || from === undefined || to === undefined) continue;
    const toward = direction(from, to);
    // Du bord du tireur au bord de la cible.
    const start = { x: from.x + toward.x * tokenRadius, y: from.y + toward.y * tokenRadius };
    const end = { x: to.x - toward.x * tokenRadius * 0.8, y: to.y - toward.y * tokenRadius * 0.8 };
    const color = theme.elements[strike.element ?? 'none'];
    const at = (progress: number): Point => {
      const p = Math.max(0, Math.min(1, progress));
      return { x: start.x + (end.x - start.x) * p, y: start.y + (end.y - start.y) * p };
    };
    for (let i = 4; i >= 1; i--) {
      const trail = at(strike.phase + 1 - i * 0.07);
      dot(ctx, trail.x, trail.y, tokenRadius * (0.33 - i * 0.05), color, 1 - i * 0.2);
    }
    const head = at(strike.phase + 1);
    dot(ctx, head.x, head.y, tokenRadius * 0.36, color, 1);
    dot(ctx, head.x, head.y, tokenRadius * 0.18, '#ffffff', 0.85);
  }
  ctx.globalAlpha = 1;
}

/** Étincelles d'un coup : quelques traits du côté de l'attaquant ; tout autour, plus longs et dorés, sur un critique. */
export function drawSparks(ctx: CanvasRenderingContext2D, theme: BoardTheme, scene: BoardScene, centers: Centers, tokenRadius: number): void {
  ctx.lineCap = 'round';
  for (const unit of scene.units) {
    const { hit } = unit;
    const center = centers.get(unit.key);
    const from = hit ? centers.get(hit.from) : undefined;
    if (!hit || center === undefined || from === undefined) continue;
    const back = direction(center, from);
    const facing = Math.atan2(back.y, back.x);
    const count = hit.crit ? 9 : 5;
    const spread = hit.crit ? 5.2 : 2.2;
    const near = tokenRadius * (1.05 + (hit.crit ? 1.25 : 0.55) * hit.age);
    const length = tokenRadius * (hit.crit ? 0.42 : 0.24);
    ctx.globalAlpha = 1 - hit.age;
    ctx.lineWidth = hit.crit ? 3 : 2;
    ctx.strokeStyle = hit.crit ? theme.crit : theme.elements[hit.element ?? 'none'];
    for (let i = 0; i < count; i++) {
      const angle = facing + (i / (count - 1) - 0.5) * spread;
      ctx.beginPath();
      ctx.moveTo(center.x + near * Math.cos(angle), center.y + near * Math.sin(angle));
      ctx.lineTo(center.x + (near + length) * Math.cos(angle), center.y + (near + length) * Math.sin(angle));
      ctx.stroke();
    }
  }
  ctx.lineCap = 'butt';
  ctx.globalAlpha = 1;
}

/** K.O. : des éclats aux couleurs du jeton (coût et élément) partent de sa case. */
export function drawBursts(ctx: CanvasRenderingContext2D, theme: BoardTheme, scene: BoardScene, centers: Centers, tokenRadius: number): void {
  const SHARDS = 10;
  for (const unit of scene.units) {
    const center = centers.get(unit.key);
    if (unit.alive || center === undefined) continue;
    const { progress, alpha } = burstPose(unit.koAge ?? 1);
    if (progress <= 0 || progress >= 1) continue;
    const distance = tokenRadius * (0.75 + 1.25 * progress);
    for (let i = 0; i < SHARDS; i++) {
      const angle = (i * Math.PI * 2) / SHARDS;
      const color = i % 2 === 0 ? theme.elements[unit.element ?? 'none'] : theme.costs[unit.cost];
      const radius = tokenRadius * 0.2 * (1 - 0.5 * progress);
      dot(ctx, center.x + distance * Math.cos(angle), center.y + distance * Math.sin(angle), radius, color, alpha);
    }
  }
  ctx.globalAlpha = 1;
}
