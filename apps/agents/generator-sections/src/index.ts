// Public entry bundled to dist/index.js (tsup) and imported by apps/api via dynamic import.
// - runSmart / composeSmart: the deterministic, keyless compose core (smoke, run-once, the tool).
// - runAgent: the LLM-driven ReAct entry the API generation flow uses (needs an API key).
export { runSmart, composeSmart, type ComposeSmartInput, type RunSmartOptions } from "./tool";
export { runAgent, type RunAgentOptions } from "./run-agent";
export type { SmartComposeResult } from "./pipeline";
export type { ComposeReport } from "./report";
