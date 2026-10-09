const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { SessionManager } = require('../dist/services/session.manager');
const session = { id: 'answer-api-test', labId: 'linux', status: 'active', userId: 'test', dynamicFlag: 'RANGE{test-only}', completedObjectives: [], lab: { id: 'linux', name: 'Linux fundamentals', defaultFlagPattern: 'RANGE{first_steps}' } };
const manager = {
  getSession: id => id === session.id ? session : undefined,
  getDriver: () => ({ executeCommand: async () => ({ exitCode: 0, stdout: 'learner\n/home/learner/lab\n' }) })
};
SessionManager.getInstance = () => manager;
const router = require('../dist/routes/api.routes').default;
test('HTTP enforces order, two failures before hint, and another failure after viewing hint before solution', async () => {
  const app = express(); app.use(express.json()); app.use('/api', router);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const request = async (path, body) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/sessions/${session.id}/${path}`, {
      method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body)
    });
    return { status: response.status, data: await response.json() };
  };
  try {
    let state = (await request('scenario')).data;
    assert.equal(state.current, 0); assert.equal(state.question.solution, undefined);
    assert.equal((await request('scenario/hint', { question: 0 })).status, 400);
    assert.equal((await request('scenario/answers', { question: 1, answer: 'skip' })).status, 400);
    for (let n = 1; n <= 3; n++) {
      state = (await request('scenario/answers', { question: 0, answer: 'wrong' })).data;
      assert.equal(state.attempts, n); assert.equal(state.question.solution, undefined);
    }
    state = (await request('scenario/hint', { question: 0 })).data;
    assert.ok(state.question.hint); assert.equal(state.question.solution, undefined);
    state = (await request('scenario/answers', { question: 0, answer: 'still wrong' })).data;
    assert.ok(state.question.solution); assert.equal(state.current, 0);
    assert.equal((await request('scenario')).data.solutionVisible, true);
    state = (await request('scenario/answers', { question: 0, answer: 'learner\r\n/home/learner/lab\r\n' })).data;
    assert.equal(state.current, 1); assert.equal(state.attempts, 0); assert.equal(state.hintSeen, false); assert.equal(state.question.solution, undefined);
    assert.equal((await request('scenario/answers', { question: 0, answer: 'learner' })).status, 400);
    assert.equal((await request('flags', { flag: session.dynamicFlag })).status, 400);
    assert.equal((await request('scenario/answers', { question: 1, answer: '' })).status, 400);
    assert.equal((await request('scenario')).data.attempts, 0);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});
