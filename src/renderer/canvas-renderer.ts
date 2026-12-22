import type { Agent, WorldState } from '../engine/core/world-state.js';
import type { Camera } from './camera.js';
import { DebugOverlayRenderer } from './debug-overlay-renderer.js';

export interface RenderOptions {
  readonly showDebugGrid: boolean;
  readonly showRays: boolean;
  readonly debugQueryWorldX: number | null;
  readonly debugQueryWorldY: number | null;
  readonly debugQueryRadius: number;
}

const TWO_PI = Math.PI * 2;
const FOOD_RADIUS = 3.2;

const CANVAS_BG_COLOR = '#070b12';
const WORLD_BG_COLOR = '#0d1522';
const WORLD_BORDER_COLOR = '#263854';
const FOOD_COLOR = '#34d399';
const HERBIVORE_COLOR = '#38bdf8';
const PREDATOR_COLOR = '#fb7185';

function traceAgentTriangle(ctx: CanvasRenderingContext2D, agent: Agent): void {
  const cos = Math.cos(agent.angle);
  const sin = Math.sin(agent.angle);
  const r = agent.genome.radius;

  const tipX = agent.x + cos * r * 1.45;
  const tipY = agent.y + sin * r * 1.45;
  const backX = agent.x - cos * r * 0.95;
  const backY = agent.y - sin * r * 0.95;
  const wingX = -sin * r * 0.85;
  const wingY = cos * r * 0.85;

  ctx.moveTo(tipX, tipY);
  ctx.lineTo(backX + wingX, backY + wingY);
  ctx.lineTo(backX - wingX, backY - wingY);
  ctx.closePath();
}

export class CanvasRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly debugOverlay: DebugOverlayRenderer;
  private cssWidth = 1;
  private cssHeight = 1;
  private dpr = 1;

  public constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (context === null) {
      throw new Error('Failed to acquire 2D rendering context.');
    }
    this.canvas = canvas;
    this.ctx = context;
    this.debugOverlay = new DebugOverlayRenderer();
  }

  public resize(cssWidth: number, cssHeight: number, dpr: number): void {
    const safeWidth = Math.max(1, Math.floor(cssWidth));
    const safeHeight = Math.max(1, Math.floor(cssHeight));
    const safeDpr = Math.max(1, dpr);

    this.cssWidth = safeWidth;
    this.cssHeight = safeHeight;
    this.dpr = safeDpr;

    const pixelWidth = Math.floor(safeWidth * safeDpr);
    const pixelHeight = Math.floor(safeHeight * safeDpr);

    if (this.canvas.width !== pixelWidth || this.canvas.height !== pixelHeight) {
      this.canvas.width = pixelWidth;
      this.canvas.height = pixelHeight;
    }
  }

  public render(state: WorldState, camera: Camera, options: RenderOptions): void {
    const ctx = this.ctx;
    const dpr = this.dpr;
    const zoom = camera.zoom;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = CANVAS_BG_COLOR;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    const scale = dpr * zoom;
    const offsetX = dpr * (this.cssWidth * 0.5 - camera.x * zoom);
    const offsetY = dpr * (this.cssHeight * 0.5 - camera.y * zoom);
    ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);

    ctx.fillStyle = WORLD_BG_COLOR;
    ctx.fillRect(0, 0, state.width, state.height);

    if (options.showDebugGrid) {
      this.debugOverlay.renderGrid(ctx, state, camera);
    }

    ctx.strokeStyle = WORLD_BORDER_COLOR;
    ctx.lineWidth = 1.5 / zoom;
    ctx.strokeRect(0, 0, state.width, state.height);

    if (options.showRays) {
      this.debugOverlay.renderVisionRays(ctx, state, camera);
    }

    this.renderFood(ctx, state);
    this.renderAgentsBySpecies(ctx, state, 'herbivore', HERBIVORE_COLOR);
    this.renderAgentsBySpecies(ctx, state, 'predator', PREDATOR_COLOR);

    if (
      options.showDebugGrid &&
      options.debugQueryWorldX !== null &&
      options.debugQueryWorldY !== null
    ) {
      this.debugOverlay.renderQueryProbe(
        ctx,
        state,
        camera,
        options.debugQueryWorldX,
        options.debugQueryWorldY,
        options.debugQueryRadius,
      );
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  private renderFood(ctx: CanvasRenderingContext2D, state: WorldState): void {
    const food = state.food;
    const foodCount = food.length;
    if (foodCount === 0) {
      return;
    }

    ctx.beginPath();
    for (let i = 0; i < foodCount; i++) {
      const item = food[i];
      if (item === undefined || item.consumed) {
        continue;
      }
      ctx.moveTo(item.x + FOOD_RADIUS, item.y);
      ctx.arc(item.x, item.y, FOOD_RADIUS, 0, TWO_PI);
    }
    ctx.fillStyle = FOOD_COLOR;
    ctx.fill();
  }

  private renderAgentsBySpecies(
    ctx: CanvasRenderingContext2D,
    state: WorldState,
    species: 'herbivore' | 'predator',
    color: string,
  ): void {
    const agents = state.agents;
    const agentCount = agents.length;
    if (agentCount === 0) {
      return;
    }

    ctx.beginPath();
    for (let i = 0; i < agentCount; i++) {
      const agent = agents[i];
      if (agent === undefined || !agent.alive || agent.species !== species) {
        continue;
      }
      traceAgentTriangle(ctx, agent);
    }
    ctx.fillStyle = color;
    ctx.fill();
  }
}
