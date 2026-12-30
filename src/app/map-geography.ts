import { Component, input } from '@angular/core';
import { boundaryPath, indiaPath } from './data/map.generated';

@Component({
  selector: 'g[app-map-geography]',
  template: `
    <svg:path
      [attr.d]="land"
      fill="#192a40"
      stroke="#667181"
      stroke-width="1.2"
      stroke-linejoin="round"
      vector-effect="non-scaling-stroke"
    />
    <svg:path
      [attr.d]="boundaries"
      fill="none"
      stroke="#9aa6b4"
      [attr.stroke-opacity]="dotted() ? 0.78 : 0.4"
      [attr.stroke-width]="dotted() ? 1.45 : 1"
      [attr.stroke-dasharray]="dotted() ? '.1 3.6' : null"
      stroke-linecap="round"
      vector-effect="non-scaling-stroke"
    />
  `,
})
export class MapGeography {
  /** Dots are redrawn one by one on every frame, so turn them off while the camera moves. */
  readonly dotted = input(true);
  readonly land = indiaPath;
  readonly boundaries = boundaryPath;
}
