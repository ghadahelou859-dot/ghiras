import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const code = fs.readFileSync(new URL("../sw.js", import.meta.url), "utf8");
function setup(scope, privateBuild = false) {
  const handlers = {}, actions = [], requests = [];
  let cached = { redirected: false, type: "basic" };
  const shell = "ghiras-shell-" + scope + "-old";
  const context = {
    URL, Request,
    self: {
      registration: { scope, unregister: async () => actions.push("unregister") },
      skipWaiting: async () => actions.push("skipWaiting"),
      clients: { claim: async () => actions.push("claim") },
      addEventListener: (name, handler) => handlers[name] = handler,
    },
    caches: {
      keys: async () => [shell, "unrelated-cache"],
      delete: async key => actions.push("delete:" + key),
      open: async () => ({
        addAll: async reqs => requests.push(...reqs),
        match: async () => cached,
      }),
    },
    fetch: async () => "network",
  };
  vm.runInNewContext(code.replace("const privateBuild = false;", "const privateBuild = " + privateBuild + ";"), context);
  return {
    handlers, actions, requests, shell,
    setCache: value => { cached = value; },
    async lifecycle(name) {
      let promise;
      handlers[name]({ waitUntil: p => { promise = p; } });
      await promise;
    },
    async fetch(path) {
      let promise;
      handlers.fetch?.({
        request: new Request(new URL(path, scope)),
        respondWith: p => { promise = p; },
      });
      return promise ? await promise : "pass-through";
    },
  };
}

for (const [scope, flag] of [
  ["https://private.chatgpt.site/", false],
  ["https://example.com/", true],
]) {
  const p = setup(scope, flag);
  await p.lifecycle("install");
  await p.lifecycle("activate");
  assert.deepEqual(p.actions, ["skipWaiting", "delete:" + p.shell, "claim", "unregister"]);
  assert.equal(p.requests.length, 0);
  assert.equal(await p.fetch(""), "pass-through");
  assert.equal(await p.fetch("index.html"), "pass-through");
  assert.equal(await p.fetch("?code=test"), "pass-through");
}
const n = setup("https://example.com/");
await n.lifecycle("install");
assert(n.requests.every(req => req.redirect === "error"));
assert(n.requests.some(req => req.url === "https://example.com/"));
assert(!n.requests.some(req => req.url.endsWith("/index.html")));
assert.equal(await n.fetch("?code=test"), "pass-through");
assert.equal(await n.fetch("signin-with-chatgpt"), "pass-through");
assert.equal((await n.fetch("")).type, "basic");
n.setCache({ redirected: true, type: "basic" });
assert.equal(await n.fetch(""), "network");
n.setCache({ redirected: false, type: "opaqueredirect" });
assert.equal(await n.fetch("index.html"), "network");
console.log("Private Safari redirect pass-through, worker retirement, scoped cache cleanup and ordinary offline shell checks passed");
