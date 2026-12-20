// View transitions can land a cross-page hash at the top of the ledger.
// After each load, scroll to the named plate if a hash is present.
function scrollLedgerHash() {
  const id = decodeURIComponent(location.hash.replace(/^#/, ''));
  if (!id) return;
  const el = document.getElementById(id);
  if (el) el.scrollIntoView();
}

document.addEventListener('astro:page-load', scrollLedgerHash);
