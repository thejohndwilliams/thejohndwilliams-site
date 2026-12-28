/**
 * The light itself (roadmap 3; John, 2026-12-28: the first trial was "not
 * really thematic of the title"). One day, and in each photograph the one
 * light it was made by. `at` is where that light stands in the frame and `r`
 * how far around it the page may see in the dark, as a share of the height;
 * both read from the photograph (scripts/build-bright.py measures the rest).
 * Hours are local, from src/data/hours.ts and src/data/bodies.ts.
 */
export interface Light { photo: string; taken: string; place: string; at: [number, number]; r: number }

export const LIGHTS: Light[] = [
  { photo: 'dscf0458', taken: '2025-10-09T05:32', place: 'Tokyo', at: [0.525, 0.209], r: 0.045 },
  { photo: '7r51155', taken: '2023-10-14T10:56', place: 'Texas', at: [0.507, 0.485], r: 0.075 },
  { photo: '7r51789', taken: '2024-09-15T14:34', place: 'Texas', at: [0.53, 0.4], r: 0.15 },
  { photo: 'dscf1088', taken: '2025-10-12T17:24', place: 'Kyoto', at: [0.633, 0.502], r: 0.13 },
  { photo: 'dscf1151', taken: '2025-10-12T18:08', place: 'Kyoto', at: [0.426, 0.452], r: 0.04 },
  { photo: 'dscf0432', taken: '2025-10-07T21:57', place: 'Tokyo', at: [0.635, 0.285], r: 0.03 },
];
