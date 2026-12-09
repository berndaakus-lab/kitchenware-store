"use client";

import { useActionState } from "react";
import { setCustomerMessages } from "@/app/admin/(panel)/orders/actions";
import { buttonClass, Notice, Busy } from "@/components/ui";
import { idleState } from "@/lib/admin/form-state";

export function MessagesToggle({ phone, stopped }: { phone: string; stopped: boolean }) {
  const [state, action, pending] = useActionState(setCustomerMessages, idleState);

  return (
    <form action={action} className="flex flex-col items-start gap-3">
      <input type="hidden" name="phone" value={phone} />
      <input type="hidden" name="stop" value={stopped ? "0" : "1"} />
      {state.status !== "idle" ? <Notice kind={state.status}>{state.message}</Notice> : null}
      {stopped ? <p className="text-sm">Messages to {phone} are stopped.</p> : null}
      <button type="submit" disabled={pending} className={buttonClass("secondary")}>
        {pending ? <Busy>Saving…</Busy> : stopped ? "Turn messages back on" : "Stop messages to this number"}
      </button>
    </form>
  );
}
