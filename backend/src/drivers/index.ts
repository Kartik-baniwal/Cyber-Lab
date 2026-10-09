import { IOrchestratorDriver } from './orchestrator.interface';
import { KubernetesDriver } from './kubernetes.driver';
import { DockerDriver } from './docker.driver';
import { DevMockDriver } from './dev-mock.driver';
import { config } from '../config';
import { execSync } from 'child_process';

import fs from 'fs';

function resolveDockerBin(): string {
  if (process.env.DOCKER_BIN && fs.existsSync(process.env.DOCKER_BIN)) {
    return process.env.DOCKER_BIN;
  }
  if (process.platform === 'darwin') {
    if (fs.existsSync('/opt/homebrew/bin/docker')) return '/opt/homebrew/bin/docker';
    if (fs.existsSync('/usr/local/bin/docker')) return '/usr/local/bin/docker';
    if (fs.existsSync('/Applications/Docker.app/Contents/Resources/bin/docker')) return '/Applications/Docker.app/Contents/Resources/bin/docker';
  }
  return process.env.DOCKER_BIN || 'docker';
}

const DOCKER_BIN = resolveDockerBin();

function isDockerRunning(): boolean {
  try {
    execSync(`${DOCKER_BIN} ps`, { stdio: 'ignore', timeout: 3000 });
    return true;
  } catch {
    return false;
  }
}

export function getOrchestratorDriver(): IOrchestratorDriver {
  if (config.orchestratorType === 'kubernetes') {
    return new KubernetesDriver();
  }

  if (config.orchestratorType === 'dev-mock') {
    console.log('[Orchestrator] Explicitly configured for internal DevMockDriver.');
    return new DevMockDriver();
  }

  if (isDockerRunning()) {
    console.log('[Orchestrator] Active Docker daemon confirmed — initializing real DockerDriver.');
    return new DockerDriver();
  }

  throw new Error('Docker is unavailable. Start Docker and build the full Kali image.');
}

export * from './orchestrator.interface';
