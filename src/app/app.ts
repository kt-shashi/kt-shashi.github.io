import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Navigation } from './navigation/navigation';
import { Cursor } from './cursor/cursor';
import { FlightHud } from './flight-hud/flight-hud';
import { sections } from './app.routes';
import { MapSection, sectionPlace, sectionRegions } from './data/map-views';
import { currentSection, mapBackgroundOpacity, MapTransition } from './map-transition';
import { Radar } from './radar/radar';
import { SectionMap } from './section-map';

@Component({
  selector: 'app-root',
  host: {
    '(document:contextmenu)': '$event.preventDefault()',
    '(document:copy)': '$event.preventDefault()',
    '(window:resize)': 'mapTransition.finish()',
    '(window:keydown.escape)': 'mapTransition.finish()',
  },
  imports: [Navigation, RouterOutlet, RouterLink, Cursor, SectionMap, FlightHud, Radar],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  readonly mapTransition = inject(MapTransition);
  readonly activeSection = signal<MapSection | undefined>(undefined);
  readonly backgroundRegion = computed(() => {
    const section = this.activeSection();
    return section ? sectionRegions[section] : null;
  });
  readonly backgroundOpacity = computed(() => {
    const section = this.activeSection();
    return section ? mapBackgroundOpacity(section) : undefined;
  });
  readonly nextStop = computed(() => {
    const index = sections.findIndex((section) => section.path === this.activeSection());
    // Journey already leads on to Work with its own buttons.
    if (index < 1) return undefined;
    const next = sections[(index + 1) % sections.length];
    return { ...next, city: sectionPlace(next.path).city };
  });
  /** The page shrinks away as the camera lifts off it and grows back as the camera lands. */
  readonly contentScale = computed(() => {
    const opacity = this.mapTransition.scene()?.contentOpacity;
    return opacity === undefined ? undefined : 0.94 + 0.06 * opacity;
  });
  readonly hudOpacity = computed(() => {
    const scene = this.mapTransition.scene();
    // The readout shares its corner with the page, so it only shows once the page has mostly gone.
    const covered =
      scene?.contentOpacity === undefined ? scene?.backdrop : 1 - scene.contentOpacity;
    return Math.max(0, 1 - 2.5 * (1 - (covered ?? 0)));
  });
  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      destroyRef.onDestroy(this.mapTransition.connect(this.panel().nativeElement));
    });

    let initial = true;
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        const fragment = this.router.parseUrl(event.urlAfterRedirects).fragment;
        const section = currentSection(this.router);
        this.activeSection.set(section);
        const moveFocus = !initial || !!fragment;
        initial = false;
        afterNextRender(
          () => {
            const panel = this.panel().nativeElement;
            const target = fragment && panel.ownerDocument.getElementById(fragment);
            if (target && panel.contains(target)) {
              panel.scrollTop +=
                target.getBoundingClientRect().top - panel.getBoundingClientRect().top;
              target.focus({ preventScroll: true });
            } else {
              panel.scrollTop = 0;
              if (moveFocus) panel.focus({ preventScroll: true });
            }
            if (section) void this.mapTransition.arrive(event.id, section, fragment);
          },
          { injector: this.injector },
        );
      });
  }

  focusContent() {
    const panel = this.panel().nativeElement;
    panel.scrollTop = 0;
    panel.focus({ preventScroll: true });
  }
}
