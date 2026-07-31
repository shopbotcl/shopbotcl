/**
 * INTENT TYPES:
 *   COMPLEX    → needs deep reasoning     → GPT-4o
 *   QUICK      → simple/fast answer       → Groq LLaMA
 */

// Keywords that signal a quick/simple query
const QUICK_PATTERNS = [
  /precio/i, /cuánto cuesta/i, /cuanto cuesta/i, /cuanto vale/i, /cuesta/i, /vale/i,
  /stock/i, /disponib/i, /hay en stock/i, /tienen/i,
  /envío/i, /envio/i, /despacho/i, /llegada/i, /horario/i,
  /hola/i, /buenos/i, /gracias/i, /sí/i, /no\b/i, /ok/i, /buenas/i,
  /dónde/i, /donde/i, /cuándo/i, /cuando/i,
  /^.{1,25}$/, // any very short message (under 25 chars) → quick
];

// Keywords that signal a complex query
const COMPLEX_PATTERNS = [
  /recomiend/i, /mejor/i, /compar/i, /diferencia/i,
  /necesito/i, /busco/i, /quiero/i, /para qué/i, /para que/i,
  /cómo funciona/i, /como funciona/i, /explica/i, /qué es/i,
];

/**
 * Classify the intent of a user message.
 * Returns 'QUICK' or 'COMPLEX'.
 */
export function classifyIntent(message) {
  const isComplex = COMPLEX_PATTERNS.some((p) => p.test(message));
  if (isComplex) return 'COMPLEX';

  const isQuick = QUICK_PATTERNS.some((p) => p.test(message));
  if (isQuick) return 'QUICK';

  // Default: let GPT-4o handle unknown intents
  return 'COMPLEX';
}
