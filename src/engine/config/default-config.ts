export const FIXED_DT = 1 / 60;

export interface TraitRange {
  readonly min: number;
  readonly max: number;
}

export interface SpeciesConfig {
  readonly radius: number;
  readonly radiusRange: TraitRange;
  readonly maxSpeed: number;
  readonly maxSpeedRange: TraitRange;
  readonly visionRange: number;
  readonly visionRangeBounds: TraitRange;
  readonly visionFov: number;
  readonly visionFovRange: TraitRange;
  readonly startEnergy: number;
  readonly maxEnergy: number;
  readonly reproThreshold: number;
  readonly basalMetabolismCost: number;
  readonly movementCost: number;
  readonly sensoryCost: number;
  readonly maxAge: number;
}

export interface PredatorConfig extends SpeciesConfig {
  readonly preyBaseEnergy: number;
  readonly trophicEfficiency: number;
  readonly attackCooldown: number;
}

export interface MutationConfig {
  readonly weightMutationRate: number;
  readonly weightPerturbationStdDev: number;
  readonly weightExplorationRate: number;
  readonly weightExplorationStdDev: number;
  readonly weightClampMin: number;
  readonly weightClampMax: number;
  readonly traitMutationRate: number;
  readonly traitPerturbationStdDev: number;
}

export interface SimulationConfig {
  readonly worldWidth: number;
  readonly worldHeight: number;
  readonly spatialCellSize: number;
  readonly fixedDt: number;
  readonly initialFood: number;
  readonly maxFood: number;
  readonly foodSpawnRate: number;
  readonly foodEnergy: number;
  readonly initialHerbivores: number;
  readonly initialPredators: number;
  readonly rayCount: number;
  readonly neuralInputSize: number;
  readonly neuralHiddenSize: number;
  readonly neuralOutputSize: number;
  readonly accelerationRate: number;
  readonly maxAngularVelocity: number;
  readonly turnCost: number;
  readonly reproductionBirthCost: number;
  readonly reproductionParentEnergyShare: number;
  readonly reproductionChildEnergyShare: number;
  readonly minReproductionAge: number;
  readonly extinctionRescue: boolean;
  readonly minHerbivoresBeforeRescue: number;
  readonly minPredatorsBeforeRescue: number;
  readonly telemetrySampleInterval: number;
  readonly telemetryCapacity: number;
  readonly herbivore: SpeciesConfig;
  readonly predator: PredatorConfig;
  readonly mutation: MutationConfig;
}

export const DEFAULT_SIMULATION_CONFIG: SimulationConfig = Object.freeze({
  worldWidth: 2400,
  worldHeight: 1600,
  spatialCellSize: 200,
  fixedDt: FIXED_DT,
  initialFood: 320,
  maxFood: 550,
  foodSpawnRate: 14,
  foodEnergy: 38,
  initialHerbivores: 120,
  initialPredators: 18,
  rayCount: 5,
  neuralInputSize: 13,
  neuralHiddenSize: 8,
  neuralOutputSize: 2,
  accelerationRate: 6,
  maxAngularVelocity: 3.5,
  turnCost: 0.05,
  reproductionBirthCost: 0.05,
  reproductionParentEnergyShare: 0.5,
  reproductionChildEnergyShare: 0.45,
  minReproductionAge: 8,
  extinctionRescue: true,
  minHerbivoresBeforeRescue: 15,
  minPredatorsBeforeRescue: 4,
  telemetrySampleInterval: 30,
  telemetryCapacity: 600,
  herbivore: Object.freeze({
    radius: 8,
    radiusRange: Object.freeze({ min: 5, max: 14 }),
    maxSpeed: 125,
    maxSpeedRange: Object.freeze({ min: 70, max: 200 }),
    visionRange: 140,
    visionRangeBounds: Object.freeze({ min: 60, max: 260 }),
    visionFov: 2.1,
    visionFovRange: Object.freeze({ min: 0.6, max: 3.14 }),
    startEnergy: 100,
    maxEnergy: 200,
    reproThreshold: 150,
    basalMetabolismCost: 1.6,
    movementCost: 2.4,
    sensoryCost: 0.7,
    maxAge: 180,
  }),
  predator: Object.freeze({
    radius: 10,
    radiusRange: Object.freeze({ min: 7, max: 16 }),
    maxSpeed: 145,
    maxSpeedRange: Object.freeze({ min: 90, max: 225 }),
    visionRange: 180,
    visionRangeBounds: Object.freeze({ min: 90, max: 300 }),
    visionFov: 1.4,
    visionFovRange: Object.freeze({ min: 0.5, max: 2.6 }),
    startEnergy: 135,
    maxEnergy: 280,
    reproThreshold: 210,
    preyBaseEnergy: 45,
    trophicEfficiency: 0.65,
    basalMetabolismCost: 2.1,
    movementCost: 3.2,
    sensoryCost: 0.8,
    attackCooldown: 1.0,
    maxAge: 220,
  }),
  mutation: Object.freeze({
    weightMutationRate: 0.08,
    weightPerturbationStdDev: 0.18,
    weightExplorationRate: 0.1,
    weightExplorationStdDev: 0.65,
    weightClampMin: -4,
    weightClampMax: 4,
    traitMutationRate: 0.15,
    traitPerturbationStdDev: 0.08,
  }),
});
