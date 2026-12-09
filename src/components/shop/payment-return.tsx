"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { verifyPayment } from "@/app/actions/payment";
import { buttonClass } from "@/components/ui";
import type { VerifyResult } from "@/lib/payments/state";
import { Spinner } from "@/components/ui";

// Paystack usually confirms within seconds. Wait up to about 20 seconds, then hand over to a manual check.
const DELAYS_MS = [0, 2500, 5000, 8000, 12000, 18000];

type View = "checking" | "failed" | "flagged" | "slow";

/** Polls the server until the payment settles. Calls back instead of setting state itself, so it can be cancelled. */
async function poll(number: string, token: string, signal: { cancelled: boolean }, onView: (v: View) => void, onRefresh: () => void) {
  for (const delay of DELAYS_MS) {
    if (delay) await new Promise((r) => setTimeout(r, delay));
    if (signal.cancelled) return;
    const result: VerifyResult = await verifyPayment(number, token);
    if (signal.cancelled) return;
    if (result === "paid" || result === "unavailable") return onRefresh(); // the server now shows the real state
    if (result === "flagged") {
      onView("flagged");
      return onRefresh();
    }
    if (result === "failed") return onView("failed");
  }
  onView("slow");
}

/**
 * Shown when the customer returns from Paystack and the order isn't marked paid yet. Asks the server
 * (which asks Paystack) until the payment settles. On success the page re-renders as paid.
 */
export function PaymentReturn({ number, token, children }: { number: string; token: string; children?: ReactNode }) {
  const router = useRouter();
  const [view, setView] = useState<View>("checking");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const signal = { cancelled: false };
    void poll(number, token, signal, setView, () => router.refresh());
    return () => {
      signal.cancelled = true;
    };
  }, [number, token, router, attempt]);

  if (view === "checking") {
    return (
      <div role="status" aria-live="polite" className="fade-up">
        <p className="font-medium">Confirming your payment…</p>
        <p className="mt-1 text-sm text-ink-muted">This usually takes a few seconds. Please keep this page open.</p>
        <div className="mt-4 flex items-center gap-3 text-sm text-ink-muted" aria-hidden="true"><Spinner size={28} /> Checking with Paystack…</div>
      </div>
    );
  }
  if (view === "failed") {
    return (
      <>
        <p role="alert" className="fade-up font-medium text-pepper">
          That payment didn’t go through, and you haven’t been charged. You can try again.
        </p>
        {children}
      </>
    );
  }
  if (view === "flagged") {
    return (
      <p role="status" className="fade-up font-medium">
        We’ve received a payment, but we need to check it before confirming your order. We’ll contact you shortly.
      </p>
    );
  }
  return (
    <div role="status" className="fade-up">
      <p className="font-medium">Your bank is taking a little longer than usual.</p>
      <p className="mt-1 max-w-[56ch] text-sm text-ink-muted">
        If you completed the payment, this page will show it as soon as it arrives. Please don’t pay again yet.
      </p>
      <button type="button" className={buttonClass("secondary", "mt-4")} onClick={() => {
          setView("checking");
          setAttempt((n) => n + 1);
        }}>
        Check again
      </button>
    </div>
  );
}
