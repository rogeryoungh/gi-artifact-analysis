import type { WorkerRequest } from "./WorkersTypes";
import { initModel, detection } from "../inferences/DetectionCore";
import type { InferenceSession } from "onnxruntime-web";

let model: InferenceSession | null = null;

self.onmessage = async (e: MessageEvent<WorkerRequest<any>>) => {
  const { id, method, params } = e.data;
  try {
    if (method === "init") {
      model = await initModel(params);
      self.postMessage({ id, result: "Successfully initialized model" });
    } else {
      const result = await detection(model!, params);
      self.postMessage({ id, result });
    }
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
