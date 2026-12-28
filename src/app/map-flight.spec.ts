import { centreOf, indiaFrame, mapRegions, project, unproject } from './data/map-views';
import { flyRoute, hops, overview, sharedView, zoomCamera } from './map-flight';

const { maharashtra, jharkhand, 'west-bengal': westBengal } = mapRegions;

describe('Map flight', () => {
  it('holds one point still while it zooms', () => {
    const from = indiaFrame;
    const to = jharkhand.stateFrame;
    // The point that sits at the same place in both frames should stay there all the way.
    const share = (from.x - to.x) / (to.width - from.width);
    const still = from.x + from.width * share;
    for (const t of [0.2, 0.5, 0.8]) {
      const camera = zoomCamera(from, to, t);
      expect((still - camera.x) / camera.width).toBeCloseTo(share);
    }
    expect(zoomCamera(from, to, 1).width).toBeCloseTo(to.width);
  });

  it('takes long zooms in two jumps and short ones in one', () => {
    const climb = hops(jharkhand.artworkFrame, indiaFrame);
    expect(climb).toHaveLength(2);
    expect(climb[0].width).toBeGreaterThan(jharkhand.artworkFrame.width);
    expect(climb[0].width).toBeLessThan(indiaFrame.width);
    expect(climb[1]).toBe(indiaFrame);
    expect(hops(maharashtra.stateFrame, maharashtra.artworkFrame)).toHaveLength(1);
  });

  it('shares one view between neighbouring states and needs all of India for distant ones', () => {
    const view = sharedView(westBengal.artworkFrame, jharkhand.stateFrame)!;
    for (const { x, y } of [...westBengal.pins, ...jharkhand.pins]) {
      expect(x).toBeGreaterThan(view.x);
      expect(x).toBeLessThan(view.x + view.width);
      expect(y).toBeGreaterThan(view.y);
      expect(y).toBeLessThan(view.y + view.height);
    }
    expect(sharedView(maharashtra.artworkFrame, jharkhand.stateFrame)).toBeNull();
    expect(overview(maharashtra.stateFrame).x).toBeLessThan(overview(jharkhand.stateFrame).x);
  });

  it('draws the route from one city to the other with the blip at its end', () => {
    const route = [maharashtra.hub, jharkhand.hub] as const;
    expect(maharashtra.hub.name).toBe('Mumbai');
    expect(flyRoute(route, 0).blip).toEqual({ x: maharashtra.hub.x, y: maharashtra.hub.y });
    const halfway = flyRoute(route, 0.5);
    expect(halfway.path.endsWith(`${halfway.blip.x},${halfway.blip.y}`)).toBe(true);
    const { blip } = flyRoute(route, 1);
    expect(blip.x).toBeCloseTo(jharkhand.hub.x);
    expect(blip.y).toBeCloseTo(jharkhand.hub.y);
  });

  it('reads the camera position back as the coordinates it came from', () => {
    const [x, y] = project([86.195573, 22.789481]);
    const [longitude, latitude] = unproject({ x, y });
    expect(longitude).toBeCloseTo(86.195573);
    expect(latitude).toBeCloseTo(22.789481);
    expect(centreOf(jharkhand.cityFrame).x).toBeCloseTo(x);
  });
});
