import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import {
  NavigationCancel,
  NavigationCancellationCode,
  NavigationError,
  NavigationSkipped,
  Router,
} from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  centreOf,
  frameAt,
  indiaFrame,
  mapAspect,
  MapBox,
  MapRegion,
  MapSection,
  mapRegions,
  sectionRegions,
} from './data/map-views';
import { flyRoute, hops, playSteps, Route, snap, Step, zoomCamera } from './map-flight';

interface MapScene {
  box: MapBox;
  camera: MapBox;
  region: MapRegion | null;
  detail: number;
  thumbnail: number;
  opacity: number;
  backdrop: number;
  contentOpacity?: number;
  /** How far the trip has crossed India, from 0 on the way up to 1 on the way down. */
  route: number;
}

interface Trip {
  destination: MapSection;
  route: Route | null;
}

const clearTime = 240;
const hopTime = 440;
const crossTime = 520;
const settleTime = 380;
const revealTime = 460;
const animationPreference = 'portfolio-map-animations';
export const stateMapOpacity = 0.32;

export function mapBackgroundOpacity(section: MapSection): number | undefined {
  if (sectionRegions[section]) return stateMapOpacity;
  if (section === 'about' || section === 'contact') return 0.2;
  return undefined;
}

export function currentSection(router: Router): MapSection | undefined {
  return router.routerState.snapshot.root.firstChild?.routeConfig?.path as MapSection | undefined;
}

function storedAnimationsEnabled(): boolean {
  try {
    return localStorage.getItem(animationPreference) !== 'off';
  } catch {
    return true;
  }
}

function mixScenes(from: MapScene, to: MapScene, t: number): MapScene {
  const mix = (a: number, b: number) => a + (b - a) * t;
  // One outline fades away before the other state lights up.
  const swap = from.region && to.region && from.region !== to.region;
  return {
    box: {
      x: mix(from.box.x, to.box.x),
      y: mix(from.box.y, to.box.y),
      width: mix(from.box.width, to.box.width),
      height: mix(from.box.height, to.box.height),
    },
    camera: zoomCamera(from.camera, to.camera, t),
    region: swap && t < 0.5 ? from.region : (to.region ?? from.region),
    detail: swap
      ? t < 0.5
        ? from.detail * (1 - 2 * t)
        : to.detail * (2 * t - 1)
      : mix(from.detail, to.detail),
    thumbnail: mix(from.thumbnail, to.thumbnail),
    opacity: mix(from.opacity, to.opacity),
    backdrop: mix(from.backdrop, to.backdrop),
    contentOpacity:
      to.contentOpacity === undefined
        ? undefined
        : mix(from.contentOpacity ?? 0, to.contentOpacity),
    route: mix(from.route, to.route),
  };
}

/** India across the whole page area, with none of its states picked out. */
function countryScene(panel: DOMRect): MapScene {
  const width = Math.min(panel.width, panel.height / mapAspect) * 0.96;
  const height = width * mapAspect;
  return {
    box: { x: (panel.width - width) / 2, y: (panel.height - height) / 2, width, height },
    camera: indiaFrame,
    region: null,
    detail: 0,
    thumbnail: 0,
    opacity: 1,
    backdrop: 1,
    route: 0,
  };
}

function routeBetween(source: MapSection, destination: MapSection): Route | null {
  const from = sectionRegions[source];
  const to = sectionRegions[destination];
  return from && to && from !== to ? [mapRegions[from].hub, mapRegions[to].hub] : null;
}

/** Climbs from wherever the map is to all of India, then drops onto the destination’s state. */
function flightSteps(
  start: MapScene,
  country: MapScene,
  destination: MapSection,
  hasRoute: boolean,
): Step<MapScene>[] {
  const region = sectionRegions[destination];
  const zoomedIn = start.camera.width < indiaFrame.width * 0.95;
  const steps: Step<MapScene>[] = [];
  const hop = (camera: MapBox, view: Partial<MapScene>) =>
    steps.push({ duration: hopTime, ease: snap, to: { ...country, camera, ...view } });

  // Clear the page away, unless the flight picks up from one that already has.
  if (start.opacity < 1 || start.backdrop < 1 || start.contentOpacity) {
    const { x, y } = centreOf(indiaFrame);
    const lifted = frameAt(x, y, indiaFrame.width * 1.12);
    steps.push({
      duration: clearTime,
      to: {
        ...start,
        box: country.box,
        camera: region || zoomedIn ? start.camera : lifted,
        opacity: 1,
        backdrop: 1,
        contentOpacity: start.contentOpacity === undefined ? undefined : 0,
      },
    });
  }

  // A trip that is already on its way down carries on from there.
  if (zoomedIn && !start.route) {
    const leaving = { region: start.region, detail: start.region ? 0.75 : 0 };
    hops(start.camera, indiaFrame).forEach((camera) => hop(camera, leaving));
  }
  if (!region) return steps;

  const outlined = { region, detail: 0.75, route: 1 };
  if (hasRoute && start.route < 1) {
    steps.push({ duration: crossTime, to: { ...country, ...outlined } });
  }
  const { artworkFrame } = mapRegions[region];
  const from = zoomedIn && start.route ? start.camera : indiaFrame;
  hops(from, artworkFrame).forEach((camera) =>
    hop(camera, camera === artworkFrame ? { ...outlined, detail: 1, thumbnail: 1 } : outlined),
  );
  return steps;
}

@Injectable({ providedIn: 'root' })
export class MapTransition {
  private readonly currentScene = signal<MapScene | null>(null);
  readonly scene = this.currentScene.asReadonly();
  /** What Journey’s own map is showing, so the radar can follow it. */
  readonly journeyCamera = signal<MapBox | null>(null);
  private readonly trip = signal<Trip | null>(null);
  readonly destination = computed(() => this.trip()?.destination);
  readonly route = computed(() => {
    const route = this.trip()?.route;
    const flown = this.scene()?.route;
    return route && flown ? flyRoute(route, flown) : null;
  });
  private readonly motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  private readonly systemMotionReduced = signal(this.motionQuery?.matches ?? true);
  private readonly userAnimationsEnabled = signal(storedAnimationsEnabled());
  readonly reducedMotion = this.systemMotionReduced.asReadonly();
  readonly animationsEnabled = computed(
    () => this.userAnimationsEnabled() && !this.reducedMotion(),
  );
  private panel?: HTMLElement;
  private navigationId?: number;
  private stop?: () => void;
  private resolve?: (proceed: boolean) => void;
  private introClaimed = false;

  constructor() {
    const onMotionChange = (event: MediaQueryListEvent) => {
      this.systemMotionReduced.set(event.matches);
      if (event.matches) this.finish();
    };
    this.motionQuery?.addEventListener?.('change', onMotionChange);
    inject(DestroyRef).onDestroy(() => {
      this.motionQuery?.removeEventListener?.('change', onMotionChange);
    });

    const router = inject(Router);
    router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationSkipped) {
        // The visitor chose the page they were leaving, so bring the held map back down to it.
        const section = currentSection(router);
        if (!section || !this.scene() || this.navigationId !== undefined) return;
        this.navigationId = event.id;
        void this.arrive(event.id, section, null);
      } else if (
        (event instanceof NavigationCancel || event instanceof NavigationError) &&
        event.id === this.navigationId
      ) {
        const rerouted =
          event instanceof NavigationCancel &&
          event.code === NavigationCancellationCode.SupersededByNewNavigation;
        if (rerouted) this.hold(false);
        else this.finish(false);
      }
    });
  }

  toggleAnimations() {
    const enabled = !this.userAnimationsEnabled();
    this.userAnimationsEnabled.set(enabled);
    try {
      localStorage.setItem(animationPreference, enabled ? 'on' : 'off');
    } catch {
      // The preference still applies for the current visit.
    }
    if (!enabled) this.finish();
  }

  connect(panel: HTMLElement) {
    this.panel = panel;
    return () => {
      this.finish();
      this.panel = undefined;
    };
  }

  claimJourneyIntro(): boolean {
    if (this.introClaimed) return false;
    this.introClaimed = true;
    try {
      if (sessionStorage.getItem('portfolio-journey-intro')) return false;
      sessionStorage.setItem('portfolio-journey-intro', 'played');
    } catch {
      // The in-memory flag still limits playback when storage is unavailable.
    }
    return true;
  }

  play(id: number, source: MapSection, destination: MapSection): boolean | Promise<boolean> {
    const held = this.hold();
    if (source === destination) {
      // There is nowhere to fly, but arrive() still has to bring a held map back down.
      if (held) this.navigationId = id;
      return true;
    }
    const panel = this.panel?.getBoundingClientRect();
    if (!this.animationsEnabled() || !panel?.width || !panel.height) {
      this.finish();
      return true;
    }

    this.navigationId = id;
    const country = countryScene(panel);
    let start = held ?? this.departure(source, country, panel);
    // Clicking the same link again carries on with the trip that is already under way.
    if (!held || this.destination() !== destination) {
      start = { ...start, route: 0 };
      this.trip.set({ destination, route: held ? null : routeBetween(source, destination) });
    }
    this.currentScene.set(start);
    return this.animate(flightSteps(start, country, destination, !!this.trip()?.route));
  }

  async arrive(id: number, destination: MapSection, fragment: string | null) {
    const scene = this.scene();
    const panel = this.panel?.getBoundingClientRect();
    if (id !== this.navigationId || !scene || !panel) return;

    const anchor = destination === 'journey' && !fragment ? this.anchor(panel) : null;
    const region = sectionRegions[destination];
    const opacity = mapBackgroundOpacity(destination);
    const hidden = {
      ...scene,
      region: region ?? scene.region,
      contentOpacity: scene.contentOpacity ?? 0,
    };
    this.currentScene.set(hidden);
    const steps: Step<MapScene>[] = [];
    if (opacity !== undefined) {
      const resting = region
        ? { ...hidden, camera: mapRegions[region].artworkFrame, thumbnail: 1 }
        : { ...hidden, camera: indiaFrame, detail: 0, thumbnail: 0 };
      // A flight lands on this view. Only a trip that was called off still has to get there.
      if (region && scene.camera !== resting.camera) {
        steps.push({ duration: settleTime, to: resting });
      }
      steps.push({ duration: revealTime, to: { ...resting, opacity, contentOpacity: 1 } });
    } else {
      const positioned = anchor?.visible
        ? { ...hidden, box: anchor.box, camera: indiaFrame, detail: 0, thumbnail: 0 }
        : hidden;
      if (anchor?.visible) steps.push({ duration: settleTime, to: positioned });
      steps.push({
        duration: revealTime,
        to: { ...positioned, opacity: 0, backdrop: 0, contentOpacity: 1 },
      });
    }
    await this.animate(steps);
    if (this.navigationId === id) this.finish();
  }

  finish(proceed = true) {
    this.hold(proceed);
    this.currentScene.set(null);
    this.trip.set(null);
  }

  /** Stops the animation and leaves its last frame up for another trip to continue from. */
  private hold(proceed = true): MapScene | null {
    this.stop?.();
    this.stop = undefined;
    this.navigationId = undefined;
    this.resolve?.(proceed);
    this.resolve = undefined;
    return this.scene();
  }

  /** The scene that matches what a page already shows, so the flight starts without a jump. */
  private departure(source: MapSection, country: MapScene, panel: DOMRect): MapScene {
    const region = sectionRegions[source];
    const opacity = mapBackgroundOpacity(source);
    if (opacity === undefined) {
      const anchor = source === 'journey' ? this.anchor(panel) : null;
      return {
        ...country,
        box: anchor?.box ?? country.box,
        camera: anchor?.camera ?? country.camera,
        opacity: 0,
        backdrop: 0,
      };
    }
    const resting = { ...country, opacity, contentOpacity: 1 };
    return region
      ? { ...resting, region, camera: mapRegions[region].artworkFrame, detail: 1, thumbnail: 1 }
      : resting;
  }

  private anchor(panel: DOMRect) {
    const element = this.panel?.querySelector<HTMLElement>('[data-map-anchor]');
    const rect = element?.getBoundingClientRect();
    if (!rect?.width || !rect.height) return null;
    const visible = rect.bottom > panel.top && rect.top < panel.bottom;
    const viewBox = element?.querySelector('svg')?.viewBox?.baseVal;
    const zoomed = viewBox?.width && viewBox.width < indiaFrame.width;
    return {
      visible,
      camera: zoomed
        ? { x: viewBox.x, y: viewBox.y, width: viewBox.width, height: viewBox.height }
        : indiaFrame,
      box: {
        x: rect.left - panel.left,
        y: visible ? rect.top - panel.top : 24,
        width: rect.width,
        height: rect.height,
      },
    };
  }

  private animate(steps: Step<MapScene>[]): Promise<boolean> {
    return new Promise((resolve) => {
      this.resolve = resolve;
      this.stop = playSteps(
        this.scene()!,
        steps,
        mixScenes,
        (scene) => this.currentScene.set(scene),
        () => {
          this.resolve = undefined;
          resolve(true);
        },
      );
    });
  }
}
