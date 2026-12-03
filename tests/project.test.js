'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { assert, suite, test } = require('./harness.js');

const ROOT = path.resolve(__dirname, '..');

function read(relativePath) {
  return fs.readFileSync(path.join(ROOT, relativePath), 'utf8');
}

function exists(relativePath) {
  return fs.existsSync(path.join(ROOT, relativePath));
}

module.exports = function run() {
  suite('GitHub Pages relative asset paths', () => {
    const html = read('index.html');

    test('every local asset is referenced relatively', () => {
      const references = [];
      const pattern = /(?:src|href)="([^"]+)"/g;
      let match;
      while ((match = pattern.exec(html)) !== null) references.push(match[1]);

      const local = references.filter(
        (reference) =>
          !reference.startsWith('#') &&
          !reference.startsWith('http://') &&
          !reference.startsWith('https://') &&
          !reference.startsWith('data:')
      );

      assert.ok(local.length >= 5, 'expected local assets');
      local.forEach((reference) => {
        assert.ok(!reference.startsWith('/'), 'root absolute path found: ' + reference);
        assert.ok(!reference.includes('\\'), 'backslash path found: ' + reference);
        assert.ok(!/^[a-zA-Z]:/.test(reference), 'drive letter path found: ' + reference);
        assert.ok(exists(reference), 'missing local asset: ' + reference);
      });
    });

    test('styles and scripts load from the assets folder', () => {
      assert.match(html, /href="assets\/css\/styles\.css"/);
      assert.match(html, /src="assets\/js\/patterns\.js"/);
      assert.match(html, /src="assets\/js\/game\.js"/);
      assert.match(html, /src="assets\/js\/storage\.js"/);
      assert.match(html, /src="assets\/js\/app\.js"/);
      assert.ok(html.indexOf('patterns.js') < html.indexOf('game.js'));
      assert.ok(html.indexOf('game.js') < html.indexOf('app.js'));
    });

    test('no hardcoded GitHub username or domain is required', () => {
      assert.ok(!/github\.io/i.test(html), 'github.io reference found');
      assert.ok(!/github\.com\/[a-z0-9-]+\//i.test(html), 'GitHub profile URL found');
    });

    test('no remote dependencies or paid APIs are referenced', () => {
      assert.ok(!/https?:\/\//i.test(html), 'external URL found in index.html');
      assert.ok(!/cdn|googleapis|fontawesome|jsdelivr|unpkg/i.test(html));
    });
  });

  suite('Repository structure', () => {
    test('required files exist', () => {
      [
        'index.html',
        'assets/css/styles.css',
        'assets/js/app.js',
        'assets/js/patterns.js',
        'assets/js/game.js',
        'assets/js/storage.js',
        'assets/icons/bingo-ball.svg',
        'tests/run-tests.js',
        'README.md',
        'LICENSE',
        '.gitignore',
        '.nojekyll'
      ].forEach((file) => assert.ok(exists(file), 'missing ' + file));
    });

    test('the dashboard markup exposes the operator controls', () => {
      const html = read('index.html');
      [
        'gameNumber',
        'statusText',
        'btnNewGame',
        'btnSettings',
        'btnFullscreen',
        'patternGrid',
        'ballNumber',
        'btnNextBall',
        'manualNumber',
        'statCalled',
        'statRemaining',
        'progressBar',
        'recentList',
        'historyList',
        'btnUndo',
        'sourceGroup',
        'cellCount',
        'cellCountRange',
        'btnGenerate',
        'patternSelect',
        'freeCenter',
        'btnLockPattern',
        'board',
        'btnPresentation',
        'modalWinner',
        'winnerName',
        'prizeAmount',
        'btnAnnounceWinner',
        'modalAnnounce',
        'announceName',
        'announcePattern'
      ].forEach((id) => assert.match(html, new RegExp('id="' + id + '"'), 'missing #' + id));
    });

    test('no backend technology is used', () => {
      const js = ['assets/js/app.js', 'assets/js/game.js', 'assets/js/patterns.js', 'assets/js/storage.js']
        .map(read)
        .join('\n');
      assert.ok(!/\bfetch\s*\(/.test(js), 'network fetch found');
      assert.ok(!/XMLHttpRequest/.test(js), 'XHR found');
      assert.ok(!/jQuery/.test(js), 'jQuery found');
      assert.ok(!/localStorage\s*\.\s*setItem/.test(read('assets/js/game.js')), 'engine must not save directly');
    });

    test('.nojekyll is empty so GitHub Pages serves asset folders', () => {
      assert.strictEqual(read('.nojekyll').trim(), '');
    });
  });
};
