import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SIMULATION_CONFIG,
  FIXED_DT,
  type SimulationConfig,
} from '../../src/engine/config/default-config.js';
import { SimulationEngine } from '../../src/engine/core/simulation-engine.js';

describe('SimulationEngine', () => {
  it('initializes deterministically in Node without browser globals', () => {
    expect(typeof globalThis.window).toBe('undefined');
    expect(typeof globalThis.document).toBe('undefined');

    const engineA = new SimulationEngine(42);
    const engineB = new SimulationEngine(42);

    expect(engineA.getConfig()).toBe(DEFAULT_SIMULATION_CONFIG);
    expect(engineA.getPrngState()).toEqual(engineB.getPrngState());

    const state = engineA.getReadOnlyState();
    expect(state.seed).toBe(42);
    expect(state.tick).toBe(0);
    expect(state.width).toBe(DEFAULT_SIMULATION_CONFIG.worldWidth);
    expect(state.height).toBe(DEFAULT_SIMULATION_CONFIG.worldHeight);
    expect(state.agents).toHaveLength(
      DEFAULT_SIMULATION_CONFIG.initialHerbivores + DEFAULT_SIMULATION_CONFIG.initialPredators,
    );
    expect(state.food).toHaveLength(DEFAULT_SIMULATION_CONFIG.initialFood);
    expect(state.telemetry).toHaveLength(0);

    const stateB = engineB.getReadOnlyState();
    expect(state.agents.length).toBe(stateB.agents.length);
    for (let i = 0; i < state.agents.length; i++) {
      expect(state.agents[i]?.x).toBe(stateB.agents[i]?.x);
      expect(state.agents[i]?.y).toBe(stateB.agents[i]?.y);
      expect(state.agents[i]?.angle).toBe(stateB.agents[i]?.angle);
    }
  });

  it('increments tick on valid step calls and reuses readOnlyState reference', () => {
    const engine = new SimulationEngine(100);
    const stateBefore = engine.getReadOnlyState();

    engine.step(FIXED_DT);
    engine.step(FIXED_DT);
    engine.step(FIXED_DT);

    const stateAfter = engine.getReadOnlyState();
    expect(stateAfter).toBe(stateBefore);
    expect(stateAfter.tick).toBe(3);
  });

  it('rejects invalid dt values with RangeError without advancing tick', () => {
    const engine = new SimulationEngine(100);
    const invalidDtValues = [
      0,
      -FIXED_DT,
      -1,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ];

    for (const invalidDt of invalidDtValues) {
      expect(() => engine.step(invalidDt)).toThrow(RangeError);
    }

    expect(engine.getReadOnlyState().tick).toBe(0);
  });

  it('restores tick, entities, and PRNG state on reset()', () => {
    const engine = new SimulationEngine(555);
    const initialPrngState = engine.getPrngState();
    const initialFirstAgentX = engine.getReadOnlyState().agents[0]?.x;
    const initialFirstAgentY = engine.getReadOnlyState().agents[0]?.y;

    engine.step(FIXED_DT);
    engine.step(FIXED_DT);
    expect(engine.getReadOnlyState().tick).toBe(2);

    engine.reset();
    expect(engine.getReadOnlyState().tick).toBe(0);
    expect(engine.getReadOnlyState().seed).toBe(555);
    expect(engine.getPrngState()).toEqual(initialPrngState);
    expect(engine.getReadOnlyState().agents[0]?.x).toBe(initialFirstAgentX);
    expect(engine.getReadOnlyState().agents[0]?.y).toBe(initialFirstAgentY);

    engine.reset(999);
    const referenceEngine = new SimulationEngine(999);
    expect(engine.getReadOnlyState().tick).toBe(0);
    expect(engine.getReadOnlyState().seed).toBe(999);
    expect(engine.getPrngState()).toEqual(referenceEngine.getPrngState());
    expect(engine.getPrngState()).not.toEqual(initialPrngState);
  });

  it('produces identical full-pipeline state for 1000 agents after 120 steps with the same seed', () => {
    const stressConfig: SimulationConfig = {
      ...DEFAULT_SIMULATION_CONFIG,
      initialHerbivores: 870,
      initialPredators: 130,
    };

    const engineA = new SimulationEngine(2026, stressConfig);
    const engineB = new SimulationEngine(2026, stressConfig);

    for (let step = 0; step < 120; step++) {
      engineA.step(FIXED_DT);
      engineB.step(FIXED_DT);
    }

    const stateA = engineA.getReadOnlyState();
    const stateB = engineB.getReadOnlyState();

    expect(stateA.tick).toBe(120);
    expect(stateB.tick).toBe(120);
    expect(stateA.agents).toHaveLength(1000);
    expect(stateB.agents).toHaveLength(1000);
    expect(engineA.getPrngState()).toEqual(engineB.getPrngState());

    for (let i = 0; i < stateA.agents.length; i++) {
      const agentA = stateA.agents[i];
      const agentB = stateB.agents[i];
      expect(agentA?.x).toBe(agentB?.x);
      expect(agentA?.y).toBe(agentB?.y);
      expect(agentA?.angle).toBe(agentB?.angle);
      expect(agentA?.speed).toBe(agentB?.speed);
      expect(agentA?.angularVelocity).toBe(agentB?.angularVelocity);
      expect(agentA?.brain.inputs).toEqual(agentB?.brain.inputs);
      expect(agentA?.brain.outputs).toEqual(agentB?.brain.outputs);
      expect(agentA?.lastRays).toEqual(agentB?.lastRays);
      expect(agentA?.x).toBeGreaterThanOrEqual(0);
      expect(agentA?.x).toBeLessThan(stressConfig.worldWidth);
      expect(agentA?.y).toBeGreaterThanOrEqual(0);
      expect(agentA?.y).toBeLessThan(stressConfig.worldHeight);
    }
  });
});
