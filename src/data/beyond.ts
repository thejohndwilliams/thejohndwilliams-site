/**
 * What a photograph can become. /beyond/ is this list and one photograph:
 * point at a name and its picture takes the wall. `anchor` keeps the page's
 * old addresses (/beyond/#relief and the rest) landing on the right name.
 */
export interface Way { id: string; anchor: string; href: string; file: string; line: string }

export const WAYS: Way[] = [
  { id: 'light', anchor: 'light', href: '/measured-light/', file: '7r50674-enhanced-sr', line: 'Every photograph here, measured in eleven zones.' },
  { id: 'depth', anchor: 'depth', href: '/beyond/depth/', file: '7r52326', line: 'One photograph, taken apart by distance.' },
  { id: 'surface', anchor: 'relief', href: '/beyond/surface/', file: 'img-7576-enhanced', line: 'A photograph cut as relief, four millimeters deep.' },
  { id: 'texture', anchor: 'texture', href: '/beyond/texture/', file: 'dscf1022', line: 'Wallpapers and palettes, free to take.' },
  { id: 'systems', anchor: 'systems', href: '/beyond/systems-atlas/', file: 'dscf0530', line: 'Four gates. Some requests pass, some wait.' },
];
