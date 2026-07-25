// Usage accounting. No budget ceiling does not mean no numbers.
//
// The question this exists to answer is the plan's own: does the image lane cost 20× the text lane?
// You find that out before it is a surprise, or you find it out on an invoice. Every model call
// reports through a LangChain callback attached at construction, so nothing has to remember to
// measure — and the per-node label comes from an async-local scope, which is the only thing that
// works when six lane workers run concurrently.
import { AsyncLocalStorage } from "node:async_hooks";
import type { BaseCallbackHandler } from "@langchain/core/callbacks/base";
import type { ModelRole } from "./config";

export interface UsageTotals {
  tokens: number;
  costUsd: number | null;
  /** Which part of the run spent them. */
  byNode: Record<string, number>;
  visionCalls: number;
  /** Calls, so a big number can be read as "many small" vs "few huge". */
  calls: number;
  inputTokens: number;
  outputTokens: number;
}

class UsageCollector {
  readonly totals: UsageTotals = { tokens: 0, costUsd: null, byNode: {}, visionCalls: 0, calls: 0, inputTokens: 0, outputTokens: 0 };

  record(node: string, input: number, output: number): void {
    this.totals.calls += 1;
    this.totals.inputTokens += input;
    this.totals.outputTokens += output;
    this.totals.tokens += input + output;
    this.totals.byNode[node] = (this.totals.byNode[node] ?? 0) + input + output;
  }

  vision(): void {
    this.totals.visionCalls += 1;
  }
}

const collectorStore = new AsyncLocalStorage<UsageCollector>();
const nodeStore = new AsyncLocalStorage<string>();

/** Collect usage for everything `fn` does. Returns the totals alongside fn's value. */
export async function withUsage<T>(fn: () => Promise<T>): Promise<{ value: T; usage: UsageTotals }> {
  const collector = new UsageCollector();
  const value = await collectorStore.run(collector, fn);
  return { value, usage: collector.totals };
}

/** Label everything `fn` spends. Nested labels win, so a lane worker attributes to itself. */
export function underNode<T>(node: string, fn: () => Promise<T>): Promise<T> {
  return nodeStore.run(node, fn);
}

/** One vision call happened. Counted separately because its cost profile is nothing like text. */
export function recordVisionCall(): void {
  collectorStore.getStore()?.vision();
}

/** Pull token counts out of whatever shape the provider used. */
function tokensOf(output: unknown): { input: number; output: number } {
  const llm = output as {
    llmOutput?: { tokenUsage?: { promptTokens?: number; completionTokens?: number }; usage?: { input_tokens?: number; output_tokens?: number } };
    generations?: { message?: { usage_metadata?: { input_tokens?: number; output_tokens?: number } } }[][];
  };
  const usage = llm?.llmOutput?.tokenUsage;
  if (usage) return { input: usage.promptTokens ?? 0, output: usage.completionTokens ?? 0 };
  const anthropic = llm?.llmOutput?.usage;
  if (anthropic) return { input: anthropic.input_tokens ?? 0, output: anthropic.output_tokens ?? 0 };
  const meta = llm?.generations?.[0]?.[0]?.message?.usage_metadata;
  if (meta) return { input: meta.input_tokens ?? 0, output: meta.output_tokens ?? 0 };
  return { input: 0, output: 0 };
}

/** The handler makeModel attaches to every model it builds. */
export function usageHandler(role: ModelRole | "default"): BaseCallbackHandler {
  return {
    name: "usage-accounting",
    ignoreLLM: false,
    ignoreChain: true,
    ignoreAgent: true,
    ignoreRetriever: true,
    ignoreCustomEvent: true,
    awaitHandlers: false,
    raiseError: false,
    handleLLMEnd(output: unknown) {
      const collector = collectorStore.getStore();
      if (!collector) return;
      const { input, output: out } = tokensOf(output);
      collector.record(nodeStore.getStore() ?? role, input, out);
    },
  } as unknown as BaseCallbackHandler;
}

/** A one-line summary for the log and the report. */
export function describeUsage(usage: UsageTotals): string {
  if (!usage.calls) return "usage: no model calls (keyless run)";
  const byNode = Object.entries(usage.byNode)
    .sort((a, b) => b[1] - a[1])
    .map(([node, tokens]) => `${node} ${tokens}`)
    .join(" · ");
  return `usage: ${usage.tokens} tokens over ${usage.calls} call(s)${usage.visionCalls ? `, ${usage.visionCalls} vision` : ""} — ${byNode}`;
}
