// Serialize local persistence operations so recovery metadata cannot race a DOCX write.
export function createSerialTaskQueue() {
  let tail = Promise.resolve();
  let pending = 0;

  function enqueue(task) {
    if (typeof task !== 'function') {
      return Promise.reject(new TypeError('A persistence task must be a function.'));
    }
    pending += 1;
    const operation = tail.then(task, task);
    const settle = () => { pending -= 1; };
    tail = operation.then(settle, settle);
    return operation;
  }

  return {
    enqueue,
    whenIdle: () => tail,
    get pending() { return pending; }
  };
}
