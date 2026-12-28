import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
import { indiaFrame, mapRegions } from './data/map-views';
import { mapBackgroundOpacity, MapTransition, stateMapOpacity } from './map-transition';

describe('Map navigation', () => {
  let nextFrame: FrameRequestCallback;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
    localStorage.removeItem('portfolio-map-animations');
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      nextFrame = callback;
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.id === 'main') return new DOMRect(0, 0, 960, 800);
      if (this.hasAttribute('data-map-anchor')) return new DOMRect(90, 160, 620, 415.4);
      return new DOMRect();
    });
  });

  afterEach(() => {
    localStorage.removeItem('portfolio-map-animations');
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function openSection(path: string) {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    await router.navigateByUrl(path);
    await fixture.whenStable();
    return { fixture, router, transition: TestBed.inject(MapTransition) };
  }

  it('fades Work, hops up to India, crosses it and drops into Jamshedpur for Projects', async () => {
    const { fixture, router, transition } = await openSection('/work');
    const background = fixture.nativeElement.querySelector('.map-background img');
    expect(background.getAttribute('src')).toBe('images/maharashtra-districts.svg');
    const navigation = router.navigateByUrl('/projects');
    await vi.waitFor(() => expect(transition.scene()?.region).toBe('maharashtra'));
    fixture.detectChanges();
    const layer = fixture.nativeElement.querySelector('.map-transition');
    expect(layer.querySelector('svg')).toBeNull();
    const fullSizeBox = transition.scene()?.box;
    expect(transition.scene()?.thumbnail).toBe(1);
    nextFrame(0);
    nextFrame(120);
    expect(transition.scene()?.contentOpacity).toBeCloseTo(0.5);
    expect(transition.scene()?.camera).toEqual(mapRegions.maharashtra.artworkFrame);
    nextFrame(239);
    expect(transition.scene()?.contentOpacity).toBeCloseTo(0);
    expect(transition.scene()?.box).toEqual(fullSizeBox);
    expect(transition.scene()?.opacity).toBeCloseTo(1);
    expect(transition.scene()?.thumbnail).toBe(1);
    expect(transition.scene()?.camera).toEqual(mapRegions.maharashtra.artworkFrame);
    nextFrame(580);
    fixture.detectChanges();
    expect(layer.querySelector('svg path').namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(transition.scene()!.camera.width).toBeGreaterThan(
      mapRegions.maharashtra.artworkFrame.width,
    );
    expect(transition.scene()!.camera.width).toBeLessThan(indiaFrame.width);
    nextFrame(920);
    const departureOverview = transition.scene()!.camera;
    expect(departureOverview.width).toBe(indiaFrame.width);
    expect(departureOverview.x).toBeLessThan(indiaFrame.x);
    expect(transition.route()).toBeNull();
    nextFrame(1200);
    const midFlightOverview = transition.scene()!.camera;
    expect(midFlightOverview.x).toBeGreaterThan(departureOverview.x);
    expect(midFlightOverview.width).toBe(indiaFrame.width);
    expect(transition.route()!.blip.x).toBeGreaterThan(mapRegions.maharashtra.hub.x);
    expect(transition.route()!.blip.x).toBeLessThan(mapRegions.jharkhand.hub.x);
    nextFrame(1480);
    expect(transition.scene()?.camera.x).toBeGreaterThan(midFlightOverview.x);
    expect(transition.route()!.blip.x).toBeCloseTo(mapRegions.jharkhand.hub.x);
    expect(router.url).toBe('/work');
    nextFrame(2160);
    expect(transition.scene()?.camera).toEqual(mapRegions.jharkhand.stateFrame);
    nextFrame(2500);
    fixture.detectChanges();
    expect(layer.querySelectorAll('.ping')).toHaveLength(1);
    await navigation;
    await fixture.whenStable();
    expect(router.url).toBe('/projects');
    expect(fixture.nativeElement.querySelector('.map-transition')).toBe(layer);
    expect(transition.scene()?.camera).toEqual(mapRegions.jharkhand.cityFrame);
    nextFrame(2550);
    nextFrame(2740);
    fixture.detectChanges();
    expect(transition.scene()?.box).toEqual(fullSizeBox);
    expect(transition.scene()?.thumbnail).toBeCloseTo(0.5);
    expect(transition.scene()!.camera.width).toBeGreaterThan(mapRegions.jharkhand.cityFrame.width);
    expect(transition.scene()!.camera.width).toBeLessThan(mapRegions.jharkhand.artworkFrame.width);
    expect(layer.querySelector('img').style.transform).toMatch(/scale\(1\./);
    expect(transition.scene()?.contentOpacity).toBe(0);
    nextFrame(3140);
    fixture.detectChanges();
    expect(transition.scene()?.box).toEqual(fullSizeBox);
    expect(transition.scene()?.contentOpacity).toBeCloseTo(0.5);
    expect(transition.scene()?.thumbnail).toBe(1);
    expect(transition.scene()?.camera).toEqual(mapRegions.jharkhand.artworkFrame);
    expect(layer.querySelector('svg')).toBeNull();
    nextFrame(3350);
    await fixture.whenStable();
    expect(transition.scene()).toBeNull();
    const map = fixture.nativeElement.querySelector('.map-background app-section-map');
    expect(map.querySelector('img').getAttribute('src')).toBe('images/jharkhand-districts.svg');
    expect(map.querySelector('svg')).toBeNull();
    expect(map.getAttribute('aria-label')).toContain('Jamshedpur');
  });

  it('holds Kolkata behind Education and clears the text before zooming out', async () => {
    const { fixture, router, transition } = await openSection('/about');
    const entry = router.navigateByUrl('/education');
    await vi.waitFor(() => expect(transition.scene()).not.toBeNull());
    nextFrame(0);
    nextFrame(1260);
    await entry;
    await fixture.whenStable();
    const cityBox = transition.scene()?.box;
    expect(transition.scene()?.camera).toEqual(mapRegions['west-bengal'].cityFrame);
    expect(transition.scene()?.contentOpacity).toBe(0);
    nextFrame(1300);
    nextFrame(1890);
    expect(transition.scene()?.box).toEqual(cityBox);
    expect(transition.scene()?.thumbnail).toBe(1);
    expect(transition.scene()?.contentOpacity).toBeCloseTo(0.5);
    nextFrame(2100);
    await fixture.whenStable();

    const main = fixture.nativeElement.querySelector('main');
    expect(main.querySelectorAll('#education .timeline li')).toHaveLength(4);
    expect(main.querySelector('app-section-map')).toBeNull();
    const background = fixture.nativeElement.querySelector('.map-background app-section-map');
    expect(background.querySelector('img').getAttribute('src')).toBe(
      'images/west-bengal-districts.svg',
    );
    expect(background.querySelector('svg')).toBeNull();
    main.scrollTop = 300;
    const exit = router.navigateByUrl('/about');
    await vi.waitFor(() => expect(transition.scene()?.contentOpacity).toBe(1));
    expect(transition.scene()?.box).toEqual(cityBox);
    expect(transition.scene()?.opacity).toBe(stateMapOpacity);
    nextFrame(3000);
    nextFrame(3239);
    expect(transition.scene()?.contentOpacity).toBeCloseTo(0);
    expect(transition.scene()?.camera).toEqual(mapRegions['west-bengal'].artworkFrame);
    expect(transition.scene()?.opacity).toBeCloseTo(1);
    expect(transition.scene()?.thumbnail).toBe(1);
    nextFrame(3580);
    expect(transition.scene()!.camera.width).toBeGreaterThan(
      mapRegions['west-bengal'].artworkFrame.width,
    );
    nextFrame(3920);
    expect(transition.scene()?.camera).toEqual(indiaFrame);
    await exit;
    await fixture.whenStable();
    nextFrame(4000);
    nextFrame(4420);
    await fixture.whenStable();
    expect(transition.scene()).toBeNull();
    expect(fixture.nativeElement.querySelector('.map-background svg')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.map-background img')).toBeNull();
  });

  it('keeps a faint India map behind About and Contact and lifts it while they swap', async () => {
    const { fixture, router, transition } = await openSection('/about');
    const opacity = mapBackgroundOpacity('about')!;
    expect(fixture.nativeElement.querySelector('.map-background').style.opacity).toBe(
      String(opacity),
    );
    const navigation = router.navigateByUrl('/contact');
    await vi.waitFor(() => expect(transition.scene()).not.toBeNull());
    expect(transition.scene()?.camera).toEqual(indiaFrame);
    nextFrame(0);
    nextFrame(120);
    expect(transition.scene()?.opacity).toBeCloseTo((1 + opacity) / 2);
    expect(transition.scene()?.contentOpacity).toBeCloseTo(0.5);
    nextFrame(240);
    expect(transition.scene()!.camera.width).toBeCloseTo(indiaFrame.width * 1.12);
    await navigation;
    await fixture.whenStable();
    nextFrame(300);
    nextFrame(510);
    expect(transition.scene()?.region).toBeNull();
    expect(transition.scene()?.opacity).toBeCloseTo((1 + opacity) / 2);
    expect(transition.scene()?.contentOpacity).toBeCloseTo(0.5);
    nextFrame(720);
    await fixture.whenStable();
    expect(transition.scene()).toBeNull();
    expect(router.url).toBe('/contact');
    expect(fixture.nativeElement.querySelector('.map-background svg')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.map-background').style.opacity).toBe(
      String(opacity),
    );
  });

  it('positions the Journey map before revealing the page', async () => {
    const { fixture, router, transition } = await openSection('/about');
    const navigation = router.navigateByUrl('/journey');
    await vi.waitFor(() => expect(transition.scene()).not.toBeNull());
    nextFrame(0);
    nextFrame(240);
    await navigation;
    await fixture.whenStable();
    nextFrame(300);
    nextFrame(680);
    expect(transition.scene()?.box).toEqual({ x: 90, y: 160, width: 620, height: 415.4 });
    expect(transition.scene()?.camera).toEqual(indiaFrame);
    expect(transition.scene()?.contentOpacity).toBe(0);
    nextFrame(890);
    expect(transition.scene()?.contentOpacity).toBeCloseTo(0.5);
    nextFrame(1100);
    await fixture.whenStable();
    expect(transition.scene()).toBeNull();
    expect(fixture.nativeElement.querySelector('#journey')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.map-background')).toBeNull();
  });

  it('takes a short hop between two pages set in the same city', async () => {
    const { fixture, router, transition } = await openSection('/projects');
    const navigation = router.navigateByUrl('/skills');
    await vi.waitFor(() => expect(transition.scene()).not.toBeNull());
    nextFrame(0);
    let highest = 0;
    for (let time = 20; time <= 920; time += 20) {
      nextFrame(time);
      highest = Math.max(highest, transition.scene()!.camera.width);
      expect(transition.route()).toBeNull();
    }
    await expect(navigation).resolves.toBe(true);
    await fixture.whenStable();
    expect(highest).toBeGreaterThan(mapRegions.jharkhand.artworkFrame.width);
    expect(highest).toBeLessThan(indiaFrame.width / 2);
    expect(transition.scene()?.camera).toEqual(mapRegions.jharkhand.cityFrame);
  });

  it('flies from Kolkata to nearby Jamshedpur without going up to all of India', async () => {
    const { router, transition } = await openSection('/education');
    const navigation = router.navigateByUrl('/projects');
    await vi.waitFor(() => expect(transition.scene()).not.toBeNull());
    nextFrame(0);
    nextFrame(580);
    expect(transition.scene()!.camera.width).toBeLessThan(indiaFrame.width * 0.6);
    nextFrame(1140);
    expect(transition.route()!.blip.x).toBeCloseTo(mapRegions.jharkhand.hub.x);
    nextFrame(1480);
    await expect(navigation).resolves.toBe(true);
    expect(transition.scene()?.camera).toEqual(mapRegions.jharkhand.cityFrame);
  });

  it('continues from where it is when the visitor picks another tab in mid-flight', async () => {
    const { fixture, router, transition } = await openSection('/work');
    const first = router.navigateByUrl('/projects');
    await vi.waitFor(() => expect(transition.scene()).not.toBeNull());
    nextFrame(0);
    nextFrame(500);
    const held = transition.scene();
    const second = router.navigateByUrl('/education');
    await expect(first).resolves.toBe(false);
    await vi.waitFor(() => expect(transition.destination()).toBe('education'));
    expect(transition.scene()).toBe(held);
    nextFrame(1000);
    nextFrame(1016);
    expect(transition.scene()?.contentOpacity).toBeUndefined();
    expect(transition.scene()!.camera.width).toBeGreaterThan(held!.camera.width);
    nextFrame(5000);
    await expect(second).resolves.toBe(true);
    await fixture.whenStable();
    expect(transition.scene()?.camera).toEqual(mapRegions['west-bengal'].cityFrame);
  });

  it('comes back down when the visitor returns to the page they were leaving', async () => {
    const { fixture, router, transition } = await openSection('/work');
    const away = router.navigateByUrl('/projects');
    await vi.waitFor(() => expect(transition.scene()).not.toBeNull());
    nextFrame(0);
    nextFrame(900);
    const back = router.navigateByUrl('/work');
    await expect(away).resolves.toBe(false);
    await expect(back).resolves.toBe(false);
    nextFrame(1000);
    nextFrame(1380);
    expect(transition.scene()?.camera).toEqual(mapRegions.maharashtra.artworkFrame);
    expect(transition.scene()?.region).toBe('maharashtra');
    nextFrame(1800);
    await fixture.whenStable();
    expect(transition.scene()).toBeNull();
    expect(router.url).toBe('/work');
    expect(fixture.nativeElement.querySelector('main').style.opacity).toBe('');
  });

  it('lets the Journey map finish zooming out when the visitor stays after all', async () => {
    sessionStorage.setItem('portfolio-journey-intro', 'played');
    const { fixture, router, transition } = await openSection('/journey');
    const page: HTMLElement = fixture.nativeElement;
    const view = () => page.querySelector('.map-stage svg')!.getAttribute('viewBox');
    const overview = view();
    page.querySelector<HTMLButtonElement>('button[aria-label^="Kolkata,"]')!.click();
    fixture.detectChanges();
    nextFrame(0);
    nextFrame(600);
    page.querySelector('nav')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    fixture.detectChanges();
    expect(page.querySelector('#place-details')).toBeNull();
    const away = router.navigateByUrl('/work');
    await vi.waitFor(() => expect(transition.scene()).not.toBeNull());
    fixture.detectChanges();
    const back = router.navigateByUrl('/journey');
    await expect(away).resolves.toBe(false);
    await expect(back).resolves.toBe(false);
    nextFrame(1000);
    nextFrame(1800);
    await fixture.whenStable();
    expect(transition.scene()).toBeNull();
    expect(view()).not.toBe(overview);
    nextFrame(2000);
    nextFrame(2600);
    await fixture.whenStable();
    expect(view()).toBe(overview);
    sessionStorage.removeItem('portfolio-journey-intro');
  });

  it('names the destination at once and skips the trip when the map is clicked', async () => {
    const { fixture, router, transition } = await openSection('/work');
    const navigation = router.navigateByUrl('/education');
    await vi.waitFor(() => expect(transition.scene()).not.toBeNull());
    nextFrame(0);
    nextFrame(600);
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    expect(page.querySelector('nav .heading')?.textContent?.trim()).toBe('Education');
    expect(page.querySelector('nav [aria-current="page"]')?.textContent?.trim()).toBe('Work');
    const hud = page.querySelector('app-flight-hud')!;
    expect(hud.textContent).toContain('Next stop / Education');
    expect(hud.textContent).toContain('Kolkata, West Bengal');
    expect(hud.textContent).toMatch(/\d\d\.\d\d° N\s+\d\d\.\d\d° E/);
    page.querySelector<HTMLElement>('.map-transition')!.click();
    await expect(navigation).resolves.toBe(true);
    await fixture.whenStable();
    expect(router.url).toBe('/education');
    expect(transition.scene()).toBeNull();
    expect(page.querySelector('nav .heading')).toBeNull();
  });

  it('shows on the radar which part of India the camera is over', async () => {
    const { fixture, router, transition } = await openSection('/work');
    const view: HTMLElement = fixture.nativeElement.querySelector('app-radar .view');
    const atWork = parseFloat(view.style.width);
    void router.navigateByUrl('/projects');
    await vi.waitFor(() => expect(transition.scene()).not.toBeNull());
    nextFrame(0);
    nextFrame(920);
    fixture.detectChanges();
    expect(parseFloat(view.style.width)).toBeGreaterThan(2 * atWork);
    transition.finish();
    await fixture.whenStable();
    expect(parseFloat(view.style.width)).toBeLessThan(atWork);
    expect(fixture.nativeElement.querySelector('app-radar').textContent.trim()).toBe('Jamshedpur');
    expect(fixture.nativeElement.querySelectorAll('app-radar .active')).toHaveLength(1);
  });

  it('clears an interrupted exit and allows the next tab to take over', async () => {
    const { fixture, router, transition } = await openSection('/work');
    const first = router.navigateByUrl('/projects');
    await vi.waitFor(() => expect(transition.scene()?.region).toBe('maharashtra'));
    const second = router.navigateByUrl('/skills');
    await expect(first).resolves.toBe(false);
    await vi.waitFor(() => expect(transition.destination()).toBe('skills'));
    expect(transition.scene()?.region).toBe('maharashtra');
    transition.finish();
    await expect(second).resolves.toBe(true);
    await fixture.whenStable();
    expect(router.url).toBe('/skills');
    expect(transition.scene()).toBeNull();
    expect(
      fixture.nativeElement
        .querySelector('.map-background app-section-map')
        .getAttribute('aria-label'),
    ).toContain('Jamshedpur');
  });

  it('finishes an active trip and skips later trips when the visitor switches animations off', async () => {
    const { fixture, router, transition } = await openSection('/work');
    const navigation = router.navigateByUrl('/projects');
    await vi.waitFor(() => expect(transition.scene()).not.toBeNull());
    const toggle = fixture.nativeElement.querySelector('button[role="switch"]');
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    toggle.click();
    await expect(navigation).resolves.toBe(true);
    await fixture.whenStable();
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(localStorage.getItem('portfolio-map-animations')).toBe('off');
    expect(transition.scene()).toBeNull();

    await expect(router.navigateByUrl('/education')).resolves.toBe(true);
    await fixture.whenStable();
    expect(transition.scene()).toBeNull();
    expect(fixture.nativeElement.querySelector('.map-background app-section-map')).not.toBeNull();
  });
});
