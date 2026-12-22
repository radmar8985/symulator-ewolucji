import { describe, expect, it } from 'vitest';
import {
  createRandomWeights,
  FeedforwardNeuralNetwork,
  HIDDEN_SIZE,
  INPUT_SIZE,
  OUTPUT_SIZE,
  TOTAL_WEIGHTS,
} from '../../src/engine/brain/neural-network.js';
import { Xoshiro128StarStar } from '../../src/engine/core/prng.js';

describe('FeedforwardNeuralNetwork', () => {
  it('validates weight count and initializes Xavier weights deterministically with zero biases', () => {
    const prngA = new Xoshiro128StarStar(12345);
    const prngB = new Xoshiro128StarStar(12345);

    const weightsA = createRandomWeights(prngA);
    const weightsB = createRandomWeights(prngB);

    expect(TOTAL_WEIGHTS).toBe(130);
    expect(weightsA).toHaveLength(TOTAL_WEIGHTS);
    expect(weightsA).toEqual(weightsB);

    const limit1 = Math.sqrt(6 / (INPUT_SIZE + HIDDEN_SIZE));
    for (let i = 0; i < INPUT_SIZE * HIDDEN_SIZE; i++) {
      const value = weightsA[i] ?? 0;
      expect(value).toBeGreaterThanOrEqual(-limit1 - 1e-6);
      expect(value).toBeLessThanOrEqual(limit1 + 1e-6);
    }

    for (let i = 104; i < 112; i++) {
      expect(weightsA[i]).toBe(0);
    }

    const limit2 = Math.sqrt(6 / (HIDDEN_SIZE + OUTPUT_SIZE));
    for (let i = 112; i < 128; i++) {
      const value = weightsA[i] ?? 0;
      expect(value).toBeGreaterThanOrEqual(-limit2 - 1e-6);
      expect(value).toBeLessThanOrEqual(limit2 + 1e-6);
    }

    expect(weightsA[128]).toBe(0);
    expect(weightsA[129]).toBe(0);
  });

  it('throws RangeError for invalid weights or input buffer length', () => {
    expect(() => new FeedforwardNeuralNetwork(new Float32Array(TOTAL_WEIGHTS - 1))).toThrow(
      RangeError,
    );
    expect(() => new FeedforwardNeuralNetwork(new Float32Array(TOTAL_WEIGHTS + 1))).toThrow(
      RangeError,
    );

    const network = new FeedforwardNeuralNetwork(new Float32Array(TOTAL_WEIGHTS));
    expect(() => network.forward(new Float32Array(INPUT_SIZE - 1))).toThrow(RangeError);
    expect(() => network.forward(new Float32Array(INPUT_SIZE + 1))).toThrow(RangeError);
  });

  it('produces deterministic outputs matching exact MLP forward math', () => {
    const weights = createRandomWeights(new Xoshiro128StarStar(77));
    const netA = new FeedforwardNeuralNetwork(new Float32Array(weights));
    const netB = new FeedforwardNeuralNetwork(new Float32Array(weights));

    const input = new Float32Array([
      0.8, 0.1, 0.0, 0.5, 1.0, 0.0, 0.25, 0.75, 0.3, 0.0, 0.6, 0.4, 0.2,
    ]);

    const outA = netA.forward(input);
    const outB = netB.forward(input);

    expect(outA[0]).toBe(outB[0]);
    expect(outA[1]).toBe(outB[1]);

    const knownWeights = new Float32Array(TOTAL_WEIGHTS);
    knownWeights[0] = 0.5;
    knownWeights[104] = 0.25;
    knownWeights[112] = 0.8;
    knownWeights[120] = -0.6;
    knownWeights[128] = 0.1;
    knownWeights[129] = -0.2;

    const knownNet = new FeedforwardNeuralNetwork(knownWeights);
    const knownInput = new Float32Array(INPUT_SIZE);
    knownInput[0] = 1.0;

    const knownOut = knownNet.forward(knownInput);
    const expectedH0 = Math.tanh(0.5 * 1.0 + 0.25);
    const expectedOut0 = 1 / (1 + Math.exp(-(expectedH0 * 0.8 + 0.1)));
    const expectedOut1 = Math.tanh(expectedH0 * -0.6 - 0.2);

    expect(knownOut[0]).toBeCloseTo(expectedOut0, 5);
    expect(knownOut[1]).toBeCloseTo(expectedOut1, 5);
  });

  it('keeps outputs strictly in (0, 1) and (-1, 1) even for extreme inputs', () => {
    const prng = new Xoshiro128StarStar(999);
    const extremeInputs = [
      new Float32Array(INPUT_SIZE).fill(1e6),
      new Float32Array(INPUT_SIZE).fill(-1e6),
      new Float32Array([
        1e5, -1e5, 1e5, -1e5, 1e5, -1e5, 1e5, -1e5, 1e5, -1e5, 1e5, -1e5, 1e5,
      ]),
    ];

    for (let trial = 0; trial < 20; trial++) {
      const network = new FeedforwardNeuralNetwork(createRandomWeights(prng));
      for (const input of extremeInputs) {
        const output = network.forward(input);
        const thrust = output[0] ?? Number.NaN;
        const steering = output[1] ?? Number.NaN;

        expect(Number.isFinite(thrust)).toBe(true);
        expect(Number.isFinite(steering)).toBe(true);
        expect(thrust).toBeGreaterThan(0);
        expect(thrust).toBeLessThan(1);
        expect(steering).toBeGreaterThan(-1);
        expect(steering).toBeLessThan(1);
      }
    }
  });

  it('does not mutate external inputBuffer and reuses internal outputs reference', () => {
    const network = new FeedforwardNeuralNetwork(createRandomWeights(new Xoshiro128StarStar(42)));
    const externalInput = new Float32Array([
      0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 0.5, 0.25, 0.75,
    ]);
    const snapshot = new Float32Array(externalInput);

    const firstOut = network.forward(externalInput);
    const secondOut = network.forward(network.inputs);

    expect(externalInput).toEqual(snapshot);
    expect(firstOut).toBe(network.outputs);
    expect(secondOut).toBe(firstOut);
  });
});
