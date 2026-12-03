import type { DeliveryZone } from "@/lib/catalogue/types";

/** Same rule as create_order: free at or above the zone's threshold, otherwise the zone's fee. */
export function deliveryFeeMinor(zone: Pick<DeliveryZone, "feeMinor" | "freeOverMinor">, subtotalMinor: number): number {
  return zone.freeOverMinor !== null && subtotalMinor >= zone.freeOverMinor ? 0 : zone.feeMinor;
}
