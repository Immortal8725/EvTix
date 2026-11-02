import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { adSlotId, adsAllowedOn, adsBlockedOn, adsTxt, adsenseClient, adsenseScriptSrc, listAdPositions, shouldLoadAds } from "../src/lib/adsense";

const ID = "ca-pub-1234567890123456";

test("publisher ID must look like ca-pub-", () => {
  assert.equal(adsenseClient(ID), ID);
  assert.equal(adsenseClient(` ${ID} `), ID);
  assert.equal(adsenseClient(""), null);
  assert.equal(adsenseClient(undefined), null);
  assert.equal(adsenseClient("pub-1234567890123456"), null);
  assert.equal(adsenseClient("ca-pub-123'</script>"), null);
  assert.equal(adSlotId("1234567890"), "1234567890");
  assert.equal(adSlotId("abc"), null);
});

test("ads only on the blog list and posts", () => {
  for (const p of ["/blog", "/blog/", "/blog/amapiano-guide", "/blog?tag=x"]) assert.ok(adsAllowedOn(p), p);
  for (const p of ["/", "/events/x", "/blog/write", "/blog/rss.xml", "/blog/a/b"]) assert.ok(!adsAllowedOn(p), p);
});

test("never on checkout, tickets, account, organiser or admin", () => {
  for (const p of ["/checkout/1", "/pay/1", "/tickets", "/tickets/9", "/orders/1", "/account", "/account/marketing", "/organiser", "/organiser/events", "/organizer/x", "/admin", "/admin/blog-writers", "/scanner"]) {
    assert.ok(adsBlockedOn(p), p);
    assert.equal(shouldLoadAds(ID, "yes", p), false, p);
  }
});

test("script loads only with an ID and a yes", () => {
  assert.equal(shouldLoadAds(ID, "yes", "/blog"), true);
  assert.equal(shouldLoadAds(ID, "no", "/blog"), false);
  assert.equal(shouldLoadAds(ID, null, "/blog"), false);
  assert.equal(shouldLoadAds(null, "yes", "/blog"), false);
  assert.match(adsenseScriptSrc(ID), /^https:\/\/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js\?client=ca-pub-1234567890123456$/);
});

test("ads.txt follows the env value", () => {
  assert.equal(adsTxt(ID), "google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n");
  assert.match(adsTxt(null), /^#/);
});

test("list ads are spaced out", () => {
  assert.deepEqual(listAdPositions(5), []);
  assert.deepEqual(listAdPositions(6), []);
  assert.deepEqual(listAdPositions(13), [6, 12]);
});

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

test("only blog pages use the ad components", () => {
  const app = join(__dirname, "..", "..", "src", "app");
  const users = files(app).filter((f) => /\.tsx?$/.test(f) && /AdSlot|AdsConsent/.test(readFileSync(f, "utf8"))).map((f) => f.slice(app.length).replace(/\\/g, "/"));
  assert.deepEqual(users.sort(), ["/blog/[slug]/page.tsx", "/blog/page.tsx"]);
});
