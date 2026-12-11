import { InferenceSession } from 'onnxruntime-web/wasm';
import { analyze } from '../inferences/OcrInference';
import { parseArtifact } from '../utils/ArtifactParse';

async function dictionary() {
  const response = await fetch('/models/pp-ocrv6-tiny-rec.json');
  if (!response.ok) throw new Error(`无法加载 PaddleOCR 字典（HTTP ${response.status}）`);
  return ['', ...(await response.json() as string[]), ' '];
}

let models: [detector: InferenceSession, recognizer: InferenceSession, chars: string[]];
self.onmessage = async ({ data }: MessageEvent<File | [ArrayBuffer, ArrayBuffer]>) => {
  try {
    if (Array.isArray(data)) {
      models = await Promise.all([
        InferenceSession.create(data[0]), InferenceSession.create(data[1]), dictionary(),
      ]);
      const [, recognizer, chars] = models, [output] = recognizer.outputMetadata;
      if (!output.isTensor || output.shape[2] !== chars.length) throw new Error('PaddleOCR 模型与字典不匹配');
      self.postMessage(null);
    } else self.postMessage(parseArtifact(await analyze(data, ...models)));
  } catch (error) {
    self.postMessage(error instanceof Error ? error : new Error(String(error)));
  }
};
