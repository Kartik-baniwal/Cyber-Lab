import { resolveDockerBin } from '../utils/docker-bin';
import { IOrchestratorDriver } from './orchestrator.interface';
import { LabSession, ProvisionedEnvironment, CommandResult } from '../models/types';
import { WebSocket } from 'ws';
import { execFile, spawn } from 'child_process';
import util from 'util';
import { isFundamentals, isRestrictedLab, runnerForSession } from '../services/command-policy';
import { LINUX_SETUP, LINUX_GUIDE, LINUX_CHECK } from '../models/linux-scenario';
import { prepareShared, removeShared } from '../services/shared-lab';


const execFileAsync = util.promisify(execFile);



const DOCKER_BIN = resolveDockerBin();

/**
 * Docker Engine Orchestrator Driver
 * Provisions live isolated per-session Docker containers using official/custom Kali Linux images,
 * applies dynamic flag injection, executes real commands, and streams interactive PTY terminal.
 */
export class DockerDriver implements IOrchestratorDriver {
  private activeContainers: Map<string, string> = new Map();

  /**
   * Guarantees the container is created, running, and accessible before any command execution.
   */
  private async ensureContainerRunning(session: LabSession): Promise<string> {
    const wsContainerName = this.activeContainers.get(session.id) || `range_ws_${session.id.slice(0, 8)}`;
    this.activeContainers.set(session.id, wsContainerName);

    try {
      const { stdout } = await execFileAsync(DOCKER_BIN, [
        'inspect',
        '--format',
        '{{.State.Running}}',
        wsContainerName
      ]);
      if (stdout.trim() === 'true') {
        return wsContainerName;
      }
    } catch {
      // Container not found or stopped, will create below
    }

    console.log(`[Docker Driver] Auto-healing/re-creating container: ${wsContainerName}`);

    // Remove any stopped or dead container
    try {
      await execFileAsync(DOCKER_BIN, ['rm', '-f', wsContainerName]);
    } catch {}

    const isUbuntu = session.os === 'Ubuntu';
    const chosenImage = isUbuntu
      ? (process.env.UBUNTU_IMAGE || 'cyberrange/workstation-ubuntu:latest')
      : (process.env.KALI_IMAGE || 'rangeforge/kali-custom:latest');
    try {
      await execFileAsync(DOCKER_BIN, ['image', 'inspect', chosenImage]);
    } catch {
      const imageName = isUbuntu ? 'Ubuntu' : 'Full Kali';
      const buildScript = isUbuntu ? 'build-ubuntu-image.sh' : 'build-kali-image.sh';
      throw new Error(`${imageName} image ${chosenImage} is missing. Run npm run docker:build:${isUbuntu ? 'ubuntu' : 'kali'} first (legacy: bash scripts/${buildScript}).`);
    }

    await execFileAsync(DOCKER_BIN, [
      'run',
      '-d',
      '--name', wsContainerName,
      '--hostname', isUbuntu ? 'ubuntu' : 'kali',
      '--cpus', '4',
      '--memory', '3584m',
      '--memory-swap', '3584m',
      '--cap-add=NET_ADMIN',
      '--cap-add=NET_RAW',
      ...(session.shared ? ['--network', session.shared.network, '--network-alias', isUbuntu ? 'ubuntu' : 'kali', '--mount', `type=volume,source=${session.shared.volume},target=/shared`] : []),
      '-w', '/root',
      chosenImage,
      'sleep', 'infinity'
    ]);

    // Preserve the real sudo binary supplied by Kali.
    await execFileAsync(DOCKER_BIN, ['exec', wsContainerName, '/bin/bash', '-c',
      'printf "%s\\n" "$1" > /root/flag.txt && chmod 600 /root/flag.txt', '--', session.dynamicFlag]);

    return wsContainerName;
  }

  async provisionSession(session: LabSession): Promise<ProvisionedEnvironment> {
    if (session.sharedEnabled) await prepareShared(session);
    const wsContainerName = await this.ensureContainerRunning(session);
    const netName = `range_net_${session.id.slice(0, 8)}`;
    if (isFundamentals(session)) await this.prepareFundamentals(wsContainerName);

    return {
      networkId: session.shared?.network || netName,
      workstationId: wsContainerName,
      targetId: undefined,
      endpoints: {
        terminalWs: `/ws/terminal/${session.id}`,
        vncUrl: `/vnc/${session.id}/`,
        ideUrl: `/ide/${session.id}/`,
        targetUrl: `/target/${session.id}:8080/`
      }
    };
  }

  async terminateSession(session: LabSession): Promise<void> {
    const wsContainerName = this.activeContainers.get(session.id) || `range_ws_${session.id.slice(0, 8)}`;
    console.log(`[Docker Driver] Pruning container: ${wsContainerName}`);
    try {
      await execFileAsync(DOCKER_BIN, ['rm', '-f', wsContainerName]);
      this.activeContainers.delete(session.id);
    } catch (e) {
      console.warn(`[Docker Driver] Error pruning container ${wsContainerName}:`, e);
    }
    await removeShared(session);
  }

  private async prepareFundamentals(container: string): Promise<void> {
    await execFileAsync(DOCKER_BIN, ['exec', container, 'python3', '-c', LINUX_SETUP, JSON.stringify([LINUX_GUIDE, LINUX_CHECK])]);
  }

  async executeCommand(session: LabSession, rawCommand: string): Promise<CommandResult> {
    const cmd = rawCommand.trim();
    if (!cmd) {
      return { stdout: '', exitCode: 0 };
    }

    const cleanCmd = session.shared ? `umask 0002; ${cmd}` : cmd;

    const wsContainerName = await this.ensureContainerRunning(session);
    if (isFundamentals(session)) await this.prepareFundamentals(wsContainerName);
    const runner = runnerForSession(session);
    console.log(`[Docker Driver] Executing inside ${wsContainerName}: ${cleanCmd}`);

    try {
      const { stdout, stderr } = await execFileAsync(
        DOCKER_BIN,
        runner
          ? ['exec', ...(isFundamentals(session) ? ['-u', 'learner', '-w', '/home/learner/lab'] : []), wsContainerName, '/usr/bin/python3', '-I', '-c', runner, cleanCmd]
          : ['exec', ...(isFundamentals(session) ? ['-u', 'learner', '-w', '/home/learner/lab'] : []), wsContainerName, '/bin/bash', '-c', cleanCmd],
        { timeout: 45000, maxBuffer: 1024 * 1024 * 2 }
      );

      const combined = stdout + stderr;
      return {
        stdout: combined,
        exitCode: 0
      };
    } catch (err: any) {
      const out = err.stdout || err.stderr || err.message || 'Execution error\n';
      return {
        stdout: out,
        exitCode: err.code || 1
      };
    }
  }

  async attachTerminal(session: LabSession, ws: WebSocket, peer = false): Promise<void> {
    if (peer && !session.shared) throw new Error('No second workstation in this session');
    const wsContainerName = peer ? session.shared!.peer : await this.ensureContainerRunning(session);
    let shellCommand = session.shared ? 'umask 0002; exec /bin/bash -il' : '/bin/bash -il';
    if (!peer && isFundamentals(session)) await this.prepareFundamentals(wsContainerName);
    const restricted = !peer && isRestrictedLab(session);
    const runner = runnerForSession(session);
    if (restricted) {
      const quote = (value: string) => "'" + value.replace(/'/g, "'\\''") + "'";
      shellCommand = `/usr/bin/python3 -I -c ${quote(runner || '')}`;
    }
    const osName = (session.os === 'Ubuntu') !== peer ? 'Ubuntu' : 'Kali Rolling';
    ws.send(`\r\nConnected to real ${osName}. This container shares the Docker host kernel.\r\n`);
    // script allocates a real Linux PTY, preserving shell state, Ctrl-C, and interactive tools.
    const terminal = spawn(DOCKER_BIN, [
      'exec', '-i', '-e', 'TERM=xterm-256color',
      ...(!peer && isFundamentals(session) ? ['-u', 'learner', '-w', '/home/learner/lab'] : session.shared ? ['-w', '/shared'] : []), wsContainerName,
      'script', '-qefc', shellCommand, '/dev/null'
    ], { stdio: ['pipe', 'pipe', 'pipe'] });
    const send = (data: Buffer) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(data.toString());
    };
    terminal.stdout.on('data', send);
    terminal.stderr.on('data', send);
    terminal.on('error', (error) => {
      send(Buffer.from(`\r\nTerminal failed: ${error.message}\r\n`));
      ws.close();
    });
    terminal.on('close', () => ws.close());
    terminal.stdin.on('error', () => ws.close());
    ws.on('message', (data) => {
      if (terminal.stdin.writable) terminal.stdin.write(data.toString());
    });
    ws.on('close', () => {
      terminal.stdin.end();
      terminal.kill();
    });
  }
}
