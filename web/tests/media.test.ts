import { test } from "node:test";
import assert from "node:assert/strict";
import { bannerLinkOk, photoProblem } from "../src/lib/media";

test("photos must be JPG or PNG and 10 MB or smaller", () => {
  assert.equal(photoProblem({ type: "image/jpeg", size: 2_000_000 }), null);
  assert.equal(photoProblem({ type: "image/png", size: 10 * 1024 * 1024 }), null);
  assert.match(photoProblem({ type: "image/heic", size: 100 }) || "", /JPG or PNG/);
  assert.match(photoProblem({ type: "image/svg+xml", size: 100 }) || "", /JPG or PNG/);
  assert.match(photoProblem({ type: "image/jpeg", size: 10 * 1024 * 1024 + 1 }) || "", /10 MB/);
  assert.match(photoProblem(null) || "", /Choose/);
});

test("banner links stay supported but must be https", () => {
  assert.equal(bannerLinkOk(""), true);
  assert.equal(bannerLinkOk("https://images.example.co.za/a.jpg"), true);
  assert.equal(bannerLinkOk("/api/v1/media/banner/abc.jpg"), true);
  assert.equal(bannerLinkOk("http://insecure.example/a.jpg"), false);
  assert.equal(bannerLinkOk("javascript:alert(1)"), false);
});
