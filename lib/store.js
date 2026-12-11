const fs = require('fs');
const path = require('path');
const database = path.join(__dirname, '..', 'data.json');

function load() {
  return fs.existsSync(database) ? JSON.parse(fs.readFileSync(database, 'utf8')) : [];
}
function save(tasks) {
  fs.writeFileSync(database, JSON.stringify(tasks, null, 2), { mode: 0o600 });
}
module.exports = { load, save };
