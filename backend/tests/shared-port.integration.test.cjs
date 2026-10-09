const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const net = require('node:net');
const { prepareShared, sharedConnection, removeShared, runDocker } = require('../dist/services/shared-lab');

test('shared SMB is reachable on localhost while its workstation stays isolated', {
  skip: process.env.RUN_DOCKER_TESTS !== '1', timeout: 120000
}, async () => {
  const session = { id: crypto.randomUUID(), userId: 'port-regression', labId: 'port-regression', os: 'Kali Linux' };
  try {
    await prepareShared(session);
    const connection = await sharedConnection(session);
    assert.equal(connection.host, '127.0.0.1');
    assert.ok(connection.port > 0);
    const { stdout } = await runDocker(['inspect', session.shared.samba, session.shared.peer]);
    const [samba, peer] = JSON.parse(stdout);
    assert.equal(samba.NetworkSettings.Ports['445/tcp'][0].HostIp, '127.0.0.1');
    assert.deepEqual(Object.keys(peer.NetworkSettings.Networks), [session.shared.network]);
    const network = JSON.parse((await runDocker(['network', 'inspect', session.shared.network])).stdout)[0];
    assert.equal(network.Internal, true);
    await new Promise((resolve, reject) => {
      const socket = net.createConnection({ host: connection.host, port: connection.port });
      socket.setTimeout(5000);
      socket.once('connect', () => { socket.destroy(); resolve(); });
      socket.once('error', reject);
      socket.once('timeout', () => { socket.destroy(); reject(new Error('Host SMB port is unreachable')); });
    });
  } finally {
    if (session.shared) await removeShared(session);
  }
});
