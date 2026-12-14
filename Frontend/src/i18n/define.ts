/**
 * Widens literal strings so a translation may differ from the English source while
 * keeping the exact key structure; functions keep their parameter lists.
 */
export type Widen<T> = T extends string
  ? string
  : T extends (...args: infer A) => string
    ? (...args: A) => string
    : T extends readonly unknown[]
      ? { [K in keyof T]: Widen<T[K]> }
      : { [K in keyof T]: Widen<T[K]> };

/**
 * Declares one module's messages. The Vietnamese dictionary must provide every key of
 * the English one and nothing else, so a missing translation fails type checking.
 */
export function defineMessages<const E extends object>(en: E, vi: Widen<E>): { en: E; vi: Widen<E> } {
  return { en, vi };
}
