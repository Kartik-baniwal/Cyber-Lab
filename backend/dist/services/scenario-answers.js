"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CHECKPOINT_COMMANDS = void 0;
exports.normalizeOutput = normalizeOutput;
exports.matchesOutput = matchesOutput;
// Fixed commands only: pasted learner text is never executed.
exports.CHECKPOINT_COMMANDS = [
    'cat identity.txt documents/daily-report.txt',
    'cat documents/failed-users.txt documents/system.txt documents/course.txt; stat -c "%a %U" documents/daily-report.txt'
];
function normalizeOutput(value) {
    return value.replace(/\r\n?/g, '\n').split('\n').map(line => line.trimEnd()).join('\n').trim();
}
function matchesOutput(submitted, actual) {
    return typeof submitted === 'string' && submitted.length <= 12000 &&
        normalizeOutput(actual).length > 0 && normalizeOutput(submitted) === normalizeOutput(actual);
}
