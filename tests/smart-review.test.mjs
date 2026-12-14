import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const worker = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
const dashboard = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/20261214060800_qroma_smart_review_feedback.sql", import.meta.url), "utf8");

test("Worker JavaScript parses after removing Cloudflare module exports", () => {
  const source = worker
    .replace('import { DurableObject } from "cloudflare:workers";', "")
    .replace("export class LoginRateLimiter extends DurableObject", "class LoginRateLimiter extends Object")
    .replace("export default {", "const worker = {");
  assert.doesNotThrow(() => new vm.Script(source));
});

test("Dashboard inline JavaScript parses", () => {
  const script = dashboard.slice(dashboard.lastIndexOf("<script>") + 8, dashboard.lastIndexOf("</script>"));
  assert.ok(script.length > 0);
  assert.doesNotThrow(() => new vm.Script(script));
});

test("Smart Review is independently configurable per QR", () => {
  assert.ok(worker.includes("/api/qr/") && worker.includes("/smart-review"));
  assert.ok(dashboard.includes("openSmartReview(item.code)"));
});

test("Existing and future QR codes default to Smart Review OFF", () => {
  assert.ok(migration.includes("smart_review_enabled boolean NOT NULL DEFAULT false"));
  assert.ok(!migration.toLowerCase().includes("update public.qr_codes"));
});

test("Public review link is available regardless of optional rating", () => {
  assert.ok(worker.includes('id="publicReviewLink"'));
  assert.ok(worker.includes("href=reviewUrl"));
  assert.ok(!worker.includes("location.href="));
});

test("Private feedback is restricted to low ratings and not publicly granted", () => {
  assert.ok(migration.includes("rating smallint NOT NULL CHECK (rating IN (1, 2))"));
  assert.ok(migration.includes("ENABLE ROW LEVEL SECURITY"));
  assert.ok(migration.includes("REVOKE ALL ON TABLE public.qroma_feedback FROM anon, authenticated"));
  assert.ok(migration.includes("GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.qroma_feedback TO service_role"));
});

test("Feedback records do not store scanner IP addresses or cascade with QR deletion", () => {
  assert.ok(!migration.includes("ip_address") && !migration.includes("scanner_ip"));
  assert.ok(!migration.includes("REFERENCES public.qr_codes"));
});

test("Reports use Cairo local time and retain recycle-bin filtering", () => {
  assert.ok(worker.includes('timeZone: "Africa/Cairo"'));
  assert.ok(worker.includes("deleted_at=is.null"));
  assert.ok(worker.includes("expires_at=gt"));
});
