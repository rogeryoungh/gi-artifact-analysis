import type { ParseResult } from '../utils/ArtifactParse';
import OcrWorker from '../workers/OcrWorker?worker';

type Progress = { loaded: number; total?: number };
type OnProgress = (loaded: number, total?: number) => void;

async function downloadModel(name: string, signal: AbortSignal, progress: Progress, update: () => void) {
  const response = await fetch(`/models/${name}`, { signal });
  if (!response.ok) throw new Error(`无法下载 ${name}（HTTP ${response.status}）`);
  const encoding = response.headers.get('Content-Encoding'), length = response.headers.get('Content-Length');
  // The stream counts decoded bytes; a compressed Content-Length is not comparable.
  if ((!encoding || encoding === 'identity') && length !== null) progress.total = Number(length);
  update();
  const body = response.body?.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      progress.loaded += chunk.byteLength;
      update();
      controller.enqueue(chunk);
    },
  }));
  const buffer = await new Response(body).arrayBuffer();
  progress.total = progress.loaded;
  update();
  return buffer;
}

function request(worker: Worker, input: File | Promise<[ArrayBuffer, ArrayBuffer]>) {
  return new Promise<ParseResult | null>((resolve, reject) => {
    worker.onerror = ({ message }) => reject(new Error(message));
    worker.onmessage = ({ data }: MessageEvent<ParseResult | Error | null>) =>
      data instanceof Error ? reject(data) : resolve(data);
    if (input instanceof File) worker.postMessage(input);
    else input.then(buffers => worker.postMessage(buffers, buffers)).catch(reject);
  }).finally(() => { worker.onmessage = worker.onerror = null; });
}

export class OcrService {
  private worker?: Worker;

  async init(onProgress: OnProgress) {
    const worker = this.worker ??= new OcrWorker(), abort = new AbortController();
    const det: Progress = { loaded: 0 }, rec: Progress = { loaded: 0 };
    const update = () => onProgress(
      det.loaded + rec.loaded, det.total !== undefined && rec.total !== undefined ? det.total + rec.total : undefined,
    );
    try {
      await request(worker, Promise.all([
        downloadModel('pp-ocrv6-tiny-det.onnx', abort.signal, det, update),
        downloadModel('pp-ocrv6-tiny-rec.onnx', abort.signal, rec, update),
      ]));
    } catch (error) {
      abort.abort();
      // A fresh worker resets ONNX's cached WASM initialization failure.
      worker.terminate();
      this.worker = undefined;
      throw error;
    }
  }

  async recognize(file: File): Promise<ParseResult> {
    return (await request(this.worker!, file))!;
  }
}
