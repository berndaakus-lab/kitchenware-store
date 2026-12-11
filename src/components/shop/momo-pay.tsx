"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { checkMomoPayment, startMomoPayment, submitMomoCode } from "@/app/actions/payment";
import { buttonClass, Busy, inputClass, Spinner } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import { detectNetwork, localMomoNumber, MOMO_NETWORK_LABEL, MOMO_NETWORKS, spacedNumber, type MomoNetwork } from "@/lib/payments/momo";

// Check quickly at first (most people approve within half a minute), then more slowly.
const FAST_MS = 3000;
const SLOW_MS = 5000;
const FAST_CHECKS = 10;
// After this long without an answer, stop checking on our own and let the customer ask.
const GIVE_UP_MS = 5 * 60 * 1000;
// Right after the code is sent, Paystack can still say it wants one for a few seconds.
const CODE_GRACE_S = 30;

type View = "form" | "waiting" | "code" | "failed" | "flagged" | "slow" | "done";
type Attempt = { reference: string; phone: string; network: MomoNetwork; since: number };

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/**
 * Pay with Mobile Money without leaving the site. The customer confirms their number and network,
 * Paystack sends an approval prompt to the phone, and this waits until the payment settles. The
 * amount is never sent from here: the server reads it from the order.
 */
export function MomoPay({ number, token, totalMinor, phone }: { number: string; token: string; totalMinor: number; phone: string }) {
  const router = useRouter();
  const ids = useId();
  const initial = localMomoNumber(phone) ?? "";
  const [view, setView] = useState<View>("form");
  const [momoNumber, setMomoNumber] = useState(initial);
  const [network, setNetwork] = useState<MomoNetwork | "">(detectNetwork(initial) ?? "");
  const networkTouched = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [round, setRound] = useState(0);
  const [code, setCode] = useState("");
  const codeSentAt = useRef<number | null>(null);
  // Set when a prompt is sent; reading the clock while rendering would freeze it into the prerender.
  const [now, setNow] = useState(0);
  const [sending, startSending] = useTransition();
  const statusRef = useRef<HTMLDivElement>(null);
  const amount = formatMoney(totalMinor);

  // A running clock while waiting, so the customer can see it is still going.
  useEffect(() => {
    if (view !== "waiting" && view !== "code") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [view]);

  // Move focus to the new step, so keyboard and screen-reader users land on it.
  useEffect(() => {
    if (view !== "form") statusRef.current?.focus();
  }, [view]);

  // While waiting, ask the server (which asks Paystack) until the payment settles.
  useEffect(() => {
    if (view !== "waiting" || !attempt) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let checks = 0;
    const loopStart = Date.now();

    const tick = async () => {
      if (cancelled) return;
      const waited = Math.round((Date.now() - attempt.since) / 1000);
      const r = await checkMomoPayment(number, token, attempt.reference, waited);
      if (cancelled) return;
      checks++;
      if (r.status === "paid" || r.status === "unavailable") {
        setView("done");
        router.refresh(); // the server now shows the order as paid (or its real state)
        return;
      }
      if (r.status === "flagged") {
        setView("flagged");
        router.refresh();
        return;
      }
      if (r.status === "failed") {
        setError(r.message ?? null);
        setView("failed");
        return;
      }
      if (r.status === "code") {
        const sentAgo = codeSentAt.current === null ? Infinity : (Date.now() - codeSentAt.current) / 1000;
        if (sentAgo >= CODE_GRACE_S) {
          setNote(r.message ?? null);
          setView("code");
          return;
        }
      } else if (r.message) {
        setNote(r.message);
      }
      if (Date.now() - loopStart > GIVE_UP_MS) {
        setView("slow");
        return;
      }
      timer = setTimeout(tick, checks < FAST_CHECKS ? FAST_MS : SLOW_MS);
    };
    timer = setTimeout(tick, FAST_MS);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [view, attempt, round, number, token, router]);

  function changeNumber(value: string) {
    setMomoNumber(value);
    if (!networkTouched.current) {
      const found = detectNetwork(value);
      if (found) setNetwork(found);
    }
  }

  function send(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const local = localMomoNumber(momoNumber);
    if (!local) return setError("Enter the 10-digit Mobile Money number, such as 024 123 4567.");
    if (!network) return setError("Choose your Mobile Money network.");
    startSending(async () => {
      const r = await startMomoPayment(number, token, local, network);
      if (r.status === "error") {
        setError(r.message);
        return;
      }
      const started = Date.now();
      codeSentAt.current = null;
      setNote(r.message);
      setNow(started);
      setAttempt({ reference: r.reference, phone: local, network, since: started });
      setView(r.needsCode ? "code" : "waiting");
    });
  }

  function sendCode(e: FormEvent) {
    e.preventDefault();
    if (!attempt) return;
    setError(null);
    const otp = code.replace(/\s/g, "");
    if (!/^\d{4,8}$/.test(otp)) return setError("Enter the code from the SMS: 4 to 8 digits.");
    startSending(async () => {
      const r = await submitMomoCode(number, token, attempt.reference, otp);
      if (r.status === "error") {
        setError(r.message);
        return;
      }
      const sent = Date.now();
      codeSentAt.current = sent;
      setCode("");
      setNote(null);
      // The customer gets the full approval time from now, for the prompt that follows the code.
      setAttempt({ ...attempt, since: sent });
      setNow(sent);
      setView("waiting");
    });
  }

  function backToForm() {
    setError(null);
    setNote(null);
    setCode("");
    setView("form");
  }

  if (view === "form") {
    const detected = detectNetwork(momoNumber);
    return (
      <form onSubmit={send} noValidate className="space-y-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${ids}-number`} className="text-sm font-medium">
            Mobile Money number
          </label>
          <input
            id={`${ids}-number`}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            value={momoNumber}
            onChange={(e) => changeNumber(e.target.value)}
            placeholder="024 123 4567"
            maxLength={16}
            className={`${inputClass} max-w-64`}
            aria-describedby={`${ids}-number-hint`}
          />
          <p id={`${ids}-number-hint`} className="text-sm text-ink-muted">
            The phone that will approve the payment. It can be different from your contact number.
          </p>
        </div>

        <fieldset>
          <legend className="text-sm font-medium">Network</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {MOMO_NETWORKS.map((n) => (
              <label
                key={n}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line-strong px-4 text-sm has-checked:border-enamel has-checked:bg-surface"
              >
                <input
                  type="radio"
                  name={`${ids}-network`}
                  value={n}
                  checked={network === n}
                  onChange={() => {
                    networkTouched.current = true;
                    setNetwork(n);
                  }}
                  className="size-4 accent-enamel"
                />
                {MOMO_NETWORK_LABEL[n]}
              </label>
            ))}
          </div>
          {network && detected && detected !== network ? (
            <p className="mt-2 text-sm text-ink-muted">
              That number looks like {MOMO_NETWORK_LABEL[detected]}. If you ported it, keep your choice.
            </p>
          ) : null}
        </fieldset>

        <div>
          <button type="submit" disabled={sending} className={buttonClass("primary", "w-full sm:w-auto sm:min-w-56")}>
            {sending ? <Busy>Sending the prompt…</Busy> : `Pay ${amount} with MoMo`}
          </button>
          <p className="mt-2 text-sm text-ink-muted">We’ll send a payment prompt to this phone. Approve it with your MoMo PIN.</p>
        </div>

        {error ? (
          <p role="alert" className="fade-up text-sm font-medium text-pepper">
            {error}
          </p>
        ) : null}
      </form>
    );
  }

  if (view === "code" && attempt) {
    return (
      <form onSubmit={sendCode} noValidate className="fade-up space-y-4">
        <div ref={statusRef} tabIndex={-1}>
          <p className="font-medium">Enter the code sent to {spacedNumber(attempt.phone)}</p>
          {note ? <p className="mt-1 max-w-[56ch] text-sm">{note}</p> : null}
          <p className="mt-1 max-w-[56ch] text-sm text-ink-muted">
            Your network sends a one-time code by SMS, often the first time you pay from a number. After the code, approve the payment
            prompt with your MoMo PIN.
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${ids}-code`} className="text-sm font-medium">
            Code from the SMS
          </label>
          <input
            id={`${ids}-code`}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 8))}
            className={`${inputClass} max-w-40 tracking-[0.3em] tabular-nums`}
          />
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={sending || code.length < 4} className={buttonClass("primary")}>
            {sending ? <Busy>Checking…</Busy> : "Confirm code"}
          </button>
          <button type="button" onClick={backToForm} className={buttonClass("secondary")}>
            Change number
          </button>
        </div>
        {error ? (
          <p role="alert" className="text-sm font-medium text-pepper">
            {error}
          </p>
        ) : null}
      </form>
    );
  }

  if ((view === "waiting" || view === "done") && attempt) {
    const waited = Math.max(0, Math.round((now - attempt.since) / 1000));
    return (
      <div className="fade-up">
        <div ref={statusRef} tabIndex={-1} role="status" aria-live="polite">
          <p className="font-medium">{view === "done" ? "Payment received. Updating your order…" : "Approve the payment on your phone"}</p>
          {view === "waiting" ? (
            <p className="mt-1 max-w-[56ch] text-sm text-ink-muted">
              We sent a prompt for {amount} to {spacedNumber(attempt.phone)} ({MOMO_NETWORK_LABEL[attempt.network]}). Enter your MoMo PIN to
              approve it. Please keep this page open.
            </p>
          ) : null}
        </div>
        {view === "waiting" ? (
          <>
            <div className="mt-4 flex items-center gap-3 text-sm text-ink-muted">
              <Spinner size={28} />
              <span className="tabular-nums" aria-hidden="true">
                Waiting {clock(waited)}
              </span>
            </div>
            {note ? <p className="mt-3 max-w-[56ch] text-sm">{note}</p> : null}
            <details className="mt-4 max-w-[56ch] text-sm">
              <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium underline underline-offset-4">No prompt on your phone?</summary>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-ink-muted">
                <li>Check that the phone is on, has signal and isn’t on another call.</li>
                {attempt.network === "mtn" ? <li>Dial *170#, choose My Wallet, then My Approvals, to find the payment.</li> : null}
                <li>Make sure the wallet has enough money for {amount}.</li>
                <li>Still nothing after a minute or two? Send a new prompt. You won’t be charged twice.</li>
              </ul>
            </details>
            <button type="button" onClick={backToForm} className={buttonClass("secondary", "mt-4")}>
              Send a new prompt or change number
            </button>
          </>
        ) : null}
      </div>
    );
  }

  if (view === "flagged") {
    return (
      <div ref={statusRef} tabIndex={-1} role="status" className="fade-up font-medium">
        We’ve received a payment, but we need to check it before confirming your order. We’ll contact you shortly.
      </div>
    );
  }

  if (view === "slow") {
    return (
      <div ref={statusRef} tabIndex={-1} role="status" className="fade-up">
        <p className="font-medium">We haven’t heard back from your network yet.</p>
        <p className="mt-1 max-w-[56ch] text-sm text-ink-muted">
          If you approved the payment, this page will show it as soon as it arrives. If you didn’t get a prompt, send a new one.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            className={buttonClass("secondary")}
            onClick={() => {
              setView("waiting");
              setRound((n) => n + 1);
            }}
          >
            Check again
          </button>
          <button type="button" onClick={backToForm} className={buttonClass("ghost")}>
            Send a new prompt
          </button>
        </div>
      </div>
    );
  }

  // failed
  return (
    <div ref={statusRef} tabIndex={-1} className="fade-up">
      <p role="alert" className="font-medium text-pepper">
        That payment didn’t go through, and you haven’t been charged.
      </p>
      {error ? <p className="mt-1 max-w-[56ch] text-sm text-ink-muted">The network said: {error}</p> : null}
      <button type="button" onClick={backToForm} className={buttonClass("primary", "mt-4")}>
        Try again
      </button>
    </div>
  );
}
