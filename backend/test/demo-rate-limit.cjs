const assert = require('node:assert/strict');
const {DemoRateLimiter} = require('../dist/demo-rate-limiter');

const limiter = new DemoRateLimiter();
for (let n = 0; n < 8; n++) assert.equal(limiter.take('session', 'shared', 100), 0);
assert.equal(limiter.take('session', 'shared', 100), 60);
assert.equal(limiter.take('request', 'shared', 100), 0);
for (let n = 0; n < 32; n++) assert.equal(limiter.take('session', String(n), 100), 0);
assert.equal(limiter.take('session', 'new-peer', 100), 60);
assert.equal(limiter.take('session', 'shared', 60100), 0);
console.log('PASS peer and global budgets, independent API budget and window reset');
