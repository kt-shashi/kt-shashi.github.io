import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { sections } from '../app.routes';
import { identity } from '../data/portfolio.data';
import { MapTransition } from '../map-transition';

@Component({
  selector: 'app-navigation',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './navigation.html',
  styleUrl: './navigation.scss',
})
export class Navigation {
  readonly sections = sections;
  readonly identity = identity;
  readonly destination = inject(MapTransition).destination;
}
