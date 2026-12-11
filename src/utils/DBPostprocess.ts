import type { Box } from './Box';
import { findContours } from './FindContours';

// DBNet 后处理，从概率图中提取文本框
// https://github.com/RapidAI/RapidOCR/blob/main/python/rapidocr/ch_ppocr_det/utils.py#L119
const TEXT_THRESHOLD = 0.2, BOX_THRESHOLD = 0.4, UNCLIP_RATIO = 1.4;

export function dbPostProcess(probArray: Float32Array, width: number, height: number): Box[] {
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < mask.length; i++) mask[i] = Number(probArray[i] > TEXT_THRESHOLD);
  const boxes: Box[] = [];
  for (const contour of findContours(mask, width, height)) {
    if (contour.length < 3) continue;
    let area = 0, x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (let i = 0; i < contour.length; i++) {
      const [x, y] = contour[i], [nx, ny] = contour[(i + 1) % contour.length];
      area += x * ny - nx * y;
      x1 = Math.min(x1, x);
      y1 = Math.min(y1, y);
      x2 = Math.max(x2, x);
      y2 = Math.max(y2, y);
    }
    area = Math.abs(area) / 2;
    if (area < 10) continue;
    let sum = 0;
    for (let y = y1; y <= y2; y++)
      for (let x = x1, offset = y * width; x <= x2; x++) sum += probArray[offset + x];
    if (sum / ((x2 - x1 + 1) * (y2 - y1 + 1)) < BOX_THRESHOLD) continue;

    const perimeter = contour.reduce((sum, [x, y], i) => {
      const [nx, ny] = contour[(i + 1) % contour.length];
      return sum + Math.hypot(nx - x, ny - y);
    }, 0);
    const distance = area * UNCLIP_RATIO / perimeter;
    boxes.push({
      x1: Math.max(0, x1 - distance), y1: Math.max(0, y1 - distance),
      x2: Math.min(width, x2 + distance), y2: Math.min(height, y2 + distance),
    });
  }
  return boxes;
}
