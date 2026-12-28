import { indiaHorizontalBounds, projection, statePaths } from './map.generated';
import { journey } from './portfolio.data';

export interface MapBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export const indiaFrame: MapBox = { x: 110, y: 20, width: 1000, height: 670 };
export const mapAspect = indiaFrame.height / indiaFrame.width;

export function centreOf({ x, y, width, height }: MapBox): Point {
  return { x: x + width / 2, y: y + height / 2 };
}

export function mapCropStyle(frame: MapBox, south = frame.y + frame.height) {
  const [west, east] = indiaHorizontalBounds;
  const bottom = frame.y + frame.height;
  return {
    '--map-crop-left': frame.x > west ? 'var(--map-feather)' : '0%',
    '--map-crop-right': frame.x + frame.width < east ? 'var(--map-feather)' : '0%',
    '--map-crop-bottom-inset': `${(Math.max(0, bottom - south) / frame.height) * 100}%`,
  };
}

export type MapRegion = 'maharashtra' | 'jharkhand' | 'west-bengal';

const radians = Math.PI / 180;
const mercatorY = (latitude: number) => Math.log(Math.tan(Math.PI / 4 + (latitude * radians) / 2));

export function project([lon, lat]: [number, number]): [number, number] {
  return [
    projection.translate[0] + (lon - projection.center[0]) * radians * projection.scale,
    projection.translate[1] - (mercatorY(lat) - mercatorY(projection.center[1])) * projection.scale,
  ];
}

export function unproject({ x, y }: Point): [number, number] {
  const mercator =
    mercatorY(projection.center[1]) - (y - projection.translate[1]) / projection.scale;
  return [
    projection.center[0] + (x - projection.translate[0]) / projection.scale / radians,
    (2 * Math.atan(Math.exp(mercator)) - Math.PI / 2) / radians,
  ];
}

const kmPerDegree = 111.32;

/** How high a camera with a 60° view would hover to see this much of the map, in kilometres. */
export function cameraAltitude(camera: MapBox): number {
  const [, latitude] = unproject(centreOf(camera));
  const degrees = camera.width / projection.scale / radians;
  const width = degrees * kmPerDegree * Math.cos(latitude * radians);
  return width / 2 / Math.tan(30 * radians);
}

export function frameAt(x: number, y: number, width: number): MapBox {
  const height = width * mapAspect;
  return { x: x - width / 2, y: y - height / 2, width, height };
}

function region(
  name: keyof typeof statePaths,
  stateFrame: MapBox,
  artworkFrame: MapBox,
  cityWidth: number,
  ...cities: string[]
) {
  const pins = journey
    .filter((place) => cities.includes(place.id))
    .map((place) => {
      const [x, y] = project(place.coordinates);
      return { id: place.id, name: place.city, x, y };
    });
  const x = pins.reduce((sum, pin) => sum + pin.x, 0) / pins.length;
  const y = pins.reduce((sum, pin) => sum + pin.y, 0) / pins.length;
  return {
    name,
    outline: statePaths[name],
    stateFrame,
    artworkFrame,
    cityFrame: frameAt(x, y, cityWidth),
    pins,
    /** Where a route to or from this state ends: the latest of its cities. */
    hub: pins[pins.length - 1],
  };
}

// Artwork frames register the district SVGs to the same projection as the animated map.
export const mapRegions = {
  maharashtra: region(
    'Maharashtra',
    frameAt(431, 566, 375),
    frameAt(427.382, 566.414, 433.162),
    200,
    'mumbai',
    'pune',
  ),
  jharkhand: region(
    'Jharkhand',
    frameAt(717, 399, 218),
    frameAt(717.723, 398.958, 249.054),
    106,
    'jamshedpur',
  ),
  'west-bengal': region(
    'West Bengal',
    frameAt(789, 373, 342),
    frameAt(788.789, 373.713, 336.96),
    126,
    'kolkata',
  ),
};

export const sectionRegions = {
  work: 'maharashtra',
  projects: 'jharkhand',
  skills: 'jharkhand',
  education: 'west-bengal',
  journey: null,
  about: null,
  contact: null,
} as const satisfies Record<string, MapRegion | null>;

export type MapSection = keyof typeof sectionRegions;

export function sectionPlace(section: MapSection): { city?: string; state?: string } {
  const region = sectionRegions[section];
  if (!region) return {};
  const { name, pins } = mapRegions[region];
  return { city: pins.map((pin) => pin.name).join(' & '), state: name };
}
