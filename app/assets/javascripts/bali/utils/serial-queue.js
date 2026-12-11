// Runs the tasks of one key one at a time, in the order they were queued. A drop is saved with
// the position the item had when it landed; two saves in flight at once reach the server in any
// order, and the one that lands last was computed against a list the other had already changed.
//
// The state lives in the module, not in a controller: SortableJS fires onEnd on the instance of
// the list the item LEFT, so two columns of one board are two instances that must share a queue.
const tails = new Map()

// A task that fails settles the promise it returns and nothing else: the next one still runs.
export function enqueue (key, task) {
  const run = (tails.get(key) ?? Promise.resolve()).then(task)
  const tail = run.catch(() => {})

  tails.set(key, tail)
  // An older tail settling must not drop the entry of a newer one: the Map would then let two
  // chains of one key run side by side.
  tail.then(() => { if (tails.get(key) === tail) tails.delete(key) })

  return run
}

// Keys with a chain still running (exposed for tests): a finished chain leaves the Map, so an
// object key (a list element) does not outlive its element.
export function pendingCount () {
  return tails.size
}
