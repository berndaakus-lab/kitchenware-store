import Link from "next/link";
import { Badge, Notice, PageHeader, buttonClass } from "@/components/ui";
import type { DeliveryZoneRow } from "@/lib/admin/types";
import { formatMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Delivery options" };

const NOTICES: Record<string, { kind: "success" | "error"; text: string }> = {
  deleted: { kind: "success", text: "Delivery option deleted." },
  last: {
    kind: "error",
    text: "That is the only option customers can choose, so it can't be deleted. Add another one first.",
  },
};

export default async function DeliveryPage({ searchParams }: PageProps<"/admin/delivery">) {
  const sp = await searchParams;
  const key = Array.isArray(sp.notice) ? sp.notice[0] : sp.notice;
  const notice = key ? NOTICES[key] : undefined;

  const supabase = await createClient();
  const { data } = await supabase
    .from("delivery_zones")
    .select("id, name, fee_minor, free_over_minor, position, is_active")
    .order("position")
    .order("name");
  const rows = (data ?? []) as DeliveryZoneRow[];
  const shown = rows.filter((z) => z.is_active).length;

  return (
    <>
      <PageHeader title="Delivery options" description="The choices customers see at checkout.">
        <Link href="/admin/delivery/new" className={buttonClass("primary")}>
          Add delivery option
        </Link>
      </PageHeader>

      <div className="mb-6 flex max-w-prose flex-col gap-3">
        <p className="text-ink-muted">
          These are the choices customers see at checkout. By default nothing is charged on the site and you
          arrange delivery with the customer afterwards.
        </p>
        {notice ? <Notice kind={notice.kind}>{notice.text}</Notice> : null}
        {shown === 0 ? (
          <Notice kind="error">
            No delivery option is shown to customers, so nobody can check out. Add one or show an existing one.
          </Notice>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <p className="max-w-prose text-ink-muted">No delivery options yet. Add at least one, such as Accra delivery or Pick up at the shop.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] border-y border-line text-left">
            <caption className="sr-only">Delivery options</caption>
            <thead>
              <tr className="border-b border-line text-sm text-ink-muted">
                <th scope="col" className="py-3 pr-4 font-medium">Name</th>
                <th scope="col" className="py-3 pr-4 text-right font-medium">Fee on the site</th>
                <th scope="col" className="py-3 pr-4 text-right font-medium">Free over</th>
                <th scope="col" className="py-3 pr-4 font-medium">Shown at checkout</th>
                <th scope="col" className="py-3 font-medium"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((z) => (
                <tr key={z.id}>
                  <th scope="row" className="py-3 pr-4 font-medium">{z.name}</th>
                  <td className="py-3 pr-4 text-right tabular-nums">{z.fee_minor === 0 ? "None" : formatMoney(z.fee_minor)}</td>
                  <td className="py-3 pr-4 text-right tabular-nums">{z.free_over_minor ? formatMoney(z.free_over_minor) : "Not set"}</td>
                  <td className="py-3 pr-4">{z.is_active ? <Badge tone="good">Yes</Badge> : <Badge>Hidden</Badge>}</td>
                  <td className="py-3 text-right">
                    <Link href={`/admin/delivery/${z.id}`} className={buttonClass("secondary")}>
                      Edit<span className="sr-only"> {z.name}</span>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
