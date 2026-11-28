// The dashboard's static routes, read from the router source so a new page is
// swept automatically. Parameterised and redirect routes are skipped.
const fs = require('fs');
const path = require('path');

function staticRoutes() {
  const src = fs.readFileSync(path.join(__dirname, '../../../ui/src/router/index.ts'), 'utf8');
  const out = [];
  for (const line of src.split('\n')) {
    if (/redirect:/.test(line)) continue;
    const m = line.match(/path: "([^"]*)"/);
    if (!m || m[1].includes(':')) continue;
    if (m[1].startsWith('/')) out.push(m[1]);
    else if (m[1]) out.push('/org/' + m[1]);
  }
  return [...new Set(out)];
}

module.exports = { staticRoutes };
