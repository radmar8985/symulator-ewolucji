export type Species = 'herbivore' | 'predator';

export interface Genome {
  readonly maxSpeed: number;
  readonly radius: number;
  readonly visionRange: number;
  readonly visionFov: number;
  readonly weights: Float32Array;
}

export interface NeuralNetwork {
  readonly inputSize: number;
  readonly hiddenSize: number;
  readonly outputSize: number;
  readonly weights: Float32Array;
  readonly inputs: Float32Array;
  readonly hidden: Float32Array;
  readonly outputs: Float32Array;
  forward(inputBuffer: Float32Array): Float32Array;
}

export interface RayHit {
  distanceNorm: number;
  targetType: 'none' | 'food' | 'herbivore' | 'predator';
}

export interface Agent {
  id: number;
  parentId: number | null;
  lineageId: number;
  species: Species;
  generation: number;
  x: number;
  y: number;
  angle: number;
  speed: number;
  angularVelocity: number;
  energy: number;
  maxEnergy: number;
  age: number;
  offspringCount: number;
  attackCooldown: number;
  alive: boolean;
  genome: Genome;
  brain: NeuralNetwork;
  lastRays: RayHit[];
}

export interface Food {
  id: number;
  x: number;
  y: number;
  energy: number;
  consumed: boolean;
}

export interface SpatialEntity {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

export interface SpatialIndex<T extends SpatialEntity> {
  clear(): void;
  insert(entity: T): void;
  queryRadius(
    x: number,
    y: number,
    radius: number,
    resultBuffer: T[],
  ): number;
  getCellSize(): number;
  getDimensions(): { readonly cols: number; readonly rows: number };
  getCellCount(col: number, row: number): number;
}

export interface TelemetrySample {
  readonly tick: number;
  readonly herbivoreCount: number;
  readonly predatorCount: number;
  readonly foodCount: number;
  readonly avgHerbivoreSpeed: number;
  readonly avgPredatorSpeed: number;
  readonly avgVisionRange: number;
  readonly maxGeneration: number;
}

export interface WorldState {
  readonly seed: number;
  readonly tick: number;
  readonly width: number;
  readonly height: number;
  readonly agents: readonly Agent[];
  readonly food: readonly Food[];
  readonly agentGrid: SpatialIndex<Agent>;
  readonly foodGrid: SpatialIndex<Food>;
  readonly telemetry: readonly TelemetrySample[];
}
