const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { DockerDriver } = require('../dist/drivers/docker.driver');
const { currentQuestion, submitQuestion } = require('../dist/services/scenario-flow');

test('Linux scenario validates real saved work and preserves it on reconnect', { skip: process.env.RUN_DOCKER_TESTS !== '1' }, async () => {
  const driver = new DockerDriver();
  const session = { id: randomUUID(), labId: 'linux', os: 'Kali Linux', dynamicFlag: 'RANGE{scenario-test}', completedObjectives: [] };
  const run = async command => {
    const result = await driver.executeCommand(session, command);
    assert.equal(result.exitCode, 0, result.stdout);
    return result.stdout;
  };
  const check = async () => JSON.parse(await run('python3 /usr/local/lib/linux-fundamentals-check.py'));
  try {
    await driver.provisionSession(session);
    assert.deepEqual((await check()).completedObjectives, []);
    assert.equal((await run('cat .archive/verification.txt')).trim(), session.dynamicFlag);
    await run(`set -e
whoami > identity.txt
mkdir -p documents backup scratch
cp handover/notes.txt backup/notes.txt
cp handover/report-draft.txt documents/report-draft.txt
mv documents/report-draft.txt documents/daily-report.txt
printf 'Handover complete\\n' >> documents/daily-report.txt
printf 'Stopped my practice process\\n' >> documents/daily-report.txt
touch scratch/practice.txt
rm scratch/practice.txt
rmdir scratch
grep failed handover/auth.log | cut -d ' ' -f 3 | sort | uniq > documents/failed-users.txt
sudo chown learner:learner documents/daily-report.txt
chmod 600 documents/daily-report.txt
uname -s > documents/system.txt
python3 -m http.server 8765 --bind 127.0.0.1 --directory handover >/tmp/scenario-test-http.log 2>&1 &
web_pid=$!
trap 'kill "$web_pid"' EXIT
curl --retry 5 --retry-connrefused --retry-delay 1 http://127.0.0.1:8765/notes.txt > documents/network.txt
export COURSE=linux-fundamentals
echo "$COURSE" > documents/course.txt
tar -cf backup/handover.tar documents/daily-report.txt backup/notes.txt
gzip backup/handover.tar
cp backup/handover.tar.gz backup/restore.tar.gz
gunzip backup/restore.tar.gz
mkdir -p restore
tar -xf backup/restore.tar -C restore`);
    assert.deepEqual((await check()).completedObjectives, [0, 1]);
    await driver.provisionSession(session);
    assert.deepEqual((await check()).completedObjectives, [0, 1]);
    for (let index = 0; index < 13; index++) {
      const question = currentQuestion(session).question;
      const answer = await run(question.outputCommand);
      const result = await submitQuestion(session, index, answer, (s, cmd) => driver.executeCommand(s, cmd));
      assert.equal(result.accepted, true, `Question ${index + 1} should pass with real output`);
      assert.equal(result.current, index + 1);
    }
    assert.equal(currentQuestion(session).question, null);
    await run('chmod 644 documents/daily-report.txt');
    assert.deepEqual((await check()).completedObjectives, [0]);
    await run('chmod 600 documents/daily-report.txt; printf changed >> documents/daily-report.txt');
    assert.deepEqual((await check()).completedObjectives, [0]);
  } finally {
    await driver.terminateSession(session);
  }
});
