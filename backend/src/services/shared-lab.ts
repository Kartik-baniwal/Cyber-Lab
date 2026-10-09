import { resolveDockerBin } from '../utils/docker-bin';
import { execFile, spawn } from 'child_process';
import { promisify } from 'util';
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { LabSession } from '../models/types';
import { config } from '../config';



const docker = resolveDockerBin();
const exec = promisify(execFile);
const stateDir = path.resolve(process.env.SHARED_STATE_DIR || path.join(__dirname, '../../../.cyberlab-state'));
const sambaImage = process.env.SAMBA_IMAGE || 'kartikbaniwal/shared-samba:latest';
export const runDocker = (args: string[]) => exec(docker, args, { timeout: 60000 });
const keyFor = (session: LabSession) => crypto.createHash('sha256').update(JSON.stringify([session.userId, session.labId])).digest('hex').slice(0, 32);
const recordFor = (session: LabSession) => path.join(stateDir, `${keyFor(session)}.json`);
const passwordFor = (session: LabSession) => crypto.createHmac('sha256', config.hmacSecret).update(`samba:${session.id}`).digest('base64url').slice(0, 28);
export function dockerInput(args: string[], value: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(docker, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', data => output += data.toString());
    child.stderr.on('data', () => {});
    const timer = setTimeout(() => { child.kill(); reject(new Error('Docker operation timed out')); }, 20000);
    child.on('error', error => { clearTimeout(timer); reject(error); });
    child.on('close', code => { clearTimeout(timer); code === 0 ? resolve(output) : reject(new Error('Docker operation failed')); });
    child.stdin.on('error', () => {});
    child.stdin.end(value);
  });
}

export async function prepareShared(session: LabSession) {
  if (session.shared) return;
  for (const image of [sambaImage, process.env.KALI_IMAGE || 'rangeforge/kali-custom:latest', process.env.UBUNTU_IMAGE || 'cyberrange/workstation-ubuntu:latest']) {
    await runDocker(['image', 'inspect', image]);
  }
  const prefix = `cyber_share_${session.id.replace(/[^a-zA-Z0-9]/g, '')}`;
  let volume = `${prefix}_data`, saved = false;
  try {
    const record = JSON.parse(await fs.readFile(recordFor(session), 'utf8'));
    if (record.owner !== session.userId || record.lab !== session.labId || !/^cyber_share_[a-zA-Z0-9_]+$/.test(record.volume)) throw new Error('Invalid saved share');
    await runDocker(['volume', 'inspect', record.volume]);
    volume = record.volume; saved = true;
  } catch (error: any) { if (error.code !== 'ENOENT') throw error; }
  session.shared = { volume, saved, network: `${prefix}_net`, peer: `${prefix}_peer`, samba: `${prefix}_smb` };
  await runDocker(['volume', 'create', '--label', 'cyberlab.shared=true', volume]);
  await runDocker(['network', 'create', '--internal', '--label', 'cyberlab.shared=true', session.shared.network]);
  // Password goes over stdin; it never appears in Docker environment/inspect or CLI arguments.
  await runDocker(['create', '--name', session.shared.samba, '--network', session.shared.network,
    '--tmpfs', '/run',
    '--network-alias', 'files', '-p', '127.0.0.1::445', '--mount', `type=volume,source=${volume},target=/shared`, sambaImage]);
  // Docker does not publish ports on an internal-only network. Give only the
  // Samba service a host-facing bridge; workstations remain on the private network.
  await runDocker(['network', 'connect', 'bridge', session.shared.samba]);
  await runDocker(['start', session.shared.samba]);
  await dockerInput(['exec', '-i', session.shared.samba, 'sh', '-c', 'umask 077; cat > /run/share-password.tmp && mv /run/share-password.tmp /run/share-password'], `${passwordFor(session)}\n`);
  const peerUbuntu = session.os === 'Kali Linux';
  await runDocker(['run', '-d', '--name', session.shared.peer, '--network', session.shared.network,
    '--network-alias', peerUbuntu ? 'ubuntu' : 'kali', '--hostname', peerUbuntu ? 'ubuntu' : 'kali',
    '--cpus', '2', '--memory', '2048m', '--mount', `type=volume,source=${volume},target=/shared`,
    peerUbuntu ? (process.env.UBUNTU_IMAGE || 'cyberrange/workstation-ubuntu:latest') : (process.env.KALI_IMAGE || 'rangeforge/kali-custom:latest'), 'sleep', 'infinity']);
  // Wait until authenticated SMB really works, rather than marking a starting process ready.
  for (let attempt = 0; attempt < 15; attempt++) {
    try { await dockerInput(['exec', '-i', session.shared.samba, 'smbclient', '//localhost/shared', '-A', '/dev/stdin', '-c', 'ls'], `username = labshare\npassword = ${passwordFor(session)}\n`); return; }
    catch { await new Promise(resolve => setTimeout(resolve, 200)); }
  }
  throw new Error('Samba user setup did not finish');
}

export async function sharedConnection(session: LabSession) {
  if (!session.shared) throw new Error('Launch a new session with shared storage enabled.');
  const { stdout } = await runDocker(['port', session.shared.samba, '445/tcp']);
  const port = Number(stdout.trim().split(':').pop());
  if (!Number.isInteger(port) || port < 1) throw new Error('Samba port is unavailable');
  return { saved: session.shared.saved, host: '127.0.0.1', port, share: 'shared', username: 'labshare', password: passwordFor(session),
    uri: `smb://127.0.0.1:${port}/shared`, path: '/shared', localOnly: true };
}
export async function saveShared(session: LabSession) {
  if (!session.shared) throw new Error('This session has no shared storage.');
  await fs.mkdir(stateDir, { recursive: true, mode: 0o700 });
  const target = recordFor(session), tmp = `${target}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify({ owner: session.userId, lab: session.labId, volume: session.shared.volume }), { mode: 0o600 });
  await fs.rename(tmp, target);
  session.shared.saved = true;
}
export async function removeShared(session: LabSession) {
  if (!session.shared) return;
  for (const container of [session.shared.peer, session.shared.samba]) {
    try { await runDocker(['rm', '-f', container]); }
    catch (error: any) { if (!String(error.stderr).includes('No such container')) throw error; }
  }
  await runDocker(['network', 'rm', session.shared.network]);
  if (!session.shared.saved) await runDocker(['volume', 'rm', session.shared.volume]);
}
