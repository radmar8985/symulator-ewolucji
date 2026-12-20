import type { SimulationConfig } from '../config/default-config.js';
import type { PRNG } from '../core/prng.js';
import type { Food } from '../core/world-state.js';

export function createFood(
  id: number,
  config: SimulationConfig,
  prng: PRNG,
): Food {
  return {
    id,
    x: prng.nextRange(0, config.worldWidth),
    y: prng.nextRange(0, config.worldHeight),
    energy: config.foodEnergy,
    consumed: false,
  };
}

export function createInitialFood(
  config: SimulationConfig,
  prng: PRNG,
  startId = 1,
): Food[] {
  const count = config.initialFood;
  const items = new Array<Food>(count);
  let nextId = startId;

  for (let i = 0; i < count; i++) {
    items[i] = createFood(nextId, config, prng);
    nextId += 1;
  }

  return items;
}
