// The ridge loop: a closed Catmull-Rom spline through the control points,
// sampled into a dense polyline. Everything about the race — on-track
// checks, lap counting, the rivals' racing line — reads off this polyline.
import { TRACK_HALF_WIDTH, TRACK_POINTS, TRACK_SAMPLES } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function sampleSpline() {
  const points = [];
  const n = TRACK_POINTS.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = TRACK_POINTS[(i - 1 + n) % n];
    const p1 = TRACK_POINTS[i];
    const p2 = TRACK_POINTS[(i + 1) % n];
    const p3 = TRACK_POINTS[(i + 2) % n];
    const steps = Math.round(TRACK_SAMPLES / n);
    for (let s = 0; s < steps; s += 1) points.push(catmullRom(p0, p1, p2, p3, s / steps));
  }
  return points;
}

/** Distance from a point to a segment, squared. */
function distToSegmentSq(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx - px;
  const cy = ay + t * dy - py;
  return cx * cx + cy * cy;
}

export function createTrack() {
  const samples = sampleSpline();
  const count = samples.length;
  // Cumulative length along the polyline, for progress in metres-ish units.
  const cumulative = [0];
  for (let i = 1; i <= count; i += 1) {
    const a = samples[i - 1];
    const b = samples[i % count];
    cumulative.push(cumulative[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = cumulative[count];

  /** Nearest sample index to (x, y), searching every sample (cheap at this size). */
  function nearestIndex(x, y) {
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < count; i += 1) {
      const dx = samples[i][0] - x;
      const dy = samples[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return best;
  }

  /** True distance to the centreline, via the two neighbouring segments. */
  function distanceToCentre(x, y) {
    const i = nearestIndex(x, y);
    const a = samples[i];
    const b = samples[(i + 1) % count];
    const c = samples[(i - 1 + count) % count];
    return Math.sqrt(Math.min(distToSegmentSq(x, y, a[0], a[1], b[0], b[1]), distToSegmentSq(x, y, c[0], c[1], a[0], a[1])));
  }

  /** Heading of the centreline at sample i, in radians. */
  function headingAt(i) {
    const a = samples[(i - 1 + count) % count];
    const b = samples[(i + 1) % count];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  }

  /** How sharply the track bends at sample i (0 on a straight, up to ~1 in a hairpin). */
  function curvatureAt(i) {
    const ahead = headingAt((i + 14) % count);
    const here = headingAt(i);
    let diff = ahead - here;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return Math.abs(diff) / 0.6;
  }

  return {
    samples,
    count,
    length,
    halfWidth: TRACK_HALF_WIDTH,
    nearestIndex,
    distanceToCentre,
    headingAt,
    curvatureAt,
    pointAt(i) {
      return samples[((i % count) + count) % count];
    },
    /** Start/finish sits on sample 0: its position and heading. */
    start() {
      return { x: samples[0][0], y: samples[0][1], angle: headingAt(0) };
    },
  };
}
