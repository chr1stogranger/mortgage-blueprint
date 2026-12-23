// scripts/settlement/engine.mjs: dev only. Runs the Blueprint's OWN closing
// math in Node, outside React.
//
// Cash to close is worked out inside one useMemo (`calcBase`) in
// src/MortgageBlueprint.jsx, so there is nothing to import. Rather than keep a
// second copy of that math here, this reads the component's source, takes
// calcBase, loadState and applyFeePatch plus every declaration they use, puts
// a tiny stand-in under useState / useMemo / useRef, and bundles that. Change
// the app and this changes with it. The app is only read, never written.
//
// Effects are run too, the way React runs them (on mount, then when a listed
// dependency changes, until nothing moves): every top-level effect that sets
// something the closing math reads and touches no network, storage or page.
// `skipped` names the ones left out. `reopen()` is a real save and reopen: what
// the app would save, loaded into a fresh page.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
const { parse } = require("@babel/parser");
const traverse = require("@babel/traverse").default;

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../src");
const ROOTS = ["calcBase", "loadState", "applyFeePatch", "liveState", "pickTransactionType"];
const OUTSIDE = /\b(await|fetch|document|window|localStorage|sessionStorage|LS|setTimeout|setInterval|addEventListener|navigator)\b|\bapi[A-Z]/;

/** The generated module's source, plus what went into it. */
export function sliceSource(code) {
  const ast = parse(code, { sourceType: "module", plugins: ["jsx", "importMeta"] });
  let comp = null;
  traverse(ast, {
    Function(p) {
      if (!comp && ROOTS.every((n) => p.scope.hasOwnBinding(n))) { comp = p; p.stop(); }
    },
  });
  if (!comp) throw new Error(`MortgageBlueprint.jsx no longer has ${ROOTS.join(", ")} in one component`);
  const prog = comp.scope.getProgramParent();
  const imports = new Map(); // local name -> import text
  const picked = { mod: new Map(), comp: new Map() }; // start -> text
  const seen = new Set();
  const text = (n) => code.slice(n.start, n.end);

  const follow = (p) => p.traverse({
    Identifier(q) {
      const target = q.isReferencedIdentifier() || q.parentPath.isAssignmentExpression();
      if (target) need(q.node.name, q.scope);
    },
    JSXIdentifier(q) { if (q.isReferencedIdentifier()) need(q.node.name, q.scope); },
  });
  function need(name, scope) {
    const b = scope.getBinding(name);
    if (!b || (b.scope !== comp.scope && b.scope !== prog)) return;
    const where = b.scope === prog ? "mod" : "comp";
    if (seen.has(`${where}:${name}`)) return;
    seen.add(`${where}:${name}`);
    if (b.kind === "module") {
      const from = b.path.parent.source.value;
      const s = b.path.node;
      if (from === "react") return; // the stand-ins below
      const what = s.type === "ImportDefaultSpecifier" ? s.local.name
        : s.type === "ImportNamespaceSpecifier" ? `* as ${s.local.name}`
        : `{ ${s.imported.name ?? JSON.stringify(s.imported.value)} as ${s.local.name} }`;
      // A shared hook (sign-in, sync) has no page to live in here: signed out, nothing open.
      if (/^use[A-Z]/.test(name)) { imports.set(name, `const ${name} = () => __noHook;`); return; }
      imports.set(name, `import ${what} from ${JSON.stringify(from)};`);
      return;
    }
    // Props are borrower-page plumbing: here it is the loan officer's own app, which is given none.
    if (b.kind === "param") { picked[where].set(-seen.size, `const ${name} = undefined;`); return; }
    const p = b.path;
    if (!picked[where].has(p.node.start)) {
      picked[where].set(p.node.start, p.isVariableDeclarator() ? `${p.parent.kind} ${text(p.node)};` : text(p.node));
      follow(p);
    }
  }
  ROOTS.forEach((n) => need(n, comp.scope));

  // useState pairs in the slice, by name.
  function findStates() {
    const out = [];
    comp.get("body").traverse({
      VariableDeclarator(p) {
        if (p.scope !== comp.scope || !picked.comp.has(p.node.start)) return;
        if (p.node.init?.type === "CallExpression" && /useState$/.test(text(p.node.init.callee)) && p.node.id.type === "ArrayPattern") out.push(p.node.id.elements[0].name);
      },
    });
    return out;
  }

  const findSetters = () => {
    const out = [];
    comp.get("body").traverse({ VariableDeclarator(p) {
      if (p.scope === comp.scope && picked.comp.has(p.node.start) && p.node.id.type === "ArrayPattern" && p.node.id.elements[1] && /useState$/.test(text(p.node.init?.callee || p.node.id))) out.push(p.node.id.elements.map((x) => x.name));
    } });
    return out;
  };

  // Effects that write to a state in the slice.
  const effects = []; const skipped = [];
  const statesNow = new Set(findStates());
  comp.get("body").get("body").forEach((st) => {
    const call = st.isExpressionStatement() && st.get("expression");
    if (!call || !call.isCallExpression() || !/^(React\.)?useEffect$/.test(text(call.node.callee))) return;
    const body = text(st.node); const line = st.node.loc.start.line;
    const sets = [...body.matchAll(/\bset([A-Z]\w*)\(/g)].map((m) => m[1][0].toLowerCase() + m[1].slice(1));
    const fills = sets.filter((n) => statesNow.has(n));
    if (!fills.length && !/applySectionC|applyFeePatch|applyTypeDefaults/.test(body)) return;
    if (OUTSIDE.test(body)) { skipped.push({ line, sets: fills }); return; }
    const keep = [new Set(seen), new Map(imports), new Map(picked.mod), new Map(picked.comp)];
    try { follow(st); effects.push({ line, text: body }); } catch {
      skipped.push({ line, sets: fills });
      [seen, imports, picked.mod, picked.comp].forEach((m, i) => { m.clear(); keep[i].forEach((v, k) => (m instanceof Map ? m.set(k, v) : m.add(v))); });
    }
  });

  const states = findStates();
  const settersOf = () => findSetters().map(([n, set]) => `${n}: ${set}`).join(", ");

  // Inputs the memo reads but does not list as dependencies: on screen those
  // wait for something else to change.
  const calcDecl = comp.scope.getOwnBinding("calcBase").path;
  const listed = new Set((calcDecl.node.init.arguments[1]?.elements || []).map((e) => e?.name));
  const reads = new Set();
  calcDecl.get("init.arguments.0").traverse({ Identifier(q) {
    if (q.isReferencedIdentifier() && q.scope.getBinding(q.node.name)?.scope === comp.scope) reads.add(q.node.name);
  } });
  const staleInputs = [...reads].filter((n) => states.includes(n) && !listed.has(n));

  const inOrder = (m) => [...m.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]).join("\n");
  const out = `${[...imports.values()].join("\n")}
let __store = () => null;
const localStorage = { getItem: (k) => __store(k), setItem() {}, removeItem() {} };
const window = { localStorage, sessionStorage: localStorage, location: { search: "", pathname: "/", hash: "" }, innerWidth: 1280, matchMedia: () => ({ matches: false }) };
const __noHook = { onlineUsers: [] };
let __slots, __i, __fx, __dirty;
const useState = (init) => { const i = __i++, s = __slots; if (!(i in s)) s[i] = typeof init === "function" ? init() : init;
  return [s[i], (v) => { const n = typeof v === "function" ? v(s[i]) : v; if (!Object.is(n, s[i])) { s[i] = n; __dirty = true; } }]; };
const useRef = (init) => { const i = __i++; if (!(i in __slots)) __slots[i] = { current: init }; return __slots[i]; };
// Kept until a listed dependency changes, as React does: a dependency left off shows up here too.
const __same = (a, b) => a && b && a.length === b.length && a.every((d, k) => Object.is(d, b[k]));
const useMemo = (f, deps) => { const i = __i++, was = __slots[i]; if (was && __same(was.deps, deps)) return was.v; const v = f(); __slots[i] = { v, deps }; return v; };
const useCallback = (f, deps) => useMemo(() => f, deps);
const useEffect = (f, deps) => { const i = __i++, was = __slots[i];
  if (i in __slots && __same(deps, was)) return;
  __slots[i] = deps; __fx.push(f); };
const React = { useState, useRef, useMemo, useCallback, useEffect };
${inOrder(picked.mod)}
// storage: what localStorage answers for a key (a loan officer's own fee sheet).
export function createEngine({ storage = () => null } = {}) {
  let slots = [];
  const render = () => {
    __slots = slots; __i = 0; __fx = []; __store = storage;
${inOrder(picked.comp)}
${effects.map((e) => e.text).join("\n")}
    return { set: { ${settersOf()} }, calc: calcBase, loadState, applyFeePatch, liveState, pickTransactionType, effects: __fx, state: { ${states.join(", ")} } };
  };
  // Render, run what is due, until a render leaves nothing to run.
  const settle = () => {
    for (let n = 0; n < 25; n += 1) { __dirty = false; const r = render(); r.effects.forEach((f) => f()); if (!__dirty) return r; }
    throw new Error("the app's effects never settle: two of them undo each other");
  };
  settle();
  const act = (name) => (x) => { settle()[name](x); settle(); };
  return {
    load: act("loadState"), patch: act("applyFeePatch"), pickType: act("pickTransactionType"),
    /** One field changed by hand, through its own setter. */
    set(k, v) { settle().set[k](v); settle(); },
    save() { return JSON.parse(JSON.stringify(settle().liveState())); },
    reopen() { const saved = this.save(); slots = []; settle(); settle().loadState(saved); settle(); },
    read() { const { calc, state } = settle(); return { calc, state }; },
  };
}
`;
  return { code: out, states, staleInputs, effectLines: effects.map((e) => e.line), skipped, size: picked.comp.size };
}

let loaded = null;
/** → { createEngine, staleInputs, effectLines, skipped } built from the app as it is on disk. */
export function loadEngine() {
  return (loaded ||= (async () => {
    const slice = sliceSource(fs.readFileSync(path.join(SRC, "MortgageBlueprint.jsx"), "utf8"));
    const r = await build({
      stdin: { contents: slice.code, resolveDir: SRC, loader: "jsx", sourcefile: "blueprint-slice.jsx" },
      bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", logLevel: "silent",
      define: { "import.meta.env": "{}" }, loader: { ".png": "empty", ".svg": "empty", ".css": "empty" },
    });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bp-slice-"));
    try {
      const f = path.join(dir, "slice.mjs");
      fs.writeFileSync(f, r.outputFiles[0].contents);
      const m = await import(pathToFileURL(f).href);
      return { createEngine: m.createEngine, staleInputs: slice.staleInputs, effectLines: slice.effectLines, skipped: slice.skipped };
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  })());
}
