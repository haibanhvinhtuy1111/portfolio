/// <reference lib="webworker" />

interface WasmExports extends WebAssembly.Exports {
  benchmark_batch_reconcile: (lineCount: number, buildQty: number, attritionBps: number) => number;
}

interface BenchmarkRequest {
  lineCount: number;
  buildQty: number;
  attritionPct: number;
  wasmUrl: string;
}

function jsBenchmarkBatchReconcile(
  lineCount: number,
  buildQty: number,
  attritionBps: number,
): number {
  let shortages = 0;
  for (let i = 0; i < lineCount; i += 1) {
    const qtyPerBoard = (i % 16) + 1;
    const hash = Math.imul(i, 2_654_435_761) >>> 16;
    const onHand = (hash % 24_000) + 500;
    const base = qtyPerBoard * buildQty;
    const attrition = Math.floor((base * attritionBps + 9_999) / 10_000);
    const totalReq = base + attrition;
    if (onHand < totalReq) {
      shortages += 1;
    }
  }
  return shortages;
}

let cachedWasm: WasmExports | null = null;

async function loadWasm(wasmUrl: string): Promise<WasmExports> {
  if (cachedWasm) return cachedWasm;
  const response = await fetch(wasmUrl);
  const bytes = await response.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes);
  cachedWasm = instance.exports as WasmExports;
  return cachedWasm;
}

self.addEventListener('message', async (event: MessageEvent<BenchmarkRequest>) => {
  const { lineCount, buildQty, attritionPct, wasmUrl } = event.data;
  const attritionBps = Math.round(attritionPct * 100);

  try {
    const wasm = await loadWasm(wasmUrl);

    // Warm-up passes to stabilize JIT & WASM instruction caches
    jsBenchmarkBatchReconcile(5_000, buildQty, attritionBps);
    wasm.benchmark_batch_reconcile(5_000, buildQty, attritionBps);

    const jsStart = performance.now();
    const jsShortages = jsBenchmarkBatchReconcile(lineCount, buildQty, attritionBps);
    const jsMs = Math.max(0.05, performance.now() - jsStart);

    const wasmStart = performance.now();
    const wasmShortages = wasm.benchmark_batch_reconcile(lineCount, buildQty, attritionBps) >>> 0;
    const wasmMs = Math.max(0.05, performance.now() - wasmStart);

    self.postMessage({
      ok: true,
      lineCount,
      jsMs: Number(jsMs.toFixed(2)),
      wasmMs: Number(wasmMs.toFixed(2)),
      jsShortages,
      wasmShortages,
      checksumMatch: jsShortages === wasmShortages,
      wasmRowsPerSec: Math.round((lineCount / wasmMs) * 1000),
      speedup: Number((jsMs / wasmMs).toFixed(2)),
    });
  } catch (error) {
    self.postMessage({
      ok: false,
      error: error instanceof Error ? error.message : 'WASM benchmark failed',
    });
  }
});
