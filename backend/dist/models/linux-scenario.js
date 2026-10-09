"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LINUX_CHECK = exports.LINUX_SETUP = exports.LINUX_GUIDE = exports.LINUX_SCENARIO = void 0;
exports.LINUX_SCENARIO = {
    title: 'Your first day as a Linux administrator',
    story: 'You are a junior administrator at Northstar Labs. Prepare your workstation, organize a handover folder, investigate a short log, and deliver a verified backup to your supervisor.',
    duration: '60–90 minutes, at your own pace',
    instructions: 'Start in /home/learner/lab. Work through the missions in order in the Terminal tab. Commands run inside your Kali container. Use Check my work to validate saved files; reading or typing a command alone does not prove completion. Optional exploration commands do not need to be submitted.',
    missions: [
        { title: '1. Meet your workstation', detail: 'whoami prints your username; id shows user and group IDs; pwd prints your directory; ls lists files; cd changes directory. Save your identity for the handover.', commands: 'cd /home/learner/lab\nwhoami > identity.txt\nid\npwd\nls -la\ncat README.txt' },
        { title: '2. Read the handover', detail: 'cat prints a file, less lets you browse (q exits), and head/tail show its beginning/end. Read instructions before editing the supplied files.', commands: 'cat handover/instructions.txt\nless handover/notes.txt\nhead -n 3 handover/auth.log\ntail -n 2 handover/auth.log' },
        { title: '3. Organize files and practise safe cleanup', detail: 'mkdir creates folders, cp copies, mv moves or renames, touch creates an empty file, rm removes a file, and rmdir removes an empty directory. Remove only the scratch files you create here.', commands: 'mkdir -p documents backup scratch\ncp handover/notes.txt backup/notes.txt\ncp handover/report-draft.txt documents/report-draft.txt\nmv documents/report-draft.txt documents/daily-report.txt\ntouch scratch/practice.txt\nrm scratch/practice.txt\nrmdir scratch' },
        { title: '4. Find the verification clue', detail: 'grep searches text; find locates files, including hidden ones; which locates a command; file identifies file content. Dot means the current directory; .. means its parent; ~ means your home.', commands: 'grep FLAG_LOCATION handover/notes.txt\nfind . -name verification.txt\nwhich bash\nfile handover/auth.log' },
        { title: '5. Edit your daily report', detail: 'Open the report in nano. Add the exact line Handover complete, then save with Ctrl+O, Enter and exit with Ctrl+X. Keep the existing report heading.', commands: 'nano documents/daily-report.txt\ncat documents/daily-report.txt' },
        { title: '6. Summarize log events', detail: 'A pipe | sends output into another command. > replaces a file; >> appends. grep filters, cut selects fields, sort orders lines, uniq removes adjacent duplicates, and wc counts lines.', commands: 'grep failed handover/auth.log | cut -d " " -f 3 | sort | uniq > documents/failed-users.txt\nwc -l documents/failed-users.txt\ncat documents/failed-users.txt' },
        { title: '7. Protect the report', detail: 'chmod 600 gives only the owner read/write access. groups lists your groups; sudo runs a command as administrator; chown sets file ownership. Change only your practice report.', commands: 'groups\nsudo chown learner:learner documents/daily-report.txt\nchmod 600 documents/daily-report.txt\nls -l documents/daily-report.txt' },
        { title: '8. Record system information', detail: 'uname identifies the kernel (shared with Docker); hostname names the container; date shows time; df reports disk space; du measures a folder; free reports memory.', commands: 'uname -s > documents/system.txt\nhostname\ndate\ndf -h .\ndu -sh handover\nfree -h' },
        { title: '9. Manage a practice process', detail: 'ps lists processes; top is interactive (q exits); kill sends a signal. Start your own harmless sleep process and stop that PID. $! is the last background process ID; do not stop other processes.', commands: 'sleep 300 &\npractice_pid=$!\nps -p "$practice_pid"\nkill "$practice_pid"\nprintf "Stopped my practice process\\n" >> documents/daily-report.txt\ntop' },
        { title: '10. Inspect local networking', detail: 'ip shows interfaces; ping checks reachability; ss lists sockets; curl retrieves an HTTP response. Keep this exercise local to your container. Stop the temporary web server afterwards.', commands: 'ip -brief addr\nping -c 2 127.0.0.1\nss -tuln\npython3 -m http.server 8765 --bind 127.0.0.1 --directory handover > /tmp/fundamentals-http.log 2>&1 &\nweb_pid=$!\ncurl --retry 5 --retry-connrefused --retry-delay 1 http://127.0.0.1:8765/notes.txt > documents/network.txt\nkill "$web_pid"' },
        { title: '11. Use shell variables and help', detail: 'export makes a variable available to child processes; echo prints it. history lists commands and clear clears the display. help documents shell builtins, man opens a manual (q exits), and --help explains command options. * matches filenames; < reads input from a file.', commands: 'export COURSE=linux-fundamentals\necho "$COURSE" > documents/course.txt\nwc -l < handover/auth.log\nls handover/*.txt\nhelp cd\nls --help\nman chmod\nhistory\nclear' },
        { title: '12. Create and restore a backup', detail: 'tar groups files, gzip compresses, and gunzip decompresses. Back up the report after editing and securing it, then restore it into a separate folder to verify the backup.', commands: 'tar -cf backup/handover.tar documents/daily-report.txt backup/notes.txt\ngzip backup/handover.tar\ncp backup/handover.tar.gz backup/restore.tar.gz\ngunzip backup/restore.tar.gz\nmkdir -p restore\ntar -xf backup/restore.tar -C restore\ncat restore/documents/daily-report.txt' },
        { title: '13. Verify and submit', detail: 'Click Check my work below, or run the terminal checker. Fix each pending item. After both practical checkpoints pass, read the hidden verification file and submit its contents using the flag form.', commands: 'python3 /usr/local/lib/linux-fundamentals-check.py\ncat .archive/verification.txt' }
    ]
};
exports.LINUX_GUIDE = [exports.LINUX_SCENARIO.title, exports.LINUX_SCENARIO.story, exports.LINUX_SCENARIO.instructions,
    ...exports.LINUX_SCENARIO.missions.map(m => `${m.title}\n${m.detail}\n\n${m.commands}`)].join('\n\n');
// Applied to each container's writable layer, never to the Kali image.
exports.LINUX_SETUP = String.raw `
import os, pathlib, pwd, json, sys
base = pathlib.Path('/home/learner/lab')
marker = pathlib.Path('/var/lib/cyber-lab/linux-fundamentals-v1')
if marker.exists(): sys.exit(0)
guide, checker = json.loads(sys.argv[1])
files = {
 'README.txt': guide,
 'handover/instructions.txt': 'Welcome to Northstar Labs. Follow README.txt, preserve the handover originals, and prepare your report and backup.\n',
 'handover/notes.txt': 'Team: Operations\nBackup the original notes without edits.\nFLAG_LOCATION=.archive/verification.txt\n',
 'handover/report-draft.txt': 'Daily administration report\n',
 'handover/auth.log': '09:00 failed alex\n09:01 accepted sam\n09:02 failed robin\n09:03 failed alex\n',
 '.archive/verification.txt': pathlib.Path('/root/flag.txt').read_text()
}
learner = pwd.getpwnam('learner')
for relative, content in files.items():
 p = base / relative
 p.parent.mkdir(parents=True, exist_ok=True)
 if not p.exists(): p.write_text(content)
for root, dirs, names in os.walk(base):
 for p in [pathlib.Path(root)] + [pathlib.Path(root)/n for n in names]:
  os.chown(p, learner.pw_uid, learner.pw_gid)
check = pathlib.Path('/usr/local/lib/linux-fundamentals-check.py')
check.write_text(checker)
check.chmod(0o644)
marker.parent.mkdir(parents=True, exist_ok=True)
marker.touch()
`;
exports.LINUX_CHECK = String.raw `
import pathlib, json, stat, tarfile
b = pathlib.Path('/home/learner/lab')
def read(name):
 try: return (b/name).read_text()
 except (OSError, UnicodeError): return ''
report = read('documents/daily-report.txt')
try:
 secured = stat.S_IMODE((b/'documents/daily-report.txt').stat().st_mode) == 0o600 and (b/'documents/daily-report.txt').owner() == 'learner'
except OSError: secured = False
try:
 with tarfile.open(b/'backup/handover.tar.gz') as archive:
  saved = archive.extractfile('documents/daily-report.txt').read().decode()
 archive_ok = bool(report) and saved == report and read('restore/documents/daily-report.txt') == report
except Exception: archive_ok = False
checks = [
 ('Save your username to identity.txt', read('identity.txt').strip() == 'learner', 0),
 ('Back up the original handover notes', read('backup/notes.txt') == 'Team: Operations\nBackup the original notes without edits.\nFLAG_LOCATION=.archive/verification.txt\n', 0),
 ('Rename and edit the daily report', 'Daily administration report' in report and 'Handover complete' in report.splitlines() and not (b/'documents/report-draft.txt').exists(), 0),
 ('Remove your scratch folder', not (b/'scratch').exists(), 0),
 ('Save the two unique failed users', read('documents/failed-users.txt') == 'alex\nrobin\n', 1),
 ('Secure the report with mode 600 and learner ownership', secured, 1),
 ('Save Linux system information', read('documents/system.txt').strip() == 'Linux', 1),
 ('Save the local HTTP response', read('documents/network.txt') == read('backup/notes.txt') and bool(read('documents/network.txt')), 1),
 ('Save your course variable', read('documents/course.txt').strip() == 'linux-fundamentals', 1),
 ('Create and verify a restored backup', archive_ok, 1)
]
print(json.dumps({'checks': [{'task': t, 'passed': bool(ok)} for t, ok, g in checks], 'completedObjectives': [g for g in (0,1) if all(ok for t,ok,group in checks if group == g)]}))
`;
