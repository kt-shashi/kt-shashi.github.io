import { Component, computed, inject, input } from '@angular/core';
import { indiaPath } from '../data/map.generated';
import {
  indiaFrame,
  MapBox,
  mapRegions,
  MapSection,
  project,
  sectionPlace,
  sectionRegions,
} from '../data/map-views';
import { journey } from '../data/portfolio.data';
import { MapTransition } from '../map-transition';

/** Adds the south to what the larger maps show, and keeps their crop of the far north. */
const radarFrame: MapBox = { x: 90, y: 0, width: 1040, height: 960 };
const across = (x: number) => (100 * (x - radarFrame.x)) / radarFrame.width;
const down = (y: number) => (100 * (y - radarFrame.y)) / radarFrame.height;

@Component({
  selector: 'app-radar',
  host: { 'aria-hidden': 'true' },
  templateUrl: './radar.html',
  styleUrl: './radar.scss',
})
export class Radar {
  private readonly transition = inject(MapTransition);
  readonly section = input.required<MapSection>();
  readonly land = indiaPath;
  readonly viewBox = `${radarFrame.x} ${radarFrame.y} ${radarFrame.width} ${radarFrame.height}`;
  private readonly heading = computed(() => this.transition.destination() ?? this.section());
  readonly place = computed(() => sectionPlace(this.heading()).city ?? 'India');
  readonly stops = computed(() => {
    const region = sectionRegions[this.heading()];
    const cities: string[] = region ? mapRegions[region].pins.map((pin) => pin.id) : [];
    return journey.map(({ id, coordinates }) => {
      const [x, y] = project(coordinates);
      return { id, left: across(x), top: down(y), active: !region || cities.includes(id) };
    });
  });
  /** The part of the country the main map is showing right now. */
  readonly view = computed(() => {
    const region = sectionRegions[this.section()];
    const { x, y, width, height } =
      this.transition.scene()?.camera ??
      this.transition.journeyCamera() ??
      (region ? mapRegions[region].artworkFrame : indiaFrame);
    return {
      left: across(x),
      top: down(y),
      width: (100 * width) / radarFrame.width,
      height: (100 * height) / radarFrame.height,
    };
  });
}
