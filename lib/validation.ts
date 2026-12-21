import { z } from 'zod';

/**
 * Input validation for Server Actions.
 *
 * Server Actions are public HTTP endpoints: their arguments come from the browser and can be
 * anything, whatever the TypeScript types say. Validate them before they reach Mongoose:
 * - unknown top-level fields are dropped (z.object strips them), so a caller cannot set
 *   fields the form does not own;
 * - keys that start with `$` or contain `.` are refused at any depth, so a payload cannot
 *   smuggle MongoDB update operators ($set, $unset, $where...) into findByIdAndUpdate.
 */

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

/** Accepts a Date, an ISO string or a timestamp and yields a Date. */
export const dateInput = z.coerce.date();

/** Like dateInput, but an empty form field ('' or null) clears the date, as Mongoose does. */
export const optionalDateInput = z.preprocess(
  (v) => (v === '' || v === null ? null : v),
  z.coerce.date().nullable().optional()
);

/** A finite number; numeric strings from inputs are accepted. */
export const numberInput = z.coerce.number().refine(Number.isFinite, 'Must be a number');

function findOperatorKey(value: unknown, path: string, seen: Set<unknown>): string | null {
  if (value === null || typeof value !== 'object' || seen.has(value)) return null;
  if (value instanceof Date) return null;
  seen.add(value);
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (key.startsWith('$') || key.includes('.')) return path ? `${path}.${key}` : key;
    const found = findOperatorKey(child, path ? `${path}.${key}` : key, seen);
    if (found) return found;
  }
  return null;
}

const ALWAYS_SERVER_OWNED = ['_id', '__v', 'id', 'createdAt', 'updatedAt'];

/**
 * A schema that accepts the top-level fields of a Mongoose model (minus `omit` and the
 * fields the database owns) and leaves their values for Mongoose to cast and validate.
 * For large documents (proposals, requirements) whose nested shape the model already defines.
 */
export function modelFieldsSchema(
  model: { schema: { eachPath(fn: (path: string) => void): void } },
  omit: string[] = []
) {
  const skip = new Set([...ALWAYS_SERVER_OWNED, ...omit]);
  const fields = new Set<string>();
  model.schema.eachPath((path) => {
    const top = path.split('.')[0];
    if (!skip.has(top)) fields.add(top);
  });
  return z.object(Object.fromEntries([...fields].map((f) => [f, z.unknown().optional()])));
}

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

/**
 * Parses `input` with `schema`, or throws a ValidationError with a short, user-readable message.
 * Server Actions here already catch errors and return `{ success: false, error: error.message }`.
 */
export function parseInput<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const operatorKey = findOperatorKey(input, '', new Set());
  if (operatorKey) throw new ValidationError(`Invalid field name: ${operatorKey}`);

  const result = schema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue?.path?.length ? `${issue.path.join('.')}: ` : '';
    throw new ValidationError(`Invalid input. ${where}${issue?.message ?? 'Check the form and try again.'}`);
  }
  return result.data;
}
