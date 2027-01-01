import { centreOf, frameAt, indiaFrame, mapAspect, MapBox, Point } from './data/map-views';

type Ease = (t: number) => number;

/** Pulls away fast, then drifts almost to a stop, like each jump of GTA V’s switch camera. */
export const snap: Ease = (t) => 1 - (1 - t ** 1.5) ** 4;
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
