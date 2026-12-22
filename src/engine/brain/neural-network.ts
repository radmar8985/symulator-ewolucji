import type { PRNG } from '../core/prng.js';
import type { NeuralNetwork } from '../core/world-state.js';

export const INPUT_SIZE = 13;
export const HIDDEN_SIZE = 8;
export const OUTPUT_SIZE = 2;

const INPUT_TO_HIDDEN_COUNT = INPUT_SIZE * HIDDEN_SIZE;
const HIDDEN_BIAS_OFFSET = INPUT_TO_HIDDEN_COUNT;
const HIDDEN_TO_OUTPUT_OFFSET = HIDDEN_BIAS_OFFSET + HIDDEN_SIZE;
const HIDDEN_TO_OUTPUT_COUNT = HIDDEN_SIZE * OUTPUT_SIZE;
const OUTPUT_BIAS_OFFSET = HIDDEN_TO_OUTPUT_OFFSET + HIDDEN_TO_OUTPUT_COUNT;

export const TOTAL_WEIGHTS = OUTPUT_BIAS_OFFSET + OUTPUT_SIZE;

const XAVIER_LIMIT_LAYER_1 = Math.sqrt(6 / (INPUT_SIZE + HIDDEN_SIZE));
const XAVIER_LIMIT_LAYER_2 = Math.sqrt(6 / (HIDDEN_SIZE + OUTPUT_SIZE));

export function createRandomWeights(prng: PRNG): Float32Array {
  const weights = new Float32Array(TOTAL_WEIGHTS);

  for (let i = 0; i < INPUT_TO_HIDDEN_COUNT; i++) {
    weights[i] = prng.nextRange(-XAVIER_LIMIT_LAYER_1, XAVIER_LIMIT_LAYER_1);
  }

  for (let i = 0; i < HIDDEN_TO_OUTPUT_COUNT; i++) {
    weights[HIDDEN_TO_OUTPUT_OFFSET + i] = prng.nextRange(
      -XAVIER_LIMIT_LAYER_2,
      XAVIER_LIMIT_LAYER_2,
    );
  }

  return weights;
}

export class FeedforwardNeuralNetwork implements NeuralNetwork {
  public readonly inputSize: number = INPUT_SIZE;
  public readonly hiddenSize: number = HIDDEN_SIZE;
  public readonly outputSize: number = OUTPUT_SIZE;
  public readonly weights: Float32Array;
  public readonly inputs: Float32Array;
  public readonly hidden: Float32Array;
  public readonly outputs: Float32Array;

  public constructor(weights: Float32Array) {
    if (weights.length !== TOTAL_WEIGHTS) {
      throw new RangeError(
        `Invalid weights length: expected ${TOTAL_WEIGHTS}, received ${weights.length}.`,
      );
    }
    this.weights = weights;
    this.inputs = new Float32Array(INPUT_SIZE);
    this.hidden = new Float32Array(HIDDEN_SIZE);
    this.outputs = new Float32Array(OUTPUT_SIZE);
  }

  public forward(inputBuffer: Float32Array): Float32Array {
    if (inputBuffer.length !== INPUT_SIZE) {
      throw new RangeError(
        `Invalid inputBuffer length: expected ${INPUT_SIZE}, received ${inputBuffer.length}.`,
      );
    }

    const inputs = this.inputs;
    if (inputBuffer !== inputs) {
      inputs.set(inputBuffer);
    }

    const weights = this.weights;
    const hidden = this.hidden;
    const outputs = this.outputs;

    for (let h = 0; h < HIDDEN_SIZE; h++) {
      let sum = weights[HIDDEN_BIAS_OFFSET + h] ?? 0;
      const weightRowOffset = h * INPUT_SIZE;
      for (let i = 0; i < INPUT_SIZE; i++) {
        sum += (inputs[i] ?? 0) * (weights[weightRowOffset + i] ?? 0);
      }
      hidden[h] = Math.tanh(sum);
    }

    let z0 = weights[OUTPUT_BIAS_OFFSET] ?? 0;
    let z1 = weights[OUTPUT_BIAS_OFFSET + 1] ?? 0;
    const row1Offset = HIDDEN_TO_OUTPUT_OFFSET + HIDDEN_SIZE;

    for (let h = 0; h < HIDDEN_SIZE; h++) {
      const activation = hidden[h] ?? 0;
      z0 += activation * (weights[HIDDEN_TO_OUTPUT_OFFSET + h] ?? 0);
      z1 += activation * (weights[row1Offset + h] ?? 0);
    }

    outputs[0] = 1 / (1 + Math.exp(-z0));
    outputs[1] = Math.tanh(z1);

    return outputs;
  }
}
