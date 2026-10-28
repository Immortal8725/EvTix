import { test } from "node:test";
import assert from "node:assert/strict";
import { bannerLinkOk, photoProblem, MAX_POSTER_BYTES, aspectHint, fitWithin, posterProblem, shouldShrink } from "../src/lib/media";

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


test("posters accept JPG, PNG and WebP; HEIC gets a helpful message", () => {
  assert.equal(posterProblem({ type: "image/webp", size: 100 }), null);
  assert.equal(posterProblem({ type: "image/png", size: 100 }), null);
  assert.match(posterProblem({ type: "image/heic", size: 100 }) || "", /HEIC/);
  assert.match(posterProblem({ type: "image/gif", size: 100 }) || "", /JPG, PNG or WebP/);
  assert.match(posterProblem(null) || "", /Choose/);
  // Big phone photos are shrunk first; only the final file has to be under 5 MB.
  assert.equal(posterProblem({ type: "image/jpeg", size: 12_000_000 }), null);
  assert.match(posterProblem({ type: "image/jpeg", size: MAX_POSTER_BYTES + 1 }, { afterShrink: true }) || "", /5 MB/);
});

test("large posters are shrunk in the browser before upload", () => {
  assert.equal(shouldShrink(1_000_000, 1600, 900), false);
  assert.equal(shouldShrink(MAX_POSTER_BYTES + 1, 1600, 900), true);
  assert.equal(shouldShrink(2_000_000, 4032, 3024), true);
  assert.deepEqual(fitWithin(4032, 3024, 2400), { width: 2400, height: 1800 });
  assert.deepEqual(fitWithin(800, 450, 2400), { width: 800, height: 450 });
});

test("aspect hint nudges organisers towards 16:9", () => {
  assert.equal(aspectHint(1600, 900).tone, "ok");
  assert.equal(aspectHint(1080, 1350).tone, "warn");
  assert.match(aspectHint(1080, 1350).text, /centre/);
  assert.match(aspectHint(400, 225).text, /small/);
  assert.equal(aspectHint(2000, 1000).tone, "ok");
  assert.equal(aspectHint(1500, 1500).tone, "warn");
});
