import assert from "node:assert/strict";
import test from "node:test";
import { POST } from "../src/app/api/welcome-place/route.js";

const request = (body: unknown) =>
  new Request("http://localhost/api/welcome-place", { method: "POST", body: JSON.stringify(body) });

test("reverse-geocoding route rounds coordinates, identifies itself and does not store results", async () => {
  const original = globalThis.fetch;
  const oldKey = process.env.GOOGLE_MAPS_API_KEY;
  delete process.env.GOOGLE_MAPS_API_KEY;
  const calls: { url: URL; init?: RequestInit }[] = [];
  let fail = false;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: new URL(String(input)), init });
    if (fail) throw new Error("offline");
    return Response.json({ address: { village: "Vleifontein", city: "Makhado Local Municipality" } });
  }) as typeof fetch;
  try {
    const bad = await POST(request({ lat: 200, lng: 1 }));
    assert.equal(bad.status, 400);
    assert.equal(calls.length, 0);

    const ok = await POST(request({ lat: -23.12678, lng: 29.45678 }));
    assert.deepEqual(await ok.json(), { place: "Vleifontein", provider: "openstreetmap" });
    assert.match(ok.headers.get("cache-control") || "", /no-store/);
    assert.equal(calls[0].url.hostname, "nominatim.openstreetmap.org");
    assert.equal(calls[0].url.searchParams.get("lat"), "-23.13");
    assert.equal(calls[0].url.searchParams.get("lon"), "29.46");
    assert.match(new Headers(calls[0].init?.headers).get("user-agent") || "", /^AzantixWelcome/);
    assert.equal(calls[0].init?.cache, "no-store");

    fail = true;
    const failed = await POST(request({ lat: -23.13, lng: 29.46 }));
    assert.deepEqual(await failed.json(), { place: null, provider: "openstreetmap" });
    assert.equal(calls.length, 2);
  } finally {
    globalThis.fetch = original;
    if (oldKey === undefined) delete process.env.GOOGLE_MAPS_API_KEY;
    else process.env.GOOGLE_MAPS_API_KEY = oldKey;
  }
});
