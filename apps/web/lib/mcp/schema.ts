/**
 * A small JSON Schema subset, enough for the MCP tool input and output schemas
 * in ./tools.ts: type (string or array of types), properties, required,
 * additionalProperties (false), enum, items, minLength, maxLength, minimum,
 * maximum, minItems, maxItems. Anything else in a schema is ignored.
 *
 * Used at runtime to validate tool arguments and in tests to check that every
 * `structuredContent` matches its tool's `outputSchema`. No dependency.
 */

export type JsonSchema = {
  type?: JsonType | JsonType[];
  description?: string;
  title?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  additionalProperties?: boolean;
  enum?: readonly (string | number | boolean | null)[];
  items?: JsonSchema;
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  minItems?: number;
  maxItems?: number;
  default?: unknown;
};

export type JsonType = "object" | "array" | "string" | "integer" | "number" | "boolean" | "null";

function typeOf(value: unknown): JsonType | "undefined" {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "number") return Number.isInteger(value) ? "integer" : "number";
  if (typeof value === "string") return "string";
  if (typeof value === "boolean") return "boolean";
  if (typeof value === "object") return "object";
  return "undefined";
}

function typeMatches(actual: JsonType | "undefined", expected: JsonType): boolean {
  if (actual === expected) return true;
  return expected === "number" && actual === "integer";
}

/** Every problem found, as "path: message". Empty when the value is valid. */
export function validateJson(schema: JsonSchema, value: unknown, path = "$"): string[] {
  const errors: string[] = [];
  const actual = typeOf(value);
  if (schema.type) {
    const expected = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!expected.some((type) => typeMatches(actual, type))) {
      errors.push(`${path}: expected ${expected.join(" or ")}, got ${actual}`);
      return errors;
    }
  }
  if (schema.enum && !schema.enum.includes(value as string | number | boolean | null)) {
    errors.push(`${path}: must be one of ${schema.enum.map((item) => JSON.stringify(item)).join(", ")}`);
  }
  if (actual === "string") {
    const text = value as string;
    if (schema.minLength !== undefined && text.length < schema.minLength) errors.push(`${path}: must be at least ${schema.minLength} characters`);
    if (schema.maxLength !== undefined && text.length > schema.maxLength) errors.push(`${path}: must be at most ${schema.maxLength} characters`);
  }
  if (actual === "integer" || actual === "number") {
    const number = value as number;
    if (schema.minimum !== undefined && number < schema.minimum) errors.push(`${path}: must be at least ${schema.minimum}`);
    if (schema.maximum !== undefined && number > schema.maximum) errors.push(`${path}: must be at most ${schema.maximum}`);
  }
  if (actual === "array") {
    const list = value as unknown[];
    if (schema.minItems !== undefined && list.length < schema.minItems) errors.push(`${path}: must have at least ${schema.minItems} items`);
    if (schema.maxItems !== undefined && list.length > schema.maxItems) errors.push(`${path}: must have at most ${schema.maxItems} items`);
    if (schema.items) list.forEach((item, index) => errors.push(...validateJson(schema.items!, item, `${path}[${index}]`)));
  }
  if (actual === "object") {
    const record = value as Record<string, unknown>;
    for (const key of schema.required ?? []) {
      if (!(key in record) || record[key] === undefined) errors.push(`${path}.${key}: is required`);
    }
    for (const [key, child] of Object.entries(record)) {
      const childSchema = schema.properties?.[key];
      if (childSchema) {
        if (child !== undefined) errors.push(...validateJson(childSchema, child, `${path}.${key}`));
      } else if (schema.additionalProperties === false) {
        errors.push(`${path}.${key}: is not an accepted field`);
      }
    }
  }
  return errors;
}
