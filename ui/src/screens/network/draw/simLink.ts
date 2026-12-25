/**
 * The page's end of the simulation: a worker, which is made with the picture and ended with it. Where
 * none can be made, the same runs in the page, at the same pace.
 */
import { createHost, type HostIn, type HostOut } from "./host";
import { scheduler } from "./schedule";
import { createSim } from "./sim";
import SimWorker from "./sim.worker?worker";

export interface SimLink {
  post(msg: HostIn, transfer?: Transferable[]): void;
  /** Nothing of it runs after this. */
  end(): void;
}

function inPage(hear: (msg: HostOut) => void): SimLink {
  const { schedule, stop } = scheduler();
  const post = createHost({
    createSim,
    now: () => performance.now(),
    schedule,
    post: (msg) => schedule(() => hear(msg), 0),
  });
  return { post, end: stop };
}

export function startSim(hear: (msg: HostOut) => void): SimLink {
  let worker: Worker;
  try {
    worker = new SimWorker();
  } catch {
    return inPage(hear);
  }
  /** Kept until the worker first answers: one that does not start is replaced, and told this again. */
  let first: HostIn | undefined;
  let hasAnswered = false;
  let instead: SimLink | undefined;
  worker.onmessage = ({ data }: MessageEvent<HostOut>) => {
    hasAnswered = true;
    first = undefined;
    hear(data);
  };
  worker.onerror = () => {
    if (hasAnswered || instead) return;
    worker.terminate();
    instead = inPage(hear);
    if (first) instead.post(first);
  };
  return {
    post(msg, transfer = []) {
      if (instead) return instead.post(msg);
      if (msg.t === "init" && !hasAnswered) first = msg;
      worker.postMessage(msg, transfer);
    },
    end() {
      worker.onmessage = null;
      worker.terminate();
      instead?.end();
    },
  };
}
