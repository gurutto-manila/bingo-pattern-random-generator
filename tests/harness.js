'use strict';

const assert = require('node:assert');

let passed = 0;
const failures = [];

function suite(name, run) {
  console.log('\n' + name);
  run();
}

function test(name, run) {
  try {
    run();
    passed += 1;
    console.log('  PASS  ' + name);
  } catch (error) {
    failures.push({ name, error });
    console.log('  FAIL  ' + name);
    console.log('        ' + (error && error.message ? error.message : error));
  }
}

function summary() {
  console.log('\n' + passed + ' passed, ' + failures.length + ' failed');
  if (failures.length) {
    failures.forEach((failure) => console.log('  failed: ' + failure.name));
    process.exitCode = 1;
  } else {
    process.exitCode = 0;
  }
}

/** Deterministic integer source for repeatable pattern tests. */
function seededRandomInt(seed) {
  let value = seed >>> 0;
  return function (maxExclusive) {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value % maxExclusive;
  };
}

function fakeStorage() {
  const map = new Map();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
    map
  };
}

module.exports = { assert, suite, test, summary, seededRandomInt, fakeStorage };
