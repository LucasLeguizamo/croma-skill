import { test } from "node:test";
import assert from "node:assert/strict";
import { cost, createCroma, type Store, type CacheEntry } from "./croma.ts";

const DATASET = "/co/secop/profile/v1"; // 1 crédito
const LIVE = "/co/rues/entity-by-nit/v1"; // 10 créditos

function memStore(): Store {
  const m = new Map<string, CacheEntry>();
  return { get: async (k) => m.get(k), set: async (k, e) => void m.set(k, e) };
}

function fakeFetch(responses: Array<{ status?: number; body?: unknown; headers?: Record<string, string> }>) {
  const calls: unknown[] = [];
  const fn = (async (_url: string, init: RequestInit) => {
    calls.push(JSON.parse(String(init.body)));
    const r = responses[Math.min(calls.length - 1, responses.length - 1)];
    return new Response(JSON.stringify(r.body ?? { data: { ok: true } }), { status: r.status ?? 200, headers: r.headers });
  }) as unknown as typeof fetch;
  return { fn, calls };
}

const base = (f: typeof fetch, extra = {}) =>
  createCroma({ apiKey: "croma_test_x", fetch: f, store: memStore(), ledgerPath: null, sleep: async () => {}, ...extra });

test("costos: dataset 1, live 10, batch por ítem único", () => {
  assert.equal(cost(DATASET), 1);
  assert.equal(cost(LIVE), 10);
  assert.equal(cost("/co/no-existe/v1"), 10);
  assert.equal(cost(`${LIVE}/batch`, { items: [{ a: 1 }, { a: 1 }, { a: 2 }] }), 20);
});

test("segunda llamada idéntica sale de la caché local y no cobra", async () => {
  const f = fakeFetch([{}]);
  const c = base(f.fn);
  await c.call(DATASET, { document: "900123456" });
  await c.call(DATASET, { document: "900123456" });
  assert.equal(f.calls.length, 1);
  assert.equal(c.spent(), 1);
});

test("el orden de las llaves del body no rompe la caché", async () => {
  const f = fakeFetch([{}]);
  const c = base(f.fn);
  await c.call("/co/secop/contracts-search/v1", { year: 2026, provider_document: "1" });
  await c.call("/co/secop/contracts-search/v1", { provider_document: "1", year: 2026 });
  assert.equal(f.calls.length, 1);
});

test("llamadas concurrentes idénticas se fusionan en una", async () => {
  const f = fakeFetch([{}]);
  const c = base(f.fn);
  await Promise.all([c.call(LIVE, { document_number: "9" }), c.call(LIVE, { document_number: "9" })]);
  assert.equal(f.calls.length, 1);
  assert.equal(c.spent(), 10);
});

test("el presupuesto se verifica antes de llamar", async () => {
  const f = fakeFetch([{}]);
  const c = base(f.fn, { budget: 5 });
  await assert.rejects(c.call(LIVE, { document_number: "9" }), /budget_exceeded/);
  assert.equal(f.calls.length, 0);
});

test("X-Cache: HIT del servidor no cuenta como gasto", async () => {
  const f = fakeFetch([{ headers: { "x-cache": "HIT", "x-ratelimit-remaining": "1490" } }]);
  const c = base(f.fn);
  await c.call(LIVE, { document_number: "9" });
  assert.equal(c.spent(), 0);
  assert.equal(c.remaining(), 1490);
});

test("402 es terminal: no reintenta ni vuelve a llamar", async () => {
  const f = fakeFetch([{ status: 402, body: { error: { code: "plan_limit_reached", message: "sin créditos" } } }]);
  const c = base(f.fn);
  await assert.rejects(c.call(DATASET, { document: "1" }), /plan_limit_reached/);
  await assert.rejects(c.call(DATASET, { document: "2" }), /plan_limit_reached/);
  assert.equal(f.calls.length, 1);
});

test("429 respeta Retry-After y reintenta", async () => {
  const f = fakeFetch([{ status: 429, headers: { "retry-after": "0" }, body: { error: { code: "rate_limited" } } }, {}]);
  const c = base(f.fn);
  await c.call(DATASET, { document: "1" });
  assert.equal(f.calls.length, 2);
  assert.equal(c.spent(), 1);
});

test("400 no se reintenta y no cobra", async () => {
  const f = fakeFetch([{ status: 400, body: { error: { code: "too_many_results", message: "acotá" } } }]);
  const c = base(f.fn);
  await assert.rejects(c.call("/co/secop/contracts-search/v1", { query: "a" }), /too_many_results/);
  assert.equal(f.calls.length, 1);
  assert.equal(c.spent(), 0);
});
