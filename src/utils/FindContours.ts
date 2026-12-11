const directions = [
  [0, -1], [1, -1], [1, 0], [1, 1],
  [0, 1], [-1, 1], [-1, 0], [-1, -1],
] as const;

// The mask uses 0 for background, 1 for foreground, and 2 for visited foreground.
export function* findContours(mask: Uint8Array, width: number, height: number) {
  const queue: number[] = [];
  for (let start = 0; start < mask.length; start++) {
    if (mask[start] !== 1) continue;
    queue[0] = start;
    queue.length = 1;
    mask[start] = 2;
    const boundary = new Set<number>();

    for (const index of queue) {
      const x = index % width, y = Math.floor(index / width);
      let isBoundary = false;
      for (const [dx, dy] of directions) {
        const nx = x + dx, ny = y + dy, next = ny * width + nx;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height || !mask[next]) isBoundary = true;
        else if (mask[next] === 1) {
          mask[next] = 2;
          queue.push(next);
        }
      }
      if (isBoundary) boundary.add(index);
    }

    // The first row-major pixel of this component starts its Moore trace.
    const contour: [number, number][] = [];
    let current = start, back = 6;
    trace: while (boundary.delete(current)) {
      const x = current % width, y = Math.floor(current / width);
      contour.push([x, y]);
      for (let i = 1; i <= directions.length; i++) {
        const dir = (back + i) % directions.length;
        const [dx, dy] = directions[dir];
        const nx = x + dx, ny = y + dy, next = ny * width + nx;
        if (nx < 0 || ny < 0 || !boundary.has(next)) continue;
        current = next;
        back = (dir + directions.length / 2) % directions.length;
        continue trace;
      }
      break;
    }
    yield contour;
  }
}
