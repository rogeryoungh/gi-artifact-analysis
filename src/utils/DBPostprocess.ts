import { Box } from './Box';
import { bfsFindContours, contourArea, contourPerimeter, boundingBox } from './FindContours';

// DBNet 后处理，从概率图中提取文本框
// https://github.com/RapidAI/RapidOCR/blob/main/python/rapidocr/ch_ppocr_det/utils.py#L119
const TEXT_THRESHOLD = 0.2;
const BOX_THRESHOLD = 0.4;
const UNCLIP_RATIO = 1.4;

function boxScore(probArray: Float32Array, width: number, { x1, y1, x2, y2 }: Box) {
  let sum = 0;
  for (let y = y1; y <= y2; y++) {
    const offset = y * width;
    for (let x = x1; x <= x2; x++) sum += probArray[offset + x];
  }
  return sum / ((x2 - x1 + 1) * (y2 - y1 + 1));
}

export function dbPostProcess(
  probArray: Float32Array,
  width: number,
  height: number,
): Box[] {

  // 1. 概率图 -> 二值图
  const binary = new Uint8Array(width * height);
  for (let i = 0; i < probArray.length; i++) {
    if (probArray[i] > TEXT_THRESHOLD) binary[i] = 255;
  }

  // 2. 轮廓提取
  const contours = bfsFindContours(binary, width, height);

  // 3. 过滤 + 生成 Box
  const boxes: Box[] = [];
  for (const c of contours) {
    const area = contourArea(c);
    if (area < 10) continue;
    const bounds = boundingBox(c);
    if (boxScore(probArray, width, bounds) < BOX_THRESHOLD) continue;
    const box = bounds.expand(area, contourPerimeter(c), UNCLIP_RATIO, width, height);
    if (box.x2 > box.x1 && box.y2 > box.y1) boxes.push(box);
  }
  return boxes;
}
