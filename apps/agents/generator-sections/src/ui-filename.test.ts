// The UI's filename sanitizer is the one place the front door touches the filesystem with
// attacker-controlled input, so it gets direct tests rather than trust. Imported through a
// computed specifier so tsc doesn't demand types for a dependency-free .mjs server, and so
// importing it can never start the HTTP listener (server.mjs guards that on being main).
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const serverUrl = new URL("../../../ui/server.mjs", import.meta.url).href;
const { safeName, containedPath } = (await import(/* @vite-ignore */ serverUrl)) as {
  safeName: (raw: unknown) => string | null;
  containedPath: (dir: string, name: string) => string | null;
};

describe("safeName", () => {
  it("keeps ordinary filenames intact", () => {
    for (const name of ["property.json", "Rent Roll 2026.xlsx", "hero-1.jpg", "MARKET_report.pdf", "a.b.c.png"]) {
      expect(safeName(name)).toBe(name);
    }
  });

  it("refuses anything carrying a path, rather than silently renaming it", () => {
    for (const hostile of [
      "../../.ssh/authorized_keys",
      "..\\..\\windows\\system32\\config",
      "/etc/passwd",
      "....//....//etc/shadow",
      "images/../../escape.json",
      "C:\\Windows\\win.ini",
      "C:evil.txt",
    ]) {
      expect(safeName(hostile), hostile).toBeNull();
    }
  });

  it("refuses dotfiles and bare dot names", () => {
    for (const hostile of [".env", ".", "..", " .bashrc", "...", ".git"]) {
      expect(safeName(hostile), hostile).toBeNull();
    }
  });

  it("decodes percent-encoding before judging, so an encoded traversal still fails", () => {
    expect(safeName("%2e%2e%2f%2e%2e%2fetc%2fpasswd")).toBeNull();
    expect(safeName("%2Fetc%2Fpasswd")).toBeNull();
    expect(safeName("hero%201.jpg")).toBe("hero 1.jpg");
  });

  it("strips control bytes and bidi overrides that disguise an extension", () => {
    expect(safeName("invoice\u202Egnp.exe")).toBe("invoicegnp.exe");
    expect(safeName("plan\u0000.json")).toBe("plan.json");
    expect(safeName("re\u200bport.pdf")).toBe("report.pdf");
  });

  it("returns null for empty, whitespace-only and unusable input", () => {
    for (const raw of ["", "   ", null, undefined, "\u0000", "\u202e"]) {
      expect(safeName(raw), JSON.stringify(raw)).toBeNull();
    }
  });

  it("caps the length so a 5000-character name can't blow up a path", () => {
    const long = `${"a".repeat(5000)}.pdf`;
    expect(safeName(long)!.length).toBeLessThanOrEqual(180);
  });
});

describe("containedPath", () => {
  const base = resolve("/tmp/uploads/run-1");

  it("resolves names that stay inside", () => {
    expect(containedPath(base, "property.json")).toBe(resolve(base, "property.json"));
    expect(containedPath(base, "images/hero.jpg")).toBe(resolve(base, "images/hero.jpg"));
  });

  it("returns null for anything that climbs out — the last line of defence", () => {
    expect(containedPath(base, "../run-2/steal.json")).toBeNull();
    expect(containedPath(base, "../../../etc/passwd")).toBeNull();
    expect(containedPath(base, "/etc/passwd")).toBeNull();
    // A sibling directory that merely shares the prefix must not count as contained.
    expect(containedPath(base, "../run-10/x.json")).toBeNull();
  });
});
