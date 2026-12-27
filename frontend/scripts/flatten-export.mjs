// The router asks for "__next.login.__PAGE__.txt", but an export made on Windows writes "__next.login/__PAGE__.txt".
// Without the first name, every link that comes into view causes a 404. Where the names are already right, this does nothing.
import { copyFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)).map((f) => [e.name, ...f]) : [[e.name]]));
const walk = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const at = join(dir, e.name);
    if (!e.name.startsWith('__next.')) walk(at);
    else for (const parts of files(at)) { const flat = join(dir, [e.name, ...parts].join('.')); if (!existsSync(flat)) copyFileSync(join(at, ...parts), flat); }
  }
};
walk('out');
