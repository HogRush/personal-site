import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

// Only rendered previews are public. A new original needs a separate review
// before it can be included in the site repository or its output.
export function checkPublicPath(path) {
  if (/(?:^|\/)(?:drafts|private-originals)(?:\/|$)|\.(?:docx?|xlsx?|pptx?|pdf)(?:\.(?:gz|zip|bak|old)|~)?$/i.test(path) ||
      /(?:-pages\.json|\.html?)\.gz$/i.test(path)) {
    throw Error('Private document or draft in publishable files: ' + path);
  }
}

export function checkIndex(root) {
  // Exported source trees have no Git index. Their inputs are still checked in build.mjs.
  if (!existsSync(join(root, '.git'))) return;
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' });
  for (const name of tracked.split('\0')) checkPublicPath(name);
}
