import { centreOf, frameAt, indiaFrame, mapAspect, MapBox, Point } from './data/map-views';

type Ease = (t: number) => number;

/** Covers most of the distance at once, then drifts, like each jump of GTA V’s switch camera. */
export const snap: Ease = (t) => 1 - (1 - t) ** 4;
export const glide: Ease = (t) => t * t * (3 - 2 * t);

export interface Step<T> {
  duration: number;
  to: T;
  ease?: Ease;
}

/** Plays the steps in order. The returned function stops them where they are. */
export function playSteps<T>(
  from: T,
  steps: readonly Step<T>[],
  mix: (from: T, to: T, t: number) => T,
  onFrame: (value: T) => void,
  onEnd: () => void,
): () => void {
  let frame = 0;
  let index = 0;
  let started: number | undefined;
  const advance = (time: number) => {
    started ??= time;
    while (index < steps.length && time - started >= steps[index].duration) {
      started += steps[index].duration;
      from = steps[index++].to;
    }
    if (index === steps.length) {
      onFrame(from);
      onEnd();
      return;
    }
    const { duration, to, ease = glide } = steps[index];
    onFrame(mix(from, to, ease((time - started) / duration)));
    frame = requestAnimationFrame(advance);
  };
  frame = requestAnimationFrame(advance);
  return () => cancelAnimationFrame(frame);
}

export function zoomCamera(from: MapBox, to: MapBox, t: number): MapBox {
  if (from === to) return to;
  const width = from.width * (to.width / from.width) ** t;
  const height = from.height * (to.height / from.height) ** t;
  // Moving the centre in step with the width holds one point still, so a hop reads as a pure zoom.
  const change = to.width - from.width;
  const pan = Math.abs(change) < 1 ? t : (width - from.width) / change;
  const start = centreOf(from);
  const end = centreOf(to);
  return {
    x: start.x + (end.x - start.x) * pan - width / 2,
    y: start.y + (end.y - start.y) * pan - height / 2,
    width,
    height,
  };
}

/** Splits a zoom into the jumps that carry it. */
export function hops(from: MapBox, to: MapBox): MapBox[] {
  const ratio = Math.max(from.width / to.width, to.width / from.width);
  return ratio > 1.8 ? [zoomCamera(from, to, 0.5), to] : [to];
}

/** India, leaning towards the part of the map the camera is leaving or heading for. */
export function overview(towards: MapBox): MapBox {
  const target = centreOf(towards);
  const middle = centreOf(indiaFrame);
  return {
    ...indiaFrame,
    x: indiaFrame.x + (target.x - middle.x) * 0.3,
    y: indiaFrame.y + (target.y - middle.y) * 0.1,
  };
}

/** One jump above two views, or null when they are far enough apart to need all of India. */
export function sharedView(from: MapBox, to: MapBox): MapBox | null {
  const left = Math.min(from.x, to.x);
  const top = Math.min(from.y, to.y);
  const width = Math.max(from.x + from.width, to.x + to.width) - left;
  const height = Math.max(from.y + from.height, to.y + to.height) - top;
  const span = Math.max(1.15 * Math.max(width, height / mapAspect), 1.5 * from.width);
  return span > indiaFrame.width * 0.6 ? null : frameAt(left + width / 2, top + height / 2, span);
}

export type Route = readonly [from: Point, to: Point];

/** The part of a curved route flown so far. Its line always ends exactly under the blip. */
export function flyRoute([from, to]: Route, progress: number) {
  const between = (a: Point, b: Point): Point => ({
    x: a.x + (b.x - a.x) * progress,
    y: a.y + (b.y - a.y) * progress,
  });
  const bend = {
    x: (from.x + to.x) / 2,
    y: (from.y + to.y) / 2 - Math.hypot(to.x - from.x, to.y - from.y) * 0.2,
  };
  const control = between(from, bend);
  const blip = between(control, between(bend, to));
  return {
    from,
    blip,
    path: `M${from.x},${from.y}Q${control.x},${control.y} ${blip.x},${blip.y}`,
  };
}
