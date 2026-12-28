/**
 * Shared photography data - categories, images, and helpers.
 *
 * Single source of truth consumed by:
 *   - /photography        (gallery index)
 *   - /photography/[slug] (individual photo pages)
 */

export interface PhotoImage {
  file: string;
  alt: string;
  orientation: 'landscape' | 'portrait';
  featured?: boolean;
  /**
   * Which image pipeline serves this photograph.
   *
   * 'local' - (default, implicit on all existing entries) Pre-rendered
   *   AVIF/WebP tiers under /public/images/photography/{thumb,gallery,hero}/.
   *   How the first 58 photographs ship.
   *
   * 'r2' - Single original stored in Cloudflare R2; every variant
   *   negotiated at the edge via Image Resizing. Set `key` to the
   *   content-addressable R2 object key (from photo-r2-manifest.json).
   *   Use for NEW uploads going forward.
   *
   * See docs/r2-migration-runbook.md for the pipeline.
   */
  source?: 'local' | 'r2';
  /** R2 object key when source === 'r2'. Format: photography/<sha>_<basename>.<ext> */
  key?: string;
  /**
   * One or two plain sentences shown on the photo page (2026-11-14 review:
   * photo pages were ~60 words and Google left most of them unindexed).
   * Describe only what is in the frame. No invented places, dates or
   * stories; no em dashes. Owner edits these. How captions are written:
   * docs/DESIGN.md, "Captions" (owner, 2026-12-28).
   */
  note?: string;
}

export interface PhotoCategory {
  id: string;
  name: string;
  description: string;
  images: PhotoImage[];
}

export const categories: PhotoCategory[] = [
  {
    id: 'sky',
    name: 'Sky',
    // 2026-11-24 cohesion pass (owner): thirteen bright midday-blue frames
    // left the set (dscf0088 0056 0060 1275 0090 0091 0082 0086 0069 0936,
    // 7r52355 7r52352, img-7029-hdr-enhanced). The files stay on disk and
    // their old URLs 301 to /photography/ (public/_redirects).
    description: 'Looking up.',
    images: [
      { file: '7r52326', alt: 'Thunderheads', orientation: 'landscape', featured: true, note: 'August 2025, in full sun. The sky is printed black.' },
      { file: '7r52258', alt: 'Cloud top', orientation: 'portrait', note: 'July 2025. The sky is printed black.' },
      { file: '7r52256', alt: 'Cloud, from below', orientation: 'portrait', note: 'One bank of cloud, with clear sky above it.' },
      { file: '7r52314', alt: 'Cloud over the sun', orientation: 'landscape', note: 'Taken the same day as Thunderheads, with the sun directly behind the cloud.' },
      { file: 'dscf0074', alt: 'Evening cloud', orientation: 'portrait', note: 'September 2025, a little before sunset.' },
      { file: 'dscf0077', alt: 'Sunset past the rooftops', orientation: 'portrait', note: 'The sun is the red point between the two roofs.' },
      { file: '7r52322', alt: 'Cloud in shadow', orientation: 'portrait', note: 'Taken the same day as Thunderheads. One cloud shades the other.' },
      { file: 'gv-3b61b429', alt: 'Tree on a ridge', orientation: 'landscape', note: 'The sun is at the horizon and nothing in the foreground is lit.' },
      { file: 'dsc-0131', alt: 'Storm over the houses', orientation: 'landscape', featured: true, note: 'Evening light still shows under the right edge of the cloud.' },
      { file: 'img-0061', alt: 'Two lit windows', orientation: 'landscape', note: 'After sunset. The roof is already a silhouette.' },
      { file: 'img-0078', alt: 'House on the hill', orientation: 'landscape', featured: true, note: 'October 2024, after sunset.' },
      { file: 'img-1066', alt: 'Shelf cloud', orientation: 'landscape', featured: true, note: 'Over a parking lot in June 2025.' },
      { file: 'img-1142', alt: 'Column of cloud', orientation: 'portrait', note: 'July 2025. Darker cloud is passing in front.' },
      { file: 'img-3058', alt: 'Dunes, blue hour', orientation: 'landscape', note: 'The sun is below the horizon and the sand has turned blue.' },
      { file: 'img-3094', alt: 'Cumulus, late light', orientation: 'landscape', featured: true, note: 'The sun is low and to the left.' },
      { file: 'img-6549', alt: 'Waiting for sunset', orientation: 'landscape', note: 'The same ridge as Tree on a ridge, a little earlier.' },
      { file: 'img-6552', alt: 'Sunset on the ridge', orientation: 'landscape', note: 'The same tree as Tree on a ridge, from farther back.' },
      { file: '7r51848', alt: 'Lightning behind cloud', orientation: 'portrait', note: 'Seen over a line of trees and a power pylon.' },
      { file: '7r52330', alt: 'Small cloud', orientation: 'landscape', note: 'A few scraps trail off to the right.' },
      { file: '7r52268', alt: 'Two clouds', orientation: 'landscape', note: 'Thin cloud in the gap between them.' },
    ]
  },
  {
    id: 'earth',
    name: 'Earth',
    description: 'Looking close.',
    images: [
      { file: '7r51025-enhanced-sr', alt: 'Wet leaf', orientation: 'portrait', featured: true, note: 'The first of three photographs of the same rain.' },
      { file: '7r51024-enhanced-sr', alt: 'Drops along the veins', orientation: 'landscape', note: 'The second of three photographs of the same rain.' },
      { file: '7r51018-enhanced-sr', alt: 'Leaf after rain', orientation: 'landscape', note: 'The pale lines are its veins.' },
      { file: '7r50580-enhanced-sr', alt: 'Bougainvillea', orientation: 'landscape', note: 'The flowers are the small white parts. The pink is leaf.' },
      { file: '7r51505-enhanced-sr', alt: 'Bee on a citrus blossom', orientation: 'landscape', note: 'The bee is under the flower.' },
      { file: 'dsc-0009-2-fern', alt: 'Fern', orientation: 'landscape', note: 'One frond, with a red stem crossing behind it.' },
      { file: '7r51108-enhanced-sr', alt: 'Looking up', orientation: 'portrait', note: 'The sun is behind the leaves at the center.' },
      { file: 'dscf1737', alt: 'Palms by the sea', orientation: 'portrait', note: 'February 2026, looking down the steps to the water.' },
      { file: 'dscf1658', alt: 'Red ginger, white hotel', orientation: 'portrait', note: 'February 2026.' },
      { file: 'dscf1573', alt: 'Sky between trees', orientation: 'portrait', note: 'December 28, 2025. The black corner is a roof.' },
      { file: 'dscf1845', alt: 'Breaking wave', orientation: 'portrait', note: 'February 2026, near sunset.' },
      { file: 'dscf1844', alt: 'Wet sand', orientation: 'portrait', note: 'Taken a moment before Breaking wave, facing the point.' },
      { file: 'dscf1831', alt: 'Red ginger and palms', orientation: 'portrait', note: 'February 2026.' },
      { file: 'img-7055-enhanced-enhanced-sr', alt: 'Field of orange flowers', orientation: 'portrait', note: 'Two trees stand at the far edge.' },
      { file: '7r51784-enhanced-sr', alt: 'Tree in bloom', orientation: 'portrait', note: 'Overcast, with one gap of blue.' },
      { file: '7r51911-enhanced-sr', alt: 'Cloud over the pines', orientation: 'portrait', note: 'The sun is behind the cloud.' },
      { file: 'dscf0425', alt: 'Vines on a house', orientation: 'portrait', note: 'Japan, October 2025, at night.' },
      { file: 'dscf0783', alt: 'Bamboo', orientation: 'portrait', note: 'October 2025, looking up.' },
      { file: 'img-0075', alt: 'Leaf in spray', orientation: 'portrait', note: 'Water spray in direct sun. One leaf is lit and the rest are in shade.' },
      { file: 'img-6662', alt: 'Figure on the dunes', orientation: 'landscape', featured: true, note: 'Someone stands on the crest, a long way off. Footprints cross the sand in front.' },
    ]
  },
  {
    id: 'water',
    name: 'Water',
    description: 'Where land dissolves.',
    images: [
      { file: '7r50674-enhanced-sr', alt: 'El Arco, Cabo San Lucas', orientation: 'landscape', featured: true, note: 'The boats show the size of the rock.' },
      { file: '7r50680-enhanced-sr', alt: 'Rocks at Cabo San Lucas', orientation: 'landscape', note: 'Near El Arco, from a boat.' },
      { file: '7r50993-enhanced-sr', alt: 'Headland, Cabo San Lucas', orientation: 'landscape', note: 'After sunset, with boats still out.' },
      { file: '7r50971-enhanced-sr', alt: 'Sunset, Cabo San Lucas', orientation: 'landscape', note: 'Taken from the water, with the harbor tower in front of the sun.' },
      { file: '7r50804-enhanced-sr', alt: 'One umbrella', orientation: 'landscape', note: 'A beach under the cliffs near Cabo San Lucas.' },
      { file: 'dscf0952', alt: 'Boatmen, Kyoto', orientation: 'portrait', note: 'October 2025. They are waving.' },
      { file: 'img-7461-hdr-enhanced-hdr-enhanced', alt: 'Riverboat', orientation: 'landscape', note: 'Small boats are tied up in a line beside it.' },
      { file: 'dscf0585', alt: 'River after sunset', orientation: 'portrait', note: 'October 2025, the same evening as Lanterns, Kyoto.' },
      { file: 'dscf1792', alt: 'Koi', orientation: 'portrait', note: 'A pond in shade, reflecting the sky.' },
      { file: 'dscf1928', alt: 'Shore after sunset', orientation: 'portrait', note: 'A few lights are on behind the palms.' },
      { file: 'dscf1941', alt: 'Low surf', orientation: 'portrait', note: 'Small waves coming in, and an island low on the horizon.' },
      { file: 'img-2526', alt: 'Rooftop mast', orientation: 'portrait', note: 'A mast, a dish and power lines, October 2025.' },
      { file: '7r50953', alt: 'Harbor tower, Cabo San Lucas', orientation: 'portrait', note: 'August 2023, at sunset.' },
      { file: '7r50996', alt: 'Harbor, Cabo San Lucas', orientation: 'landscape', featured: true, note: 'August 2023, after sunset. One boat is still out.' },
    ]
  },
  {
    id: 'structure',
    name: 'Structure',
    description: 'What we build toward the sky.',
    images: [
      { file: 'img-7576-enhanced', alt: 'Shanghai Tower', orientation: 'portrait', featured: true, note: 'From the pavement.' },
      { file: 'img-7575-enhanced', alt: 'Glass tower', orientation: 'portrait', note: 'From the pavement at one corner.' },
      { file: 'img-7598-enhanced-sr', alt: 'Eaves at night', orientation: 'portrait', note: 'Lit from below, seen from a narrow street.' },
      { file: 'img-7610-enhanced-sr', alt: 'Huxinting Teahouse, Shanghai', orientation: 'landscape', note: 'The bridge in front of it is lit from underneath.' },
      { file: 'img-7395-enhanced-sr', alt: 'Forest of Steles', orientation: 'landscape', note: 'The name is on the sign under the roof.' },
      { file: 'dscf0530', alt: 'Crossing, Ikebukuro', orientation: 'portrait', note: 'A street beside the Toshima Civic Center in Tokyo, October 2025.' },
      { file: 'dscf0423', alt: 'Alley, one lamp', orientation: 'portrait', note: 'Bicycles stand along both walls. October 2025.' },
      { file: 'dscf0261', alt: 'Light on the stairs', orientation: 'portrait', note: 'Sun reaches the wall under the stairs in two narrow strips.' },
      { file: 'dsc-1076-enhanced', alt: 'Chihuly, blue', orientation: 'landscape', note: 'Glass by Dale Chihuly, set in a garden pond.' },
      { file: 'dsc-1081-enhanced', alt: 'Chihuly, red', orientation: 'landscape', note: 'Glass by Dale Chihuly, set in a lawn.' },
      { file: 'dsc-1137-enhanced', alt: 'Chihuly, yellow', orientation: 'landscape', note: 'Glass by Dale Chihuly, set among trees.' },
      { file: 'dsc-1138-enhanced', alt: 'Chihuly, red over yellow', orientation: 'landscape', note: 'Glass by Dale Chihuly, seen from below.' },
      { file: 'gv-1fd48bd9', alt: 'Office tower', orientation: 'landscape', note: 'At night, with most of the floors lit.' },
      { file: 'dscf0503', alt: 'Hotel Florida', orientation: 'portrait', note: 'Japan, October 2025.' },
      { file: 'dscf0580', alt: 'Side street', orientation: 'portrait', note: 'A bicycle is parked halfway along. October 2025.' },
      { file: 'dscf0671', alt: 'Lanterns, Kyoto', orientation: 'portrait', featured: true, note: 'Paper lanterns at Kanja-densha, a small shrine on Shijo street. They carry the names of the people and shops who gave them.' },
      { file: 'dscf0876', alt: 'Temple roof', orientation: 'portrait', note: 'October 2025. Trees hide everything below the eaves.' },
      { file: 'dscf1022', alt: 'Facade', orientation: 'portrait', note: 'Vertical fins on the front of a building, in black and white.' },
      { file: 'dscf1059', alt: 'Kyoto Tower', orientation: 'portrait', note: 'October 2025, at the end of the day.' },
      { file: 'dsc-0101', alt: 'City across the river', orientation: 'landscape', note: 'June 2015.' },
      { file: 'dsc-0329', alt: 'Abandoned building', orientation: 'landscape', note: 'Part of the roof is open. Boards from the ceiling lie across the floor.' },
      { file: 'img-0161', alt: 'Building and water', orientation: 'portrait', note: 'Every floor is lit, and doubled in the pool.' },
      { file: 'img-7462', alt: 'Boats at the bank', orientation: 'landscape', note: 'The city is behind the haze.' },
    ]
  },
  {
    id: 'light',
    name: 'Light',
    description: 'What changes everything.',
    images: [
      { file: 'img-7055-enhanced-enhanced-sr', alt: 'Field of orange flowers', orientation: 'portrait', featured: true, note: 'Two trees stand at the far edge.' },
      { file: '7r50971-enhanced-sr', alt: 'Sunset, Cabo San Lucas', orientation: 'landscape', note: 'Taken from the water, with the harbor tower in front of the sun.' },
      { file: 'burningcold-enhanced', alt: 'Burning bench', orientation: 'landscape', note: 'A bench on fire, with the color changed afterward.' },
      { file: 'dscf0331', alt: 'Taxi and lanterns', orientation: 'portrait', note: 'Three rows of paper lanterns on a street in Japan, October 2025.' },
      { file: 'dscf1419', alt: 'Hand and glass sphere', orientation: 'portrait', note: 'October 2025. The hand is in the picture twice.' },
      { file: 'dsc-0014', alt: 'Ram\'s head', orientation: 'landscape', featured: true, note: 'Riveted plates across the brow, with a patterned textile behind.' },
      { file: 'dsc-0378', alt: 'Figure and light', orientation: 'landscape', note: 'A long exposure with moving lights.' },
      { file: 'img-0132', alt: 'Chandelier', orientation: 'portrait', featured: true, note: 'Photographed from above, with a table and chairs on the floor below.' },
      { file: 'img-2528', alt: 'Light drawing', orientation: 'landscape', note: 'One light, moved around her while the shutter was open.' },
      { file: 'img-2972', alt: 'Fire', orientation: 'landscape', note: 'The color was changed afterward.' },
      { file: '7r52035', alt: 'New Year\'s Eve', orientation: 'portrait', note: 'A firework burning on the ground, December 31, 2024.' },
    ]
  },
];

/** Total image count across all categories */
// P2 fix, 2026-07-19: count DISTINCT files. Showcase categories re-list
// images from home categories (see the slug lookup below); the raw sum
// overstated the public count on /photography.
export const totalImages = new Set(categories.flatMap((cat) => cat.images.map((img) => img.file))).size;

import placeholders from './photo-placeholders.json';

/** Placeholder: intrinsic dimensions + tiny base64 LQIP for blur-up first paint. */
export type PhotoPlaceholder = {
  width: number;
  height: number;
  /** data:image/webp;base64,... - ~20px LQIP, ~240 bytes */
  lqip: string;
};

const _placeholders = placeholders as Record<string, PhotoPlaceholder>;

/**
 * Look up the placeholder (width / height / LQIP) for a given image file.
 * Returns undefined if the image hasn't been run through
 * `npm run build:placeholders` yet - callers should degrade gracefully.
 */
export function getPlaceholder(file: string): PhotoPlaceholder | undefined {
  return _placeholders[file];
}

/** Flat lookup: slug → { image, category } */
export type PhotoLookup = {
  image: PhotoImage;
  category: PhotoCategory;
  categoryIndex: number;
  imageIndex: number;
};

/**
 * Slug lookup: `file` → home-category entry.
 *
 * First-seen-wins: when a file appears in more than one category (e.g. the
 * `light` showcase re-displays images from `earth` / `water`), the canonical
 * detail page at `/photography/<file>` resolves to the image's home category.
 * Showcase categories may list a file with different alt text for grid-display
 * context without hijacking the slug.
 */
const _lookup = new Map<string, PhotoLookup>();
categories.forEach((cat, catIdx) => {
  cat.images.forEach((img, imgIdx) => {
    if (_lookup.has(img.file)) return;
    _lookup.set(img.file, {
      image: img,
      category: cat,
      categoryIndex: catIdx,
      imageIndex: imgIdx,
    });
  });
});

export function getPhotoBySlug(slug: string): PhotoLookup | undefined {
  return _lookup.get(slug);
}

/**
 * Returns all slugs in gallery display order (for sequential keyboard navigation).
 */
export function getAllSlugsSequential(): string[] {
  // First-seen-wins dedup: preserves home-category order, skips showcase re-listings
  // (else keyboard prev/next would revisit the same image).
  const seen = new Set<string>();
  const out: string[] = [];
  for (const cat of categories) {
    for (const img of cat.images) {
      if (seen.has(img.file)) continue;
      seen.add(img.file);
      out.push(img.file);
    }
  }
  return out;
}

export function getAllSlugs(): string[] {
  return Array.from(_lookup.keys());
}

/** Get related images from the same category (excluding self) */
export function getRelatedImages(slug: string, count = 4): Array<{ file: string; alt: string; category: string }> {
  const entry = _lookup.get(slug);
  if (!entry) return [];
  return entry.category.images
    .filter(img => img.file !== slug)
    .slice(0, count)
    .map(img => ({ file: img.file, alt: img.alt, category: entry.category.name }));
}
