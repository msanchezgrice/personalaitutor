import { describe, expect, test } from "vitest";
import {
  resolveCheckoutCompletedConversionValue,
  resolveCheckoutStartedConversionValue,
} from "@/lib/ad-conversions";

/**
 * Adopted from park/wip-funnel-tests. checkout_completed fires when the FREE
 * TRIAL starts — no money has moved — so it must not report the $49.99
 * subscription price as conversion value to ad networks. Real revenue is
 * relayed by the first-paid-invoice webhook (billing-conversion-relay).
 */

describe("ad conversion offer & free-trial values", () => {
  test("checkout start defaults to the primary $99 90-Day Career Switch pass price", () => {
    expect(resolveCheckoutStartedConversionValue()).toBe(99);
  });

  test("checkout complete does not default to a monetary price during a free trial", () => {
    expect(resolveCheckoutCompletedConversionValue()).toBeUndefined();
  });

  test("checkout complete preserves explicit pass or subscription revenue values", () => {
    expect(resolveCheckoutCompletedConversionValue(99)).toBe(99);
    expect(resolveCheckoutCompletedConversionValue(49.99)).toBe(49.99);
  });
});
