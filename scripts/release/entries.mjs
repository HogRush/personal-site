// The old query-string URLs must still serve their original bytes on a cold
// cache. A static filename change avoids putting a Worker on the asset path.
// Keep relative imports in their original directories.
// The previous card script contained an unpublished article's title and blurb.
// Keep its URL functional with a same-origin 200 rewrite, without archiving the text.
export const oldDeck = 'assets/blog-draw-v1/deck.js';
export const cleanDeck = 'assets/blog-draw-v1/deck-c19d523c5406.js';
export const deckHash = 'c19d523c5406fad25084305bee30a0726113a0f08eac30278b7f014d56180922';

export const entries = Object.freeze({
  'assets/hog-v1/flight.js': 'assets/hog-v1/flight-entry-20270102.js',
  'assets/compass-v1/compass.js': 'assets/compass-v1/compass-20270101.js',
  'assets/compass-v1/cord.js': 'assets/compass-v1/cord-20270101.js',
  'assets/compass-v1/studio.js': 'assets/compass-v1/studio-20270101.js',
  'assets/compass-v1/model.js': 'assets/compass-v1/model-20270101.js',
  'script.js': 'assets/entries/perf-20270101/script.js',
  'assets/rift-v1/time-slip.js': 'assets/rift-v1/time-slip-20270102.js',
  'assets/blog-draw-v1/deck.css': 'assets/blog-draw-v1/deck-mobile-20261229.css',
  'home-ux.css': 'assets/entries/mobile-20261229/home-ux.css',
  'assets/infinity-v1.js': 'assets/entries/fast-20270102/infinity-v1.js',
  'assets/hog-v1/signature.js': 'assets/hog-v1/signature-20270101.js',
  'work/thordata-visor.css': 'assets/entries/mobile-20261229/thordata-visor.css',
  'work/thordata-docs.js': 'assets/entries/mobile-20261229/thordata-docs.js',
  'work/case.css': 'assets/entries/mobile-20261229/case.css',
  'archive.css': 'assets/entries/mobile-20261229/archive.css',
  'assets/hog-v1/sounds.js': 'assets/hog-v1/sounds-20270102.js',
  'assets/rift-v1/rift-collapse.js': 'assets/rift-v1/rift-collapse-20261229.js',
  'work/thordata-visor-boot.js': 'assets/entries/20261229/thordata-visor-boot.js',
  'styles.css': 'assets/entries/mobile-20261229/styles.css',
  'archive.js': 'assets/entries/fast-20270102/archive.js',
  'work/thordata.js': 'assets/entries/20261229/thordata.js',
  'work/thordata-enhance.css': 'assets/entries/mobile-20261229/thordata-enhance.css',
  'assets/rift-v1/rift.css': 'assets/rift-v1/rift-20261229.css',
  'assets/rift-v1/rift-worlds.js': 'assets/rift-v1/rift-worlds-20261229.js',
  'assets/rift-v1/rift.js': 'assets/rift-v1/rift-20270101.js',
  'assets/infinite-void-v1/infinite-void.js': 'assets/infinite-void-v1/infinite-void-20261229.js',
  'assets/hog-v1/gait.js': 'assets/hog-v1/gait-20270101.js',
  'assets/hog-v1/gallop.js': 'assets/hog-v1/gallop-20270101.js',
  'assets/hog-v1/play.js': 'assets/hog-v1/play-entry-20270102.js',
});
