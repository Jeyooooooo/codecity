/** True when no control has the focus, so moving it doesn't interrupt anyone. */
export const isFocusFree = () => document.activeElement?.matches('body, main') ?? true
