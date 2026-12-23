// Writes assets/<name>.glb.js next to every model, for hosts that do not serve .glb files.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('../assets/', import.meta.url);
for (const f of readdirSync(dir)) if (f.endsWith('.glb')) writeFileSync(new URL(f + '.js', dir), `export default '${readFileSync(new URL(f, dir)).toString('base64')}';\n`);
