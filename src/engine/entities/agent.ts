import type { SimulationConfig } from '../config/default-config.js';
import type { PRNG } from '../core/prng.js';
import type { Agent, Genome, NeuralNetwork, RayHit, Species } from '../core/world-state.js';

const BASE_SPEED_RATIO = 0.65;

export function createStubBrain(
  inputSize: number,
  hiddenSize: number,
  outputSize: number,
): NeuralNetwork {
  const weightCount = inputSize * hiddenSize + hiddenSize + hiddenSize * outputSize + outputSize;
  const weights = new Float32Array(weightCount);
  const inputs = new Float32Array(inputSize);
  const hidden = new Float32Array(hiddenSize);
  const outputs = new Float32Array(outputSize);

  return {
    inputSize,
    hiddenSize,
    outputSize,
    weights,
    inputs,
    hidden,
    outputs,
    forward(inputBuffer: Float32Array): Float32Array {
      const count = inputBuffer.length < inputs.length ? inputBuffer.length : inputs.length;
      for (let i = 0; i < count; i++) {
        inputs[i] = inputBuffer[i] ?? 0;
      }
      return outputs;
    },
  };
}

function createEmptyRays(rayCount: number): RayHit[] {
  const rays = new Array<RayHit>(rayCount);
  for (let i = 0; i < rayCount; i++) {
    rays[i] = {
      distanceNorm: 0,
      targetType: 'none',
    };
  }
  return rays;
}

export function createInitialAgent(
  id: number,
  species: Species,
  config: SimulationConfig,
  prng: PRNG,
): Agent {
  const speciesConfig = species === 'herbivore' ? config.herbivore : config.predator;
  const brain = createStubBrain(
    config.neuralInputSize,
    config.neuralHiddenSize,
    config.neuralOutputSize,
  );

  const genome: Genome = {
    maxSpeed: speciesConfig.maxSpeed,
    radius: speciesConfig.radius,
    visionRange: speciesConfig.visionRange,
    visionFov: speciesConfig.visionFov,
    weights: brain.weights,
  };

  return {
    id,
    parentId: null,
    lineageId: id,
    species,
    generation: 0,
    x: prng.nextRange(0, config.worldWidth),
    y: prng.nextRange(0, config.worldHeight),
    angle: prng.nextRange(-Math.PI, Math.PI),
    speed: speciesConfig.maxSpeed * BASE_SPEED_RATIO,
    angularVelocity: 0,
    energy: speciesConfig.startEnergy,
    maxEnergy: speciesConfig.maxEnergy,
    age: 0,
    offspringCount: 0,
    attackCooldown: 0,
    alive: true,
    genome,
    brain,
    lastRays: createEmptyRays(config.rayCount),
  };
}

export function createInitialAgents(
  config: SimulationConfig,
  prng: PRNG,
  startId = 1,
): Agent[] {
  const totalAgents = config.initialHerbivores + config.initialPredators;
  const agents = new Array<Agent>(totalAgents);
  let nextId = startId;
  let index = 0;

  for (let i = 0; i < config.initialHerbivores; i++) {
    agents[index] = createInitialAgent(nextId, 'herbivore', config, prng);
    nextId += 1;
    index += 1;
  }

  for (let i = 0; i < config.initialPredators; i++) {
    agents[index] = createInitialAgent(nextId, 'predator', config, prng);
    nextId += 1;
    index += 1;
  }

  return agents;
}
