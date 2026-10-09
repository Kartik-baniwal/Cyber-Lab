"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveDockerBin = resolveDockerBin;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
function resolveDockerBin() {
    if (process.env.DOCKER_BIN)
        return process.env.DOCKER_BIN;
    const candidates = process.platform === 'win32'
        ? [path_1.default.join(process.env.ProgramFiles || 'C:\\Program Files', 'Docker', 'Docker', 'resources', 'bin', 'docker.exe')]
        : process.platform === 'darwin'
            ? ['/opt/homebrew/bin/docker', '/usr/local/bin/docker', '/Applications/Docker.app/Contents/Resources/bin/docker']
            : [];
    return candidates.find(candidate => fs_1.default.existsSync(candidate)) || (process.platform === 'win32' ? 'docker.exe' : 'docker');
}
