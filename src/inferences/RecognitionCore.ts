import { InferenceSession, Tensor } from "onnxruntime-web/wasm";
import { setWasmPath } from "./Common";

// PaddlePaddle/PP-OCRv6_tiny_rec_onnx @ 2612ab37152ae0a677521bae4e1e3d4fb4cf7c30
const MODEL_PATH = "/models/pp-ocrv6-tiny-rec";
const HEIGHT = 48;
const WIDTH_STEP = 32;
const MAX_WIDTH = 3200;

export async function initModel() {
	setWasmPath();
	return InferenceSession.create(`${MODEL_PATH}.onnx`);
}

export async function initWordIndex(): Promise<string[]> {
	const response = await fetch(`${MODEL_PATH}.json`);
	if (!response.ok) throw new Error(`无法加载 PaddleOCR 字典（HTTP ${response.status}）`);
	const chars: string[] = await response.json();
	return ["", ...chars, " "];
}

function preprocess(image: ImageBitmap): Tensor {
	const resizedWidth = Math.min(MAX_WIDTH, Math.ceil(HEIGHT * image.width / image.height));
	const width = Math.ceil(resizedWidth / WIDTH_STEP) * WIDTH_STEP;
	const canvas = new OffscreenCanvas(resizedWidth, HEIGHT);
	const ctx = canvas.getContext("2d")!;
	ctx.drawImage(image, 0, 0, resizedWidth, HEIGHT);
	const { data } = ctx.getImageData(0, 0, resizedWidth, HEIGHT);

	// PaddleOCR expects BGR planes normalized to [-1, 1], then zero padding on the right.
	const planeSize = width * HEIGHT;
	const input = new Float32Array(3 * planeSize);
	for (let y = 0; y < HEIGHT; y++) {
		let src = y * resizedWidth * 4;
		let dst = y * width;
		const end = dst + resizedWidth;
		for (; dst < end; dst++, src += 4) {
			input[dst] = data[src + 2] * (2 / 255) - 1;
			input[dst + planeSize] = data[src + 1] * (2 / 255) - 1;
			input[dst + 2 * planeSize] = data[src] * (2 / 255) - 1;
		}
	}
	return new Tensor("float32", input, [1, 3, HEIGHT, width]);
}

function decodeCTC(output: Tensor, chars: readonly string[]): string {
	const [, steps, classes] = output.dims;
	if (classes !== chars.length) throw new Error("PaddleOCR 模型与字典不匹配");
	const scores = output.data as Float32Array;
	let text = "";
	let previous = 0;
	for (let step = 0; step < steps; step++) {
		const start = step * classes;
		let best = 0;
		for (let token = 1; token < classes; token++) {
			if (scores[start + token] > scores[start + best]) best = token;
		}
		if (best !== 0 && best !== previous) text += chars[best];
		previous = best;
	}
	return text.replace(/^[\s·•・‧]+|\s+$/gu, "");
}

export async function recognition(
	session: InferenceSession,
	chars: readonly string[],
	image: ImageBitmap
): Promise<string> {
	const result = await session.run({ [session.inputNames[0]]: preprocess(image) });
	return decodeCTC(result[session.outputNames[0]], chars);
}
