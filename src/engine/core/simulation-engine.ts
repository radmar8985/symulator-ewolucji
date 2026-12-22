import { DEFAULT_SIMULATION_CONFIG, type SimulationConfig } from '../config/default-config.js';
import { createInitialAgents } from '../entities/agent.js';
import { createInitialFood } from '../entities/food.js';
import { SpatialHashGrid } from '../spatial/spatial-hash-grid.js';
import { updateMovementSystem } from '../systems/movement-system.js';
import { SensorySystem } from '../systems/sensory-system.js';
import { Xoshiro128StarStar } from './prng.js';
import type { Agent, Food, SpatialIndex, TelemetrySample, WorldState } from './world-state.js';

export class SimulationEngine {
  private seed: number;
  private readonly config: SimulationConfig;
  private readonly prng: Xoshiro128StarStar;
  private tick = 0;
  private readonly agents: Agent[] = [];
  private readonly food: Food[] = [];
  private readonly agentGrid: SpatialHashGrid<Agent>;
  private readonly herbivoreGrid: SpatialHashGrid<Agent>;
  private readonly predatorGrid: SpatialHashGrid<Agent>;
  private readonly foodGrid: SpatialHashGrid<Food>;
  private readonly sensorySystem: SensorySystem = new SensorySystem();
  private readonly telemetry: TelemetrySample[] = [];
  private readonly readOnlyState: WorldState;

  public constructor(seed: number, config: SimulationConfig = DEFAULT_SIMULATION_CONFIG) {
    this.seed = seed;
    this.config = config;
    this.prng = new Xoshiro128StarStar(seed);
    this.agentGrid = new SpatialHashGrid<Agent>(
      config.worldWidth,
      config.worldHeight,
      config.spatialCellSize,
    );
    this.herbivoreGrid = new SpatialHashGrid<Agent>(
      config.worldWidth,
      config.worldHeight,
      config.spatialCellSize,
    );
    this.predatorGrid = new SpatialHashGrid<Agent>(
      config.worldWidth,
      config.worldHeight,
      config.spatialCellSize,
    );
    this.foodGrid = new SpatialHashGrid<Food>(
      config.worldWidth,
      config.worldHeight,
      config.spatialCellSize,
    );

    const engine = this;
    this.readOnlyState = {
      get seed(): number {
        return engine.seed;
      },
      get tick(): number {
        return engine.tick;
      },
      get width(): number {
        return engine.config.worldWidth;
      },
      get height(): number {
        return engine.config.worldHeight;
      },
      get agents(): readonly Agent[] {
        return engine.agents;
      },
      get food(): readonly Food[] {
        return engine.food;
      },
      get agentGrid(): SpatialIndex<Agent> {
        return engine.agentGrid;
      },
      get foodGrid(): SpatialIndex<Food> {
        return engine.foodGrid;
      },
      get telemetry(): readonly TelemetrySample[] {
        return engine.telemetry;
      },
    };

    this.initializeWorld();
  }

  public step(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) {
      throw new RangeError(`Invalid dt: expected a positive finite number, received ${dt}.`);
    }

    this.rebuildSpatialIndexes();
    this.sensorySystem.update(
      this.agents,
      this.herbivoreGrid,
      this.predatorGrid,
      this.foodGrid,
      this.config,
    );
    updateMovementSystem(this.agents, this.config, dt);
    this.tick += 1;
  }

  public reset(newSeed?: number): void {
    if (newSeed !== undefined) {
      this.seed = newSeed;
    }
    this.tick = 0;
    this.agents.length = 0;
    this.food.length = 0;
    this.telemetry.length = 0;
    this.prng.seed(this.seed);
    this.initializeWorld();
  }

  public getConfig(): SimulationConfig {
    return this.config;
  }

  public getPrngState(): readonly [number, number, number, number] {
    return this.prng.getState();
  }

  public getReadOnlyState(): WorldState {
    return this.readOnlyState;
  }

  private initializeWorld(): void {
    const initialAgents = createInitialAgents(this.config, this.prng, 1);
    for (let i = 0; i < initialAgents.length; i++) {
      const agent = initialAgents[i];
      if (agent !== undefined) {
        this.agents.push(agent);
      }
    }

    const initialFood = createInitialFood(this.config, this.prng, 1);
    for (let i = 0; i < initialFood.length; i++) {
      const item = initialFood[i];
      if (item !== undefined) {
        this.food.push(item);
      }
    }

    this.rebuildSpatialIndexes();
  }

  private rebuildSpatialIndexes(): void {
    this.agentGrid.clear();
    this.herbivoreGrid.clear();
    this.predatorGrid.clear();
    const agentCount = this.agents.length;
    for (let i = 0; i < agentCount; i++) {
      const agent = this.agents[i];
      if (agent !== undefined && agent.alive) {
        this.agentGrid.insert(agent);
        if (agent.species === 'herbivore') {
          this.herbivoreGrid.insert(agent);
        } else {
          this.predatorGrid.insert(agent);
        }
      }
    }

    this.foodGrid.clear();
    const foodCount = this.food.length;
    for (let i = 0; i < foodCount; i++) {
      const item = this.food[i];
      if (item !== undefined && !item.consumed) {
        this.foodGrid.insert(item);
      }
    }
  }
}
