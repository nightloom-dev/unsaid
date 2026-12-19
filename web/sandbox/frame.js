// The only script of the sandbox frame: an opaque origin whose policy allows this script (by hash) and blob: Workers,
// and nothing else. It never evaluates code itself. It starts one Worker per side from the bundled text, times every
// call, replaces a Worker whose call ran past the limit, and relays outcomes to the host over one MessagePort.
//
// host → frame: { id, op: "load", side, code, startMs } → { id, exports } or { id, failure }
//               { id, op: "call", side, name, batch, timeoutMs } → { id, outcomes }
// Calls of one side run one batch at a time, in the order they came.
(() => {
  const sides = {};
  let port;

  // Starts (or restarts) the Worker of a side. Resolves with { exports } or { failure }, never rejects.
  const start = (side) =>
    new Promise((resolve) => {
      const done = (state) => {
        clearTimeout(timer);
        if (side.worker) side.worker.onmessage = side.worker.onerror = null;
        resolve(state);
      };
      const timer = setTimeout(() => {
        side.worker?.terminate();
        done({ failure: { kind: "timeout" } });
      }, side.startMs);
      try {
        side.worker = new Worker(side.url);
        side.worker.onmessage = (e) => {
          if (e.data?.ready) done(e.data.failure ? { failure: e.data.failure } : { exports: e.data.exports });
        };
        side.worker.onerror = (e) => {
          e.preventDefault();
          done({ failure: { kind: "throw", name: "Error", message: String(e.message || "the sandbox Worker did not start") } });
        };
      } catch (e) {
        done({ failure: { kind: "throw", name: String(e?.name), message: String(e?.message) } });
      }
    });

  // One batch. The timer covers one call: when it fires, that call is a timeout, the Worker is replaced (its module
  // state is lost) and the rest of the batch goes to the fresh Worker.
  const call = async (side, m) => {
    const outcomes = [];
    while (outcomes.length < m.batch.length) {
      const state = await side.ready;
      if (state.failure) {
        while (outcomes.length < m.batch.length) outcomes.push(state.failure);
        break;
      }
      await new Promise((resolve) => {
        const worker = side.worker;
        let timer;
        const arm = () => {
          clearTimeout(timer);
          timer = setTimeout(() => {
            worker.onmessage = null;
            worker.terminate();
            side.ready = start(side);
            outcomes.push({ kind: "timeout" });
            resolve();
          }, m.timeoutMs);
        };
        worker.onmessage = (e) => {
          if (e.data?.id !== m.id) return;
          outcomes.push(e.data.outcome);
          if (outcomes.length < m.batch.length) return arm();
          clearTimeout(timer);
          resolve();
        };
        arm();
        worker.postMessage({ id: m.id, name: m.name, batch: m.batch.slice(outcomes.length) });
      });
    }
    return outcomes;
  };

  const onHost = async (e) => {
    const m = e.data;
    if (m.op === "load") {
      const side = (sides[m.side] = { url: URL.createObjectURL(new Blob([m.code], { type: "text/javascript" })), startMs: m.startMs });
      side.ready = start(side);
      side.queue = side.ready;
      port.postMessage({ id: m.id, ...(await side.ready) });
    } else if (m.op === "call") {
      const side = sides[m.side];
      const turn = side.queue.then(() => call(side, m));
      side.queue = turn.catch(() => {});
      port.postMessage({ id: m.id, outcomes: await turn });
    }
  };

  // The host hands over one MessagePort; everything after that goes through it.
  addEventListener("message", (e) => {
    if (port || e.source !== parent || !e.ports[0]) return;
    port = e.ports[0];
    port.onmessage = onHost;
    port.postMessage({ id: 0 });
  });
})();
