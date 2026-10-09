const { test } = require('node:test');
const assert = require('node:assert/strict');
const { matchesOutput } = require('../dist/services/scenario-answers');

test('accepts copied terminal output with CRLF and trailing whitespace', () => {
  assert.equal(matchesOutput('learner\r\nDaily administration report  \r\nHandover complete\r\n', 'learner\nDaily administration report\nHandover complete\n'), true);
});
test('rejects incomplete, incorrect, empty, oversized, or command-containing output', () => {
  for (const answer of ['', 'root', 'learner$ whoami\nlearner', null, {}, 'x'.repeat(12001)]) {
    assert.equal(matchesOutput(answer, 'learner\n'), false);
  }
  assert.equal(matchesOutput('learner', ''), false);
  assert.equal(matchesOutput('alex', 'alex\nrobin'), false);
});
