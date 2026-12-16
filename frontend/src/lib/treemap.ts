/**
 * Squarified treemap layout (Bruls, Huizing and van Wijk, 2000): lays values out as
 * rectangles whose areas are proportional to the values, keeping them close to square.
 */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Tile<T> extends Rect {
  item: T;
  value: number;
}

function worst(row: number[], side: number): number {
  const sum = row.reduce((a, b) => a + b, 0);
  const max = Math.max(...row);
  const min = Math.min(...row);
  const s2 = side * side;
  const sum2 = sum * sum;
  return Math.max((s2 * max) / sum2, sum2 / (s2 * min));
}

export function squarify<T>(
  items: T[],
  value: (t: T) => number,
  box: Rect,
): Tile<T>[] {
  const total = items.reduce((a, t) => a + Math.max(0, value(t)), 0);
  const list = items
    .map((item) => ({ item, value: Math.max(0, value(item)) }))
    .filter((d) => d.value > 0)
    .sort((a, b) => b.value - a.value);
  if (!list.length || total <= 0 || box.w <= 0 || box.h <= 0) return [];
  const scale = (box.w * box.h) / total;
  const out: Tile<T>[] = [];
  let free = { ...box };
  let row: typeof list = [];

  const layRow = (r: typeof list) => {
    const areas = r.map((d) => d.value * scale);
    const sum = areas.reduce((a, b) => a + b, 0);
    if (free.w >= free.h) {
      const w = sum / free.h;
      let y = free.y;
      r.forEach((d, i) => {
        const h = areas[i] / w;
        out.push({ item: d.item, value: d.value, x: free.x, y, w, h });
        y += h;
      });
      free = { x: free.x + w, y: free.y, w: free.w - w, h: free.h };
    } else {
      const h = sum / free.w;
      let x = free.x;
      r.forEach((d, i) => {
        const w = areas[i] / h;
        out.push({ item: d.item, value: d.value, x, y: free.y, w, h });
        x += w;
      });
      free = { x: free.x, y: free.y + h, w: free.w, h: free.h - h };
    }
  };

  for (const d of list) {
    const side = Math.min(free.w, free.h);
    const areas = row.map((r) => r.value * scale);
    const next = [...areas, d.value * scale];
    if (row.length === 0 || worst(next, side) <= worst(areas, side)) {
      row.push(d);
    } else {
      layRow(row);
      row = [d];
    }
  }
  if (row.length) layRow(row);
  return out;
}
