export interface PRNG {
  next(): number;
  nextUint32(): number;
  nextRange(min: number, max: number): number;
  nextGaussian(): number;
  getState(): readonly [number, number, number, number];
}

const UINT32_SCALE = 4294967296;
const TWO_PI = Math.PI * 2;
const SPLITMIX32_INCREMENT = 0x9e3779b9;
const SPLITMIX32_MULT_A = 0x21f0aaad;
const SPLITMIX32_MULT_B = 0x735a2d97;
const NON_ZERO_FALLBACK_STATE = 0x9e3779b9;

function mixSplitMix32(state: number): number {
  let mixed = Math.imul(state ^ (state >>> 16), SPLITMIX32_MULT_A) >>> 0;
  mixed = Math.imul(mixed ^ (mixed >>> 15), SPLITMIX32_MULT_B) >>> 0;
  return (mixed ^ (mixed >>> 15)) >>> 0;
}

function rotateLeft32(value: number, shift: number): number {
  return ((value << shift) | (value >>> (32 - shift))) >>> 0;
}

export class Xoshiro128StarStar implements PRNG {
  private s0 = 0;
  private s1 = 0;
  private s2 = 0;
  private s3 = 0;
  private hasSpareGaussian = false;
  private spareGaussian = 0;

  public constructor(seed: number) {
    this.seed(seed);
  }

  public seed(seed: number): void {
    let splitMixState = seed >>> 0;

    splitMixState = (splitMixState + SPLITMIX32_INCREMENT) >>> 0;
    this.s0 = mixSplitMix32(splitMixState);

    splitMixState = (splitMixState + SPLITMIX32_INCREMENT) >>> 0;
    this.s1 = mixSplitMix32(splitMixState);

    splitMixState = (splitMixState + SPLITMIX32_INCREMENT) >>> 0;
    this.s2 = mixSplitMix32(splitMixState);

    splitMixState = (splitMixState + SPLITMIX32_INCREMENT) >>> 0;
    this.s3 = mixSplitMix32(splitMixState);

    if ((this.s0 | this.s1 | this.s2 | this.s3) === 0) {
      this.s0 = NON_ZERO_FALLBACK_STATE;
    }

    this.hasSpareGaussian = false;
    this.spareGaussian = 0;
  }

  public nextUint32(): number {
    const result = Math.imul(rotateLeft32(Math.imul(this.s1, 5) >>> 0, 7), 9) >>> 0;
    const shifted = (this.s1 << 9) >>> 0;

    this.s2 = (this.s2 ^ this.s0) >>> 0;
    this.s3 = (this.s3 ^ this.s1) >>> 0;
    this.s1 = (this.s1 ^ this.s2) >>> 0;
    this.s0 = (this.s0 ^ this.s3) >>> 0;
    this.s2 = (this.s2 ^ shifted) >>> 0;
    this.s3 = rotateLeft32(this.s3, 11);

    return result;
  }

  public next(): number {
    return this.nextUint32() / UINT32_SCALE;
  }

  public nextRange(min: number, max: number): number {
    if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) {
      throw new RangeError(`Invalid range: min (${min}) must be <= max (${max}) and finite.`);
    }
    return min + this.next() * (max - min);
  }

  public nextGaussian(): number {
    if (this.hasSpareGaussian) {
      this.hasSpareGaussian = false;
      return this.spareGaussian;
    }

    let u1 = this.next();
    while (u1 === 0) {
      u1 = this.next();
    }

    const u2 = this.next();
    const magnitude = Math.sqrt(-2 * Math.log(u1));
    const angle = TWO_PI * u2;

    this.spareGaussian = magnitude * Math.sin(angle);
    this.hasSpareGaussian = true;

    return magnitude * Math.cos(angle);
  }

  public getState(): readonly [number, number, number, number] {
    return [this.s0, this.s1, this.s2, this.s3];
  }
}
