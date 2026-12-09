/**
 * Props that make a dialog unclosable while a one-time secret is on screen:
 * only the explicit "I have copied" button may dismiss it. Spread onto
 * `DialogContent` whenever a `SecretReveal` is showing.
 */
export function secretGuard(locked: boolean) {
  return {
    onInteractOutside: (e: Event) => {
      if (locked) e.preventDefault()
    },
    onEscapeKeyDown: (e: Event) => {
      if (locked) e.preventDefault()
    },
    showCloseButton: !locked,
  }
}
