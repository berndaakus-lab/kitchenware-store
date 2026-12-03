import { buttonClass } from "@/components/admin/ui";

/**
 * Two-step delete without JavaScript: "Delete" opens a confirmation, and only the button inside
 * the open panel submits. `action` is a Server Action that reads the hidden `id` field.
 */
export function DeleteDisclosure({
  action,
  id,
  label,
  warning,
  confirmLabel,
}: {
  action: (formData: FormData) => Promise<void>;
  id: string;
  label: string;
  warning: string;
  confirmLabel: string;
}) {
  return (
    <details className="group">
      <summary className={`${buttonClass("danger")} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
        {label}
      </summary>
      <form action={action} className="mt-3 max-w-md rounded-md border border-pepper bg-surface p-4">
        <input type="hidden" name="id" value={id} />
        <p className="mb-3 text-sm">{warning}</p>
        <button type="submit" className={buttonClass("danger")}>
          {confirmLabel}
        </button>
      </form>
    </details>
  );
}
