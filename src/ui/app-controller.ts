import {
  DEFAULT_SIMULATION_CONFIG,
  FIXED_DT,
  type SimulationConfig,
} from '../engine/config/default-config.js';
import { SimulationEngine } from '../engine/core/simulation-engine.js';
import { Camera, type Point2D } from '../renderer/camera.js';
import { CanvasRenderer } from '../renderer/canvas-renderer.js';

export type SimulationMode = 'default' | 'stress';

export interface HudElements {
  readonly fpsValue: HTMLElement;
  readonly tpsValue: HTMLElement;
  readonly simMsValue: HTMLElement;
  readonly renderMsValue: HTMLElement;
  readonly agentsValue: HTMLElement;
  readonly debugGridButton: HTMLButtonElement;
  readonly debugRaysButton: HTMLButtonElement;
  readonly fitCameraButton: HTMLButtonElement;
  readonly defaultModeButton: HTMLButtonElement;
  readonly stressModeButton: HTMLButtonElement;
}

interface MutableRenderOptions {
  showDebugGrid: boolean;
  showRays: boolean;
  debugQueryWorldX: number | null;
  debugQueryWorldY: number | null;
  debugQueryRadius: number;
}

const FIXED_DT_MS = FIXED_DT * 1000;
const MAX_FRAME_DELTA_MS = 100;
const MAX_TICKS_PER_FRAME = 3;
const HUD_UPDATE_INTERVAL_MS = 100;
const METRIC_SMOOTHING = 0.15;
const DEFAULT_SEED = 42;
const STRESS_HERBIVORES = 870;
const STRESS_PREDATORS = 130;
const DEBUG_QUERY_RADIUS = 180;
const ZOOM_STEP_IN = 1.12;
const ZOOM_STEP_OUT = 1 / ZOOM_STEP_IN;

function createConfigForMode(mode: SimulationMode): SimulationConfig {
  if (mode === 'default') {
    return DEFAULT_SIMULATION_CONFIG;
  }
  return Object.freeze({
    ...DEFAULT_SIMULATION_CONFIG,
    initialHerbivores: STRESS_HERBIVORES,
    initialPredators: STRESS_PREDATORS,
  });
}

export class AppController {
  private readonly canvas: HTMLCanvasElement;
  private readonly hud: HudElements;
  private readonly camera: Camera;
  private readonly renderer: CanvasRenderer;
  private engine: SimulationEngine;
  private mode: SimulationMode = 'default';
  private rafId: number | null = null;
  private lastFrameTimeMs = 0;
  private lastHudUpdateMs = 0;
  private accumulatorMs = 0;

  private smoothedFps = 60;
  private smoothedTps = 60;
  private smoothedSimMs = 0;
  private smoothedRenderMs = 0;

  private isPanning = false;
  private activePointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private hasPointerInside = false;
  private pointerScreenX = 0;
  private pointerScreenY = 0;
  private readonly cursorWorldPoint: Point2D = { x: 0, y: 0 };

  private readonly renderOptions: MutableRenderOptions = {
    showDebugGrid: false,
    showRays: false,
    debugQueryWorldX: null,
    debugQueryWorldY: null,
    debugQueryRadius: DEBUG_QUERY_RADIUS,
  };

  public constructor(canvas: HTMLCanvasElement, hud: HudElements) {
    this.canvas = canvas;
    this.hud = hud;
    this.camera = new Camera();
    this.renderer = new CanvasRenderer(canvas);
    this.engine = new SimulationEngine(DEFAULT_SEED, createConfigForMode(this.mode));

    this.syncViewportSize();
    this.fitCamera();
    this.syncControlStates();
    this.bindEvents();
  }

  public start(): void {
    if (this.rafId !== null) {
      return;
    }
    this.lastFrameTimeMs = performance.now();
    this.lastHudUpdateMs = this.lastFrameTimeMs;
    this.accumulatorMs = 0;
    this.rafId = requestAnimationFrame(this.handleFrame);
  }

  public dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.unbindEvents();
  }

  public toggleDebugGrid(): void {
    this.renderOptions.showDebugGrid = !this.renderOptions.showDebugGrid;
    this.updateDebugQueryCoordinates();
    this.syncControlStates();
  }

  public toggleDebugRays(): void {
    this.renderOptions.showRays = !this.renderOptions.showRays;
    this.syncControlStates();
  }

  public fitCamera(): void {
    const state = this.engine.getReadOnlyState();
    this.camera.fitToWorld(state.width, state.height);
    this.updateDebugQueryCoordinates();
  }

  public setMode(mode: SimulationMode): void {
    if (this.mode === mode) {
      return;
    }
    this.mode = mode;
    this.engine = new SimulationEngine(DEFAULT_SEED, createConfigForMode(mode));
    this.accumulatorMs = 0;
    this.fitCamera();
    this.syncControlStates();
    this.updateHud();
  }

  private readonly handleFrame = (nowMs: number): void => {
    const rawDeltaMs = nowMs - this.lastFrameTimeMs;
    this.lastFrameTimeMs = nowMs;

    const clampedDeltaMs = rawDeltaMs > MAX_FRAME_DELTA_MS
      ? MAX_FRAME_DELTA_MS
      : (rawDeltaMs > 0 ? rawDeltaMs : 0);

    this.accumulatorMs += clampedDeltaMs;

    const simStartMs = performance.now();
    let ticksThisFrame = 0;
    while (this.accumulatorMs >= FIXED_DT_MS && ticksThisFrame < MAX_TICKS_PER_FRAME) {
      this.engine.step(FIXED_DT);
      this.accumulatorMs -= FIXED_DT_MS;
      ticksThisFrame += 1;
    }
    if (ticksThisFrame === MAX_TICKS_PER_FRAME && this.accumulatorMs >= FIXED_DT_MS) {
      this.accumulatorMs = 0;
    }
    const simElapsedMs = performance.now() - simStartMs;

    const renderStartMs = performance.now();
    this.renderer.render(this.engine.getReadOnlyState(), this.camera, this.renderOptions);
    const renderElapsedMs = performance.now() - renderStartMs;

    if (rawDeltaMs > 0) {
      const instantFps = 1000 / rawDeltaMs;
      const instantTps = (ticksThisFrame * 1000) / rawDeltaMs;
      this.smoothedFps += (instantFps - this.smoothedFps) * METRIC_SMOOTHING;
      this.smoothedTps += (instantTps - this.smoothedTps) * METRIC_SMOOTHING;
    }
    this.smoothedSimMs += (simElapsedMs - this.smoothedSimMs) * METRIC_SMOOTHING;
    this.smoothedRenderMs += (renderElapsedMs - this.smoothedRenderMs) * METRIC_SMOOTHING;

    if (nowMs - this.lastHudUpdateMs >= HUD_UPDATE_INTERVAL_MS) {
      this.lastHudUpdateMs = nowMs;
      this.updateHud();
    }

    this.rafId = requestAnimationFrame(this.handleFrame);
  };

  private readonly handleResize = (): void => {
    this.syncViewportSize();
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) {
      return;
    }
    this.isPanning = true;
    this.activePointerId = event.pointerId;
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;
    this.canvas.setPointerCapture(event.pointerId);
    this.canvas.classList.add('is-panning');
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerScreenX = event.clientX - rect.left;
    this.pointerScreenY = event.clientY - rect.top;
    this.hasPointerInside = true;

    if (this.isPanning && this.activePointerId === event.pointerId) {
      const deltaX = event.clientX - this.lastPointerX;
      const deltaY = event.clientY - this.lastPointerY;
      this.lastPointerX = event.clientX;
      this.lastPointerY = event.clientY;
      this.camera.panByScreenDelta(deltaX, deltaY);
    }

    this.updateDebugQueryCoordinates();
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    if (this.activePointerId !== event.pointerId) {
      return;
    }
    this.isPanning = false;
    this.activePointerId = null;
    if (this.canvas.hasPointerCapture(event.pointerId)) {
      this.canvas.releasePointerCapture(event.pointerId);
    }
    this.canvas.classList.remove('is-panning');
  };

  private readonly handlePointerLeave = (): void => {
    this.hasPointerInside = false;
    this.renderOptions.debugQueryWorldX = null;
    this.renderOptions.debugQueryWorldY = null;
  };

  private readonly handleWheel = (event: WheelEvent): void => {
    event.preventDefault();
    const rect = this.canvas.getBoundingClientRect();
    const screenX = event.clientX - rect.left;
    const screenY = event.clientY - rect.top;
    this.pointerScreenX = screenX;
    this.pointerScreenY = screenY;
    this.hasPointerInside = true;

    const zoomFactor = event.deltaY < 0 ? ZOOM_STEP_IN : ZOOM_STEP_OUT;
    this.camera.zoomAtScreenPoint(screenX, screenY, zoomFactor);
    this.updateDebugQueryCoordinates();
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    const key = event.key.toLowerCase();
    if (key === 'd') {
      this.toggleDebugGrid();
    } else if (key === 'r') {
      this.toggleDebugRays();
    } else if (key === 'f') {
      this.fitCamera();
    }
  };

  private readonly handleDebugGridClick = (): void => {
    this.toggleDebugGrid();
  };

  private readonly handleDebugRaysClick = (): void => {
    this.toggleDebugRays();
  };

  private readonly handleFitCameraClick = (): void => {
    this.fitCamera();
  };

  private readonly handleDefaultModeClick = (): void => {
    this.setMode('default');
  };

  private readonly handleStressModeClick = (): void => {
    this.setMode('stress');
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointercancel', this.handlePointerUp);
    this.canvas.addEventListener('pointerleave', this.handlePointerLeave);
    this.canvas.addEventListener('wheel', this.handleWheel, { passive: false });
    this.hud.debugGridButton.addEventListener('click', this.handleDebugGridClick);
    this.hud.debugRaysButton.addEventListener('click', this.handleDebugRaysClick);
    this.hud.fitCameraButton.addEventListener('click', this.handleFitCameraClick);
    this.hud.defaultModeButton.addEventListener('click', this.handleDefaultModeClick);
    this.hud.stressModeButton.addEventListener('click', this.handleStressModeClick);
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointercancel', this.handlePointerUp);
    this.canvas.removeEventListener('pointerleave', this.handlePointerLeave);
    this.canvas.removeEventListener('wheel', this.handleWheel);
    this.hud.debugGridButton.removeEventListener('click', this.handleDebugGridClick);
    this.hud.debugRaysButton.removeEventListener('click', this.handleDebugRaysClick);
    this.hud.fitCameraButton.removeEventListener('click', this.handleFitCameraClick);
    this.hud.defaultModeButton.removeEventListener('click', this.handleDefaultModeClick);
    this.hud.stressModeButton.removeEventListener('click', this.handleStressModeClick);
  }

  private syncViewportSize(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = window.devicePixelRatio || 1;
    this.camera.setViewportSize(width, height);
    this.renderer.resize(width, height, dpr);
  }

  private updateDebugQueryCoordinates(): void {
    if (!this.renderOptions.showDebugGrid || !this.hasPointerInside) {
      this.renderOptions.debugQueryWorldX = null;
      this.renderOptions.debugQueryWorldY = null;
      return;
    }
    this.camera.screenToWorld(
      this.pointerScreenX,
      this.pointerScreenY,
      this.cursorWorldPoint,
    );
    this.renderOptions.debugQueryWorldX = this.cursorWorldPoint.x;
    this.renderOptions.debugQueryWorldY = this.cursorWorldPoint.y;
  }

  private syncControlStates(): void {
    this.hud.debugGridButton.classList.toggle('is-active', this.renderOptions.showDebugGrid);
    this.hud.debugGridButton.setAttribute('aria-pressed', String(this.renderOptions.showDebugGrid));
    this.hud.debugRaysButton.classList.toggle('is-active', this.renderOptions.showRays);
    this.hud.debugRaysButton.setAttribute('aria-pressed', String(this.renderOptions.showRays));
    this.hud.defaultModeButton.classList.toggle('is-active', this.mode === 'default');
    this.hud.stressModeButton.classList.toggle('is-active', this.mode === 'stress');
  }

  private updateHud(): void {
    const state = this.engine.getReadOnlyState();
    this.hud.fpsValue.textContent = this.smoothedFps.toFixed(0);
    this.hud.tpsValue.textContent = this.smoothedTps.toFixed(0);
    this.hud.simMsValue.textContent = `${this.smoothedSimMs.toFixed(2)} ms`;
    this.hud.renderMsValue.textContent = `${this.smoothedRenderMs.toFixed(2)} ms`;
    this.hud.agentsValue.textContent = String(state.agents.length);
  }
}
