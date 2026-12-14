import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const worker = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
const dashboard = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/20261214060800_qroma_smart_review_feedback.sql", import.meta.url), "utf8");

test("Worker JavaScript parses after removing Cloudflare module exports", () => {
  const source = worker
    .replace(/^import \\{ DurableObject \\} from "cloudflare:workers";\\s*/m, "")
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
  assert.match(worker, /\\/api\\/qr\\/.*smart-review/);
  assert.match(dashboard, /openSmartReview\\(item\\.code\\)/);
});

test("Existing and future QR codes default to Smart Review OFF", () => {
  assert.match(migration, /smart_review_enabled boolean NOT NULL DEFAULT false/);
  assert.doesNotMatch(migration.toLowerCase(), /update public\\.qr_codes/);
});

test("Public review link is available regardless of optional rating", () => {
  assert.match(worker, /id="publicReviewLink"/);
  assert.match(worker, /href=reviewUrl/);
  assert.doesNotMatch(worker, /location\\.href=/);
});

test("Private feedback is restricted to low ratings and not publicly granted", () => {
  assert.match(migration, /rating smallint NOT NULL CHECK \\(rating IN \\(1, 2\\)\\)/);
  assert.match(migration, /ENABLE ROW LEVEL SECURITY/);
  assert.match(migration, /REVOKE ALL ON TABLE public\\.qroma_feedback FROM anon, authenticated/);
  assert.match(migration, /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public\\.qroma_feedback TO service_role/);
});

test("Feedback records do not store scanner IP addresses or cascade with QR deletion", () => {
  assert.doesNotMatch(migration, /ip_address|scanner_ip/i);
  assert.doesNotMatch(migration, /REFERENCES public\\.qr_codes/);
});

test("Reports use Cairo local time and retain recycle-bin filtering", () => {
  assert.match(worker, /timeZone: "Africa\\/Cairo"/);
  assert.match(worker, /deleted_at=is\\.null/);
  assert.match(worker, /expires_at=gt/);
});
