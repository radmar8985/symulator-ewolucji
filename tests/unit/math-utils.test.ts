import { describe, expect, it } from 'vitest';
import {
  toroidalDelta,
  toroidalDistanceSquared,
  wrapAngle,
  wrapCoordinate,
} from '../../src/shared/math-utils.js';

describe('math-utils', () => {
  describe('wrapCoordinate', () => {
    it('keeps values within [0, size) unchanged', () => {
      expect(wrapCoordinate(0, 100)).toBe(0);
      expect(wrapCoordinate(42.5, 100)).toBe(42.5);
      expect(wrapCoordinate(99.999, 100)).toBeCloseTo(99.999, 6);
    });

    it('wraps negative values and multiples of size into [0, size)', () => {
      expect(wrapCoordinate(-1, 100)).toBe(99);
      expect(wrapCoordinate(-100, 100)).toBe(0);
      expect(wrapCoordinate(-250, 100)).toBe(50);
      expect(wrapCoordinate(100, 100)).toBe(0);
      expect(wrapCoordinate(300, 100)).toBe(0);
      expect(wrapCoordinate(345.25, 100)).toBeCloseTo(45.25, 6);
    });

    it('handles negative zero and tiny negative values without returning size or -0', () => {
      const wrappedNegZero = wrapCoordinate(-0, 100);
      expect(Object.is(wrappedNegZero, 0)).toBe(true);

      const wrappedTinyNeg = wrapCoordinate(-1e-17, 100);
      expect(wrappedTinyNeg).toBeGreaterThanOrEqual(0);
      expect(wrappedTinyNeg).toBeLessThan(100);
    });
  });

  describe('toroidalDelta', () => {
    it('returns direct difference when shorter than half size', () => {
      expect(toroidalDelta(10, 35, 100)).toBe(25);
      expect(toroidalDelta(35, 10, 100)).toBe(-25);
      expect(toroidalDelta(50, 50, 100)).toBe(0);
    });

    it('returns shortest signed path across boundary in both directions', () => {
      expect(toroidalDelta(95, 5, 100)).toBe(10);
      expect(toroidalDelta(5, 95, 100)).toBe(-10);
      expect(toroidalDelta(99.5, 0.5, 100)).toBeCloseTo(1, 6);
      expect(toroidalDelta(0.5, 99.5, 100)).toBeCloseTo(-1, 6);
    });

    it('stays within [-size / 2, size / 2] for boundary and wrapped inputs', () => {
      expect(toroidalDelta(0, 50, 100)).toBe(50);
      expect(toroidalDelta(50, 0, 100)).toBe(-50);
      expect(toroidalDelta(10, 215, 100)).toBe(5);
    });
  });

  describe('toroidalDistanceSquared', () => {
    it('computes shortest squared distance across edges and corners', () => {
      expect(toroidalDistanceSquared(10, 20, 13, 24, 100, 100)).toBe(25);
      expect(toroidalDistanceSquared(2, 3, 99, 99, 100, 100)).toBe(25);
      expect(toroidalDistanceSquared(98, 50, 1, 54, 100, 100)).toBe(25);
      expect(toroidalDistanceSquared(50, 50, 50, 50, 100, 100)).toBe(0);
    });
  });

  describe('wrapAngle', () => {
    it('normalizes arbitrary angles to [-PI, PI]', () => {
      expect(wrapAngle(0)).toBe(0);
      expect(wrapAngle(Math.PI * 0.5)).toBeCloseTo(Math.PI * 0.5, 10);
      expect(wrapAngle(-Math.PI * 0.5)).toBeCloseTo(-Math.PI * 0.5, 10);
      expect(wrapAngle(Math.PI * 1.5)).toBeCloseTo(-Math.PI * 0.5, 10);
      expect(wrapAngle(-Math.PI * 1.5)).toBeCloseTo(Math.PI * 0.5, 10);
      expect(wrapAngle(Math.PI * 4)).toBeCloseTo(0, 10);
      expect(wrapAngle(-Math.PI * 4)).toBeCloseTo(0, 10);
    });
  });
});
