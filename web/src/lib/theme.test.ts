import assert from "node:assert/strict";
import test from "node:test";
import { readStoredTheme, THEME_KEY, USER_KEY } from "./theme.ts";

function memory(seed: Record<string, string> = {}) {
  const data = { ...seed };
  return {
    data,
    getItem(key: string) {
      return data[key] ?? null;
    },
  };
}

test("theme falls back to gold", () => {
  assert.equal(readStoredTheme(memory()), "gold");
  assert.equal(readStoredTheme(memory({ [THEME_KEY]: "blue" })), "gold");
});

test("an explicit choice beats the profile", () => {
  const storage = memory({
    [THEME_KEY]: "gold",
    [USER_KEY]: JSON.stringify({ theme: "navy" }),
  });
  assert.equal(readStoredTheme(storage), "gold");
});

test("the saved profile paints before the account loads", () => {
  const storage = memory({ [USER_KEY]: JSON.stringify({ theme: "navy" }) });
  assert.equal(readStoredTheme(storage), "navy");
});
