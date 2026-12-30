import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Journey } from './journey';

describe('Journey landing animation', () => {
  let nextFrame: FrameRequestCallback;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    sessionStorage.removeItem('portfolio-journey-intro');
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      nextFrame = callback;
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });

  afterEach(() => {
    sessionStorage.removeItem('portfolio-journey-intro');
    localStorage.removeItem('portfolio-map-animations');
    vi.unstubAllGlobals();
  });

  async function openJourney() {
    const fixture = TestBed.createComponent(Journey);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  it('starts at Gorakhpur, pulls back, traces all cities, and reveals the introduction', async () => {
    const fixture = await openJourney();
    const component = fixture.componentInstance;
    expect(component.introPlaying()).toBe(true);
    expect(component.camera().x + component.camera().width / 2).toBe(component.places[0].point[0]);
    expect(component.revealedCities()).toBe(1);
    expect(component.introContentVisible()).toBe(false);
    nextFrame(0);
    nextFrame(2050);
    expect(component.camera()).toEqual(component.frame);
    const revealed = [component.revealedCities()];
    for (const time of [2300, 2750, 3150, 3450]) {
      nextFrame(time);
      revealed.push(component.revealedCities());
    }
    expect(revealed).toEqual([...revealed].sort((a, b) => a - b));
    expect(component.revealedCities()).toBe(5);
    expect(component.introRouteProgress()).toBe(1);
    expect(component.introContentVisible()).toBe(true);
    nextFrame(3800);
    fixture.detectChanges();
    expect(component.introPlaying()).toBe(false);
    expect(fixture.nativeElement.querySelectorAll('button.map-label:not([hidden])')).toHaveLength(
      5,
    );
    expect(fixture.nativeElement.querySelectorAll('button.map-label:disabled')).toHaveLength(0);
    fixture.destroy();
  });

  it('does not replay on another visit or after a refresh in the same tab', async () => {
    sessionStorage.setItem('portfolio-journey-intro', 'played');
    const fixture = await openJourney();
    expect(fixture.componentInstance.introPlaying()).toBe(false);
    expect(fixture.componentInstance.camera()).toEqual(fixture.componentInstance.frame);
    fixture.destroy();
  });

  it('shows the finished page immediately with reduced motion', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const fixture = await openJourney();
    expect(fixture.componentInstance.introPlaying()).toBe(false);
    expect(fixture.componentInstance.revealedCities()).toBe(5);
    expect(fixture.componentInstance.introContentVisible()).toBe(true);
    fixture.destroy();
  });

  it('honors a saved choice to skip map animations when opening Journey', async () => {
    localStorage.setItem('portfolio-map-animations', 'off');
    const fixture = await openJourney();
    expect(fixture.componentInstance.introPlaying()).toBe(false);
    expect(fixture.componentInstance.camera()).toEqual(fixture.componentInstance.frame);
  });

  it('zooms into a chosen city before showing its popup, then back out when it closes', async () => {
    sessionStorage.setItem('portfolio-journey-intro', 'played');
    const fixture = await openJourney();
    const component = fixture.componentInstance;
    const page: HTMLElement = fixture.nativeElement;
    const { point } = component.places[1];
    page.querySelector<HTMLButtonElement>('button[aria-label^="Kolkata,"]')!.click();
    fixture.detectChanges();
    expect(component.moving()).toBe(true);
    expect(page.querySelector('#place-details')!.classList).toContain('travelling');
    nextFrame(0);
    nextFrame(300);
    const halfway = component.camera().width;
    expect(halfway).toBeLessThan(component.frame.width);
    nextFrame(600);
    fixture.detectChanges();
    expect(component.moving()).toBe(false);
    expect(component.camera().width).toBeLessThan(halfway);
    expect(component.camera().x + component.camera().width / 2).toBeCloseTo(point[0]);
    expect(page.querySelector('#place-details')!.classList).not.toContain('travelling');
    const visible = Array.from(page.querySelectorAll('button.map-label:not([hidden]) strong'));
    expect(visible.map((label) => label.textContent)).toEqual(['Kolkata', 'Jamshedpur']);

    component.close();
    fixture.detectChanges();
    expect(page.querySelector('#place-details')).toBeNull();
    nextFrame(1000);
    nextFrame(1600);
    fixture.detectChanges();
    expect(component.camera()).toEqual(component.frame);
    expect(page.querySelectorAll('button.map-label:not([hidden])')).toHaveLength(5);
    fixture.destroy();
  });

  it('opens a city without zooming when map animations are off', async () => {
    localStorage.setItem('portfolio-map-animations', 'off');
    const fixture = await openJourney();
    const page: HTMLElement = fixture.nativeElement;
    page.querySelector<HTMLButtonElement>('button[aria-label^="Pune,"]')!.click();
    fixture.detectChanges();
    expect(page.querySelector('#place-title')?.textContent).toBe('Pune');
    expect(page.querySelector('#place-details')!.classList).not.toContain('travelling');
    expect(fixture.componentInstance.camera()).toEqual(fixture.componentInstance.frame);
    fixture.destroy();
  });

  it('finishes immediately when Escape is pressed', async () => {
    const fixture = await openJourney();
    fixture.componentInstance.close();
    expect(fixture.componentInstance.introPlaying()).toBe(false);
    expect(fixture.componentInstance.camera()).toEqual(fixture.componentInstance.frame);
    fixture.destroy();
  });
});
