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
    // 2026-12-28 (roadmap 2): twenty-nine more left the archive and thirty-seven
    // came in from his library, most of them for the three bodies of work.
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
      { file: 'img-0078', alt: 'House on the hill', orientation: 'landscape', featured: true, note: 'October 2024, after sunset.' },
      { file: 'img-1066', alt: 'Shelf cloud', orientation: 'landscape', featured: true, note: 'Over a parking lot in June 2025.' },
      { file: 'img-1142', alt: 'Column of cloud', orientation: 'portrait', note: 'July 2025. Darker cloud is passing in front.' },
      { file: 'img-3058', alt: 'Dunes, blue hour', orientation: 'landscape', note: 'The sun is below the horizon and the sand has turned blue.' },
      { file: 'img-3094', alt: 'Cumulus, late light', orientation: 'landscape', featured: true, note: 'The sun is low and to the left.' },
      { file: 'img-6552', alt: 'Sunset on the ridge', orientation: 'landscape', note: 'The same tree as Tree on a ridge, from farther back.' },
      { file: '7r51848', alt: 'Lightning behind cloud', orientation: 'portrait', note: 'Seen over a line of trees and a power pylon.' },
      { file: '7r52268', alt: 'Two clouds', orientation: 'landscape', note: 'Thin cloud in the gap between them.' },
      { file: '7r52257', alt: 'Cloud and high haze', orientation: 'portrait', note: 'July 27, 2025, a few seconds after Cloud, from below.' },
      { file: '7r52261', alt: 'Bank of cloud', orientation: 'landscape', note: 'July 27, 2025. The right half is in its own shadow.' },
      { file: '7r52263', alt: 'Sun at the edge', orientation: 'portrait', note: 'July 27, 2025. The sun is just outside the frame.' },
      { file: '7r52324', alt: 'Tower of cloud', orientation: 'portrait', note: 'August 2, 2025, eighteen seconds before Thunderheads.' },
      { file: '7r52337', alt: 'Cloud, August', orientation: 'portrait', note: 'August 3, 2025, the day after Thunderheads.' },
      { file: '7r52474', alt: 'Broken cloud', orientation: 'portrait', note: 'September 19, 2025, in the early afternoon.' },
      { file: '7r52480', alt: 'Cloud, October', orientation: 'portrait', note: 'October 3, 2025, before noon.' },
      { file: '7r51155', alt: 'Partial eclipse', orientation: 'landscape', note: 'October 14, 2023, a minute after Eclipse shadows.' },
      { file: 'dscf1088', alt: 'Sunset from Kyoto Tower', orientation: 'landscape', note: 'October 12, 2025. The sun has gone behind the hills.' },
    ]
  },
  {
    id: 'earth',
    name: 'Earth',
    description: 'Looking close.',
    images: [
      { file: '7r51025-enhanced-sr', alt: 'Wet leaf', orientation: 'portrait', featured: true, note: 'The last of four photographs of the same rain.' },
      { file: '7r51024-enhanced-sr', alt: 'Drops along the veins', orientation: 'landscape', note: 'The third of four photographs of the same rain.' },
      { file: '7r51018-enhanced-sr', alt: 'Leaf after rain', orientation: 'landscape', note: 'August 20, 2023. The pale lines are its veins.' },
      { file: '7r51505-enhanced-sr', alt: 'Bee on a citrus blossom', orientation: 'landscape', note: 'The bee is under the flower.' },
      { file: 'dsc-0009-2-fern', alt: 'Fern', orientation: 'landscape', note: 'One frond, with a red stem crossing behind it.' },
      { file: 'dscf1845', alt: 'Breaking wave', orientation: 'portrait', note: 'February 2026, near sunset.' },
      { file: 'dscf0425', alt: 'Vines on a house', orientation: 'portrait', note: 'Japan, October 2025, at night.' },
      { file: 'dscf0783', alt: 'Bamboo', orientation: 'portrait', note: 'October 2025, looking up.' },
      { file: 'img-0075', alt: 'Leaf in spray', orientation: 'portrait', note: 'Water spray in direct sun. One leaf is lit and the rest are in shade.' },
      { file: 'img-6662-dunes', alt: 'Figure on the dunes', orientation: 'landscape', featured: true, note: 'Someone stands on the crest, a long way off. Footprints cross the sand in front.' },
      { file: '7r51151', alt: 'Eclipse shadows', orientation: 'landscape', note: 'October 14, 2023. Gaps between the leaves throw the shape of the covered sun.' },
      { file: '7r51718', alt: 'Water in a leaf', orientation: 'landscape', note: 'August 26, 2024. A smaller leaf has fallen in.' },
      { file: 'dscf0130', alt: 'Backlit leaf', orientation: 'portrait', note: 'September 21, 2025. The midrib stays dark.' },
      { file: 'dscf0133', alt: 'Leaf in part shade', orientation: 'portrait', note: 'September 21, 2025, a minute after Backlit leaf.' },
      { file: 'dscf0141', alt: 'Leaf at noon', orientation: 'portrait', note: 'September 21, 2025. The drops are still on it.' },
      { file: 'dscf0144', alt: 'Leaf at noon, backlit', orientation: 'portrait', note: 'September 21, 2025, a minute after Leaf at noon.' },
      { file: 'dscf0147', alt: 'Leaf crossed by a shadow', orientation: 'portrait', note: 'September 21, 2025. The shadow is from another leaf.' },
      { file: 'dscf1617', alt: 'Leaf, January', orientation: 'portrait', note: 'January 24, 2026.' },
      { file: 'dscf0173', alt: 'Leaf at the stem', orientation: 'landscape', note: 'September 21, 2025, in the middle of the afternoon.' },
      { file: 'dscf0174', alt: 'Film of water', orientation: 'landscape', note: 'September 21, 2025, twenty-five seconds after Leaf at the stem.' },
      { file: 'dscf1639', alt: 'Leaves, January', orientation: 'landscape', note: 'January 24, 2026. The shine on them is the sky.' },
      { file: '7r51021', alt: 'Drop at the edge', orientation: 'landscape', note: 'The second of four photographs of the same rain.' },
      { file: 'dscf0246', alt: 'Leaf at sunset', orientation: 'portrait', note: 'September 28, 2025.' },
      { file: 'dscf0252', alt: 'Leaf after sunset', orientation: 'portrait', note: 'September 28, 2025, six minutes after Leaf at sunset.' },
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
      { file: '7r50804-enhanced-sr', alt: 'One umbrella', orientation: 'landscape', note: 'A beach under the cliffs near Cabo San Lucas.' },
      { file: 'dscf0952', alt: 'Boatmen, Kyoto', orientation: 'portrait', note: 'October 2025. They are waving.' },
      { file: 'dscf0585', alt: 'River after sunset', orientation: 'portrait', note: 'October 2025, the same evening as Lanterns, Kyoto.' },
      { file: 'dscf1792', alt: 'Koi', orientation: 'portrait', note: 'A pond in shade, reflecting the sky.' },
      { file: 'dscf1928', alt: 'Shore after sunset', orientation: 'portrait', note: 'A few lights are on behind the palms.' },
      { file: 'dscf1941', alt: 'Low surf', orientation: 'portrait', note: 'Small waves coming in, and an island low on the horizon.' },
      { file: 'img-2526', alt: 'Rooftop mast', orientation: 'portrait', note: 'A mast, a dish and power lines, October 2025.' },
      { file: '7r50953', alt: 'Harbor tower, Cabo San Lucas', orientation: 'portrait', note: 'August 2023, at sunset.' },
      { file: 'dscf1032', alt: 'Kyoto National Museum', orientation: 'portrait', note: 'The pool in front of the Heisei Chishinkan wing, October 2025.' },
    ]
  },
  {
    id: 'structure',
    name: 'Structure',
    description: 'What we build toward the sky.',
    images: [
      { file: 'img-7576-enhanced', alt: 'Shanghai Tower', orientation: 'portrait', featured: true, note: 'From the pavement.' },
      { file: 'img-7610-enhanced-sr', alt: 'Huxinting Teahouse, Shanghai', orientation: 'landscape', note: 'The bridge in front of it is lit from underneath.' },
      { file: 'dscf0530', alt: 'Crossing, Ikebukuro', orientation: 'portrait', note: 'A street beside the Toshima Civic Center in Tokyo, October 2025.' },
      { file: 'dscf0423', alt: 'Alley, one lamp', orientation: 'portrait', note: 'Bicycles stand along both walls. October 2025.' },
      { file: 'dscf0261', alt: 'Light on the stairs', orientation: 'portrait', note: 'Sun reaches the wall under the stairs in two narrow strips.' },
      { file: 'gv-1fd48bd9', alt: 'Office tower', orientation: 'landscape', note: 'At night, with most of the floors lit.' },
      { file: 'dscf0503', alt: 'Hotel Florida', orientation: 'portrait', note: 'Japan, October 2025.' },
      { file: 'dscf0671', alt: 'Lanterns, Kyoto', orientation: 'portrait', featured: true, note: 'Paper lanterns at Kanja-densha, a small shrine on Shijo street. They carry the names of the people and shops who gave them.' },
      { file: 'dscf1022', alt: 'Facade', orientation: 'portrait', note: 'Vertical fins on the front of a building, in black and white.' },
      { file: 'dscf1059', alt: 'Kyoto Tower', orientation: 'portrait', note: 'October 2025, at the end of the day.' },
      { file: 'dsc-0101', alt: 'City across the river', orientation: 'landscape', note: 'June 2015.' },
      { file: 'dsc-0329', alt: 'Abandoned building', orientation: 'landscape', note: 'Part of the roof is open. Boards from the ceiling lie across the floor.' },
      { file: 'img-0161', alt: 'Building and water', orientation: 'portrait', note: 'Every floor is lit, and doubled in the pool.' },
      { file: 'dscf0573', alt: 'Passage, Kyoto', orientation: 'portrait', note: 'October 2025. The lamps come on before the sky is dark.' },
      { file: 'dscf0650', alt: 'House by the river, Kyoto', orientation: 'portrait', note: 'October 2025, soon after sunset.' },
      { file: 'dscf0655', alt: 'Timber house, Kyoto', orientation: 'landscape', note: 'October 2025. Three floors of lit rooms.' },
      { file: 'dscf1145', alt: 'Kyoto Station', orientation: 'portrait', note: 'From Kyoto Tower, October 2025.' },
      { file: 'dscf1149', alt: 'Doorway, Kyoto', orientation: 'portrait', note: 'October 2025. The inner door is open too.' },
      { file: 'dscf1151', alt: 'Upper floor, Kyoto', orientation: 'portrait', note: 'October 2025. One lamp under the eaves.' },
      { file: 'dscf1163', alt: 'Street, Kyoto', orientation: 'portrait', note: 'October 2025. A scooter is parked at the only lit door.' },
      { file: 'dscf0528', alt: 'Louvers, Tokyo', orientation: 'portrait', note: 'October 2025. The building is lit from the ground.' },
      { file: 'dscf0403', alt: 'Office windows, Tokyo', orientation: 'portrait', note: 'October 2025, on a weekday evening.' },
      { file: 'dscf0312', alt: 'Restaurant door, Tokyo', orientation: 'portrait', note: 'October 2025. The small door is the way in.' },
      { file: 'dscf0322', alt: 'Fire stairs, Tokyo', orientation: 'portrait', note: 'October 2025. One lamp to a landing.' },
      { file: 'dscf0426', alt: 'Yard behind houses, Tokyo', orientation: 'portrait', note: 'October 2025. A bicycle is parked under the lit porch.' },
      { file: 'dscf0985', alt: 'Crossing from above, Kyoto', orientation: 'portrait', note: 'October 2025, a little after eleven at night.' },
      { file: 'dscf0674', alt: 'Gojo Station, Kyoto', orientation: 'portrait', note: 'October 2025, in the middle of the morning.' },
      { file: 'dscf0829-veranda', alt: 'Veranda, Rokuoin', orientation: 'landscape', note: 'Kyoto, October 2025. A tour guide looks at the garden.' },
      { file: 'dscf0842', alt: 'Garden from the hall, Rokuoin', orientation: 'portrait', note: 'Kyoto, October 2025. The same doorway as Veranda, from farther back.' },
      { file: 'dscf0846', alt: 'Visitor at the garden', orientation: 'portrait', note: 'Kyoto, October 2025, half a minute after Garden from the hall.' },
      { file: 'dscf0862', alt: 'Covered walk, Rokuoin', orientation: 'portrait', note: 'Kyoto, October 2025. The roof is held up on wooden posts.' },
      { file: 'dscf0895', alt: 'Curtains and screens, Rokuoin', orientation: 'portrait', note: 'Kyoto, October 2025. Daylight comes under the hems.' },
      { file: 'dscf0904', alt: 'Corridor, Rokuoin', orientation: 'portrait', note: 'Kyoto, October 2025, with daylight at the far end.' },
      { file: 'dscf0458', alt: 'Street before sunrise, Tokyo', orientation: 'landscape', note: 'October 9, 2025. The lamps are still on.' },
      { file: '7r51789', alt: 'Skylight', orientation: 'landscape', note: 'Texas, September 2024. Bunting hangs from the gallery.' },
      { file: 'dscf1324', alt: 'Apartment house, Osaka', orientation: 'landscape', note: 'October 2025, a little before half past nine at night.' },
    ]
  },
  {
    id: 'light',
    name: 'Light',
    description: 'What changes everything.',
    images: [
      { file: 'dscf0331', alt: 'Taxi and lanterns', orientation: 'portrait', note: 'Three rows of paper lanterns on a street in Japan, October 2025.' },
      { file: 'dsc-0014', alt: 'Ram\'s head', orientation: 'landscape', featured: true, note: 'Riveted plates across the brow, with a patterned textile behind.' },
      { file: 'dsc-0378', alt: 'Figure and light', orientation: 'landscape', note: 'A long exposure with moving lights.' },
      { file: 'img-0132', alt: 'Chandelier', orientation: 'portrait', featured: true, note: 'Photographed from above, with a table and chairs on the floor below.' },
      { file: 'img-2528', alt: 'Light drawing', orientation: 'landscape', note: 'One light, moved around her while the shutter was open.' },
      { file: '7r52035', alt: 'New Year\'s Eve', orientation: 'portrait', note: 'A firework burning on the ground, December 31, 2024.' },
      { file: 'dscf1156', alt: 'Curtained window, Kyoto', orientation: 'portrait', note: 'October 2025. A lamp is on behind the curtain.' },
      { file: 'dscf1161', alt: 'Carved figure, Kyoto', orientation: 'portrait', note: 'October 2025, in a dark courtyard.' },
      { file: 'dscf1162', alt: 'Statue in a straw hat', orientation: 'portrait', note: 'Kyoto, October 2025. A lit shutter behind it.' },
      { file: 'dscf1170', alt: 'Open kitchen, Kyoto', orientation: 'landscape', note: 'October 2025, from across the street.' },
      { file: 'dscf1172', alt: 'Bicycle outside a restaurant', orientation: 'portrait', note: 'Kyoto, October 2025. The same restaurant as Open kitchen.' },
      { file: 'dscf0427', alt: 'Photo booth, Tokyo', orientation: 'portrait', note: 'October 2025. The sign offers identity photographs.' },
      { file: 'dscf0432', alt: 'Walking home, Tokyo', orientation: 'portrait', note: 'October 2025, a little before ten at night.' },
      { file: 'dscf1192', alt: 'Chair by a window, Kyoto', orientation: 'portrait', note: 'October 2025, a quarter to eight in the morning.' },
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
