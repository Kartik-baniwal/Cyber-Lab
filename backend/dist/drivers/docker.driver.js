"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DockerDriver = void 0;
const docker_bin_1 = require("../utils/docker-bin");
const ws_1 = require("ws");
const child_process_1 = require("child_process");
const util_1 = __importDefault(require("util"));
const command_policy_1 = require("../services/command-policy");
const linux_scenario_1 = require("../models/linux-scenario");
const shared_lab_1 = require("../services/shared-lab");
const execFileAsync = util_1.default.promisify(child_process_1.execFile);
const DOCKER_BIN = (0, docker_bin_1.resolveDockerBin)();
/**
 * Docker Engine Orchestrator Driver
 * Provisions live isolated per-session Docker containers using official/custom Kali Linux images,
 * applies dynamic flag injection, executes real commands, and streams interactive PTY terminal.
 */
class DockerDriver {
    activeContainers = new Map();
    /**
     * Guarantees the container is created, running, and accessible before any command execution.
     */
    async ensureContainerRunning(session) {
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
        }
        catch {
            // Container not found or stopped, will create below
        }
        console.log(`[Docker Driver] Auto-healing/re-creating container: ${wsContainerName}`);
        // Remove any stopped or dead container
        try {
            await execFileAsync(DOCKER_BIN, ['rm', '-f', wsContainerName]);
        }
        catch { }
        const isUbuntu = session.os === 'Ubuntu';
        const chosenImage = isUbuntu
            ? (process.env.UBUNTU_IMAGE || 'cyberrange/workstation-ubuntu:latest')
            : (process.env.KALI_IMAGE || 'rangeforge/kali-custom:latest');
        try {
            await execFileAsync(DOCKER_BIN, ['image', 'inspect', chosenImage]);
        }
        catch {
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
    async provisionSession(session) {
        if (session.sharedEnabled)
            await (0, shared_lab_1.prepareShared)(session);
        const wsContainerName = await this.ensureContainerRunning(session);
        const netName = `range_net_${session.id.slice(0, 8)}`;
        if ((0, command_policy_1.isFundamentals)(session))
            await this.prepareFundamentals(wsContainerName);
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
    async terminateSession(session) {
        const wsContainerName = this.activeContainers.get(session.id) || `range_ws_${session.id.slice(0, 8)}`;
        console.log(`[Docker Driver] Pruning container: ${wsContainerName}`);
        try {
            await execFileAsync(DOCKER_BIN, ['rm', '-f', wsContainerName]);
            this.activeContainers.delete(session.id);
        }
        catch (e) {
            console.warn(`[Docker Driver] Error pruning container ${wsContainerName}:`, e);
        }
        await (0, shared_lab_1.removeShared)(session);
    }
    async prepareFundamentals(container) {
        await execFileAsync(DOCKER_BIN, ['exec', container, 'python3', '-c', linux_scenario_1.LINUX_SETUP, JSON.stringify([linux_scenario_1.LINUX_GUIDE, linux_scenario_1.LINUX_CHECK])]);
    }
    async executeCommand(session, rawCommand) {
        const cmd = rawCommand.trim();
        if (!cmd) {
            return { stdout: '', exitCode: 0 };
        }
        const cleanCmd = session.shared ? `umask 0002; ${cmd}` : cmd;
        const wsContainerName = await this.ensureContainerRunning(session);
        if ((0, command_policy_1.isFundamentals)(session))
            await this.prepareFundamentals(wsContainerName);
        const runner = (0, command_policy_1.runnerForSession)(session);
        console.log(`[Docker Driver] Executing inside ${wsContainerName}: ${cleanCmd}`);
        try {
            const { stdout, stderr } = await execFileAsync(DOCKER_BIN, runner
                ? ['exec', ...((0, command_policy_1.isFundamentals)(session) ? ['-u', 'learner', '-w', '/home/learner/lab'] : []), wsContainerName, '/usr/bin/python3', '-I', '-c', runner, cleanCmd]
                : ['exec', ...((0, command_policy_1.isFundamentals)(session) ? ['-u', 'learner', '-w', '/home/learner/lab'] : []), wsContainerName, '/bin/bash', '-c', cleanCmd], { timeout: 45000, maxBuffer: 1024 * 1024 * 2 });
            const combined = stdout + stderr;
            return {
                stdout: combined,
                exitCode: 0
            };
        }
        catch (err) {
            const out = err.stdout || err.stderr || err.message || 'Execution error\n';
            return {
                stdout: out,
                exitCode: err.code || 1
            };
        }
    }
    async attachTerminal(session, ws, peer = false) {
        if (peer && !session.shared)
            throw new Error('No second workstation in this session');
        const wsContainerName = peer ? session.shared.peer : await this.ensureContainerRunning(session);
        let shellCommand = session.shared ? 'umask 0002; exec /bin/bash -il' : '/bin/bash -il';
        if (!peer && (0, command_policy_1.isFundamentals)(session))
            await this.prepareFundamentals(wsContainerName);
        const restricted = !peer && (0, command_policy_1.isRestrictedLab)(session);
        const runner = (0, command_policy_1.runnerForSession)(session);
        if (restricted) {
            const quote = (value) => "'" + value.replace(/'/g, "'\\''") + "'";
            shellCommand = `/usr/bin/python3 -I -c ${quote(runner || '')}`;
        }
        const osName = (session.os === 'Ubuntu') !== peer ? 'Ubuntu' : 'Kali Rolling';
        ws.send(`\r\nConnected to real ${osName}. This container shares the Docker host kernel.\r\n`);
        // script allocates a real Linux PTY, preserving shell state, Ctrl-C, and interactive tools.
        const terminal = (0, child_process_1.spawn)(DOCKER_BIN, [
            'exec', '-i', '-e', 'TERM=xterm-256color',
            ...(!peer && (0, command_policy_1.isFundamentals)(session) ? ['-u', 'learner', '-w', '/home/learner/lab'] : session.shared ? ['-w', '/shared'] : []), wsContainerName,
            'script', '-qefc', shellCommand, '/dev/null'
        ], { stdio: ['pipe', 'pipe', 'pipe'] });
        const send = (data) => {
            if (ws.readyState === ws_1.WebSocket.OPEN)
                ws.send(data.toString());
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
            if (terminal.stdin.writable)
                terminal.stdin.write(data.toString());
        });
        ws.on('close', () => {
            terminal.stdin.end();
            terminal.kill();
        });
    }
}
exports.DockerDriver = DockerDriver;
