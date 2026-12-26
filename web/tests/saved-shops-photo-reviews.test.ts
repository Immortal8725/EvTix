import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  applySaveResult,
  isSafeReviewPhotoUrl,
  onlySavedShops,
  PREVIEW_SAMPLE_SHOPS,
  type ShopSummary,
} from "../src/lib/shops";

const root = join(__dirname, "..", "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

function shop(id: string, savedByMe?: boolean): ShopSummary {
  return { ...PREVIEW_SAMPLE_SHOPS[0], id, savedByMe, saveCount: 0 };
}

describe("Saved Services & Shops", () => {
  it("applies a save toggle result to the matching card only", () => {
    const list = [shop("a"), shop("b")];
    const saved = applySaveResult(list, { shopId: "a", saved: true, saveCount: 1 });
    assert.equal(saved[0].savedByMe, true);
    assert.equal(saved[0].saveCount, 1);
    assert.equal(saved[1].savedByMe, undefined);
    const unsaved = applySaveResult(saved, { shopId: "a", saved: false, saveCount: 0 });
    assert.equal(unsaved[0].savedByMe, false);
    assert.equal(unsaved[0].saveCount, 0);
  });

  it("filters the shortlist to saved entries", () => {
    const list = [shop("a", true), shop("b", false), shop("c")];
    assert.deepEqual(onlySavedShops(list).map((s) => s.id), ["a"]);
  });

  it("adds a bookmark button on directory cards and the storefront header", () => {
    const dir = read("src/components/shops-directory.tsx");
    const store = read("src/components/shop-storefront.tsx");
    const btn = read("src/components/shop-save-button.tsx");
    assert.match(dir, /<ShopSaveButton/);
    assert.match(store, /<ShopSaveButton/);
    assert.match(btn, /#C5A880/);
    assert.match(btn, /aria-pressed/);
    assert.match(btn, /toggleShopSave/);
  });

  it("shows a Saved filter pill on the Services and Shops directories when signed in", () => {
    const dir = read("src/components/shops-directory.tsx");
    assert.match(dir, /signedIn && \(/);
    assert.match(dir, /fetchSavedShops/);
    assert.match(dir, /\n\s+Saved\n/);
    assert.match(read("src/app/services/page.tsx"), /ShopsDirectory directory="services"/);
    assert.match(read("src/app/shops/page.tsx"), /ShopsDirectory/);
  });

  it("calls the saved endpoints", () => {
    const lib = read("src/lib/shops.ts");
    assert.match(lib, /\/api\/v1\/shops\/saved/);
    assert.match(lib, /encodeURIComponent\(shopId\)\}\/save/);
    assert.match(lib, /method: "POST"/);
  });
});

describe("Photo reviews", () => {
  it("accepts uploaded media paths, https links and blanks, and rejects unsafe links", () => {
    assert.equal(isSafeReviewPhotoUrl(""), true);
    assert.equal(isSafeReviewPhotoUrl(null), true);
    assert.equal(isSafeReviewPhotoUrl("/api/v1/media/post/abc123.jpg"), true);
    assert.equal(isSafeReviewPhotoUrl("https://xyz.supabase.co/storage/v1/object/public/m/a.webp"), true);
    assert.equal(isSafeReviewPhotoUrl("javascript:alert(1)"), false);
    assert.equal(isSafeReviewPhotoUrl("http://example.com/a.jpg"), false);
    assert.equal(isSafeReviewPhotoUrl("data:image/png;base64,AAAA"), false);
    assert.equal(isSafeReviewPhotoUrl("/api/v1/media/../../x"), false);
  });

  it("adds an optional PhotoPicker to the review form and renders review photos", () => {
    const store = read("src/components/shop-storefront.tsx");
    assert.match(store, /<PhotoPicker[\s\S]*Add photo \(optional\)/);
    assert.match(store, /photoUrl: reviewPhoto \|\| ""/);
    assert.match(store, /r\.photoUrl && isSafeReviewPhotoUrl\(r\.photoUrl\)/);
  });

  it("adds the V80 migration for shop saves and review photos", () => {
    const sql = read("../api/src/main/resources/db/migration/V80__shop_saves_and_review_photos.sql");
    assert.match(sql, /CREATE TABLE IF NOT EXISTS shop_saves/);
    assert.match(sql, /PRIMARY KEY \(user_id, shop_id\)/);
    assert.match(sql, /ADD COLUMN IF NOT EXISTS photo_url TEXT NULL/);
  });
});
