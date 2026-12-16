import type Stripe from "stripe";

/** Only accept a Stripe SDK event after request signature verification. */
export function applyJobPassEvent(event: Stripe.Event): Promise<void>;
