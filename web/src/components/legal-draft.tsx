/** Shown on legal pages until a lawyer has reviewed the wording. Remove once Sandile's lawyer signs off. */
export function LegalDraftNotice() {
  return (
    <p role="note" className="rounded-xl border-2 border-dashed border-gold/70 bg-gold/10 p-3 text-sm text-paper/85">
      <strong>Draft for legal review.</strong> This wording is a working draft and has not yet been checked by our lawyer. It may change before launch.
    </p>
  );
}
