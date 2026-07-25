// The structured event channel: file descriptor 3.
//
// A run has three outputs already, each with a contract: stdout carries exactly ONE JSON report,
// stderr carries lines a human reads, and agent.jsonl is the durable record. A live consumer — the
// UI's timeline — needs the same records as agent.jsonl but WHILE the run happens, and none of the
// three will do: stdout must stay a single object, stderr must stay readable, and the JSONL file is
// only bound once the artifact directory exists.
//
// So a fourth: fd 3, opened by whoever spawns us. `{stdio: ["ignore","pipe","pipe","pipe"]}` and the
// parent reads newline-delimited JSON. When nobody opened it — every CLI invocation — the first write
// fails with EBADF and the channel closes itself for good, costing one failed syscall per process.
//
// Not a socket, not a port, not a log file to tail: the pipe already exists between parent and child,
// and it closes when the run does.
import { writeSync } from "node:fs";

const FD = 3;
let open = true;

/** Forward one record. Silent and permanently off when fd 3 is not a pipe. */
export function forwardEvent(record: unknown): void {
  if (!open) return;
  try {
    writeSync(FD, `${JSON.stringify(record)}\n`);
  } catch {
    // EBADF (no fd 3), EPIPE (the reader left), or an unserializable record. Never retried, and
    // never allowed to affect the run: this channel is an observer.
    open = false;
  }
}

/** Whether the channel is still believed to be live. For tests and diagnostics. */
export const eventChannelOpen = (): boolean => open;
