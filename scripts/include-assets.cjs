const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

module.exports = async function (git) {
  const assets = path.resolve(__dirname, '../dist/assets');
  const destination = path.join(git.cwd, 'assets');

  if (fs.existsSync(assets)) {
    fs.cpSync(assets, destination, { recursive: true });
    execFileSync('git', ['add', '-f', 'assets'], {
      cwd: git.cwd,
      stdio: 'inherit'
    });
  }
};