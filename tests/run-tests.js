'use strict';

/*
 * BINGO LIVE test runner — no dependencies.
 *
 *   node tests/run-tests.js
 *   bun tests/run-tests.js
 */

const { summary } = require('./harness.js');

console.log('BINGO LIVE — automated test suite');

require('./patterns.test.js')();
require('./game.test.js')();
require('./cards.test.js')();
require('./storage.test.js')();
require('./project.test.js')();

summary();
