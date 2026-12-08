"use client";

/** A one-button form that asks "are you sure?" before running a destructive server action. */
export default function ConfirmDeleteForm({
  action, id, label, confirmText, extra,
}: {
  action: (fd: FormData) => Promise<void>;
  id: string;
  label: string;
  confirmText: string;
  /** More hidden fields to send (e.g. { kind: "weights", record: "<id>" }). */
  extra?: Record<string, string>;
}) {
  return (
    <form action={action} onSubmit={(e) => { if (!window.confirm(confirmText)) e.preventDefault(); }}>
      <input type="hidden" name="id" value={id} />
      {extra && Object.entries(extra).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button className="mini-btn danger" type="submit">{label}</button>
    </form>
  );
}
