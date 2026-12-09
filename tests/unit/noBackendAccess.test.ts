import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Architecture guard: this app must never talk to the database, Stripe or the
 * email provider directly. All backend communication goes through
 * api-nosy-boraha (app/lib/apiClient.ts).
 */
const ROOT = join(__dirname, "../..");
const FORBIDDEN_PACKAGES = ["@supabase/supabase-js", "@supabase/ssr", "stripe", "resend", "pg", "postgres"];
const FORBIDDEN_IN_SOURCE = [
  /from\s+["'](@supabase\/|stripe["']|resend["']|pg["'])/,
  /SUPABASE_|STRIPE_SECRET|STRIPE_WEBHOOK|RESEND_API_KEY/,
  /supabase\.co|api\.stripe\.com|api\.resend\.com/,
];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx|js|jsx|mjs)$/.test(name) ? [path] : [];
  });
}

describe("no direct backend access from the booking app", () => {
  it("does not depend on database, payment or email SDKs", () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    expect(deps.filter((d) => FORBIDDEN_PACKAGES.includes(d))).toEqual([]);
  });

  it("has no server API routes", () => {
    expect(() => statSync(join(ROOT, "app/api"))).toThrow();
  });

  it("source never imports backend SDKs, reads backend secrets or calls backend hosts", () => {
    const offenders = sourceFiles(join(ROOT, "app")).flatMap((file) => {
      const text = readFileSync(file, "utf8");
      return FORBIDDEN_IN_SOURCE.filter((re) => re.test(text)).map((re) => `${file.replace(ROOT, "")}: ${re}`);
    });
    expect(offenders).toEqual([]);
  });
});
