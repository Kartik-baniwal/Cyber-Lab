const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../build-images.cjs'), 'utf8');
function invoke(args, { platform = 'darwin', env = {}, engine = 'linux', failCheck = false, containerd = true } = {}) {
  const calls = [], errors = [];
  const process = { argv: ['node', 'build-images.cjs', ...args], platform, env };
  vm.runInNewContext(source, {
    __dirname: path.resolve(__dirname, '..'), process,
    console: { log() {}, error: message => errors.push(message) },
    require(name) {
      if (name === 'node:path') return platform === 'win32' ? path.win32 : path;
      if (name === 'node:fs') return { existsSync: file => platform === 'win32' && file === 'C:\\Program Files\\Docker\\Docker\\resources\\bin\\docker.exe' };
      if (name === 'node:child_process') return { spawnSync(binary, argv) {
        calls.push({ binary, args: [...argv] });
        if (argv[0] === 'info') return { status: 0, stdout: JSON.stringify({ OSType: engine, Architecture: 'aarch64', DriverStatus: containerd ? [['driver-type', 'io.containerd.snapshotter.v1']] : [] }) };
        return { status: failCheck && argv[0] === 'run' ? 1 : 0, stdout: '' };
      } };
      throw new Error(`Unexpected module ${name}`);
    }
  });
  return { calls, errors, process };
}
test('all screenshot images build both architectures and are tested before final tags change', () => {
  const result = invoke(['desktop', '--multi-platform']);
  assert.deepEqual(result.errors, []);
  const builds = result.calls.filter(call => call.args[0] === 'buildx');
  assert.equal(builds.length, 3);
  for (const build of builds) {
    assert.equal(build.args[build.args.indexOf('--platform') + 1], 'linux/amd64,linux/arm64');
    assert.ok(build.args.includes('--load'));
    const candidate = build.args[build.args.indexOf('-t') + 1];
    const checks = result.calls.filter(call => call.args[0] === 'run' && call.args.includes(candidate));
    assert.deepEqual(checks.map(call => call.args[call.args.indexOf('--platform') + 1]), ['linux/amd64', 'linux/arm64']);
    const promotion = result.calls.find(call => call.args[0] === 'tag' && call.args[1] === candidate);
    assert.ok(result.calls.indexOf(promotion) > result.calls.indexOf(checks[1]));
  }
});
test('failed image smoke test does not replace existing tags', () => {
  const result = invoke(['ubuntu', '--multi-platform'], { failCheck: true });
  assert.equal(result.process.exitCode, 1);
  assert.ok(!result.calls.some(call => call.args[0] === 'tag'));
});
test('Windows finds Docker Desktop under Program Files without shell parsing', () => {
  const result = invoke(['--check'], { platform: 'win32' });
  assert.equal(result.calls[0].binary, 'C:\\Program Files\\Docker\\Docker\\resources\\bin\\docker.exe');
  assert.deepEqual(result.errors, []);
});
test('Windows container mode fails before building Linux images', () => {
  const result = invoke(['desktop'], { engine: 'windows' });
  assert.equal(result.process.exitCode, 1);
  assert.match(result.errors[0], /Linux containers/);
  assert.equal(result.calls.length, 1);
});
test('unsupported image store and conflicting architecture configuration fail early', () => {
  for (const options of [{ containerd: false }, { env: { LAB_PLATFORM: 'linux/amd64' } }]) {
    const result = invoke(['desktop', '--multi-platform'], options);
    assert.equal(result.process.exitCode, 1);
    assert.equal(result.calls.length, 1);
  }
});
