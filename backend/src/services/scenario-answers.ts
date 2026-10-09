// Fixed commands only: pasted learner text is never executed.
export const CHECKPOINT_COMMANDS = [
  'cat identity.txt documents/daily-report.txt',
  'cat documents/failed-users.txt documents/system.txt documents/course.txt; stat -c "%a %U" documents/daily-report.txt'
];

export function normalizeOutput(value: string): string {
  return value.replace(/\r\n?/g, '\n').split('\n').map(line => line.trimEnd()).join('\n').trim();
}

export function matchesOutput(submitted: unknown, actual: string): boolean {
  return typeof submitted === 'string' && submitted.length <= 12000 &&
    normalizeOutput(actual).length > 0 && normalizeOutput(submitted) === normalizeOutput(actual);
}
