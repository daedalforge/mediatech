import test from "node:test";
import assert from "node:assert/strict";
import { createItem } from "./models.js";

test("createItem builds an item with id and timestamp", () => {
  const item = createItem("Dune", "book", ["scifi"]);
  assert.ok(item.id);
  assert.equal(item.title, "Dune");
  assert.equal(item.type, "book");
  assert.deepEqual(item.collections, ["scifi"]);
  assert.ok(Number.isFinite(Date.parse(item.addedAt)));
});