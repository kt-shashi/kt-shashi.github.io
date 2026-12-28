import {
  Component,
  computed,
  effect,
  signal,
  HostListener,
  ElementRef,
  viewChild,
  afterRenderEffect,
  inject,
  DestroyRef,
  afterNextRender,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { identity, journey, Place } from './data/portfolio.data';
import { centreOf, frameAt, indiaFrame, MapBox, mapCropStyle, project } from './data/map-views';
import { hops, playSteps, snap, Step, zoomCamera } from './map-flight';
import { MapGeography } from './map-geography';
import { MapTransition } from './map-transition';

/** Holds the city in the upper part of the map, which leaves room for its popup below. */
function cityView([x, y]: [number, number]): MapBox {
  const view = frameAt(x, y, 340);
  return { ...view, y: y - view.height * 0.3 };
}

@Component({
  selector: 'app-journey',
  imports: [RouterLink, MapGeography],
  templateUrl: './journey.html',
  styleUrls: ['./journey.scss', './journey-popup.scss', './journey-intro.scss'],
})
export class Journey {
  private readonly transitions = inject(MapTransition);
  readonly animationsEnabled = this.transitions.animationsEnabled;
  readonly identity = identity;
  readonly frame = indiaFrame;
  readonly camera = signal(this.frame);
  readonly moving = signal(false);
  readonly cropStyle = computed(() =>
    // The overview fades out at y = 660. Closer views show the land further south.
    mapCropStyle(this.camera(), 660 + 200 * (1 - this.labelScale())),
  );
  readonly places = journey.map((p) => ({ ...p, point: project(p.coordinates) }));
  readonly introPlaying = signal(false);
  readonly introContentVisible = signal(true);
  readonly revealedCities = signal(this.places.length);
  readonly introRouteProgress = signal(1);
  readonly labelScale = computed(() => this.camera().width / this.frame.width);
  readonly labelPositions = computed(() => {
    const { x, y, width, height } = this.camera();
    const scale = this.labelScale();
    return this.places.map(({ point, offset }) => {
      const left = (100 * (point[0] + offset[0] * scale - x)) / width;
      const top = (100 * (point[1] + offset[1] * scale - y)) / height;
      return { left, top, inView: left > 4 && left < 94 && top > 4 && top < 96 };
    });
  });
  readonly selected = signal<string | null>(null);
  readonly preview = signal<string | null>(null);
  readonly active = computed(() =>
    this.places.find((p) => p.id === (this.selected() ?? this.preview())),
  );
  readonly stop = computed(() => this.places.findIndex((p) => p === this.active()));
  readonly route = this.places.map((p) => p.point.join(',')).join(' ');
  private trigger?: HTMLElement;
  private suppressed = false;
  private closeTimer?: ReturnType<typeof setTimeout>;
  private readonly popup = viewChild<ElementRef<HTMLElement>>('popup');
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  private readonly labels = viewChild.required<ElementRef<HTMLElement>>('labels');
  private readonly marks = viewChild.required<ElementRef<SVGElement>>('marks');
  private focusOnOpen = false;
  private main: HTMLElement | null = null;
  private introFrame = 0;
  private stopFlight?: () => void;

  constructor() {
    const destroyRef = inject(DestroyRef);
    const transitions = this.transitions;
    const host: HTMLElement = inject(ElementRef).nativeElement;
    const reposition = () => this.positionPopup();
    afterNextRender(() => {
      // The router attaches the page after creating it, so its parents are only known now.
      this.main = host.closest('main');
      this.main?.addEventListener('scroll', reposition, { passive: true });
      if (
        transitions.claimJourneyIntro() &&
        transitions.animationsEnabled() &&
        !transitions.scene()
      ) {
        this.startIntro();
      }
    });
    effect(() => {
      if (!transitions.animationsEnabled() && this.introPlaying()) this.finishIntro();
    });
    effect(() => {
      const zoom = transitions.animationsEnabled() && this.selected();
      const place = zoom && this.places.find((p) => p.id === zoom);
      // A page transition takes the map over from wherever it is, and may still hand it back.
      const leaving = transitions.destination();
      untracked(() => {
        if (leaving) this.stopFlight?.();
        else this.flyTo(place ? cityView(place.point) : this.frame);
      });
    });
    effect(() => transitions.journeyCamera.set(this.camera()));
    destroyRef.onDestroy(() => {
      this.main?.removeEventListener('scroll', reposition);
      this.keepPreview();
      this.finishIntro();
      this.stopFlight?.();
      transitions.journeyCamera.set(null);
    });

    afterRenderEffect(() => {
      this.active();
      this.selected();
      this.moving();
      this.camera();
      const panel = this.popup()?.nativeElement;
      if (!panel) return;
      this.positionPopup();
      if (this.focusOnOpen) {
        panel.focus({ preventScroll: true });
        this.focusOnOpen = false;
      }
    });
  }

  private startIntro() {
    const [x, y] = this.places[0].point;
    const start = { x: x - 100, y: y - 67, width: 200, height: 134 };
    this.camera.set(start);
    this.introPlaying.set(true);
    this.introContentVisible.set(false);
    this.revealedCities.set(1);
    this.introRouteProgress.set(0);

    const distances = [0];
    for (let i = 1; i < this.places.length; i++) {
      const previous = this.places[i - 1].point;
      const current = this.places[i].point;
      distances.push(
        distances[i - 1] + Math.hypot(current[0] - previous[0], current[1] - previous[1]),
      );
    }
    const stops = distances.map((distance) => distance / distances[distances.length - 1]);

    const zoomDelay = 500;
    const zoomDuration = 1550;
    const routeStart = zoomDelay + zoomDuration - 150;
    const routeDuration = 1550;
    const revealAt = routeStart + routeDuration;
    const finishAt = revealAt + 350;

    let started: number | undefined;
    const animate = (time: number) => {
      started ??= time;
      const elapsed = time - started;
      const progress = Math.min(Math.max((elapsed - zoomDelay) / zoomDuration, 0), 1);
      const eased = progress * progress * (3 - 2 * progress);
      this.camera.set({
        x: start.x + (this.frame.x - start.x) * eased,
        y: start.y + (this.frame.y - start.y) * eased,
        width: start.width + (this.frame.width - start.width) * eased,
        height: start.height + (this.frame.height - start.height) * eased,
      });
      const routeProgress = Math.min(Math.max((elapsed - routeStart) / routeDuration, 0), 1);
      this.introRouteProgress.set(routeProgress);
      this.revealedCities.set(stops.filter((stop) => stop <= routeProgress).length);
      this.introContentVisible.set(elapsed >= revealAt);
      if (elapsed >= finishAt) {
        this.finishIntro();
      } else {
        this.introFrame = requestAnimationFrame(animate);
      }
    };
    this.introFrame = requestAnimationFrame(animate);
  }

  private finishIntro() {
    cancelAnimationFrame(this.introFrame);
    this.introPlaying.set(false);
    this.introContentVisible.set(true);
    this.revealedCities.set(this.places.length);
    this.introRouteProgress.set(1);
    this.camera.set(this.frame);
  }

  private flyTo(target: MapBox) {
    const from = this.camera();
    if (this.introPlaying() || (from === target && !this.moving())) return;
    this.stopFlight?.();
    if (!this.animationsEnabled()) {
      this.camera.set(target);
      this.moving.set(false);
      return;
    }
    const start = centreOf(from);
    const end = centreOf(target);
    const overview = from === this.frame || target === this.frame;
    const nearby = Math.hypot(end.x - start.x, end.y - start.y) < from.width * 0.35;
    const jumps = overview
      ? hops(from, target)
      : [...hops(from, this.frame), ...hops(this.frame, target)];
    const steps: Step<MapBox>[] =
      nearby && !overview
        ? [{ duration: 480, to: target }]
        : jumps.map((to) => ({ duration: 300, to, ease: snap }));
    this.moving.set(true);
    this.stopFlight = playSteps(
      from,
      steps,
      zoomCamera,
      (camera) => this.camera.set(camera),
      () => this.moving.set(false),
    );
  }

  @HostListener('window:resize')
  @HostListener('window:scroll')
  positionPopup() {
    const panel = this.popup()?.nativeElement;
    if (!panel || !this.trigger || this.moving()) return;
    const anchor = this.anchorBounds(this.trigger);
    const gap = 8;
    const bounds = this.main?.getBoundingClientRect();
    const width = bounds?.right ?? document.documentElement.clientWidth;
    const height = bounds?.bottom ?? document.documentElement.clientHeight;
    const panelTop = bounds?.top ?? 0;
    panel.style.maxHeight = Math.max(0, height - panelTop - 2 * gap) + 'px';
    if (anchor.bottom < panelTop || anchor.top > height) {
      this.dismiss();
      return;
    }
    const left = Math.max(
      gap,
      Math.min(
        (anchor.left + anchor.right - panel.offsetWidth) / 2,
        width - panel.offsetWidth - gap,
      ),
    );
    const below = height - anchor.bottom;
    const top =
      below >= panel.offsetHeight + gap || below > anchor.top - panelTop
        ? anchor.bottom + gap
        : anchor.top - panel.offsetHeight - gap;
    panel.style.left = left + 'px';
    panel.style.top =
      Math.max(panelTop + gap, Math.min(top, height - panel.offsetHeight - gap)) + 'px';
  }

  /** The city's label together with its dot, so the popup covers neither. */
  private anchorBounds(label: HTMLElement) {
    const bounds = label.getBoundingClientRect();
    const dot = this.marks()
      .nativeElement.children.item(this.stop())
      ?.querySelector('circle:not(.ping)')
      ?.getBoundingClientRect();
    if (!dot?.width) return bounds;
    const top = Math.min(bounds.top, dot.top);
    if (this.camera() !== this.frame) {
      // Every zoomed view puts its city in the same spot. Clearing the lowest label from there
      // keeps the popup, and its tour buttons, in one place from stop to stop.
      const lowest = Math.max(...this.places.map((place) => place.offset[1]));
      const drop = (lowest / this.frame.width) * this.stage().nativeElement.offsetWidth;
      const bottom = dot.top + (dot.height + bounds.height) / 2 + drop;
      return { left: dot.left, right: dot.right, top, bottom };
    }
    return {
      left: Math.min(bounds.left, dot.left),
      right: Math.max(bounds.right, dot.right),
      top,
      bottom: Math.max(bounds.bottom, dot.bottom),
    };
  }

  @HostListener('document:pointerdown', ['$event'])
  dismissOutside(event: PointerEvent) {
    if (
      this.active() &&
      event.target instanceof Element &&
      !event.target.closest('#place-details, .map-label, .city-mark')
    ) {
      this.dismiss();
    }
  }

  dismiss() {
    this.keepPreview();
    this.focusOnOpen = false;
    this.selected.set(null);
    this.preview.set(null);
  }
  peek(place: Place, event: Event) {
    this.keepPreview();
    if (!this.suppressed && !this.selected() && !this.moving()) {
      this.preview.set(place.id);
      this.trigger = event.currentTarget as HTMLElement;
    }
  }
  pin(place: Place, event: Event) {
    this.select(place, event.currentTarget as HTMLElement);
  }
  /** Flies to a stop on the tour. Focus stays on the tour buttons once the popup is open. */
  visit(index: number) {
    const place = this.places[index];
    if (!place) return;
    this.stage().nativeElement.scrollIntoView?.({ block: 'nearest' });
    this.select(place, this.labels().nativeElement.children.item(index), !this.selected());
  }
  select(place: Place, anchor: Element | null, moveFocus = true) {
    if (!(anchor instanceof HTMLElement)) return;
    this.focusOnOpen = moveFocus;
    this.suppressed = false;
    this.selected.set(place.id);
    this.preview.set(null);
    this.trigger = anchor;
    this.positionPopup();
  }
  leave() {
    this.suppressed = false;
    this.leavePopup();
  }
  leavePopup() {
    this.keepPreview();
    if (!this.preview()) return;
    // Allow the pointer to cross the gap between the label and its popup.
    this.closeTimer = setTimeout(() => {
      const panel = this.popup()?.nativeElement;
      if (
        panel?.matches(':hover, :focus-within') ||
        this.trigger?.matches(':hover, :focus-visible')
      )
        return;
      this.preview.set(null);
    }, 180);
  }
  keepPreview() {
    clearTimeout(this.closeTimer);
  }
  @HostListener('document:keydown.escape') close() {
    if (this.introPlaying()) {
      this.finishIntro();
      return;
    }
    if (!this.active()) return;
    this.dismiss();
    this.suppressed = true;
    this.trigger?.focus({ preventScroll: true });
  }
}
