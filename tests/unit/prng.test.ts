import { describe, expect, it } from 'vitest';
import { Xoshiro128StarStar } from '../../src/engine/core/prng.js';

describe('Xoshiro128StarStar', () => {
  it('produces identical sequences for the same seed', () => {
    const first = new Xoshiro128StarStar(123456);
    const second = new Xoshiro128StarStar(123456);

    expect(first.getState()).toEqual(second.getState());

    for (let i = 0; i < 100; i += 1) {
      expect(first.nextUint32()).toBe(second.nextUint32());
      expect(first.next()).toBe(second.next());
      expect(first.nextRange(-50, 50)).toBe(second.nextRange(-50, 50));
      expect(first.nextGaussian()).toBe(second.nextGaussian());
    }

    expect(first.getState()).toEqual(second.getState());
  });

  it('produces divergent sequences for different seeds including 0 and 1', () => {
    const zeroSeed = new Xoshiro128StarStar(0);
    const oneSeed = new Xoshiro128StarStar(1);

    expect(zeroSeed.getState()).not.toEqual([0, 0, 0, 0]);
    expect(zeroSeed.getState()).not.toEqual(oneSeed.getState());

    const zeroValues: number[] = [];
    const oneValues: number[] = [];
    for (let i = 0; i < 20; i += 1) {
      zeroValues.push(zeroSeed.nextUint32());
      oneValues.push(oneSeed.nextUint32());
    }

    expect(zeroValues).not.toEqual(oneValues);
  });

  it('generates values strictly within [0, 1) from next()', () => {
    const prng = new Xoshiro128StarStar(987654321);

    for (let i = 0; i < 10000; i += 1) {
      const value = prng.next();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('generates values within [min, max] from nextRange() and throws on invalid ranges', () => {
    const prng = new Xoshiro128StarStar(42);

    for (let i = 0; i < 1000; i += 1) {
      const value = prng.nextRange(-10, 25);
      expect(value).toBeGreaterThanOrEqual(-10);
      expect(value).toBeLessThan(25);
    }

    expect(prng.nextRange(7, 7)).toBe(7);

    expect(() => prng.nextRange(10, 5)).toThrow(RangeError);
    expect(() => prng.nextRange(Number.NaN, 1)).toThrow(RangeError);
    expect(() => prng.nextRange(0, Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it('produces approximately standard normal distribution from nextGaussian()', () => {
    const prng = new Xoshiro128StarStar(2026);
    const sampleCount = 50000;
    let sum = 0;
    let sumSquares = 0;

    for (let i = 0; i < sampleCount; i += 1) {
      const sample = prng.nextGaussian();
      expect(Number.isFinite(sample)).toBe(true);
      sum += sample;
      sumSquares += sample * sample;
    }

    const mean = sum / sampleCount;
    const variance = sumSquares / sampleCount - mean * mean;
    const stdDev = Math.sqrt(variance);

    expect(Math.abs(mean)).toBeLessThan(0.03);
    expect(Math.abs(stdDev - 1)).toBeLessThan(0.03);
  });

  it('clears cached spare gaussian value when reseeded', () => {
    const prng = new Xoshiro128StarStar(77);
    const firstSample = prng.nextGaussian();
    prng.seed(77);
    const reseededSample = prng.nextGaussian();

    expect(reseededSample).toBe(firstSample);
  });
});
