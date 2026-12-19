// The only script of the sandbox frame: an opaque origin whose policy allows this script (by hash) and blob: Workers,
// and nothing else. It never evaluates code itself. It starts one Worker per side from the bundled text, takes the
// Worker's private port (the first message, sent before the code under test runs) and ignores the Worker's global
// channel after that, times every call, replaces a Worker whose call ran past the limit, and relays outcomes to the host
// over one MessagePort. Outcomes stay JSON text here, at most `limits.outcome` characters each and `limits.batch` per
// batch; anything else becomes the OVERSIZE outcome. The host parses and checks them.
//
// host → frame: { id, op: "load", side, code, startMs, limits } → { id, exports } or { id, failure }
//               { id, op: "call", side, name, batch, timeoutMs } → { id, outcomes: string[] }
// Calls of one side run one batch at a time, in the order they came.
// Before the first answer the frame checks its own policy: a probe Worker, and a Worker the probe starts, each fetch a
// data: URL and an https: URL on an unroutable host (0.0.0.0, port 9, so nothing leaves the machine even if allowed).
// The https: fetch counts as cut only when the policy reports a violation for it; any other result counts as reached.
// If anything is reached, the policy does not hold in this browser and the frame refuses to run anything: its hello
// is { id: 0, refused }.
(() => {
  const OVERSIZE = '{"kind":"throw","name":"Sandbox","message":"outcome too large or malformed"}';
  const TIMEOUT = '{"kind":"timeout"}';
  const sides = {};
  let port;

  const CHECK = `
    const check = async () => {
      const data = await fetch("data:,x").then(() => "reached", () => "cut");
      const violated = new Promise((resolve) =>
        addEventListener("securitypolicyviolation", (e) => String(e.blockedURI).startsWith("https://0.0.0.0") && resolve("cut")));
      const https = await Promise.race([
        violated,
        fetch("https://0.0.0.0:9/unsaid-self-check").then(() => "reached", () => new Promise((resolve) => setTimeout(resolve, 1000, "reached"))),
      ]);
      return data === "cut" && https === "cut" ? "cut" : "reached";
    };`;
  const PROBE = `${CHECK}
    const nested = () => new Promise((resolve) => {
      try {
        const w = new Worker(URL.createObjectURL(new Blob([${JSON.stringify(CHECK)} + "check().then(postMessage)"])));
        w.onmessage = (e) => resolve(e.data);
        w.onerror = (e) => (e.preventDefault(), resolve("cut"));
      } catch { resolve("cut"); }
    });
    Promise.all([check(), nested()]).then((results) => postMessage(results));`;
  const selfCheck = () =>
    new Promise((resolve) => {
      let worker;
      const done = (refused) => (clearTimeout(timer), worker?.terminate(), resolve(refused));
      const timer = setTimeout(() => done("the network self-check did not finish"), 5000);
      try {
        worker = new Worker(URL.createObjectURL(new Blob([PROBE], { type: "text/javascript" })));
        worker.onmessage = (e) => {
          const [direct, nested] = Array.isArray(e.data) ? e.data : [];
          done(direct !== "cut" ? "a Worker reached the network" : nested !== "cut" ? "a nested Worker reached the network" : null);
        };
        worker.onerror = (e) => (e.preventDefault(), done("the self-check Worker did not start"));
      } catch {
        done("the self-check Worker did not start");
      }
    });

  const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  const text = (value, max) => (typeof value === "string" && value.length <= max ? value : null);

  // Starts (or restarts) the Worker of a side. Resolves with { exports } or { failure }, never rejects.
  const start = (side) =>
    new Promise((resolve) => {
      let worker;
      const done = (state) => {
        clearTimeout(timer);
        if (worker) worker.onmessage = worker.onerror = null;
        resolve(state);
      };
      const timer = setTimeout(() => {
        worker?.terminate();
        done({ failure: TIMEOUT });
      }, side.startMs);
      try {
        worker = side.worker = new Worker(side.url);
        worker.onmessage = (e) => {
          worker.onmessage = null; // the global channel carries the private port, once
          const private_ = e.ports?.[0];
          if (e.data !== "unsaid:port" || !private_) return done({ failure: OVERSIZE });
          side.port = private_;
          private_.onmessage = (m) => {
            const [tag, body] = Array.isArray(m.data) ? m.data : [];
            const json = text(body, side.limits.outcome);
            private_.onmessage = null;
            if (tag === "failed") return done({ failure: json ?? OVERSIZE });
            let names = null;
            try {
              names = tag === "ready" && json !== null ? JSON.parse(json) : null;
            } catch {}
            done(Array.isArray(names) ? { exports: names.filter((n) => typeof n === "string") } : { failure: OVERSIZE });
          };
        };
        worker.onerror = (e) => {
          e.preventDefault();
          done({ failure: JSON.stringify({ kind: "throw", name: "Error", message: String(e.message || "the sandbox Worker did not start") }) });
        };
      } catch (e) {
        done({ failure: JSON.stringify({ kind: "throw", name: String(e?.name), message: String(e?.message) }) });
      }
    });

  // One batch. The timer covers one call: when it fires, that call is a timeout, the Worker is replaced (its module
  // state is lost) and the rest of the batch goes to the fresh Worker. After MAX_TIMEOUTS in one batch, or when the fresh
  // Worker takes longer than one call may, the rest of the batch is timeouts too, and the Worker starts again only when
  // the next batch needs it. So a batch takes at most (inputs + MAX_TIMEOUTS) call limits plus one start.
  const MAX_TIMEOUTS = 2;
  const call = async (side, m) => {
    const outcomes = [];
    // Through `accept` too, so a load failure repeated for a whole batch still keeps to the batch cap.
    const fill = (outcome) => {
      while (outcomes.length < m.batch.length) outcomes.push(accept(outcome));
    };
    let [chars, timeouts] = [0, 0];
    const accept = (body) => {
      const json = text(body, side.limits.outcome);
      if (json === null || chars + json.length > side.limits.batch) return OVERSIZE;
      chars += json.length;
      return json;
    };
    side.ready ??= start(side);
    while (outcomes.length < m.batch.length) {
      let wait;
      const late = new Promise((resolve) => (wait = setTimeout(resolve, m.timeoutMs, { failure: TIMEOUT })));
      const state = timeouts > 0 ? await Promise.race([side.ready, late]) : await side.ready;
      clearTimeout(wait);
      if (state.failure) {
        fill(state.failure);
        break;
      }
      await new Promise((resolve) => {
        const [worker, channel, id] = [side.worker, side.port, randomId()];
        let timer;
        const arm = () => {
          clearTimeout(timer);
          timer = setTimeout(() => {
            channel.onmessage = null;
            worker.terminate();
            outcomes.push(TIMEOUT);
            timeouts += 1;
            if (timeouts < MAX_TIMEOUTS) side.ready = start(side);
            else (side.ready = null), fill(TIMEOUT);
            resolve();
          }, m.timeoutMs);
        };
        channel.onmessage = (e) => {
          if (!Array.isArray(e.data) || e.data[0] !== id) return;
          outcomes.push(accept(e.data[1]));
          if (outcomes.length < m.batch.length) return arm();
          clearTimeout(timer);
          channel.onmessage = null;
          resolve();
        };
        arm();
        channel.postMessage({ id, name: m.name, batch: m.batch.slice(outcomes.length) });
      });
    }
    return outcomes;
  };

  const onHost = async (e) => {
    const m = e.data;
    if (m.op === "load") {
      const url = URL.createObjectURL(new Blob([m.code], { type: "text/javascript" }));
      const side = (sides[m.side] = { url, startMs: m.startMs, limits: m.limits });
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
  addEventListener("message", async (e) => {
    if (port || e.source !== parent || !e.ports[0]) return;
    port = e.ports[0];
    const refused = await selfCheck();
    if (refused) return port.postMessage({ id: 0, refused });
    port.onmessage = onHost;
    port.postMessage({ id: 0 });
  });
})();
