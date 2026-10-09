import fs from 'fs';
import path from 'path';

export function resolveDockerBin(): string {
  if (process.env.DOCKER_BIN) return process.env.DOCKER_BIN;
  const candidates = process.platform === 'win32'
    ? [path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Docker', 'Docker', 'resources', 'bin', 'docker.exe')]
    : process.platform === 'darwin'
      ? ['/opt/homebrew/bin/docker', '/usr/local/bin/docker', '/Applications/Docker.app/Contents/Resources/bin/docker']
      : [];
  return candidates.find(candidate => fs.existsSync(candidate)) || (process.platform === 'win32' ? 'docker.exe' : 'docker');
}
