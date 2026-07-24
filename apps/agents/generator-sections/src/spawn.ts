import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { STAGE_TIMEOUT_MS } from "./config";

const execFileAsync = promisify(execFile);

export interface SpawnResult {
  /** Process exit code; null when it never ran (spawn failure) or was killed. */
  code: number | null;
  stdout: string;
  stderr: string;
  secs: number;
  timedOut: boolean;
  /** Set only for spawn-level problems (ENOENT, kill) — a nonzero exit is NOT an error here. */
  error?: string;
}

/** Spawn a v4 skill script (or any node script) and classify the outcome without throwing —
 * the same discipline as the sibling agent's runPipeline: exit codes are results, only
 * spawn/timeout problems are errors. */
export async function runNode(
  script: string,
  args: string[],
  opts: { timeoutMs?: number; cwd?: string } = {},
): Promise<SpawnResult> {
  const t0 = Date.now();
  const timeout = opts.timeoutMs ?? STAGE_TIMEOUT_MS;
  const done = (partial: Partial<SpawnResult>): SpawnResult => ({
    code: null,
    stdout: "",
    stderr: "",
    timedOut: false,
    ...partial,
    secs: +((Date.now() - t0) / 1000).toFixed(2),
  });
  try {
    const { stdout, stderr } = await execFileAsync(process.execPath, [script, ...args], {
      cwd: opts.cwd,
      timeout,
      maxBuffer: 64 * 1024 * 1024,
    });
    return done({ code: 0, stdout, stderr });
  } catch (e) {
    const err = e as NodeJS.ErrnoException & {
      code?: number | string;
      killed?: boolean;
      signal?: string;
      stdout?: string;
      stderr?: string;
    };
    const stdout = err.stdout ?? "";
    const stderr = err.stderr ?? "";
    if (err.killed || err.signal) {
      return done({
        stdout,
        stderr,
        timedOut: true,
        error: `timed out after ${timeout / 1000}s and was killed (${err.signal ?? "signal"})`,
      });
    }
    if (typeof err.code !== "number") {
      return done({ stdout, stderr, error: `failed to spawn: ${err.message ?? String(err)}` });
    }
    return done({ code: err.code, stdout, stderr });
  }
}
