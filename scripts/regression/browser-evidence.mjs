import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export async function captureFailure(page, label) {
  const dir = process.env.BROWSER_EVIDENCE;
  if (!dir) return async () => {};
  mkdirSync(dir, { recursive: true });
  const context = page.context();
  const prefix = join(dir, context.browser().browserType().name() + '-' +
    label.replace(/[^a-zA-Z0-9-]/g, '-').slice(0, 70) + '-' + Date.now());
  await context.tracing.start({ screenshots: true, snapshots: true, sources: false });
  return async failed => {
    if (failed) {
      await page.screenshot({ path: prefix + '.png', timeout: 4000 }).catch(error => console.warn(error.message));
    }
    await context.tracing.stop(failed ? { path: prefix + '.zip' } : {}).catch(error => console.warn(error.message));
  };
}
