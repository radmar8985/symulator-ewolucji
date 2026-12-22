import { clamp, toroidalDelta, wrapAngle } from '../../shared/math-utils.js';
import type { SimulationConfig } from '../config/default-config.js';
import type { Agent, Food, RayHit, SpatialIndex } from '../core/world-state.js';

export const RAY_COUNT = 5;

const ENERGY_INPUT_INDEX = 10;
const SPEED_INPUT_INDEX = 11;
const STATE_INPUT_INDEX = 12;

export class SensorySystem {
  private readonly foodBuffer: Food[] = [];
  private readonly agentBuffer: Agent[] = [];

  public update(
    agents: readonly Agent[],
    herbivoreGrid: SpatialIndex<Agent>,
    predatorGrid: SpatialIndex<Agent>,
    foodGrid: SpatialIndex<Food>,
    config: SimulationConfig,
  ): void {
    const worldWidth = config.worldWidth;
    const worldHeight = config.worldHeight;
    const herbivoreMaxAge = config.herbivore.maxAge;
    const totalAgents = agents.length;

    for (let i = 0; i < totalAgents; i++) {
      const agent = agents[i];
      if (agent === undefined || !agent.alive) {
        continue;
      }

      const inputs = agent.brain.inputs;
      inputs.fill(0);

      const rays = agent.lastRays;
      for (let r = 0; r < RAY_COUNT; r++) {
        const ray = rays[r];
        if (ray !== undefined) {
          ray.distanceNorm = 1;
          ray.targetType = 'none';
        }
      }

      const visionRange = agent.genome.visionRange;
      const visionFov = agent.genome.visionFov;

      if (visionRange > 0 && visionFov > 0) {
        const visionRangeSq = visionRange * visionRange;
        const invVisionRange = 1 / visionRange;
        const halfFov = visionFov * 0.5;
        const invFov = 1 / visionFov;
        const agentX = agent.x;
        const agentY = agent.y;
        const agentAngle = agent.angle;

        if (agent.species === 'herbivore') {
          const foodCount = foodGrid.queryRadius(agentX, agentY, visionRange, this.foodBuffer);
          for (let j = 0; j < foodCount; j++) {
            const item = this.foodBuffer[j];
            if (item === undefined || item.consumed) {
              continue;
            }

            const dx = toroidalDelta(agentX, item.x, worldWidth);
            const dy = toroidalDelta(agentY, item.y, worldHeight);
            const distSq = dx * dx + dy * dy;
            if (distSq > visionRangeSq || distSq <= 0) {
              continue;
            }

            const relAngle = wrapAngle(Math.atan2(dy, dx) - agentAngle);
            if (Math.abs(relAngle) > halfFov) {
              continue;
            }

            const dist = Math.sqrt(distSq);
            const sector = this.computeSector(relAngle, halfFov, invFov);
            const distanceNorm = dist * invVisionRange;
            const proximity = 1 - distanceNorm;
            const channelIdx = sector * 2;

            if (proximity > (inputs[channelIdx] ?? 0)) {
              inputs[channelIdx] = proximity;
            }

            const ray = rays[sector];
            if (ray !== undefined && distanceNorm < ray.distanceNorm) {
              ray.distanceNorm = distanceNorm;
              ray.targetType = 'food';
            }
          }

          this.scanSpeciesGrid(
            agent.id,
            agentX,
            agentY,
            agentAngle,
            visionRange,
            visionRangeSq,
            invVisionRange,
            halfFov,
            invFov,
            worldWidth,
            worldHeight,
            predatorGrid,
            1,
            'predator',
            inputs,
            rays,
          );
        } else {
          this.scanSpeciesGrid(
            agent.id,
            agentX,
            agentY,
            agentAngle,
            visionRange,
            visionRangeSq,
            invVisionRange,
            halfFov,
            invFov,
            worldWidth,
            worldHeight,
            herbivoreGrid,
            0,
            'herbivore',
            inputs,
            rays,
          );

          this.scanSpeciesGrid(
            agent.id,
            agentX,
            agentY,
            agentAngle,
            visionRange,
            visionRangeSq,
            invVisionRange,
            halfFov,
            invFov,
            worldWidth,
            worldHeight,
            predatorGrid,
            1,
            'predator',
            inputs,
            rays,
          );
        }
      }

      inputs[ENERGY_INPUT_INDEX] = agent.maxEnergy > 0
        ? clamp(agent.energy / agent.maxEnergy, 0, 1)
        : 0;
      inputs[SPEED_INPUT_INDEX] = agent.genome.maxSpeed > 0
        ? clamp(agent.speed / agent.genome.maxSpeed, 0, 1)
        : 0;
      inputs[STATE_INPUT_INDEX] = agent.species === 'predator'
        ? (agent.attackCooldown > 0 ? 1 : 0)
        : (herbivoreMaxAge > 0 ? clamp(agent.age / herbivoreMaxAge, 0, 1) : 0);

      agent.brain.forward(inputs);
    }
  }

  private scanSpeciesGrid(
    observerId: number,
    observerX: number,
    observerY: number,
    observerAngle: number,
    visionRange: number,
    visionRangeSq: number,
    invVisionRange: number,
    halfFov: number,
    invFov: number,
    worldWidth: number,
    worldHeight: number,
    grid: SpatialIndex<Agent>,
    channelOffset: number,
    targetType: 'herbivore' | 'predator',
    inputs: Float32Array,
    rays: readonly RayHit[],
  ): void {
    const count = grid.queryRadius(observerX, observerY, visionRange, this.agentBuffer);
    for (let j = 0; j < count; j++) {
      const other = this.agentBuffer[j];
      if (other === undefined || !other.alive || other.id === observerId) {
        continue;
      }

      const dx = toroidalDelta(observerX, other.x, worldWidth);
      const dy = toroidalDelta(observerY, other.y, worldHeight);
      const distSq = dx * dx + dy * dy;
      if (distSq > visionRangeSq || distSq <= 0) {
        continue;
      }

      const relAngle = wrapAngle(Math.atan2(dy, dx) - observerAngle);
      if (Math.abs(relAngle) > halfFov) {
        continue;
      }

      const dist = Math.sqrt(distSq);
      const sector = this.computeSector(relAngle, halfFov, invFov);
      const distanceNorm = dist * invVisionRange;
      const proximity = 1 - distanceNorm;
      const channelIdx = sector * 2 + channelOffset;

      if (proximity > (inputs[channelIdx] ?? 0)) {
        inputs[channelIdx] = proximity;
      }

      const ray = rays[sector];
      if (ray !== undefined && distanceNorm < ray.distanceNorm) {
        ray.distanceNorm = distanceNorm;
        ray.targetType = targetType;
      }
    }
  }

  private computeSector(relAngle: number, halfFov: number, invFov: number): number {
    const rawSector = Math.floor((relAngle + halfFov) * invFov * RAY_COUNT);
    if (rawSector < 0) {
      return 0;
    }
    if (rawSector >= RAY_COUNT) {
      return RAY_COUNT - 1;
    }
    return rawSector;
  }
}
