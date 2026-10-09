"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runDocker = void 0;
exports.dockerInput = dockerInput;
exports.prepareShared = prepareShared;
exports.sharedConnection = sharedConnection;
exports.saveShared = saveShared;
exports.removeShared = removeShared;
const docker_bin_1 = require("../utils/docker-bin");
const child_process_1 = require("child_process");
const util_1 = require("util");
const crypto_1 = __importDefault(require("crypto"));
const promises_1 = __importDefault(require("fs/promises"));
const path_1 = __importDefault(require("path"));
const config_1 = require("../config");
const docker = (0, docker_bin_1.resolveDockerBin)();
const exec = (0, util_1.promisify)(child_process_1.execFile);
const stateDir = path_1.default.resolve(process.env.SHARED_STATE_DIR || path_1.default.join(__dirname, '../../../.cyberlab-state'));
const sambaImage = process.env.SAMBA_IMAGE || 'kartikbaniwal/shared-samba:latest';
const runDocker = (args) => exec(docker, args, { timeout: 60000 });
exports.runDocker = runDocker;
const keyFor = (session) => crypto_1.default.createHash('sha256').update(JSON.stringify([session.userId, session.labId])).digest('hex').slice(0, 32);
const recordFor = (session) => path_1.default.join(stateDir, `${keyFor(session)}.json`);
const passwordFor = (session) => crypto_1.default.createHmac('sha256', config_1.config.hmacSecret).update(`samba:${session.id}`).digest('base64url').slice(0, 28);
function dockerInput(args, value) {
    return new Promise((resolve, reject) => {
        const child = (0, child_process_1.spawn)(docker, args, { stdio: ['pipe', 'pipe', 'pipe'] });
        let output = '';
        child.stdout.on('data', data => output += data.toString());
        child.stderr.on('data', () => { });
        const timer = setTimeout(() => { child.kill(); reject(new Error('Docker operation timed out')); }, 20000);
        child.on('error', error => { clearTimeout(timer); reject(error); });
        child.on('close', code => { clearTimeout(timer); code === 0 ? resolve(output) : reject(new Error('Docker operation failed')); });
        child.stdin.on('error', () => { });
        child.stdin.end(value);
    });
}
async function prepareShared(session) {
    if (session.shared)
        return;
    for (const image of [sambaImage, process.env.KALI_IMAGE || 'rangeforge/kali-custom:latest', process.env.UBUNTU_IMAGE || 'cyberrange/workstation-ubuntu:latest']) {
        await (0, exports.runDocker)(['image', 'inspect', image]);
    }
    const prefix = `cyber_share_${session.id.replace(/[^a-zA-Z0-9]/g, '')}`;
    let volume = `${prefix}_data`, saved = false;
    try {
        const record = JSON.parse(await promises_1.default.readFile(recordFor(session), 'utf8'));
        if (record.owner !== session.userId || record.lab !== session.labId || !/^cyber_share_[a-zA-Z0-9_]+$/.test(record.volume))
            throw new Error('Invalid saved share');
        await (0, exports.runDocker)(['volume', 'inspect', record.volume]);
        volume = record.volume;
        saved = true;
    }
    catch (error) {
        if (error.code !== 'ENOENT')
            throw error;
    }
    session.shared = { volume, saved, network: `${prefix}_net`, peer: `${prefix}_peer`, samba: `${prefix}_smb` };
    await (0, exports.runDocker)(['volume', 'create', '--label', 'cyberlab.shared=true', volume]);
    await (0, exports.runDocker)(['network', 'create', '--internal', '--label', 'cyberlab.shared=true', session.shared.network]);
    // Password goes over stdin; it never appears in Docker environment/inspect or CLI arguments.
    await (0, exports.runDocker)(['create', '--name', session.shared.samba, '--network', session.shared.network,
        '--tmpfs', '/run',
        '--network-alias', 'files', '-p', '127.0.0.1::445', '--mount', `type=volume,source=${volume},target=/shared`, sambaImage]);
    // Docker does not publish ports on an internal-only network. Give only the
    // Samba service a host-facing bridge; workstations remain on the private network.
    await (0, exports.runDocker)(['network', 'connect', 'bridge', session.shared.samba]);
    await (0, exports.runDocker)(['start', session.shared.samba]);
    await dockerInput(['exec', '-i', session.shared.samba, 'sh', '-c', 'umask 077; cat > /run/share-password.tmp && mv /run/share-password.tmp /run/share-password'], `${passwordFor(session)}\n`);
    const peerUbuntu = session.os === 'Kali Linux';
    await (0, exports.runDocker)(['run', '-d', '--name', session.shared.peer, '--network', session.shared.network,
        '--network-alias', peerUbuntu ? 'ubuntu' : 'kali', '--hostname', peerUbuntu ? 'ubuntu' : 'kali',
        '--cpus', '2', '--memory', '2048m', '--mount', `type=volume,source=${volume},target=/shared`,
        peerUbuntu ? (process.env.UBUNTU_IMAGE || 'cyberrange/workstation-ubuntu:latest') : (process.env.KALI_IMAGE || 'rangeforge/kali-custom:latest'), 'sleep', 'infinity']);
    // Wait until authenticated SMB really works, rather than marking a starting process ready.
    for (let attempt = 0; attempt < 15; attempt++) {
        try {
            await dockerInput(['exec', '-i', session.shared.samba, 'smbclient', '//localhost/shared', '-A', '/dev/stdin', '-c', 'ls'], `username = labshare\npassword = ${passwordFor(session)}\n`);
            return;
        }
        catch {
            await new Promise(resolve => setTimeout(resolve, 200));
        }
    }
    throw new Error('Samba user setup did not finish');
}
async function sharedConnection(session) {
    if (!session.shared)
        throw new Error('Launch a new session with shared storage enabled.');
    const { stdout } = await (0, exports.runDocker)(['port', session.shared.samba, '445/tcp']);
    const port = Number(stdout.trim().split(':').pop());
    if (!Number.isInteger(port) || port < 1)
        throw new Error('Samba port is unavailable');
    return { saved: session.shared.saved, host: '127.0.0.1', port, share: 'shared', username: 'labshare', password: passwordFor(session),
        uri: `smb://127.0.0.1:${port}/shared`, path: '/shared', localOnly: true };
}
async function saveShared(session) {
    if (!session.shared)
        throw new Error('This session has no shared storage.');
    await promises_1.default.mkdir(stateDir, { recursive: true, mode: 0o700 });
    const target = recordFor(session), tmp = `${target}.${crypto_1.default.randomUUID()}.tmp`;
    await promises_1.default.writeFile(tmp, JSON.stringify({ owner: session.userId, lab: session.labId, volume: session.shared.volume }), { mode: 0o600 });
    await promises_1.default.rename(tmp, target);
    session.shared.saved = true;
}
async function removeShared(session) {
    if (!session.shared)
        return;
    for (const container of [session.shared.peer, session.shared.samba]) {
        try {
            await (0, exports.runDocker)(['rm', '-f', container]);
        }
        catch (error) {
            if (!String(error.stderr).includes('No such container'))
                throw error;
        }
    }
    await (0, exports.runDocker)(['network', 'rm', session.shared.network]);
    if (!session.shared.saved)
        await (0, exports.runDocker)(['volume', 'rm', session.shared.volume]);
}
