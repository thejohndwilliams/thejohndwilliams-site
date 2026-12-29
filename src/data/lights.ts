/**
 * The light itself, fifth design. John, 2026-12-28: the firework, the lamps
 * under water and the lamp are the strongest, and "the whole piece needs to
 * flow". So the piece is one night, from the sun going down to light alone on
 * a wall, and every photograph is as dark at its edges as those three. Each
 * hands its color to the next: red, orange, gold, gold with blue, white,
 * amber with blue, white. Years come from the camera's own record.
 */
export interface Hang {
  /** 'fill' covers the screen; a number is a share of the screen's height; 'across' is the screen's width. */
  size: 'fill' | 'across' | number;
  /** A point in the photograph, usually its light, across and down, 0 to 1. */
  point: [number, number];
  /** Where that point stands on the screen, or the photograph whose light it takes the place of. */
  stands: [number, number] | string;
}
export interface Light {
  name: string;
  /** What gives the light. */
  says: string;
  year: string;
  /** What the photograph shows, for someone who cannot see it. */
  alt: string;
  w: number;
  h: number;
  /** Where the light is in the photograph. */
  light: [number, number];
  wide: Hang;
  tall: Hang;
}
export const LIGHTS: Light[] = [
  { name: 'sun', says: 'The sun', year: '2017', alt: 'The sun half set behind a dark horizon, the sky red', w: 2400, h: 1594, light: [0.481, 0.7],
    wide: { size: 'fill', point: [0.481, 0.7], stands: [0.481, 0.7] }, tall: { size: 0.8, point: [0.481, 0], stands: [0.5, 0] } },
  { name: 'fire', says: 'A fire', year: '2024', alt: 'A wood fire in the dark, one flame standing above the logs', w: 1600, h: 2400, light: [0.48, 0.33],
    wide: { size: 1.3, point: [0.48, 0.33], stands: [0.481, 0.5] }, tall: { size: 1, point: [0.48, 0.33], stands: [0.5, 0.42] } },
  { name: 'firework', says: 'A firework', year: '2017', alt: 'The falling sparks of a firework, drawn into threads by a long exposure', w: 1638, h: 2048, light: [0.233, 0.312],
    wide: { size: 1, point: [0, 0.5], stands: [0, 0.5] }, tall: { size: 1, point: [0, 0], stands: [0, 0] } },
  { name: 'water', says: 'Lamps under water', year: '2012', alt: 'Blue and orange lamps under moving water at night', w: 2400, h: 1679, light: [0.557, 0.669],
    wide: { size: 'fill', point: [0.5, 0.55], stands: [0.5, 0.55] }, tall: { size: 0.9, point: [0.557, 0], stands: [0.5, 0] } },
  { name: 'moon', says: 'The moon', year: '2010', alt: 'The full moon, white, with an amber ring around it', w: 2400, h: 1594, light: [0.483, 0.489],
    wide: { size: 0.62, point: [0.483, 0.489], stands: 'lamp' }, tall: { size: 0.36, point: [0.483, 0.489], stands: 'lamp' } },
  { name: 'lamp', says: 'A lamp', year: '2025', alt: 'A small wall lamp beside a long paper screen', w: 1349, h: 2400, light: [0.191, 0.256],
    wide: { size: 1, point: [1, 0.5], stands: [1, 0.5] }, tall: { size: 0.86, point: [1, 0], stands: [1, 0] } },
  { name: 'door', says: 'Light at a door', year: '2024', alt: 'A bright edge beside a closed door, the light falling across it in slanting bands', w: 2048, h: 1152, light: [0.272, 0.377],
    wide: { size: 'fill', point: [0.5, 0.5], stands: [0.5, 0.5] }, tall: { size: 'fill', point: [0.262, 0.5], stands: [0.5, 0.5] } },
  { name: 'light', says: 'Light', year: '2026', alt: 'Bands of light on a dark wall', w: 1348, h: 2400, light: [0.319, 0.478],
    wide: { size: 'fill', point: [0.5, 0.42], stands: [0.5, 0.5] }, tall: { size: 'fill', point: [0.5, 0.45], stands: [0.5, 0.45] } },
];
