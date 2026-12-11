import { Tensor, type InferenceSession } from 'onnxruntime-web/wasm';
import type { OcrLine } from '../utils/ArtifactParse';
import { dbPostProcess } from '../utils/DBPostprocess';

const byteTable = (normalize: (byte: number) => number) => Float32Array.from({ length: 256 }, (_, byte) => normalize(byte));
const detTables = [[0.485, 0.229], [0.456, 0.224], [0.406, 0.225]]
  .map(([mean, deviation]) => byteTable(byte => (byte / 255 - mean) / deviation));
const recTable = byteTable(byte => byte * (2 / 255) - 1);
const recTables = [recTable, recTable, recTable];

async function infer(session: InferenceSession, image: CanvasImageSource, scaled: number, height: number,
  [blue, green, red]: readonly Float32Array[], width = scaled) {
  const ctx = new OffscreenCanvas(scaled, height).getContext('2d')!;
  ctx.drawImage(image, 0, 0, scaled, height);
  const { data } = ctx.getImageData(0, 0, scaled, height);
  const plane = width * height, input = new Float32Array(3 * plane);
  // BGR planar input; any recognition padding to the right stays zero.
  for (let y = 0, src = 0; y < height; y++) {
    for (let dst = y * width, end = dst + scaled; dst < end; dst++, src += 4) {
      input[dst] = blue[data[src + 2]];
      input[dst + plane] = green[data[src + 1]];
      input[dst + 2 * plane] = red[data[src]];
    }
  }
  const outputs = await session.run({ [session.inputNames[0]]: new Tensor('float32', input, [1, 3, height, width]) });
  return outputs[session.outputNames[0]];
}

function decode(output: Tensor, chars: readonly string[]) {
  const [, steps, classes] = output.dims, scores = output.data as Float32Array;
  let text = '';
  for (let start = 0, previous = 0; start < steps * classes; start += classes) {
    let best = 0;
    for (let token = 1; token < classes; token++) {
      if (scores[start + token] > scores[start + best]) best = token;
    }
    if (best !== 0 && best !== previous) text += chars[best];
    previous = best;
  }
  return text.replace(/^[\s·•・‧]+|\s+$/gu, '');
}

export async function analyze(file: File, detector: InferenceSession, recognizer: InferenceSession, chars: readonly string[]) {
  const image = await createImageBitmap(file);
  try {
    const scale = 640 / Math.max(image.width, image.height);
    const size = (side: number) => Math.max(32, Math.round(side * scale / 32) * 32);
    const output = await infer(detector, image, size(image.width), size(image.height), detTables);
    const [, , height, width] = output.dims;
    const xScale = image.width / width, yScale = image.height / height;
    const boxes = dbPostProcess(output.data as Float32Array, width, height);
    if (!boxes.length) return [];
    const crop = new OffscreenCanvas(0, 0), ctx = crop.getContext('2d')!;
    const results: OcrLine[] = [];
    for (const box of boxes) {
      box.x1 = Math.floor(box.x1 * xScale);
      box.y1 = Math.floor(box.y1 * yScale);
      box.x2 = Math.ceil(box.x2 * xScale);
      box.y2 = Math.ceil(box.y2 * yScale);
      crop.width = box.x2 - box.x1;
      crop.height = box.y2 - box.y1;
      ctx.drawImage(image, box.x1, box.y1, crop.width, crop.height, 0, 0, crop.width, crop.height);
      const scaled = Math.min(3200, Math.ceil(48 * crop.width / crop.height));
      const logits = await infer(recognizer, crop, scaled, 48, recTables, Math.ceil(scaled / 32) * 32);
      results.push({ box, text: decode(logits, chars) });
    }
    return results;
  } finally {
    image.close();
  }
}
