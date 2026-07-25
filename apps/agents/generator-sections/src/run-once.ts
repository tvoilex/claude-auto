// One-shot JSON entry — the spawn target for the apps/api generation service. Reads a single
// JSON ComposeSmartInput arg, runs the smart pipeline ONCE (no agent, no LLM unless
// candidates>=2), and writes the SmartComposeResult as ONE JSON object to stdout. All progress
// and errors go to stderr, so stdout stays a single parseable JSON object for the caller.
//
//   tsx src/run-once.ts '{"data":"<abs path|hint>","ds":"<abs path|hint>","out":"<dir>","kind":"brochure","seed":1}'
//
// Exit code: 0 when the pipeline ran (ok:true — a quality FAIL is still ok:true, read `pass`),
// 1 when it could not run (ok:false — env/usage/spawn/timeout), 2 on a bad/missing JSON arg.
import { runSmart, type ComposeSmartInput, type SmartComposeResult } from "./tool";

const msg = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const emit = (r: Partial<SmartComposeResult> & { ok: boolean }): void => {
  process.stdout.write(JSON.stringify(r));
};

const raw = process.argv[2];
if (!raw) {
  console.error(
    'usage: tsx src/run-once.ts \'{"data":"<path|hint>","ds":"<path|hint>","out":"<dir>"}\' — prints one SmartComposeResult JSON to stdout',
  );
  process.exit(2);
}

let input: ComposeSmartInput;
try {
  input = JSON.parse(raw) as ComposeSmartInput;
} catch (e) {
  emit({ ok: false, error: `invalid JSON arg: ${msg(e)}` });
  process.exit(2);
}

try {
  // Progress on stderr, one line per stage. This is what the UI server tails to feed its SSE
  // log — stdout stays exactly one JSON object, which is the contract callers parse.
  const result = await runSmart(input, { onLog: (line) => console.error(line) });
  emit(result);
  process.exitCode = result.ok ? 0 : 1;
} catch (e) {
  // pipeline guard (e.g. missing data/ds) or an unexpected throw — surface as ok:false JSON.
  emit({ ok: false, error: msg(e) });
  process.exitCode = 1;
}
