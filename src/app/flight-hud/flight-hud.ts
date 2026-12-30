import { DecimalPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { sections } from '../app.routes';
import {
  cameraAltitude,
  centreOf,
  MapBox,
  MapSection,
  sectionPlace,
  unproject,
} from '../data/map-views';

@Component({
  selector: 'app-flight-hud',
  imports: [DecimalPipe],
  templateUrl: './flight-hud.html',
  styleUrl: './flight-hud.scss',
})
export class FlightHud {
  readonly camera = input.required<MapBox>();
  readonly destination = input.required<MapSection>();
  readonly label = computed(
    () => sections.find((section) => section.path === this.destination())?.label,
  );
  readonly place = computed(() => {
    const { city, state } = sectionPlace(this.destination());
    return city ? `${city}, ${state}` : 'India';
  });
  readonly position = computed(() => {
    const [longitude, latitude] = unproject(centreOf(this.camera()));
    return { latitude, longitude, altitude: cameraAltitude(this.camera()) };
  });
}
