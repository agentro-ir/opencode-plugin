import { expect, test } from "bun:test"
import { price, money } from "../src/money"

test("Toman presentation rounds prices without making small charges look free", () => {
  expect(price(3709.68)).toBe("3,710")
  expect(price(18548.4)).toBe("18,548")
  expect(money(386.5)).toBe("387 Toman")
  expect(money(0.01)).toBe("<1 Toman")
  expect(money(0)).toBe("0 Toman")
})
