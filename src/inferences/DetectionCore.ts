import { InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import { dbPostProcess } from '../utils/DBPostprocess';
import { DET_MODEL_PATH } from './Common';

const LONG_SIDE = 640;
const STRIDE = 32;

export async function initModel(model?: Blob) {
	return model ? InferenceSession.create(await model.arrayBuffer()) : InferenceSession.create(DET_MODEL_PATH);
}

function preprocess(image: ImageBitmap): Tensor {
	const scale = LONG_SIDE / Math.max(image.width, image.height);
	const width = Math.max(STRIDE, Math.round(image.width * scale / STRIDE) * STRIDE);
	const height = Math.max(STRIDE, Math.round(image.height * scale / STRIDE) * STRIDE);
	const canvas = new OffscreenCanvas(width, height);
	const ctx = canvas.getContext('2d')!;
	ctx.drawImage(image, 0, 0, width, height);
	const { data } = ctx.getImageData(0, 0, width, height);

	// The published model takes normalized BGR planes, not RGB in [0, 1].
	const planeSize = width * height;
	const input = new Float32Array(3 * planeSize);
	for (let i = 0, src = 0; i < planeSize; i++, src += 4) {
		input[i] = (data[src + 2] / 255 - 0.485) / 0.229;
		input[i + planeSize] = (data[src + 1] / 255 - 0.456) / 0.224;
		input[i + 2 * planeSize] = (data[src] / 255 - 0.406) / 0.225;
	}
	return new Tensor('float32', input, [1, 3, height, width]);
}

export async function detection(session: InferenceSession, image: ImageBitmap) {
	const outputs = await session.run({ [session.inputNames[0]]: preprocess(image) });
	const output = outputs[session.outputNames[0]];
	const [, , height, width] = output.dims;
	const xScale = image.width / width;
	const yScale = image.height / height;
	return dbPostProcess(output.data as Float32Array, width, height).map(({ x1, y1, x2, y2 }) => [
		Math.floor(x1 * xScale), Math.floor(y1 * yScale),
		Math.ceil(x2 * xScale), Math.ceil(y2 * yScale),
	]);
}
