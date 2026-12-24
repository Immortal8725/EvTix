import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  adaptiveProfileTabs,
  availablePostAsOptions,
  buildRepostPayload,
  PREVIEW_SAMPLE_SHOPS,
  PREVIEW_SAMPLE_WALL,
} from "../src/lib/shops";

describe("Post-As role options", () => {
  it("shows only Personal for a regular member", () => {
    const opts = availablePostAsOptions({ canPostPersonal: true, canPostAsShop: false, canPostAsOrganizer: false }, []);
    assert.deepEqual(opts.map((o) => o.value), ["PERSONAL"]);
  });

  it("shows Personal + Shop when user owns a shop", () => {
    const opts = availablePostAsOptions(
      { canPostPersonal: true, canPostAsShop: true, canPostAsOrganizer: false },
      [PREVIEW_SAMPLE_SHOPS[0]],
    );
    assert.deepEqual(opts.map((o) => o.value), ["PERSONAL", "SHOP"]);
    assert.ok(opts[1].hint.includes(PREVIEW_SAMPLE_SHOPS[0].name));
  });

  it("shows Personal + Shop + Organiser when user holds both add-on roles", () => {
    const opts = availablePostAsOptions(
      { canPostPersonal: true, canPostAsShop: true, canPostAsOrganizer: true },
      [PREVIEW_SAMPLE_SHOPS[0]],
    );
    assert.deepEqual(opts.map((o) => o.value), ["PERSONAL", "SHOP", "ORGANIZER"]);
  });
});

describe("Adaptive Profile Wall tabs", () => {
  it("shows only Wall for a plain member", () => {
    const tabs = adaptiveProfileTabs({
      posts: [],
      shops: [],
      events: [],
      roles: { canPostPersonal: true, canPostAsShop: false, canPostAsOrganizer: false },
    });
    assert.deepEqual(tabs.map((t) => t.id), ["wall"]);
  });

  it("labels the shop tab Services when all owned shops are SERVICES", () => {
    const serviceShop = PREVIEW_SAMPLE_SHOPS.find((s) => s.shopType === "SERVICES")!;
    const tabs = adaptiveProfileTabs({
      posts: [],
      shops: [serviceShop],
      events: [],
      roles: { canPostPersonal: true, canPostAsShop: true, canPostAsOrganizer: false },
    });
    assert.deepEqual(tabs.map((t) => t.label), ["Wall", "Services"]);
  });

  it("shows Wall, Shop / Menu, and Events for a multi-role user", () => {
    const tabs = adaptiveProfileTabs(PREVIEW_SAMPLE_WALL);
    assert.deepEqual(tabs.map((t) => t.id), ["wall", "shop", "events"]);
    assert.equal(tabs[1].label, "Shop / Menu");
  });
});

describe("Repost payload builder", () => {
  it("trims quotes, caps at 500 chars, and defaults postAs to PERSONAL", () => {
    const payload = buildRepostPayload({
      postId: "post-123",
      caption: "  " + "x".repeat(560) + "  ",
    });
    assert.equal(payload.postId, "post-123");
    assert.equal(payload.postAs, "PERSONAL");
    assert.equal(payload.caption?.length, 500);
    assert.equal(payload.asShopId, undefined);
  });

  it("includes asShopId only when posting as SHOP", () => {
    const asShop = buildRepostPayload({
      shopId: "shop-9",
      postAs: "SHOP",
      asShopId: "my-shop-1",
      caption: "Highly recommend",
    });
    assert.equal(asShop.asShopId, "my-shop-1");

    const asPersonal = buildRepostPayload({
      shopId: "shop-9",
      postAs: "PERSONAL",
      asShopId: "my-shop-1",
    });
    assert.equal(asPersonal.asShopId, undefined);
  });
});
