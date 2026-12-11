import { DET_MODEL_PATH, REC_MODEL_PATH } from '../inferences/Common';
import { Box } from '../utils/Box';
import { DetectionWorker } from '../inferences/DetectionWarpper';
import { RecognitionWorker } from '../inferences/RecognitionWarpper';

export interface OcrResult {
	box: Box;
	text: string;
}

interface AssetProgress {
	loaded: number;
	total?: number;
}

async function downloadModel(url: string, signal: AbortSignal, progress: AssetProgress, update: () => void) {
	const response = await fetch(url, { signal });
	if (!response.ok) {
		throw new Error(`无法下载 ${url.split('/').pop()}（HTTP ${response.status}）`);
	}
	const encoding = response.headers.get('Content-Encoding');
	const length = response.headers.get('Content-Length');
	// Fetch streams decoded bytes, so a compressed Content-Length is not comparable.
	if ((!encoding || encoding === 'identity') && length !== null) progress.total = Number(length);
	update();
	const body = response.body?.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
		transform(chunk, controller) {
			progress.loaded += chunk.byteLength;
			update();
			controller.enqueue(chunk);
		},
	}));
	const blob = await new Response(body).blob();
	progress.total = progress.loaded;
	update();
	return blob;
}

export class OcrService {
	private detWorker: DetectionWorker;
	private recWorker: RecognitionWorker;

	constructor() {
		this.detWorker = new DetectionWorker();
		this.recWorker = new RecognitionWorker();
	}

	async init(onProgress: (loaded: number, total?: number) => void) {
		const abort = new AbortController();
		const det: AssetProgress = { loaded: 0 };
		const rec: AssetProgress = { loaded: 0 };
		const update = () => onProgress(
			det.loaded + rec.loaded,
			det.total !== undefined && rec.total !== undefined ? det.total + rec.total : undefined,
		);
		const [detModel, recModel] = await Promise.all([
			downloadModel(DET_MODEL_PATH, abort.signal, det, update),
			downloadModel(REC_MODEL_PATH, abort.signal, rec, update),
		]).catch(error => {
			abort.abort();
			throw error;
		});
		await Promise.all([this.detWorker.init(detModel), this.recWorker.init(recModel)]);
	}


	async detectAndRecognize(file: File): Promise<OcrResult[]> {
		// 1. 获得图片
		const image = await createImageBitmap(file);

		// 2. 文本检测
		const boxes = await this.detWorker.detect(image);
		const results: OcrResult[] = [];

		// 3. Process each detected box for RECOGNITION
		for (const box of boxes) {
			// 3.1 裁剪图片
			const boxObj = new Box(box[0], box[1], box[2], box[3]);
			const cropCanvas = new OffscreenCanvas(boxObj.x2 - boxObj.x1, boxObj.y2 - boxObj.y1);
			const ctx = cropCanvas.getContext('2d')!;
			ctx.drawImage(image, boxObj.x1, boxObj.y1, boxObj.x2 - boxObj.x1, boxObj.y2 - boxObj.y1, 0, 0, boxObj.x2 - boxObj.x1, boxObj.y2 - boxObj.y1);

			// 3.2 处理裁剪后的图片
			const cropImage = cropCanvas.transferToImageBitmap();
			const text = await this.recWorker.recognition(cropImage);

			results.push({ box: boxObj, text: text, });
		}

		return results;
	}
}
