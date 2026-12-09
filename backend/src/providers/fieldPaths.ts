const field = /^[A-Za-z_][A-Za-z0-9_-]*/;
const segment = /^(?:\.([A-Za-z_][A-Za-z0-9_-]*)|\[(0|[1-9][0-9]?)\])/;
const reserved = new Set(["__proto__", "prototype", "constructor"]);

export function parseFieldPath(path: string): (string | number)[] {
  if (!path || path.length > 160) throw new Error("Use a field path of 1 to 160 characters.");
  const parts: (string | number)[] = [];
  let rest = path;
  if (rest.startsWith("$")) {
    rest = rest.slice(1);
  } else {
    const first = field.exec(rest)?.[0];
    if (!first) throw new Error("Start the field path with a field name or $.");
    parts.push(first);
    rest = rest.slice(first.length);
  }
  while (rest) {
    const match = segment.exec(rest);
    if (!match) throw new Error("Use dot fields and bracket indexes in field paths.");
    parts.push(match[1] ?? Number(match[2]));
    rest = rest.slice(match[0].length);
  }
  if (parts.some((part) => typeof part === "string" && reserved.has(part))) {
    throw new Error("This field name is reserved.");
  }
  return parts;
}

export function getField(value: unknown, path: string): unknown {
  for (const key of parseFieldPath(path)) {
    if (typeof key === "number") {
      if (!Array.isArray(value)) return undefined;
      value = value[key];
    } else {
      if (typeof value !== "object" || value === null || !Object.hasOwn(value, key)) return undefined;
      value = (value as Record<string, unknown>)[key];
    }
  }
  return value;
}

type Container = Record<string, unknown> | unknown[];

export function setField(root: Record<string, unknown>, path: string, value: unknown): void {
  const keys = parseFieldPath(path);
  let container: Container = root;
  for (const [index, key] of keys.entries()) {
    if (Array.isArray(container) !== (typeof key === "number")) {
      throw new Error("A mapped request field conflicts with another field.");
    }
    const target = container as Record<string | number, unknown>;
    if (index === keys.length - 1) {
      if (Object.hasOwn(target, key)) throw new Error("Two request fields use the same path.");
      target[key] = value;
      return;
    }
    const wantsArray = typeof keys[index + 1] === "number";
    if (!Object.hasOwn(target, key)) target[key] = wantsArray ? [] : Object.create(null);
    const next = target[key];
    if (!next || typeof next !== "object" || Array.isArray(next) !== wantsArray) {
      throw new Error("A mapped request field conflicts with another field.");
    }
    container = next as Container;
  }
  throw new Error("A request field path must name a field.");
}
