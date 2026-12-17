import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import fr from "../../src/i18n/locales/fr.json";

// Guards the translation file: every key the code asks for exists, and the
// file holds no key the code no longer uses.

const SRC = join(__dirname, "../../src");

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });

const flatten = (obj: object, prefix = ""): string[] =>
  Object.entries(obj).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return value && typeof value === "object" && !Array.isArray(value)
      ? flatten(value, path)
      : [path];
  });

// Plural forms (count_one, count_other) are asked for as "count".
const known = new Set(flatten(fr).map((k) => k.replace(/_(one|other|many)$/, "")));
const code = sourceFiles(SRC).map((f) => readFileSync(f, "utf8")).join("\n");

// Literal keys: t("a.b"), i18nKey="a.b", and "a.b.c" strings used as keys.
const literalKeys = [
  ...code.matchAll(/\bt\(\s*"([a-zA-Z0-9_.]+)"/g),
  ...code.matchAll(/i18nKey="([a-zA-Z0-9_.]+)"/g),
  ...code.matchAll(/key: "([a-zA-Z0-9_.]+)"/g),
  ...code.matchAll(/"(layout\.titles\.[a-zA-Z]+)"/g),
].map((m) => m[1]);

// Keys built at runtime, e.g. t(`platforms.${p.id}`): their prefixes.
const dynamicPrefixes = [...code.matchAll(/t\(\s*`([a-zA-Z0-9_.]+)\.\$\{/g)].map(
  (m) => m[1],
);

describe("French translations", () => {
  it("contain every key used in the code", () => {
    const missing = literalKeys.filter((k) => k.includes(".") && !known.has(k));
    expect(missing).toEqual([]);
  });

  it("have no key left unused by the code", () => {
    const used = new Set(literalKeys);
    const unused = [...known].filter(
      (k) =>
        !used.has(k) &&
        !dynamicPrefixes.some((p) => k.startsWith(`${p}.`)) &&
        !code.includes(`"${k}"`),
    );
    expect(unused).toEqual([]);
  });

  it("are written with French typography for ellipses", () => {
    const values = JSON.stringify(fr);
    expect(values).not.toMatch(/\.\.\./);
  });
});
