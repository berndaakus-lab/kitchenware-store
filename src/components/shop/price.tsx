import { formatMoney } from "@/lib/money";
import { isReduced, type ProductSummary } from "@/lib/catalogue/types";

type Props = Pick<ProductSummary, "priceMinor" | "compareAtMinor"> & { large?: boolean };

/** Price with the old price struck through when reduced. "Sale" is spelled out, not colour alone. */
export function Price({ priceMinor, compareAtMinor, large = false }: Props) {
  const reduced = isReduced({ priceMinor, compareAtMinor });
  return (
    <p className={`flex flex-wrap items-baseline gap-x-2 tabular-nums ${large ? "text-heading font-semibold" : "text-base"}`}>
      <span className={reduced ? "text-pepper" : undefined}>
        {reduced ? <span className="sr-only">Sale price </span> : null}
        {formatMoney(priceMinor)}
      </span>
      {reduced ? (
        <>
          <s className="font-sans text-sm text-ink-muted">
            <span className="sr-only">Was </span>
            {formatMoney(compareAtMinor!)}
          </s>
          {large ? (
            <span className="rounded-full bg-pepper/10 px-2.5 py-0.5 font-sans text-xs font-semibold text-pepper">
              Save {Math.round(((compareAtMinor! - priceMinor) / compareAtMinor!) * 100)}%
            </span>
          ) : (
            <span className="font-sans text-sm text-pepper">Sale</span>
          )}
        </>
      ) : null}
    </p>
  );
}
