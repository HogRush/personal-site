import { posix } from 'node:path';

// Source folders can move independently of cached URLs. Publish only known folders.
// An effect may share a legacy URL prefix. build.mjs rejects duplicate filenames.
const directories = new Map([
  ['home', 'assets/'],
  ['home/hog-v1', 'assets/hog-v1/'],
  ['infinity', 'assets/'],
  ['infinite-void', 'assets/infinite-void-v1/'],
  ['zero-minute', 'assets/zero-minute-v1/'],
  ['compass', 'assets/compass-v1/'],
  ['rift', 'assets/rift-v1/'],
  ['rift/collapse', 'assets/rift-v1/'],
  ['rift/time-slip', 'assets/rift-v1/'],
  ['rift/worlds', 'assets/rift-v1/'],
  ['rift/worlds/logos', 'assets/rift-v1/logos/'],
]);

export function effectDestination(source) {
  const directory = directories.get(posix.dirname(source));
  if (!directory) throw Error('Unregistered effect folder: ' + source);
  return directory + posix.basename(source);
}
