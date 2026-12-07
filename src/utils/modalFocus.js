// Keyboard support for every modal dialog (any element with aria-modal="true"), installed once in main.jsx:
//  - when a dialog opens, focus moves into it; when it closes, focus returns to what was focused before;
//  - Tab and Shift+Tab stay inside the open dialog;
//  - Escape presses the dialog's [data-dialog-close] button (dialogs with their own Escape handling omit it).

const focusable = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

const openDialogs = () => [...document.querySelectorAll('[aria-modal="true"]')]
const topDialog = () => openDialogs().at(-1) || null
const focusableIn = (dialog) => [...dialog.querySelectorAll(focusable)].filter((element) => element.getClientRects().length > 0)

export function installModalFocus() {
  const returnTo = new WeakMap()
  let known = new Set()

  const sync = () => {
    const current = new Set(openDialogs())
    for (const dialog of current) {
      if (known.has(dialog)) continue
      returnTo.set(dialog, document.activeElement)
      if (!dialog.contains(document.activeElement)) {
        const target = dialog.querySelector('[autofocus]') || focusableIn(dialog)[0]
        if (target) target.focus()
        else { dialog.setAttribute('tabindex', '-1'); dialog.focus() }
      }
    }
    for (const dialog of known) {
      if (current.has(dialog)) continue
      const previous = returnTo.get(dialog)
      if (previous?.isConnected && !topDialog()?.contains(document.activeElement)) previous.focus()
    }
    known = current
  }

  new MutationObserver(sync).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-modal'] })

  document.addEventListener('keydown', (event) => {
    const dialog = topDialog()
    if (!dialog) return
    if (event.key === 'Escape') {
      const close = dialog.querySelector('[data-dialog-close]')
      if (close) { event.preventDefault(); close.click() }
      return
    }
    if (event.key !== 'Tab') return
    const items = focusableIn(dialog)
    if (!items.length) { event.preventDefault(); return }
    const first = items[0]
    const last = items.at(-1)
    if (!dialog.contains(document.activeElement)) { event.preventDefault(); first.focus() }
    else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  })
}
