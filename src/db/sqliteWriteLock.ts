/** Serializes SQLite writes — expo-sqlite rejects nested withTransactionAsync on one connection. */
let writeChain: Promise<unknown> = Promise.resolve();
/** >0 while a queued write is running. Nested enqueue runs inline instead of deadlocking on the same chain. */
let writeDepth = 0;

export function enqueueSqliteWrite<T>(fn: () => Promise<T>): Promise<T> {
  if (writeDepth > 0) return fn();

  const run = writeChain.then(async () => {
    writeDepth += 1;
    try {
      return await fn();
    } finally {
      writeDepth -= 1;
    }
  });
  writeChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}
