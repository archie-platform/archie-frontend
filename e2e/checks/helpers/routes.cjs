// The dashboard's static routes, read from the generated page catalogue so a
// new page is swept automatically. Parameterised routes are not listed there.
const fs = require('fs');
const path = require('path');

function staticRoutes() {
  const pages = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../pages/pages.json'), 'utf8'));
  return [...new Set(pages.map((page) => page.path))];
}

module.exports = { staticRoutes };
