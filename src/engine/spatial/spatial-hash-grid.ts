import { wrapCoordinate } from '../../shared/math-utils.js';
import type { SpatialEntity, SpatialIndex } from '../core/world-state.js';

export class SpatialHashGrid<T extends SpatialEntity> implements SpatialIndex<T> {
  private readonly width: number;
  private readonly height: number;
  private readonly halfWidth: number;
  private readonly halfHeight: number;
  private readonly cellSize: number;
  private readonly invCellSize: number;
  private readonly cols: number;
  private readonly rows: number;
  private readonly cells: T[][];
  private readonly dimensions: { readonly cols: number; readonly rows: number };

  public constructor(width: number, height: number, cellSize: number) {
    if (!Number.isFinite(width) || width <= 0) {
      throw new RangeError(`Invalid width: expected a positive finite number, received ${width}.`);
    }
    if (!Number.isFinite(height) || height <= 0) {
      throw new RangeError(`Invalid height: expected a positive finite number, received ${height}.`);
    }
    if (!Number.isFinite(cellSize) || cellSize <= 0) {
      throw new RangeError(`Invalid cellSize: expected a positive finite number, received ${cellSize}.`);
    }

    this.width = width;
    this.height = height;
    this.halfWidth = width * 0.5;
    this.halfHeight = height * 0.5;
    this.cellSize = cellSize;
    this.invCellSize = 1 / cellSize;
    this.cols = Math.max(1, Math.ceil(width / cellSize));
    this.rows = Math.max(1, Math.ceil(height / cellSize));
    this.dimensions = Object.freeze({ cols: this.cols, rows: this.rows });

    const totalCells = this.cols * this.rows;
    this.cells = new Array<T[]>(totalCells);
    for (let i = 0; i < totalCells; i++) {
      this.cells[i] = [];
    }
  }

  public clear(): void {
    const cells = this.cells;
    const totalCells = cells.length;
    for (let i = 0; i < totalCells; i++) {
      const bucket = cells[i];
      if (bucket !== undefined) {
        bucket.length = 0;
      }
    }
  }

  public insert(entity: T): void {
    const wrappedX = wrapCoordinate(entity.x, this.width);
    const wrappedY = wrapCoordinate(entity.y, this.height);
    let col = Math.floor(wrappedX * this.invCellSize);
    let row = Math.floor(wrappedY * this.invCellSize);

    if (col >= this.cols) {
      col = this.cols - 1;
    }
    if (row >= this.rows) {
      row = this.rows - 1;
    }

    const bucket = this.cells[row * this.cols + col];
    if (bucket !== undefined) {
      bucket.push(entity);
    }
  }

  public queryRadius(
    x: number,
    y: number,
    radius: number,
    resultBuffer: T[],
  ): number {
    resultBuffer.length = 0;
    if (!Number.isFinite(radius) || radius < 0) {
      return 0;
    }

    const width = this.width;
    const height = this.height;
    const halfWidth = this.halfWidth;
    const halfHeight = this.halfHeight;
    const cols = this.cols;
    const rows = this.rows;
    const invCellSize = this.invCellSize;

    const wrappedX = wrapCoordinate(x, width);
    const wrappedY = wrapCoordinate(y, height);
    const radiusSquared = radius * radius;

    let startCol = 0;
    let colCount = cols;
    if (radius < halfWidth) {
      const minX = wrappedX - radius;
      const maxX = wrappedX + radius;
      if (minX < 0) {
        let sc = Math.floor((minX + width) * invCellSize);
        if (sc >= cols) {
          sc = cols - 1;
        }
        let ec = Math.floor(maxX * invCellSize);
        if (ec >= cols) {
          ec = cols - 1;
        }
        if (ec < sc) {
          startCol = sc;
          colCount = cols - sc + ec + 1;
        }
      } else if (maxX >= width) {
        let sc = Math.floor(minX * invCellSize);
        if (sc >= cols) {
          sc = cols - 1;
        }
        let ec = Math.floor((maxX - width) * invCellSize);
        if (ec >= cols) {
          ec = cols - 1;
        }
        if (ec < sc) {
          startCol = sc;
          colCount = cols - sc + ec + 1;
        }
      } else {
        startCol = Math.floor(minX * invCellSize);
        let ec = Math.floor(maxX * invCellSize);
        if (ec >= cols) {
          ec = cols - 1;
        }
        colCount = ec - startCol + 1;
      }
    }

    let startRow = 0;
    let rowCount = rows;
    if (radius < halfHeight) {
      const minY = wrappedY - radius;
      const maxY = wrappedY + radius;
      if (minY < 0) {
        let sr = Math.floor((minY + height) * invCellSize);
        if (sr >= rows) {
          sr = rows - 1;
        }
        let er = Math.floor(maxY * invCellSize);
        if (er >= rows) {
          er = rows - 1;
        }
        if (er < sr) {
          startRow = sr;
          rowCount = rows - sr + er + 1;
        }
      } else if (maxY >= height) {
        let sr = Math.floor(minY * invCellSize);
        if (sr >= rows) {
          sr = rows - 1;
        }
        let er = Math.floor((maxY - height) * invCellSize);
        if (er >= rows) {
          er = rows - 1;
        }
        if (er < sr) {
          startRow = sr;
          rowCount = rows - sr + er + 1;
        }
      } else {
        startRow = Math.floor(minY * invCellSize);
        let er = Math.floor(maxY * invCellSize);
        if (er >= rows) {
          er = rows - 1;
        }
        rowCount = er - startRow + 1;
      }
    }

    if (startRow >= rows) {
      startRow %= rows;
    } else if (startRow < 0) {
      startRow = ((startRow % rows) + rows) % rows;
    }

    if (startCol >= cols) {
      startCol %= cols;
    } else if (startCol < 0) {
      startCol = ((startCol % cols) + cols) % cols;
    }

    const cells = this.cells;
    let found = 0;
    let row = startRow;

    for (let ry = 0; ry < rowCount; ry++) {
      if (row >= rows) {
        row -= rows;
      } else if (row < 0) {
        row += rows;
      }
      const rowOffset = row * cols;
      let col = startCol;

      for (let cx = 0; cx < colCount; cx++) {
        if (col >= cols) {
          col -= cols;
        } else if (col < 0) {
          col += cols;
        }

        const bucket = cells[rowOffset + col];
        col += 1;
        if (bucket === undefined) {
          continue;
        }

        const bucketLength = bucket.length;
        for (let i = 0; i < bucketLength; i++) {
          const entity = bucket[i];
          if (entity === undefined) {
            continue;
          }

          let dx = entity.x - wrappedX;
          if (dx > halfWidth) {
            dx -= width;
            if (dx > halfWidth) {
              dx = (((dx + halfWidth) % width) + width) % width - halfWidth;
            }
          } else if (dx < -halfWidth) {
            dx += width;
            if (dx < -halfWidth) {
              dx = (((dx + halfWidth) % width) + width) % width - halfWidth;
            }
          }
          if (Math.abs(dx) > radius) {
            continue;
          }

          let dy = entity.y - wrappedY;
          if (dy > halfHeight) {
            dy -= height;
            if (dy > halfHeight) {
              dy = (((dy + halfHeight) % height) + height) % height - halfHeight;
            }
          } else if (dy < -halfHeight) {
            dy += height;
            if (dy < -halfHeight) {
              dy = (((dy + halfHeight) % height) + height) % height - halfHeight;
            }
          }
          if (Math.abs(dy) > radius) {
            continue;
          }

          if (dx * dx + dy * dy <= radiusSquared) {
            resultBuffer[found] = entity;
            found += 1;
          }
        }
      }

      row += 1;
    }

    resultBuffer.length = found;
    return found;
  }

  public getCellSize(): number {
    return this.cellSize;
  }

  public getDimensions(): { readonly cols: number; readonly rows: number } {
    return this.dimensions;
  }

  public getCellCount(col: number, row: number): number {
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) {
      return 0;
    }
    const bucket = this.cells[row * this.cols + col];
    return bucket === undefined ? 0 : bucket.length;
  }
}
