import assert from "node:assert/strict";
import test from "node:test";
import { acceptsMutationOrigin } from "../src/lib/server/origin-policy.ts";

const external = "https://example.trycloudflare.com";
const request = (origin?: string, extra = {}) => new Request("http://localhost:3001/api/patient/session", {
  method: "POST", headers: { ...extra, ...(origin ? { origin } : {}) },
});
test("accept local origin and explicitly configured HTTPS proxy origin", () => {
  assert.equal(acceptsMutationOrigin(request("http://localhost:3001")), true);
  assert.equal(acceptsMutationOrigin(request(external), external), true);
});
test("reject missing, null, unlisted and spoofed origins", () => {
  for (const origin of [undefined, "null", "https://evil.example", "https://other.trycloudflare.com"]) {
    assert.equal(acceptsMutationOrigin(request(origin, { "x-forwarded-host": "evil.example" }), external), false);
  }
  assert.equal(acceptsMutationOrigin(request(external), "*.trycloudflare.com"), false);
});
