import './styles.css';
import { AppController, type HudElements } from './ui/app-controller.js';

function requireElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (element === null) {
    throw new Error(`Missing required DOM element: #${id}`);
  }
  return element as T;
}

const canvas = requireElement<HTMLCanvasElement>('simulation-canvas');
const hud: HudElements = {
  fpsValue: requireElement<HTMLElement>('metric-fps'),
  tpsValue: requireElement<HTMLElement>('metric-tps'),
  simMsValue: requireElement<HTMLElement>('metric-sim-ms'),
  renderMsValue: requireElement<HTMLElement>('metric-render-ms'),
  agentsValue: requireElement<HTMLElement>('metric-agents'),
  debugGridButton: requireElement<HTMLButtonElement>('btn-debug-grid'),
  debugRaysButton: requireElement<HTMLButtonElement>('btn-debug-rays'),
  fitCameraButton: requireElement<HTMLButtonElement>('btn-fit-camera'),
  defaultModeButton: requireElement<HTMLButtonElement>('btn-mode-default'),
  stressModeButton: requireElement<HTMLButtonElement>('btn-mode-stress'),
};

const controller = new AppController(canvas, hud);
controller.start();
