# Cyber-Lab — Train. Attack. Defend.

An enterprise-grade cyber range platform providing realistic, isolated cybersecurity training environments with live Kali Linux & Ubuntu lab orchestration, interactive xterm.js PTY terminals, KasmVNC streaming, and complete operator progress tracking.

---

## 🚀 Unified Full-Stack Architecture

Frontend and backend are **fully merged** into a single cohesive service. A single server handles:
1. **Frontend Web UI**: Interactive RangeForge interface, authentication gate, 3D cybernetics, daylight & obsidian themes.
2. **Backend REST API**: Health monitoring, lab catalog provisioning, active container session control, and flag validation.
3. **WebSocket Gateway**: Real-time terminal streaming (`xterm.js` / PTY container attachments).
4. **LAN Wi-Fi Sharing**: Connect across multiple PCs and devices on the same Wi-Fi network with zero configuration.

---

## 🏁 Quick Start (Run Merged Server)

From the project root:

```bash
# Start the unified server (starts Frontend UI + Backend API + WebSocket Gateway)
npm start
```

Or run directly with Node:
```bash
node server.js
```

### Access URLs:
* **Local Machine**: [http://localhost:3001](http://localhost:3001)
* **Same Wi-Fi Network (LAN Sharing)**: `http://<your-local-ip>:3001` (e.g. `http://192.168.6.91:3001`)

---

## 🛠 Available Scripts

* `npm start`: Launches the merged RangeForge server on port `3001`.
* `npm run build`: Compiles TypeScript backend files into `backend/dist`.
* `npm run dev`: Runs the backend in live-reload TypeScript mode.
* `docker compose up -d`: Boots the complete containerized stack (Traefik, PostgreSQL, Redis, RangeForge API).

---

## 📁 Repository Structure

```
cyberrange-prototype/
├── index.html            # Main HTML document & view templates
├── style.css             # Cyber styling, 3D physics, obsidian & daylight themes
├── app.js                # Frontend client & live xterm.js / REST gateway
├── server.js             # Root entrypoint for unified server
├── package.json          # Root package scripts & configuration
├── backend/              # Node.js + Express + WebSocket backend service
│   ├── src/              # TypeScript source code
│   │   ├── config/       # Environment & port settings
│   │   ├── drivers/      # Container orchestration drivers (Docker, K8s, Mock)
│   │   ├── routes/       # API routes (/health, /labs, /sessions, /progress)
│   │   ├── services/     # Terminal WebSocket gateway & session manager
│   │   └── server.ts     # Express server & static asset host
│   └── dist/             # Compiled production build
├── docker-compose.yml    # Full-stack container orchestration
├── containers/           # Target container definitions (Kali, Ubuntu, Web, DVWA)
└── k8s/                  # Kubernetes Helm & manifest deployment.
```

## Linux fundamentals scenario

Launch **Linux fundamentals** in the workspace catalog. “Your first day as a Linux administrator” provides 13 guided missions with brief command explanations, practice files, and a terminal README in `/home/learner/lab`. Allow 60–90 minutes.

Learners see one question at a time in the right-hand objectives panel. They run the task in the terminal and paste its requested output. The server validates that output and the relevant saved work before unlocking the next question. After two incorrect submissions on the current question, a hint button appears. Clicking it reveals an explanation without the complete solution; a further incorrect submission after viewing the hint reveals the full solution. Revealing a solution never advances the question automatically. Attempt counts and progress survive browser refreshes for the active server session. Blank submissions and request errors do not count as wrong answers. Question 13 submits the session-specific flag.

The flow covers files, editing, log analysis, permissions, system information, local networking, variables, and backups. Exploratory actions such as process practice are graded through the requested saved artifact, not a tamper-resistant execution audit. This is guided fundamentals training, not an exhaustive Linux command reference or an exam.

Scenario files are seeded once per container; reconnecting preserves work. Ending the ephemeral session removes its files. The existing Kali image is reused without rebuilding it.

Validation: run `npm run build`, then `node --test backend/tests/*.test.cjs`. With Docker and the existing Kali image available, run `RUN_DOCKER_TESTS=1 node --test backend/tests/linux-scenario.test.cjs` for real-container checks covering initial progress, completed artifacts, reconnect persistence, incorrect permissions, and stale backups.

## Full Kali lab

Start Docker, then run `bash scripts/build-kali-image.sh` to build the official
`kalilinux/kali-rolling:latest` with `kali-linux-default` and XFCE. The build
pulls a fresh base and upgrades Rolling packages each time. This is a large image;
allow substantial disk space and download time. Build failures stop the process.

Run `npm --prefix backend run build`, then `ORCHESTRATOR_TYPE=docker npm start`.
End the old lab session and launch a new Kali lab after rebuilding. Real mode
requires the built image and never falls back to simulated output or bare Kali.
`KALI_IMAGE` can override the image tag. Explicit `ORCHESTRATOR_TYPE=dev-mock`
is still available for demos only.

The terminal runs a persistent Linux PTY: sudo, ifconfig, interactive tools, and
shell state execute inside Kali. `ipconfig` is a Windows command; use `ip addr`
or `ifconfig` in Kali. Docker shares its host kernel and does not provide a Kali
VM kernel or direct Wi-Fi hardware access. The existing web desktop UI is still
simulated; installing XFCE in the image does not connect that UI to a VNC server.

Each Docker lab is limited to **4 vCPU · 3.5 GB RAM** (`--cpus 4 --memory 3584m --memory-swap 3584m`). Allocate at least 4 GB total memory to Docker so the host and lab have sufficient room.

## Complete module tool collections

The Kali workstation installs the complete Kali-maintained `kali-tools-web`,
`kali-tools-information-gathering`, `kali-tools-vulnerability`, and
`kali-tools-sniffing-spoofing` collections, with recommended dependencies.
Linux fundamentals includes Bash, GNU file/text utilities, permissions and user
administration, process tools, archives, editors, manuals, compilers, Python,
SSH, and network utilities. All three modules use normal Bash shells; Linux
fundamentals starts as `learner`, with `sudo` available.

Run `kali-tools web`, `kali-tools recon`, or `kali-tools linux` for actual installed
package versions. `dpkg -L <package>` locates a package's executable files. The
full build inventory is `/usr/local/share/kali-lab/packages.tsv` inside Kali.
Category membership follows Kali Rolling and the host architecture; this does
not claim every third-party security tool is available in Kali's repositories.
GUI packages still require a real display; the simulated Desktop tab does not
launch them. Kernel, hardware, and systemd-dependent features retain Docker's
normal limitations.

To upgrade an existing workstation image without rebuilding its desktop:

```bash
bash scripts/build-kali-image.sh --upgrade
```

Use the script without `--upgrade` for a clean image build. Existing containers
keep their original image: save lab work, end the session, and launch a new one
after rebuilding to use the updated tools.

## Docker setup on Windows and Mac

Install and start Docker Desktop. On Windows, enable the WSL 2 backend and
select **Linux containers** (the Kali, Ubuntu, and Samba images contain Linux).
On Mac, use the Docker Desktop installer matching Intel or Apple Silicon.
See [Docker's Windows setup](https://docs.docker.com/desktop/features/wsl/).

The following commands work unchanged in PowerShell, Command Prompt, and macOS
Terminal, with Node.js installed. Run them from the project root:

```text
npm run docker:check
npm run docker:build
npm --prefix backend install
npm --prefix frontend install
npm run build
npm start
```

The build command creates the Kali, Ubuntu, PostgreSQL, and Samba images. Samba is
needed by shared labs. The command smoke-tests each image. You can rebuild one with
`npm run docker:build:kali`, `npm run docker:build:ubuntu`, or
`npm run docker:build:samba`. Bash is not required on the host.
The backend defaults to the Docker orchestrator; ensure your `.env` files do
not override `ORCHESTRATOR_TYPE` with `dev-mock`.

Images build for the Docker engine's native CPU architecture by default:
amd64 on Intel/AMD machines and arm64 on Apple Silicon. Build locally on each
machine; a Mac arm64 image exported to an Intel Windows PC needs emulation or
an amd64 rebuild. To build amd64 explicitly, set `LAB_PLATFORM=linux/amd64`
(`$env:LAB_PLATFORM = 'linux/amd64'` in PowerShell), then run the build command.
Docker Desktop supports [architecture emulation](https://docs.docker.com/build/building/multi-platform/),
which can make large Kali builds considerably slower.

Leave `DOCKER_BIN` blank in `.env` and `backend/.env` for automatic detection.
If Docker is not found, set `DOCKER_BIN` to the full Docker executable path.
The backend also detects Docker Desktop's usual Windows and Mac locations.
Allocate enough Docker resources for the existing limits: each main lab uses
4 CPUs and 3.5 GiB RAM; a shared peer adds 2 CPUs and 2 GiB, plus Samba and the
application. End existing sessions and launch new ones after rebuilding images.


### The three Docker Desktop images (Windows + Mac)

`npm run docker:build:desktop` builds and loads both `linux/amd64` and
`linux/arm64` variants of the exact image names shown in Docker Desktop:

| Image | Contents |
| --- | --- |
| `kartikbaniwal/kali-custom:latest` | Full Kali workstation |
| `kartikbaniwal/workstation:latest` | Ubuntu 24.04 workstation |
| `kartikbaniwal/postgres:16-alpine` | Official PostgreSQL 16 Alpine base |

Enable **Use containerd for pulling and storing images** in Docker Desktop
settings before building both architectures locally. Windows still needs Linux
container mode. Intel/AMD Windows PCs and Intel Macs select `linux/amd64`;
Apple Silicon Macs and compatible ARM Windows setups select `linux/arm64`.
See [Docker's multi-platform documentation](https://docs.docker.com/build/building/multi-platform/).

The build tests each architecture before replacing its usual local image tags.
It also tags Kali as `rangeforge/kali-custom:latest` and Ubuntu as
`cyberrange/workstation-ubuntu:latest` for the backend's existing defaults.
PostgreSQL Compose deployments can continue using the official
`postgres:16-alpine`, which already supports both architectures.
Existing containers keep their original images until recreated.

The Kali build temporarily needs room for the new image alongside any old Kali
container. Stop active Kali lab sessions before rebuilding, then run the build
again if Docker Desktop reports insufficient storage during image unpacking.

For one image, use `npm run docker:build:ubuntu -- --multi-platform` (or
`docker:build:kali`, `docker:build:postgres`, `docker:build:samba`). These commands
build locally; they do not update Docker Hub. Full Kali builds on both
architectures require substantial disk space and can take a long time under
emulation.

To transfer the completed images without a registry, save them on the Mac:

```text
docker image save -o cyberlab-images.tar kartikbaniwal/kali-custom:latest kartikbaniwal/workstation:latest kartikbaniwal/postgres:16-alpine
```

Copy the archive to Windows, then run:

```text
docker image load -i cyberlab-images.tar
docker tag kartikbaniwal/kali-custom:latest rangeforge/kali-custom:latest
docker tag kartikbaniwal/workstation:latest cyberrange/workstation-ubuntu:latest
docker run --rm --platform linux/amd64 kartikbaniwal/workstation:latest uname -m
docker run --rm --platform linux/amd64 kartikbaniwal/kali-custom:latest bash -lc "command -v nmap && python3 --version"
docker run --rm --platform linux/amd64 --entrypoint postgres kartikbaniwal/postgres:16-alpine --version
```

[`docker image save`](https://docs.docker.com/reference/cli/docker/image/save/)
includes all locally available architectures by default.
Leave enough additional disk space for the large archive. The archive contains
images only; PostgreSQL data in existing volumes is transferred separately.
