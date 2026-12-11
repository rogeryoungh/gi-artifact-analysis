import type { WorkerRequest } from "./WorkersTypes";
import { initModel, initWordIndex, recognition } from "../inferences/RecognitionCore";
import type { InferenceSession } from "onnxruntime-web";

let model: InferenceSession | null = null;
let wordIndex: string[] | null = null;

self.onmessage = async (e: MessageEvent<WorkerRequest<any>>) => {
  const { id, method, params } = e.data;
  try {
    if (method === "init") {
      [model, wordIndex] = await Promise.all([initModel(params), initWordIndex()]);
      self.postMessage({ id, result: "Successfully initialized model" });
    } else {
      const result = await recognition(model!, wordIndex!, params);
      self.postMessage({ id, result });
    }
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
