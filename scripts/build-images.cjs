// Works in PowerShell, cmd, and macOS Terminal without a host Bash installation.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const candidates = process.platform === 'win32'
  ? [path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Docker', 'Docker', 'resources', 'bin', 'docker.exe')]
  : ['/opt/homebrew/bin/docker', '/usr/local/bin/docker', '/Applications/Docker.app/Contents/Resources/bin/docker'];
const docker = process.env.DOCKER_BIN || candidates.find(file => fs.existsSync(file)) || 'docker';
const args = process.argv.slice(2);
const multi = args.includes('--multi-platform');
const target = args.find(arg => !arg.startsWith('--')) || 'all';
const images = {
  postgres: {
    tags: ['kartikbaniwal/postgres:16-alpine'], context: 'containers/postgres', file: 'Dockerfile',
    check: ['postgres', '--version'], entrypoint: 'postgres'
  },
  ubuntu: {
    tags: ['kartikbaniwal/workstation:latest', 'cyberrange/workstation-ubuntu:latest'],
    context: 'containers/workstation-ubuntu', file: 'Dockerfile',
    check: ['bash', '-lc', 'test "$(. /etc/os-release; echo "$ID")" = ubuntu && command -v script && python3 --version']
  },
  samba: {
    tags: ['kartikbaniwal/shared-samba:latest'], context: 'containers/shared-samba', file: 'Dockerfile',
    check: ['smbd', '--version'], entrypoint: 'smbd'
  },
  kali: {
    tags: ['kartikbaniwal/kali-custom:latest', 'rangeforge/kali-custom:latest'],
    context: 'containers/workstation-kali', file: 'Dockerfile.custom',
    check: ['bash', '-lc', 'test "$(. /etc/os-release; echo "$ID")" = kali && command -v script && kali-tools linux && sudo -n true']
  }
};
function run(argv, capture = false) {
  const result = spawnSync(docker, argv, { cwd: root, encoding: 'utf8', stdio: capture ? 'pipe' : 'inherit' });
  if (result.error) throw new Error(`Cannot launch Docker: ${result.error.message}. Install/start Docker Desktop or set DOCKER_BIN to its executable.`);
  if (result.status !== 0) throw new Error(capture ? result.stderr.trim() : `Docker ${argv[0]} failed (exit ${result.status}).`);
  return result.stdout;
}
try {
  if (args.some(arg => arg.startsWith('--') && !['--check', '--multi-platform'].includes(arg)) ||
      !['all', 'desktop', ...Object.keys(images)].includes(target)) {
    throw new Error('Usage: node scripts/build-images.cjs [all|desktop|kali|ubuntu|samba|postgres] [--multi-platform|--check]');
  }
  const info = JSON.parse(run(['info', '--format', '{{json .}}'], true));
  if (info.OSType !== 'linux') throw new Error('These lab images need Linux containers. Switch Docker Desktop to Linux containers; on Windows enable the WSL 2 backend.');
  console.log(`Docker Linux engine ready (${info.Architecture}).`);
  const platform = process.env.LAB_PLATFORM;
  if (platform && !['linux/amd64', 'linux/arm64'].includes(platform)) throw new Error('LAB_PLATFORM must be linux/amd64 or linux/arm64.');
  if (multi && platform) throw new Error('Unset LAB_PLATFORM when using --multi-platform (it builds both architectures).');
  const platforms = multi ? ['linux/amd64', 'linux/arm64'] : platform ? [platform] : [];
  if (multi && !JSON.stringify(info.DriverStatus).includes('io.containerd.snapshotter')) {
    throw new Error('Loading both architectures requires Docker Desktop Settings > General > Use containerd for pulling and storing images.');
  }
  if (!args.includes('--check')) {
    const selected = target === 'desktop' ? ['postgres', 'ubuntu', 'kali'] : target === 'all' ? Object.keys(images) : [target];
    for (const key of selected) {
      const image = images[key];
      // Only promote the tested result to the application's normal tags after smoke tests pass.
      const candidate = `${image.tags[0]}-candidate`;
      console.log(`Building ${key} for ${platforms.join(', ') || 'the native architecture'}: ${candidate}`);
      run(['buildx', 'build', '--load', ...(platforms.length ? ['--platform', platforms.join(',')] : []),
        '-t', candidate, '-f', `${image.context}/${image.file}`, image.context]);
      for (const current of platforms.length ? platforms : [null]) {
        const check = image.entrypoint ? ['--entrypoint', image.entrypoint, candidate, ...image.check.slice(1)] : [candidate, ...image.check];
        console.log(`Checking ${key} (${current || 'native'})...`);
        run(['run', '--rm', '--pull=never', ...(current ? ['--platform', current] : []), ...check]);
      }
      for (const tag of image.tags) run(['tag', candidate, tag]);
      console.log(`Ready: ${image.tags.join(', ')}`);
    }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
