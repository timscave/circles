/**
 * How `host.ts` waits, in the worker and in the page. A wait of 0 is a message through a channel: it
 * comes after the messages that wait already, and without the 4 ms a timer inside a timer is held to.
 */
export interface Scheduler {
  schedule(fn: () => void, ms: number): void;
  /** Forgets every wait. */
  stop(): void;
}

export function scheduler(): Scheduler {
  const channel = new MessageChannel();
  const soon: (() => void)[] = [];
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let isStopped = false;
  channel.port1.onmessage = () => {
    const fn = soon.shift();
    if (fn && !isStopped) fn();
  };
  return {
    schedule(fn, ms) {
      if (isStopped) return;
      if (ms <= 0) {
        soon.push(fn);
        channel.port2.postMessage(0);
        return;
      }
      const timer = setTimeout(() => {
        timers.delete(timer);
        if (!isStopped) fn();
      }, ms);
      timers.add(timer);
    },
    stop() {
      isStopped = true;
      soon.length = 0;
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      channel.port1.close();
      channel.port2.close();
    },
  };
}
