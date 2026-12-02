import test from 'node:test';
import assert from 'node:assert/strict';
import { createSerialTaskQueue } from '../src/utils/serialTaskQueue.js';

test('persistence operations run in FIFO order and whenIdle waits for the full queue', async () => {
  const queue = createSerialTaskQueue();
  const events = [];
  let releaseFirst;
  const firstGate = new Promise(resolve => { releaseFirst = resolve; });

  const first = queue.enqueue(async () => {
    events.push('first:start');
    await firstGate;
    events.push('first:end');
    return 'first-result';
  });
  const second = queue.enqueue(async () => {
    events.push('second');
    return 'second-result';
  });
  const third = queue.enqueue(async () => {
    events.push('third');
    return 'third-result';
  });

  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(events, ['first:start']);
  assert.equal(queue.pending, 3);

  let idleResolved = false;
  const idle = queue.whenIdle().then(() => { idleResolved = true; });
  releaseFirst();

  assert.deepEqual(await Promise.all([first, second, third]), [
    'first-result', 'second-result', 'third-result'
  ]);
  await idle;
  assert.deepEqual(events, ['first:start', 'first:end', 'second', 'third']);
  assert.equal(idleResolved, true);
  assert.equal(queue.pending, 0);
});

test('a failed persistence task does not block the next recovery write', async () => {
  const queue = createSerialTaskQueue();
  const events = [];
  const failed = queue.enqueue(async () => {
    events.push('word-save');
    throw new Error('simulated DOCX write failure');
  });
  const recovery = queue.enqueue(async () => {
    events.push('recovery-draft');
    return true;
  });

  await assert.rejects(failed, /simulated DOCX write failure/);
  assert.equal(await recovery, true);
  await queue.whenIdle();
  assert.deepEqual(events, ['word-save', 'recovery-draft']);
  assert.equal(queue.pending, 0);
});

test('invalid queue tasks fail without corrupting subsequent operations', async () => {
  const queue = createSerialTaskQueue();
  await assert.rejects(queue.enqueue(null), /must be a function/);
  assert.equal(await queue.enqueue(() => 42), 42);
  await queue.whenIdle();
  assert.equal(queue.pending, 0);
});
