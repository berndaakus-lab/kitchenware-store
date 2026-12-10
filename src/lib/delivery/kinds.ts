/** How a delivery option is sent. Matches the database type public.delivery_kind. */
export type DeliveryKind = "rider" | "station" | "pickup";

export const DELIVERY_KINDS: { value: DeliveryKind; label: string; hint: string }[] = [
  { value: "rider", label: "Rider to the door", hint: "Checkout asks for the address, landmark, digital address and best time." },
  { value: "station", label: "Sent by station", hint: "Bus, VIP, STC or trotro to another town. Checkout asks for the town and station." },
  { value: "pickup", label: "Pick up at the shop", hint: "No address needed. Checkout shows the shop's address and opening hours." },
];

export const DELIVERY_KIND_LABEL: Record<DeliveryKind, string> = {
  rider: "Rider to the door",
  station: "Sent by station",
  pickup: "Pick up at the shop",
};

export function isDeliveryKind(v: unknown): v is DeliveryKind {
  return v === "rider" || v === "station" || v === "pickup";
}

/** Best time for a rider delivery. Matches the orders.delivery_window check. */
export type DeliveryWindow = "morning" | "afternoon" | "evening";

export const DELIVERY_WINDOW_LABEL: Record<DeliveryWindow, string> = {
  morning: "Morning (8am to 12pm)",
  afternoon: "Afternoon (12pm to 4pm)",
  evening: "Evening (4pm to 7pm)",
};

export function isDeliveryWindow(v: unknown): v is DeliveryWindow {
  return v === "morning" || v === "afternoon" || v === "evening";
}

/**
 * A Ghana Post digital address in its standard form, e.g. "ga1234567" or "GA 123 4567" → "GA-123-4567".
 * Two letters, then 3 or 4 digits, then 3 or 4 digits. Returns null when it doesn't look like one.
 */
export function normalizeDigitalAddress(raw: string): string | null {
  const s = raw.trim().toUpperCase().replace(/[\s.]+/g, "-").replace(/-+/g, "-");
  // Seven digits with no separator between them: the usual 3 then 4.
  const run = /^([A-Z]{2})-?(\d{7})$/.exec(s);
  if (run) return `${run[1]}-${run[2].slice(0, 3)}-${run[2].slice(3)}`;
  const parts = /^([A-Z]{2})-?(\d{3,4})-(\d{3,4})$/.exec(s) ?? /^([A-Z]{2})-?(\d{4})(\d{4})$/.exec(s);
  return parts ? `${parts[1]}-${parts[2]}-${parts[3]}` : null;
}

/** A Google Maps link for a map pin, or a search for a digital address. */
export function mapsLink(o: { lat: number | null; lng: number | null; digitalAddress: string | null }): string | null {
  if (o.lat !== null && o.lng !== null) return `https://www.google.com/maps/search/?api=1&query=${o.lat},${o.lng}`;
  if (o.digitalAddress) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(o.digitalAddress)}`;
  return null;
}
