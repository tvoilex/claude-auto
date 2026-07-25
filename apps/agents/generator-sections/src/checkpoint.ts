// Durability. A crash AFTER intake resumes at compose: re-reading 60 PDFs is the thing we most need
// never to repeat. A crash DURING intake still replays it — every lane runs inside the one `intake`
// node, so that is the checkpoint granularity, and the read cache below is what softens it.
//
// SqliteSaver keyed on thread = run id, under the package's own state dir. `durability: "async"` is
// the default and the right one here (checkpointDuring is deprecated — don't reach for it): the
// write does not block the step, and the only thing a lost tail costs is one node's work.
//
// The read cache is separate and file-backed on purpose. LangGraph ships an in-memory cache, which
// does nothing for the case the plan actually describes — "dropping the same pile twice" — because
// that is a second process. It is consumed by the intake LANES (`intake/graph.ts` is the only
// `cachePolicy` in the package; a cache is read off the compiled graph that owns the task, so it has
// to reach them, not this graph's parent), and its key is the file's content hash PLUS who read it
// plus `INTAKE_CACHE_VERSION` — the hash alone proves the file did not change and nothing else proves
// the code that read it did not.
//
// Nothing re-enters intake mid-run: a repair round re-enters COMPOSE through `planPath`. The cache
// pays off across runs, which is the only place it was ever needed.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { BaseCache, type CacheFullKey, type CacheNamespace } from "@langchain/langgraph-checkpoint";
import { MemorySaver, type BaseCheckpointSaver } from "@langchain/langgraph";
import { CHECKPOINT_DB, READ_CACHE_DIR, STATE_DIR } from "./config";
import { logEvent } from "./log";

/** The checkpointer for a real run. Falls back to MemorySaver if SQLite cannot open. */
export async function makeCheckpointer(opts: { persistent?: boolean } = {}): Promise<BaseCheckpointSaver> {
  if (opts.persistent === false) return new MemorySaver();
  try {
    mkdirSync(STATE_DIR, { recursive: true });
    const { SqliteSaver } = await import("@langchain/langgraph-checkpoint-sqlite");
    return SqliteSaver.fromConnString(CHECKPOINT_DB);
  } catch (e) {
    // A missing native addon must not stop a run: in-memory checkpoints still make the graph work,
    // they just do not survive the process. Say so rather than degrade silently.
    logEvent({
      event: "checkpoint.degraded",
      level: "warn",
      message: `SQLite checkpointer unavailable (${e instanceof Error ? e.message : String(e)}) — using in-memory checkpoints, so a crash cannot be resumed`,
    });
    return new MemorySaver();
  }
}

/**
 * A file-backed node cache.
 *
 * Keys are hashed, so a cache key containing a path or a hash is safe as a filename; values are
 * JSON, so anything that survives a checkpoint survives this. A corrupt or unreadable entry is a
 * MISS, never an error — a cache that can fail a run is worse than no cache.
 */
export class FileCache<V = unknown> extends BaseCache<V> {
  constructor(private readonly dir: string = READ_CACHE_DIR) {
    super();
  }

  private pathFor(key: CacheFullKey): string {
    const [namespace, id] = key;
    const ns = (namespace ?? []).join("/") || "default";
    const hash = createHash("sha256").update(`${ns}::${id}`).digest("hex").slice(0, 40);
    return join(this.dir, `${hash}.json`);
  }

  async get(keys: CacheFullKey[]): Promise<{ key: CacheFullKey; value: V }[]> {
    const hits: { key: CacheFullKey; value: V }[] = [];
    for (const key of keys) {
      const path = this.pathFor(key);
      try {
        if (!existsSync(path)) continue;
        const entry = JSON.parse(readFileSync(path, "utf8")) as { expiresAt: number | null; value: V };
        if (entry.expiresAt != null && entry.expiresAt < Date.now()) {
          rmSync(path, { force: true });
          continue;
        }
        hits.push({ key, value: entry.value });
      } catch {
        /* unreadable or half-written: a miss, not a failure */
      }
    }
    return hits;
  }

  async set(pairs: { key: CacheFullKey; value: V; ttl?: number }[]): Promise<void> {
    for (const pair of pairs) {
      try {
        mkdirSync(this.dir, { recursive: true });
        writeFileSync(
          this.pathFor(pair.key),
          JSON.stringify({ expiresAt: pair.ttl ? Date.now() + pair.ttl * 1000 : null, value: pair.value }),
        );
      } catch {
        /* a cache that cannot write is still a working cache */
      }
    }
  }

  async clear(namespaces: CacheNamespace[]): Promise<void> {
    try {
      if (!existsSync(this.dir)) return;
      // Namespaces are hashed into the filename, so a targeted clear is not possible; clearing
      // everything is correct and cheap, and only ever costs a re-read.
      if (!namespaces.length || namespaces.length) {
        for (const file of readdirSync(this.dir)) rmSync(join(this.dir, file), { force: true });
      }
    } catch {
      /* nothing to clear */
    }
  }
}
