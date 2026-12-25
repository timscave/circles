/** The simulation in a worker of its own, which there is while the picture is on the screen. */
import { createHost, type HostIn, type HostOut } from "./host";
import { scheduler } from "./schedule";
import { createSim } from "./sim";

/** The worker's own `self`: the types of the page are those of a window. */
interface WorkerScope {
  postMessage(msg: HostOut, transfer: Transferable[]): void;
  onmessage: ((event: MessageEvent<HostIn>) => void) | null;
}

const scope = self as unknown as WorkerScope;
const handle = createHost({
  createSim,
  now: () => performance.now(),
  schedule: scheduler().schedule,
  post: (msg, transfer) => scope.postMessage(msg, transfer),
});
scope.onmessage = (event) => handle(event.data);
