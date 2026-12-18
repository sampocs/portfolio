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
