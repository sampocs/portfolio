/**
 * Largest-Triangle-Three-Buckets downsampling.
 *
 * A line with more points than the screen has pixels draws as a fuzzy, jagged stroke. LTTB keeps the
 * points that carry the shape (peaks, dips, turns) and drops the rest, so a long history still reads
 * as a clean line. The first and last points are always kept.
 */
export function downsample<T>(points: T[], threshold: number, getY: (point: T) => number): T[] {
  if (threshold < 3 || points.length <= threshold) {
    return points;
  }

  const sampled: T[] = [points[0]];
  const bucketSize = (points.length - 2) / (threshold - 2);
  let anchorIndex = 0;

  for (let bucket = 0; bucket < threshold - 2; bucket++) {
    // The average of the next bucket is the third corner of every candidate triangle
    const nextStart = Math.floor((bucket + 1) * bucketSize) + 1;
    const nextEnd = Math.min(Math.floor((bucket + 2) * bucketSize) + 1, points.length);
    let avgX = 0;
    let avgY = 0;
    for (let i = nextStart; i < nextEnd; i++) {
      avgX += i;
      avgY += getY(points[i]);
    }
    const nextCount = Math.max(nextEnd - nextStart, 1);
    avgX /= nextCount;
    avgY /= nextCount;

    const start = Math.floor(bucket * bucketSize) + 1;
    const end = Math.floor((bucket + 1) * bucketSize) + 1;
    const anchorY = getY(points[anchorIndex]);
    let maxArea = -1;
    let chosenIndex = start;
    for (let i = start; i < end; i++) {
      const area = Math.abs((anchorIndex - avgX) * (getY(points[i]) - anchorY) - (anchorIndex - i) * (avgY - anchorY));
      if (area > maxArea) {
        maxArea = area;
        chosenIndex = i;
      }
    }

    sampled.push(points[chosenIndex]);
    anchorIndex = chosenIndex;
  }

  sampled.push(points[points.length - 1]);
  return sampled;
}

/** A point on a resampled line: its height, and the index of the original point nearest to it. */
export interface ResampledPoint {
  y: number;
  sourceIndex: number;
}

/**
 * Fills a short series out to `count` evenly spaced points along the same monotone cubic curve the chart draws
 * (Fritsch–Carlson), so a 7-point week looks the same as before but has as many points as a 5-year line. Charts
 * can then morph from one range to another, which needs the same number of points on both sides.
 */
export function upsample(values: number[], count: number): ResampledPoint[] {
  const n = values.length;
  if (n < 2 || count <= n) {
    return values.map((y, index) => ({ y, sourceIndex: index }));
  }

  // Secant slopes between neighbours, then tangents that keep each segment monotone
  const secants: number[] = [];
  for (let i = 0; i < n - 1; i++) secants.push(values[i + 1] - values[i]);
  const tangents: number[] = new Array(n);
  tangents[0] = secants[0];
  tangents[n - 1] = secants[n - 2];
  for (let i = 1; i < n - 1; i++) {
    tangents[i] = secants[i - 1] * secants[i] <= 0 ? 0 : (secants[i - 1] + secants[i]) / 2;
  }
  for (let i = 0; i < n - 1; i++) {
    if (secants[i] === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
      continue;
    }
    const a = tangents[i] / secants[i];
    const b = tangents[i + 1] / secants[i];
    const length = Math.hypot(a, b);
    if (length > 3) {
      tangents[i] = (3 * a * secants[i]) / length;
      tangents[i + 1] = (3 * b * secants[i]) / length;
    }
  }

  const resampled: ResampledPoint[] = [];
  for (let k = 0; k < count; k++) {
    const position = (k * (n - 1)) / (count - 1);
    const i = Math.min(Math.floor(position), n - 2);
    const t = position - i;
    const t2 = t * t;
    const t3 = t2 * t;
    const y =
      (2 * t3 - 3 * t2 + 1) * values[i] +
      (t3 - 2 * t2 + t) * tangents[i] +
      (-2 * t3 + 3 * t2) * values[i + 1] +
      (t3 - t2) * tangents[i + 1];
    resampled.push({ y, sourceIndex: Math.round(position) });
  }
  return resampled;
}
