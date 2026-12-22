import type { Agent, RayHit, WorldState } from '../engine/core/world-state.js';
import { RAY_COUNT } from '../engine/systems/sensory-system.js';
import { wrapCoordinate } from '../shared/math-utils.js';
import type { Camera } from './camera.js';

const TWO_PI = Math.PI * 2;
const TORUS_OFFSETS = [-1, 0, 1] as const;

const CELL_HEAT_STYLES = [
  'rgba(56, 189, 248, 0.06)',
  'rgba(56, 189, 248, 0.13)',
  'rgba(56, 189, 248, 0.22)',
  'rgba(56, 189, 248, 0.34)',
] as const;

const GRID_LINE_STYLE = 'rgba(148, 163, 184, 0.18)';
const QUERY_FILL_STYLE = 'rgba(250, 204, 21, 0.08)';
const QUERY_STROKE_STYLE = 'rgba(250, 204, 21, 0.75)';
const QUERY_HIT_STROKE_STYLE = '#fde047';

const RAY_TARGET_TYPES: readonly RayHit['targetType'][] = [
  'none',
  'food',
  'herbivore',
  'predator',
];

const RAY_STROKE_STYLES: readonly string[] = [
  'rgba(148, 163, 184, 0.14)',
  'rgba(52, 211, 153, 0.78)',
  'rgba(56, 189, 248, 0.85)',
  'rgba(251, 113, 133, 0.9)',
];

const RAY_LINE_WIDTHS: readonly number[] = [1, 1.35, 1.35, 1.5];
const CENTER_RAY_INDEX = 2;

export class DebugOverlayRenderer {
  private readonly queryBuffer: Agent[] = [];

  public renderGrid(
    ctx: CanvasRenderingContext2D,
    state: WorldState,
    camera: Camera,
  ): void {
    const grid = state.agentGrid;
    const cellSize = grid.getCellSize();
    const dimensions = grid.getDimensions();
    const cols = dimensions.cols;
    const rows = dimensions.rows;
    const worldWidth = state.width;
    const worldHeight = state.height;

    let currentStyleIndex = -1;

    for (let row = 0; row < rows; row++) {
      const y = row * cellSize;
      const cellHeight = y + cellSize > worldHeight ? worldHeight - y : cellSize;

      for (let col = 0; col < cols; col++) {
        const count = grid.getCellCount(col, row);
        if (count === 0) {
          continue;
        }

        let styleIndex = 0;
        if (count >= 12) {
          styleIndex = 3;
        } else if (count >= 6) {
          styleIndex = 2;
        } else if (count >= 3) {
          styleIndex = 1;
        }

        if (styleIndex !== currentStyleIndex) {
          const style = CELL_HEAT_STYLES[styleIndex];
          if (style !== undefined) {
            ctx.fillStyle = style;
          }
          currentStyleIndex = styleIndex;
        }

        const x = col * cellSize;
        const cellWidth = x + cellSize > worldWidth ? worldWidth - x : cellSize;
        ctx.fillRect(x, y, cellWidth, cellHeight);
      }
    }

    ctx.beginPath();
    for (let col = 1; col < cols; col++) {
      const x = col * cellSize;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, worldHeight);
    }
    for (let row = 1; row < rows; row++) {
      const y = row * cellSize;
      ctx.moveTo(0, y);
      ctx.lineTo(worldWidth, y);
    }
    ctx.strokeStyle = GRID_LINE_STYLE;
    ctx.lineWidth = 1 / camera.zoom;
    ctx.stroke();
  }

  public renderQueryProbe(
    ctx: CanvasRenderingContext2D,
    state: WorldState,
    camera: Camera,
    worldX: number,
    worldY: number,
    radius: number,
  ): void {
    const worldWidth = state.width;
    const worldHeight = state.height;

    if (worldX < 0 || worldX > worldWidth || worldY < 0 || worldY > worldHeight) {
      return;
    }

    const wrappedX = wrapCoordinate(worldX, worldWidth);
    const wrappedY = wrapCoordinate(worldY, worldHeight);
    const hitCount = state.agentGrid.queryRadius(wrappedX, wrappedY, radius, this.queryBuffer);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, worldWidth, worldHeight);
    ctx.clip();

    ctx.beginPath();
    for (let oyIndex = 0; oyIndex < 3; oyIndex++) {
      const oy = TORUS_OFFSETS[oyIndex];
      if (oy === undefined) {
        continue;
      }
      const cy = wrappedY + oy * worldHeight;
      if (cy + radius < 0 || cy - radius > worldHeight) {
        continue;
      }

      for (let oxIndex = 0; oxIndex < 3; oxIndex++) {
        const ox = TORUS_OFFSETS[oxIndex];
        if (ox === undefined) {
          continue;
        }
        const cx = wrappedX + ox * worldWidth;
        if (cx + radius < 0 || cx - radius > worldWidth) {
          continue;
        }
        ctx.moveTo(cx + radius, cy);
        ctx.arc(cx, cy, radius, 0, TWO_PI);
      }
    }

    ctx.fillStyle = QUERY_FILL_STYLE;
    ctx.fill();
    ctx.strokeStyle = QUERY_STROKE_STYLE;
    ctx.lineWidth = 1.5 / camera.zoom;
    ctx.stroke();
    ctx.restore();

    if (hitCount === 0) {
      return;
    }

    ctx.beginPath();
    for (let i = 0; i < hitCount; i++) {
      const agent = this.queryBuffer[i];
      if (agent === undefined) {
        continue;
      }
      const ringRadius = agent.genome.radius + 4;
      ctx.moveTo(agent.x + ringRadius, agent.y);
      ctx.arc(agent.x, agent.y, ringRadius, 0, TWO_PI);
    }
    ctx.strokeStyle = QUERY_HIT_STROKE_STYLE;
    ctx.lineWidth = 1.6 / camera.zoom;
    ctx.stroke();
  }

  public renderVisionRays(
    ctx: CanvasRenderingContext2D,
    state: WorldState,
    camera: Camera,
  ): void {
    const agents = state.agents;
    const agentCount = agents.length;
    if (agentCount === 0) {
      return;
    }

    const invZoom = 1 / camera.zoom;
    const typeCount = RAY_TARGET_TYPES.length;

    for (let typeIdx = 0; typeIdx < typeCount; typeIdx++) {
      const targetType = RAY_TARGET_TYPES[typeIdx];
      const strokeStyle = RAY_STROKE_STYLES[typeIdx];
      const baseLineWidth = RAY_LINE_WIDTHS[typeIdx];
      if (
        targetType === undefined ||
        strokeStyle === undefined ||
        baseLineWidth === undefined
      ) {
        continue;
      }

      let hasSegments = false;
      ctx.beginPath();

      for (let i = 0; i < agentCount; i++) {
        const agent = agents[i];
        if (agent === undefined || !agent.alive) {
          continue;
        }

        const rays = agent.lastRays;
        const visionRange = agent.genome.visionRange;
        const sectorStep = agent.genome.visionFov / RAY_COUNT;
        const originX = agent.x;
        const originY = agent.y;
        const baseAngle = agent.angle;

        for (let r = 0; r < RAY_COUNT; r++) {
          const ray = rays[r];
          if (ray === undefined || ray.targetType !== targetType) {
            continue;
          }

          const rayAngle = baseAngle + (r - CENTER_RAY_INDEX) * sectorStep;
          const rayLength = ray.distanceNorm * visionRange;
          ctx.moveTo(originX, originY);
          ctx.lineTo(
            originX + Math.cos(rayAngle) * rayLength,
            originY + Math.sin(rayAngle) * rayLength,
          );
          hasSegments = true;
        }
      }

      if (hasSegments) {
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = baseLineWidth * invZoom;
        ctx.stroke();
      }
    }
  }
}
