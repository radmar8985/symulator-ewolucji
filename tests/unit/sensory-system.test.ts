import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SIMULATION_CONFIG,
  type SimulationConfig,
} from '../../src/engine/config/default-config.js';
import { Xoshiro128StarStar } from '../../src/engine/core/prng.js';
import type { Agent, Food, Species } from '../../src/engine/core/world-state.js';
import { createInitialAgent } from '../../src/engine/entities/agent.js';
import { SpatialHashGrid } from '../../src/engine/spatial/spatial-hash-grid.js';
import { RAY_COUNT, SensorySystem } from '../../src/engine/systems/sensory-system.js';

const TEST_CONFIG: SimulationConfig = {
  ...DEFAULT_SIMULATION_CONFIG,
  worldWidth: 1000,
  worldHeight: 800,
  spatialCellSize: 100,
};

function makeAgent(
  id: number,
  species: Species,
  x: number,
  y: number,
  angle: number,
  visionRange = 200,
  visionFov = 2.0,
): Agent {
  const prng = new Xoshiro128StarStar(id * 31);
  const agent = createInitialAgent(id, species, TEST_CONFIG, prng);
  agent.x = x;
  agent.y = y;
  agent.angle = angle;
  agent.genome = {
    ...agent.genome,
    visionRange,
    visionFov,
  };
  return agent;
}

function makeFood(id: number, x: number, y: number, consumed = false): Food {
  return {
    id,
    x,
    y,
    energy: TEST_CONFIG.foodEnergy,
    consumed,
  };
}

function createGrids(
  agents: readonly Agent[],
  food: readonly Food[],
): {
  readonly herbivoreGrid: SpatialHashGrid<Agent>;
  readonly predatorGrid: SpatialHashGrid<Agent>;
  readonly foodGrid: SpatialHashGrid<Food>;
} {
  const herbivoreGrid = new SpatialHashGrid<Agent>(
    TEST_CONFIG.worldWidth,
    TEST_CONFIG.worldHeight,
    TEST_CONFIG.spatialCellSize,
  );
  const predatorGrid = new SpatialHashGrid<Agent>(
    TEST_CONFIG.worldWidth,
    TEST_CONFIG.worldHeight,
    TEST_CONFIG.spatialCellSize,
  );
  const foodGrid = new SpatialHashGrid<Food>(
    TEST_CONFIG.worldWidth,
    TEST_CONFIG.worldHeight,
    TEST_CONFIG.spatialCellSize,
  );

  for (const agent of agents) {
    if (agent.alive) {
      if (agent.species === 'herbivore') {
        herbivoreGrid.insert(agent);
      } else {
        predatorGrid.insert(agent);
      }
    }
  }
  for (const item of food) {
    if (!item.consumed) {
      foodGrid.insert(item);
    }
  }

  return { herbivoreGrid, predatorGrid, foodGrid };
}

describe('SensorySystem', () => {
  it('detects food directly ahead in center sector (2) and in outer side sectors (0 and 4)', () => {
    const sensory = new SensorySystem();
    const visionRange = 200;
    const visionFov = 2.0;
    const herbivore = makeAgent(1, 'herbivore', 500, 400, 0, visionRange, visionFov);

    const centerFood = makeFood(1, 600, 400);
    const leftAngle = -0.4 * visionFov;
    const rightAngle = 0.4 * visionFov;
    const leftFood = makeFood(
      2,
      500 + Math.cos(leftAngle) * 150,
      400 + Math.sin(leftAngle) * 150,
    );
    const rightFood = makeFood(
      3,
      500 + Math.cos(rightAngle) * 50,
      400 + Math.sin(rightAngle) * 50,
    );

    const { herbivoreGrid, predatorGrid, foodGrid } = createGrids(
      [herbivore],
      [centerFood, leftFood, rightFood],
    );
    sensory.update([herbivore], herbivoreGrid, predatorGrid, foodGrid, TEST_CONFIG);

    expect(herbivore.brain.inputs[0]).toBeCloseTo(1 - 150 / visionRange, 5);
    expect(herbivore.brain.inputs[2]).toBe(0);
    expect(herbivore.brain.inputs[4]).toBeCloseTo(1 - 100 / visionRange, 5);
    expect(herbivore.brain.inputs[6]).toBe(0);
    expect(herbivore.brain.inputs[8]).toBeCloseTo(1 - 50 / visionRange, 5);

    expect(herbivore.lastRays[0]?.targetType).toBe('food');
    expect(herbivore.lastRays[0]?.distanceNorm).toBeCloseTo(0.75, 5);
    expect(herbivore.lastRays[1]?.targetType).toBe('none');
    expect(herbivore.lastRays[1]?.distanceNorm).toBe(1);
    expect(herbivore.lastRays[2]?.targetType).toBe('food');
    expect(herbivore.lastRays[2]?.distanceNorm).toBeCloseTo(0.5, 5);
    expect(herbivore.lastRays[3]?.targetType).toBe('none');
    expect(herbivore.lastRays[4]?.targetType).toBe('food');
    expect(herbivore.lastRays[4]?.distanceNorm).toBeCloseTo(0.25, 5);
  });

  it('ignores targets outside visionFov, outside visionRange, or already consumed', () => {
    const sensory = new SensorySystem();
    const herbivore = makeAgent(1, 'herbivore', 500, 400, 0, 150, 1.5);

    const behindFood = makeFood(1, 420, 400);
    const outOfRangeFood = makeFood(2, 700, 400);
    const consumedFood = makeFood(3, 550, 400, true);
    const behindPredator = makeAgent(2, 'predator', 450, 400, 0);

    const { herbivoreGrid, predatorGrid, foodGrid } = createGrids(
      [herbivore, behindPredator],
      [behindFood, outOfRangeFood, consumedFood],
    );
    foodGrid.insert(consumedFood);

    sensory.update([herbivore], herbivoreGrid, predatorGrid, foodGrid, TEST_CONFIG);

    for (let i = 0; i < RAY_COUNT * 2; i++) {
      expect(herbivore.brain.inputs[i]).toBe(0);
    }
    for (let r = 0; r < RAY_COUNT; r++) {
      expect(herbivore.lastRays[r]?.targetType).toBe('none');
      expect(herbivore.lastRays[r]?.distanceNorm).toBe(1);
    }
  });

  it('detects targets across the toroidal world boundary', () => {
    const sensory = new SensorySystem();
    const visionRange = 100;
    const herbivore = makeAgent(
      1,
      'herbivore',
      TEST_CONFIG.worldWidth - 10,
      400,
      0,
      visionRange,
      2.0,
    );
    const wrappedFood = makeFood(1, 15, 400);

    const { herbivoreGrid, predatorGrid, foodGrid } = createGrids([herbivore], [wrappedFood]);
    sensory.update([herbivore], herbivoreGrid, predatorGrid, foodGrid, TEST_CONFIG);

    expect(herbivore.brain.inputs[4]).toBeCloseTo(1 - 25 / visionRange, 5);
    expect(herbivore.lastRays[2]?.targetType).toBe('food');
    expect(herbivore.lastRays[2]?.distanceNorm).toBeCloseTo(0.25, 5);
  });

  it('separates channels A and B correctly for herbivore and predator and ignores self', () => {
    const sensory = new SensorySystem();
    const visionRange = 200;

    const herbivore = makeAgent(1, 'herbivore', 400, 400, 0, visionRange, 2.0);
    const otherHerbivore = makeAgent(2, 'herbivore', 450, 400, 0, visionRange, 2.0);
    const predator = makeAgent(3, 'predator', 500, 400, Math.PI, visionRange, 2.0);
    const rivalPredator = makeAgent(4, 'predator', 440, 400, 0, visionRange, 2.0);
    const foodAheadOfPredator = makeFood(1, 480, 400);

    herbivore.energy = 100;
    herbivore.maxEnergy = 200;
    herbivore.speed = 62.5;
    herbivore.age = 90;

    predator.attackCooldown = 0.5;

    const agents = [herbivore, otherHerbivore, predator, rivalPredator];
    const { herbivoreGrid, predatorGrid, foodGrid } = createGrids(agents, [foodAheadOfPredator]);

    sensory.update(agents, herbivoreGrid, predatorGrid, foodGrid, TEST_CONFIG);

    expect(herbivore.brain.inputs[4]).toBeCloseTo(1 - 80 / visionRange, 5);
    expect(herbivore.brain.inputs[5]).toBeCloseTo(1 - 40 / visionRange, 5);
    expect(herbivore.lastRays[2]?.targetType).toBe('predator');
    expect(herbivore.lastRays[2]?.distanceNorm).toBeCloseTo(40 / visionRange, 5);
    expect(herbivore.brain.inputs[10]).toBeCloseTo(0.5, 5);
    expect(herbivore.brain.inputs[11]).toBeCloseTo(0.5, 5);
    expect(herbivore.brain.inputs[12]).toBeCloseTo(90 / TEST_CONFIG.herbivore.maxAge, 5);

    expect(predator.brain.inputs[4]).toBeCloseTo(1 - 50 / visionRange, 5);
    expect(predator.brain.inputs[5]).toBeCloseTo(1 - 60 / visionRange, 5);
    expect(predator.lastRays[2]?.targetType).toBe('herbivore');
    expect(predator.lastRays[2]?.distanceNorm).toBeCloseTo(50 / visionRange, 5);
    expect(predator.brain.inputs[12]).toBe(1);

    const soloPredator = makeAgent(10, 'predator', 200, 200, 0, visionRange, 2.0);
    soloPredator.attackCooldown = 0;
    const ignoredFood = makeFood(2, 230, 200);
    const soloGrids = createGrids([soloPredator], [ignoredFood]);

    sensory.update(
      [soloPredator],
      soloGrids.herbivoreGrid,
      soloGrids.predatorGrid,
      soloGrids.foodGrid,
      TEST_CONFIG,
    );

    for (let i = 0; i < RAY_COUNT * 2; i++) {
      expect(soloPredator.brain.inputs[i]).toBe(0);
    }
    expect(soloPredator.lastRays[2]?.targetType).toBe('none');
    expect(soloPredator.brain.inputs[12]).toBe(0);
  });

  it('selects the closest target when multiple targets fall in the same sector', () => {
    const sensory = new SensorySystem();
    const visionRange = 200;
    const herbivore = makeAgent(1, 'herbivore', 300, 300, 0, visionRange, 2.0);

    const farFood = makeFood(1, 460, 300);
    const nearFood = makeFood(2, 340, 300);

    const { herbivoreGrid, predatorGrid, foodGrid } = createGrids(
      [herbivore],
      [farFood, nearFood],
    );
    sensory.update([herbivore], herbivoreGrid, predatorGrid, foodGrid, TEST_CONFIG);

    expect(herbivore.brain.inputs[4]).toBeCloseTo(1 - 40 / visionRange, 5);
    expect(herbivore.lastRays[2]?.targetType).toBe('food');
    expect(herbivore.lastRays[2]?.distanceNorm).toBeCloseTo(40 / visionRange, 5);
  });
});
