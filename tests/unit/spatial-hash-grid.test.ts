import { describe, expect, it } from 'vitest';
import { Xoshiro128StarStar } from '../../src/engine/core/prng.js';
import type { SpatialEntity } from '../../src/engine/core/world-state.js';
import { SpatialHashGrid } from '../../src/engine/spatial/spatial-hash-grid.js';
import { toroidalDistanceSquared } from '../../src/shared/math-utils.js';

interface TestEntity extends SpatialEntity {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

function bruteForceQueryIds(
  entities: readonly TestEntity[],
  x: number,
  y: number,
  radius: number,
  width: number,
  height: number,
): number[] {
  const radiusSquared = radius * radius;
  const ids: number[] = [];
  for (let i = 0; i < entities.length; i++) {
    const entity = entities[i];
    if (entity === undefined) {
      continue;
    }
    if (toroidalDistanceSquared(x, y, entity.x, entity.y, width, height) <= radiusSquared) {
      ids.push(entity.id);
    }
  }
  ids.sort((a, b) => a - b);
  return ids;
}

function extractSortedIds(entities: readonly TestEntity[], count: number): number[] {
  const ids: number[] = [];
  for (let i = 0; i < count; i++) {
    const entity = entities[i];
    if (entity !== undefined) {
      ids.push(entity.id);
    }
  }
  ids.sort((a, b) => a - b);
  return ids;
}

describe('SpatialHashGrid', () => {
  it('matches brute-force O(N^2) search across random entities and torus boundaries', () => {
    const width = 2400;
    const height = 1600;
    const cellSize = 160;
    const prng = new Xoshiro128StarStar(12345);
    const grid = new SpatialHashGrid<TestEntity>(width, height, cellSize);
    const entities: TestEntity[] = [];

    for (let i = 0; i < 400; i++) {
      const entity: TestEntity = {
        id: i + 1,
        x: prng.nextRange(0, width),
        y: prng.nextRange(0, height),
      };
      entities.push(entity);
      grid.insert(entity);
    }

    const fixedBoundaryQueries: readonly { x: number; y: number; radius: number }[] = [
      { x: 0, y: 0, radius: 200 },
      { x: width - 1, y: height - 1, radius: 220 },
      { x: 5, y: height * 0.5, radius: 180 },
      { x: width * 0.5, y: 5, radius: 180 },
      { x: width - 3, y: 4, radius: 350 },
    ];

    const buffer: TestEntity[] = [];

    for (let i = 0; i < fixedBoundaryQueries.length; i++) {
      const query = fixedBoundaryQueries[i];
      if (query === undefined) {
        continue;
      }
      const count = grid.queryRadius(query.x, query.y, query.radius, buffer);
      const actualIds = extractSortedIds(buffer, count);
      const expectedIds = bruteForceQueryIds(
        entities,
        query.x,
        query.y,
        query.radius,
        width,
        height,
      );
      expect(count).toBe(buffer.length);
      expect(actualIds).toEqual(expectedIds);
    }

    for (let q = 0; q < 100; q++) {
      const qx = prng.nextRange(0, width);
      const qy = prng.nextRange(0, height);
      const radius = prng.nextRange(15, 450);

      const count = grid.queryRadius(qx, qy, radius, buffer);
      const actualIds = extractSortedIds(buffer, count);
      const expectedIds = bruteForceQueryIds(entities, qx, qy, radius, width, height);

      expect(count).toBe(buffer.length);
      expect(actualIds).toEqual(expectedIds);
    }
  });

  it('returns no duplicates when query radius exceeds half the world dimensions', () => {
    const width = 400;
    const height = 300;
    const cellSize = 80;
    const prng = new Xoshiro128StarStar(777);
    const grid = new SpatialHashGrid<TestEntity>(width, height, cellSize);
    const entities: TestEntity[] = [];

    for (let i = 0; i < 120; i++) {
      const entity: TestEntity = {
        id: i + 1,
        x: prng.nextRange(0, width),
        y: prng.nextRange(0, height),
      };
      entities.push(entity);
      grid.insert(entity);
    }

    const buffer: TestEntity[] = [];
    const radii = [201, 250, 500, 1000];

    for (let i = 0; i < radii.length; i++) {
      const radius = radii[i];
      if (radius === undefined) {
        continue;
      }
      const count = grid.queryRadius(15, 290, radius, buffer);
      const actualIds = extractSortedIds(buffer, count);
      const uniqueIds = new Set(actualIds);
      const expectedIds = bruteForceQueryIds(entities, 15, 290, radius, width, height);

      expect(uniqueIds.size).toBe(actualIds.length);
      expect(actualIds).toEqual(expectedIds);
    }
  });

  it('handles non-divisible world dimensions accurately across wrapped edges', () => {
    const width = 100;
    const height = 100;
    const cellSize = 30;
    const prng = new Xoshiro128StarStar(9999);
    const grid = new SpatialHashGrid<TestEntity>(width, height, cellSize);

    expect(grid.getDimensions()).toEqual({ cols: 4, rows: 4 });
    expect(grid.getCellSize()).toBe(30);

    const entities: TestEntity[] = [
      { id: 1, x: 85, y: 5 },
      { id: 2, x: 95, y: 95 },
      { id: 3, x: 5, y: 85 },
      { id: 4, x: 5, y: 5 },
    ];

    for (let i = 5; i <= 200; i++) {
      entities.push({
        id: i,
        x: prng.nextRange(0, width),
        y: prng.nextRange(0, height),
      });
    }

    for (let i = 0; i < entities.length; i++) {
      const entity = entities[i];
      if (entity !== undefined) {
        grid.insert(entity);
      }
    }

    const buffer: TestEntity[] = [];

    const edgeCount = grid.queryRadius(5, 5, 20, buffer);
    expect(extractSortedIds(buffer, edgeCount)).toEqual(
      bruteForceQueryIds(entities, 5, 5, 20, width, height),
    );

    for (let q = 0; q < 80; q++) {
      const qx = prng.nextRange(0, width);
      const qy = prng.nextRange(0, height);
      const radius = prng.nextRange(5, 70);
      const count = grid.queryRadius(qx, qy, radius, buffer);
      const actualIds = extractSortedIds(buffer, count);
      const expectedIds = bruteForceQueryIds(entities, qx, qy, radius, width, height);

      expect(actualIds).toEqual(expectedIds);
    }
  });

  it('reuses resultBuffer and clears all buckets properly', () => {
    const grid = new SpatialHashGrid<TestEntity>(200, 200, 50);
    const entities: TestEntity[] = [
      { id: 1, x: 10, y: 10 },
      { id: 2, x: 20, y: 15 },
      { id: 3, x: 120, y: 120 },
    ];

    for (let i = 0; i < entities.length; i++) {
      const entity = entities[i];
      if (entity !== undefined) {
        grid.insert(entity);
      }
    }

    expect(grid.getCellCount(0, 0)).toBe(2);
    expect(grid.getCellCount(2, 2)).toBe(1);
    expect(grid.getCellCount(-1, 0)).toBe(0);
    expect(grid.getCellCount(99, 99)).toBe(0);

    const sharedBuffer: TestEntity[] = [];
    const firstCount = grid.queryRadius(15, 12, 30, sharedBuffer);
    expect(firstCount).toBe(2);
    expect(sharedBuffer).toHaveLength(2);

    const secondCount = grid.queryRadius(120, 120, 5, sharedBuffer);
    expect(secondCount).toBe(1);
    expect(sharedBuffer).toHaveLength(1);
    expect(sharedBuffer[0]?.id).toBe(3);

    grid.clear();
    expect(grid.getCellCount(0, 0)).toBe(0);
    expect(grid.getCellCount(2, 2)).toBe(0);

    const afterClearCount = grid.queryRadius(15, 12, 200, sharedBuffer);
    expect(afterClearCount).toBe(0);
    expect(sharedBuffer).toHaveLength(0);
  });
});
