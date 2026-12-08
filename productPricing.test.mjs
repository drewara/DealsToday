import test from "node:test";
import assert from "node:assert/strict";
import {
  getNumericPrice,
  isWithinPriceLimit,
  isProductWithinPriceLimit,
  parsePriceLimit,
} from "./productPricing.mjs";

test("parses strict and inclusive price phrases", () => {
  assert.deepEqual(parsePriceLimit("headphones less than $150"), {
    amount: 150,
    inclusive: false,
  });
  assert.deepEqual(parsePriceLimit("laptops that are under $300"), {
    amount: 300,
    inclusive: false,
  });
  assert.deepEqual(parsePriceLimit("headphones up to 1,500"), {
    amount: 1500,
    inclusive: true,
  });
  assert.equal(parsePriceLimit("wireless headphones"), null);
});

test("filters prices at the requested boundary and rejects unknown prices", () => {
  const strictLimit = parsePriceLimit("headphones below 150");
  const inclusiveLimit = parsePriceLimit("headphones at most $150");

  assert.equal(getNumericPrice("$149.99"), 149.99);
  assert.equal(isWithinPriceLimit(149.99, strictLimit), true);
  assert.equal(isWithinPriceLimit(150, strictLimit), false);
  assert.equal(isWithinPriceLimit(150, inclusiveLimit), true);
  assert.equal(isWithinPriceLimit(null, strictLimit), false);
  assert.equal(isProductWithinPriceLimit({ price: "$149.99" }, strictLimit), true);
  assert.equal(isProductWithinPriceLimit({ price: "$150" }, strictLimit), false);
  assert.equal(
    isProductWithinPriceLimit({ price: "$149.99 - $199.99" }, strictLimit),
    false
  );
  assert.equal(
    isProductWithinPriceLimit(
      { price: "$499.99", extracted_price: 149.99 },
      strictLimit
    ),
    true
  );
});
