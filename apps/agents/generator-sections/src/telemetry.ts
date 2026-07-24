import { CallbackHandler } from "@langfuse/langchain";
import { LangfuseSpanProcessor } from "@langfuse/otel";
import { getActiveTraceId, propagateAttributes, startActiveObservation } from "@langfuse/tracing";
import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node";

// Langfuse tracing, mirrored from apps/api/src/modules/generation/agent/lib/telemetry.ts so
// this agent's traces land in the same Langfuse project with the same conventions. Opt-in:
// everything is a no-op unless LANGFUSE_PUBLIC_KEY + LANGFUSE_SECRET_KEY are set. One trace per
// CLI run (traceJob); every LangChain run reports through the shared CallbackHandler and nests
// under the active trace via OTel context propagation.

let initialized = false;
let processor: LangfuseSpanProcessor | undefined;
let handler: CallbackHandler | undefined;

export function telemetryEnabled(): boolean {
  return Boolean(process.env.LANGFUSE_PUBLIC_KEY && process.env.LANGFUSE_SECRET_KEY);
}

/** Spans must stay under Langfuse's event-size limit; same whole-blob masking as apps/api
 * (nothing here ships base64 today, but the tool report is unbounded text). */
const DATA_URI = /data:[\w/+.-]+;base64,[A-Za-z0-9+/=]+/g;
const BARE_BASE64 = /[A-Za-z0-9+/=]{4096,}/g;
function maskLargeBlobs(data: unknown): unknown {
  if (typeof data !== "string") return data;
  return data
    .replace(DATA_URI, (uri) => (uri.length > 4096 ? `[data-uri image masked, ${uri.length} chars]` : uri))
    .replace(BARE_BASE64, (blob) => `${blob.slice(0, 48)}…[base64 truncated, ${blob.length} chars]`);
}

/** Idempotent. Keys come from LANGFUSE_PUBLIC_KEY / LANGFUSE_SECRET_KEY / LANGFUSE_BASE_URL,
 * loaded by config.ts's dotenv call. Returns "enabled". */
export function initTelemetry(): boolean {
  if (initialized) return processor !== undefined;
  initialized = true;
  if (!telemetryEnabled()) return false;
  processor = new LangfuseSpanProcessor({
    environment: process.env.LANGFUSE_TRACING_ENVIRONMENT ?? process.env.NODE_ENV ?? "development",
    mask: ({ data }) => maskLargeBlobs(data),
  });
  new NodeTracerProvider({ spanProcessors: [processor] }).register();
  handler = new CallbackHandler();
  return true;
}

/** Callbacks for a LangChain `.invoke()/.stream()` config; undefined when tracing is off. */
export function langchainCallbacks(): CallbackHandler[] | undefined {
  initTelemetry();
  return handler ? [handler] : undefined;
}

export interface JobTraceAttrs {
  sessionId?: string;
  userId?: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
  input?: unknown;
  /** Receives the Langfuse trace id once the root span opens. */
  onTraceId?: (traceId: string) => void;
}

/** propagateAttributes only accepts string values ≤200 chars — coerce and clamp. */
function toStringMetadata(metadata?: Record<string, unknown>): Record<string, string> | undefined {
  if (!metadata) return undefined;
  return Object.fromEntries(
    Object.entries(metadata).map(([key, value]) => [
      key,
      (typeof value === "string" ? value : JSON.stringify(value)).slice(0, 200),
    ]),
  );
}

/** Run `fn` under a root trace; the return value becomes the trace output, errors are recorded
 * and re-thrown. No-op passthrough when tracing is off. */
export async function traceJob<T>(name: string, attrs: JobTraceAttrs, fn: () => Promise<T>): Promise<T> {
  if (!initTelemetry()) return fn();
  const { input, sessionId, userId, tags, metadata, onTraceId } = attrs;
  return propagateAttributes({ traceName: name, sessionId, userId, tags, metadata: toStringMetadata(metadata) }, () =>
    startActiveObservation(name, async (span) => {
      const traceId = getActiveTraceId();
      if (traceId && onTraceId) onTraceId(traceId);
      if (input !== undefined) span.update({ input });
      try {
        const output = await fn();
        span.update({ output });
        return output;
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        span.update({ level: "ERROR", statusMessage: message, output: { error: message } });
        throw e;
      } finally {
        await flushTelemetry();
      }
    }),
  );
}

/** Push buffered spans out now. Never throws — telemetry must not fail a run. */
export async function flushTelemetry(): Promise<void> {
  try {
    await processor?.forceFlush();
  } catch {
    /* ignore — tracing is best-effort */
  }
}

export async function shutdownTelemetry(): Promise<void> {
  try {
    await processor?.shutdown();
  } catch {
    /* ignore — tracing is best-effort */
  }
}
