import { wrapAngle, wrapCoordinate } from '../../shared/math-utils.js';
import type { SimulationConfig } from '../config/default-config.js';
import type { Agent } from '../core/world-state.js';

export function updateMovementSystem(
  agents: readonly Agent[],
  config: SimulationConfig,
  dt: number,
): void {
  const worldWidth = config.worldWidth;
  const worldHeight = config.worldHeight;
  const maxAngularVelocity = config.maxAngularVelocity;
  const accelFactor = Math.min(1, config.accelerationRate * dt);
  const count = agents.length;

  for (let i = 0; i < count; i++) {
    const agent = agents[i];
    if (agent === undefined || !agent.alive) {
      continue;
    }

    const thrust = agent.brain.outputs[0] ?? 0;
    const steering = agent.brain.outputs[1] ?? 0;

    agent.angularVelocity = steering * maxAngularVelocity;
    agent.angle = wrapAngle(agent.angle + agent.angularVelocity * dt);

    const targetSpeed = thrust * agent.genome.maxSpeed;
    agent.speed += (targetSpeed - agent.speed) * accelFactor;

    const stepDistance = agent.speed * dt;
    agent.x = wrapCoordinate(agent.x + Math.cos(agent.angle) * stepDistance, worldWidth);
    agent.y = wrapCoordinate(agent.y + Math.sin(agent.angle) * stepDistance, worldHeight);
  }
}
