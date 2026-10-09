"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.flow = flow;
exports.currentQuestion = currentQuestion;
exports.revealHint = revealHint;
exports.submitQuestion = submitQuestion;
const linux_scenario_1 = require("../models/linux-scenario");
const scenario_answers_1 = require("./scenario-answers");
const steps = [
    ["What is your username, and which folder are you in? Work in /home/learner/lab and save your username in identity.txt. Paste your username on the first line and the full folder path on the second.", 'cat identity.txt; pwd', 'Think of two pieces of evidence: who is using the shell and where the shell is working. Save the username before reading it back. Submit output only, not the prompt.', 'test "$(cat identity.txt)" = learner && cat identity.txt && pwd'],
    ["What are the first 3 lines and the last 2 lines of handover/auth.log? Paste the first 3 lines, then the last 2. Keep any repeated lines.", 'head -n 3 handover/auth.log; tail -n 2 handover/auth.log', 'A log is ordered line by line. The beginning and end are separate views, so one event may appear twice in your combined output. Keep their order.', 'head -n 3 handover/auth.log && tail -n 2 handover/auth.log'],
    ["Prepare your files:\n1. Copy handover/notes.txt to backup/notes.txt.\n2. Copy handover/report-draft.txt to documents/daily-report.txt.\n3. Leave no old draft in documents and no scratch folder in the lab.\nPaste the text from the copied notes, followed by the report.", 'cat backup/notes.txt documents/daily-report.txt', 'Copying preserves the original; renaming changes the copied filename. Work inside the lab folder and remove only the scratch items you created. The output should contain both files, in the requested order.', 'cmp -s handover/notes.txt backup/notes.txt && test -f documents/daily-report.txt && test ! -e documents/report-draft.txt && test ! -e scratch && cat backup/notes.txt documents/daily-report.txt'],
    ["Where is verification.txt inside your lab folder? Find it and paste its path. Start the path with ./ .", 'find . -name verification.txt', 'Hidden folders start with a dot and may not appear in a normal directory listing. Search recursively from your current lab directory rather than guessing the location.', 'find . -name verification.txt'],
    ["Add a new line to documents/daily-report.txt that says Handover complete. Keep the old heading. Save the file and paste its full text.", 'cat documents/daily-report.txt', 'The editor buffer and the saved file are different. Add a new line without replacing the heading, save your edit, leave the editor, and read the file again.', 'grep -qx "Handover complete" documents/daily-report.txt && grep -qx "Daily administration report" documents/daily-report.txt && cat documents/daily-report.txt'],
    ["Which users had failed logins in handover/auth.log? Save each name once, in A–Z order, in documents/failed-users.txt. Paste those names, one per line.", 'cat documents/failed-users.txt', 'Keep only failed events, select the username field, sort the names, and remove repeated adjacent names. Save the result before submitting. Accepted logins do not belong in this list.', 'test "$(cat documents/failed-users.txt)" = "$(printf "alex\\nrobin")" && cat documents/failed-users.txt'],
    ["Make documents/daily-report.txt private. Its owner must be learner, and only the owner should be able to read or change it. Paste the permission number and owner name, separated by one space.", 'stat -c "%a %U" documents/daily-report.txt', 'Permissions have three groups: owner, group, and everyone else. Combine read and write for the owner, give no access to the other two groups, and verify ownership separately.', 'test "$(stat -c "%a %U" documents/daily-report.txt)" = "600 learner" && stat -c "%a %U" documents/daily-report.txt'],
    ["What is your kernel’s short name? The kernel is the core of the operating system. Save its name in documents/system.txt, then paste it here.", 'cat documents/system.txt', 'The kernel name differs from the hostname or distribution release. Save the short kernel name rather than a full system description; then read the saved file.', 'test "$(cat documents/system.txt)" = Linux && cat documents/system.txt'],
    ["Start a practice process in the background, then stop it. Add Stopped my practice process to the end of your report. Paste the report’s last line. This question checks your saved note.", 'tail -n 1 documents/daily-report.txt', 'A background process returns control to the shell. Keep its PID so you stop only your own process. Append your note after stopping it; do not overwrite your earlier report. This checkpoint grades the saved note.', 'test "$(tail -n 1 documents/daily-report.txt)" = "Stopped my practice process" && tail -n 1 documents/daily-report.txt'],
    ["Start a local web server for the handover folder on port 8765. Download notes.txt from it into documents/network.txt, then stop the server. Paste the text from the downloaded file.", 'cat documents/network.txt', 'Use the loopback address so the request stays inside your container. The web server must run while you retrieve the file. Save the response body, not the request command or HTTP progress meter.', 'cmp -s handover/notes.txt documents/network.txt && cat documents/network.txt'],
    ["Create a variable named COURSE with the value linux-fundamentals. Make it available to programs started by your shell. Save its value in documents/course.txt and paste it here.", 'cat documents/course.txt', 'A variable has a name and a value. Expand the variable when saving it, rather than writing its name literally. Check the saved file after redirection.', 'test "$(cat documents/course.txt)" = linux-fundamentals && cat documents/course.txt'],
    ["Back up your latest report and notes in a compressed file named backup/handover.tar.gz. Restore the files into the restore folder. Paste the full text from restore/documents/daily-report.txt. Keep your earlier work intact.", 'cat restore/documents/daily-report.txt', 'Create the archive after all report edits. Restoring into a separate directory lets you compare the restored copy with the current original. An older backup will not include your latest changes.', 'cat restore/documents/daily-report.txt'],
    ["Open the verification.txt file you found earlier. What flag does it contain? Paste only the flag.", 'cat .archive/verification.txt', 'Use the file you discovered in the search exercise. Copy only the complete token, including its braces. A token from another session will not work.', 'cat .archive/verification.txt']
];
function flow(session) {
    return session.scenarioFlow ||= { current: 0, attempts: 0, hintSeen: false, solutionVisible: false };
}
function currentQuestion(session) {
    const state = flow(session);
    const step = steps[state.current];
    return { ...state, total: steps.length, completedObjectives: session.completedObjectives,
        question: step ? { title: linux_scenario_1.LINUX_SCENARIO.missions[state.current].title, prompt: step[0], outputCommand: step[1],
            hint: state.hintSeen ? step[2] : undefined,
            solution: state.solutionVisible ? `${linux_scenario_1.LINUX_SCENARIO.missions[state.current].detail}\n\n${linux_scenario_1.LINUX_SCENARIO.missions[state.current].commands}\n\nSubmit output from:\n${step[1]}` : undefined } : null };
}
function revealHint(session) {
    const state = flow(session);
    if (state.current >= steps.length || state.attempts < 2)
        throw new Error('The hint unlocks after two incorrect submissions on this question.');
    state.hintSeen = true;
    return currentQuestion(session);
}
async function submitQuestion(session, index, answer, run) {
    const state = flow(session);
    if (!Number.isInteger(index) || index !== state.current || !steps[state.current])
        throw new Error('Submit the current question first.');
    if (typeof answer !== 'string' || !answer.trim() || answer.length > 12000)
        throw new Error('Paste terminal output, up to 12,000 characters.');
    const result = await run(session, steps[state.current][3]);
    let accepted = result.exitCode === 0 && (0, scenario_answers_1.matchesOutput)(answer, result.stdout);
    if (state.current >= 11) {
        const check = await run(session, 'python3 /usr/local/lib/linux-fundamentals-check.py');
        if (check.exitCode !== 0)
            throw new Error('The lab checker is unavailable. Retry; this does not count as an incorrect attempt.');
        const progress = JSON.parse(check.stdout);
        accepted = accepted && progress.completedObjectives.includes(0) && progress.completedObjectives.includes(1);
    }
    if (state.current === 12)
        accepted = accepted && answer.trim() === session.dynamicFlag;
    if (accepted) {
        state.current++;
        state.attempts = 0;
        state.hintSeen = false;
        state.solutionVisible = false;
        session.completedObjectives = state.current >= 12 ? [0, 1] : state.current >= 5 ? [0] : [];
    }
    else {
        state.attempts++;
        if (state.hintSeen)
            state.solutionVisible = true;
    }
    return { ...currentQuestion(session), accepted, message: accepted ? 'Correct. Next question unlocked.' : 'Not passed yet. Check your saved work and paste only the requested output.' };
}
