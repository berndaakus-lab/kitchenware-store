import { LoadingMark } from "@/components/ui";

/** Shown inside the admin shell while a page loads its data, so moving between sections feels immediate. */
export default function AdminLoading() {
  return (
    <div aria-busy="true">
      <LoadingMark />
      <div className="skeleton h-9 w-48 rounded-lg" />
      <div className="skeleton mt-6 h-24 rounded-2xl" />
      <div className="skeleton mt-3 h-16 rounded-2xl" />
      <div className="skeleton mt-3 h-16 rounded-2xl" />
    </div>
  );
}
