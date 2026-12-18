import { test } from "node:test";
import assert from "node:assert/strict";
import { isNewer, parseUpdateInfo, formatSize, mirrorUrls } from "../src/logic/update.ts";

test("update: parseUpdateInfo validates buildId", () => {
  assert.deepEqual(parseUpdateInfo({ buildId: 123, sha: "abc1234", size: 223305800 }), { buildId: 123, sha: "abc1234", builtAt: undefined, size: 223305800 });
  assert.equal(parseUpdateInfo({ buildId: 0 }), null);
  assert.equal(parseUpdateInfo({ sha: "x" }), null);
  assert.equal(parseUpdateInfo(null), null);
  assert.equal(parseUpdateInfo("nope"), null);
});

test("update: isNewer compares build ids", () => {
  assert.equal(isNewer({ buildId: 200 }, 100), true);
  assert.equal(isNewer({ buildId: 100 }, 100), false);
  assert.equal(isNewer({ buildId: 50 }, 100), false);
  assert.equal(isNewer(null, 100), false);
  assert.equal(isNewer({ buildId: 5 }, 0), true);
});

test("update: formatSize", () => {
  assert.equal(formatSize(223305800), "213.0 MB");
  assert.equal(formatSize(undefined), "");
});

test("update: mirrorUrls prefixes the mirrors", () => {
  const m = mirrorUrls("https://example.com/a.apk");
  assert.equal(m.length, 2);
  assert.ok(m[0].startsWith("https://ghfast.top/https://example.com/a.apk"));
  assert.ok(m[1].startsWith("https://gh-proxy.com/"));
});
