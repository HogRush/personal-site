import { buildSite } from './build.mjs';
import { createPreviewServer } from './preview-server.mjs';

const root = await buildSite({ preview: true });
const server = createPreviewServer(root, Number(process.env.PORT || 8000));
console.log('Preview at ' + server.url);
