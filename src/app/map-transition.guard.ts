import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { MapSection } from './data/map-views';
import { currentSection, MapTransition } from './map-transition';

export const mapTransitionGuard =
  (destination: MapSection): CanActivateFn =>
  () => {
    const router = inject(Router);
    const source = currentSection(router);
    const navigation = router.currentNavigation();
    if (!source || !navigation) return true;
    return inject(MapTransition).play(navigation.id, source, destination);
  };
