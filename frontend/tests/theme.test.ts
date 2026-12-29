import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parsePreference, resolveTheme, THEME_STORAGE_KEY } from "../src/context/theme.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("a saved choice wins over the system", () => {
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(resolveTheme("dark", false), "dark");
});

test("system follows the computer", () => {
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");
});

test("nothing saved, or an unknown value, means system", () => {
  for (const saved of [null, "", "system", "purple"]) assert.equal(parsePreference(saved), "system");
  assert.equal(parsePreference("dark"), "dark");
});

test("the script in index.html reads the same key", () => {
  assert.ok(read("../index.html").includes(`getItem('${THEME_STORAGE_KEY}')`));
});

function tokens(theme: string) {
  const css = read("../src/index.css");
  const block = css.slice(css.indexOf(`[data-theme="${theme}"] {`)).split("}")[0];
  return Object.fromEntries([...block.matchAll(/--([\w-]+): (#[0-9A-F]{6});/g)].map((match) => [match[1], match[2]]));
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

for (const theme of ["light", "dark"]) {
  test(`${theme} colors are readable (WCAG AA)`, () => {
    const color = tokens(theme);
    const check = (front: string, back: string, minimum: number) => {
      const ratio = contrast(color[front], color[back]);
      assert.ok(ratio >= minimum, `${front} on ${back} is ${ratio.toFixed(2)}, needs ${minimum}`);
    };
    const surfaces = ["bg", "surface", "surface-raised", "surface-hover"];
    for (const text of ["text", "text-secondary", "text-muted", "accent", "success", "warning", "danger", "info"]) {
      for (const surface of surfaces) check(text, surface, 4.5);
    }
    for (const tone of ["accent", "success", "warning", "danger", "info"]) check(tone, `${tone}-soft`, 4.5);
    for (const text of ["text", "text-secondary"]) check(text, "surface-active", 4.5);
    check("on-accent", "accent-solid", 4.5);
    check("on-accent", "accent-hover", 4.5);
    for (const type of ["component", "page", "api", "config", "data", "other"]) check(`file-${type}`, "surface", 3);
    for (const surface of ["bg", "surface"]) check("border-input", surface, 3);
    check("focus-ring", "bg", 3);
    check("edge-default", "graph-bg", 3);
  });
}
