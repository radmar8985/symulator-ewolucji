import { wrapAngle, wrapCoordinate } from '../../shared/math-utils.js';
import type { SimulationConfig } from '../config/default-config.js';
import type { PRNG } from '../core/prng.js';
import type { Agent } from '../core/world-state.js';

const WANDER_ANGULAR_ACCEL = 8.0;
const WANDER_DAMPING_RATE = 1.6;
const BASE_SPEED_RATIO = 0.65;

export function updateMovementSystem(
  agents: readonly Agent[],
  config: SimulationConfig,
  prng: PRNG,
  dt: number,
): void {
  const worldWidth = config.worldWidth;
  const worldHeight = config.worldHeight;
  const maxAngularVelocity = config.maxAngularVelocity;
  const damping = Math.max(0, 1 - WANDER_DAMPING_RATE * dt);
  const angularImpulseScale = WANDER_ANGULAR_ACCEL * dt;
  const count = agents.length;

  for (let i = 0; i < count; i++) {
    const agent = agents[i];
    if (agent === undefined || !agent.alive) {
      continue;
    }

    const deltaOmega = prng.nextRange(-1, 1) * angularImpulseScale;
    let nextOmega = agent.angularVelocity * damping + deltaOmega;
    if (nextOmega > maxAngularVelocity) {
      nextOmega = maxAngularVelocity;
    } else if (nextOmega < -maxAngularVelocity) {
      nextOmega = -maxAngularVelocity;
    }

    agent.angularVelocity = nextOmega;
    agent.angle = wrapAngle(agent.angle + nextOmega * dt);
    agent.speed = agent.genome.maxSpeed * BASE_SPEED_RATIO;

    const stepDistance = agent.speed * dt;
    agent.x = wrapCoordinate(agent.x + Math.cos(agent.angle) * stepDistance, worldWidth);
    agent.y = wrapCoordinate(agent.y + Math.sin(agent.angle) * stepDistance, worldHeight);
  }
}
