import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const defaultStore = fileURLToPath(new URL('../../src/pages/archive/archive-store.js', import.meta.url));
const defaultData = fileURLToPath(new URL('../../src/pages/archive/archive-data.js', import.meta.url));

// Load the browser contract module in a small VM so build and tests exercise the
// same validation and list/get/resolve implementation the archive page uses.
export function loadArchiveData({ storeFile = defaultStore, dataFile = defaultData } = {}) {
  const sandbox = {};
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  try {
    vm.runInContext(readFileSync(storeFile, 'utf8'), sandbox, { filename: storeFile });
    vm.runInContext(readFileSync(dataFile, 'utf8'), sandbox, { filename: dataFile });
  } catch (error) {
    return {
      raw: null,
      report: { ok: false, errors: [`invalid archive data (${dataFile}): ${error.message}`] },
      store: null,
    };
  }
  const raw = sandbox.ARCHIVE_DATA;
  const report = sandbox.ArchiveStore.validate(raw);
  return {
    raw,
    report,
    store: report.ok ? sandbox.ArchiveStore.create(raw) : null,
  };
}

export function validateArchiveData(options) {
  const { report } = loadArchiveData(options);
  if (!report.ok) {
    throw new Error('Archive data contract failed:\n' + report.errors.map(error => '  - ' + error).join('\n'));
  }
  return report;
}

export function createArchiveAdapter(options) {
  const { store, report } = loadArchiveData(options);
  if (!report.ok) {
    throw new Error('Archive data contract failed:\n' + report.errors.map(error => '  - ' + error).join('\n'));
  }
  return store;
}
