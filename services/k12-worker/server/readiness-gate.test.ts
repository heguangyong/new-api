import assert from "node:assert/strict";
import {mkdtemp, rm, writeFile} from "node:fs/promises";
import {createServer} from "node:http";
import os from "node:os";
import path from "node:path";
import {after, before, test} from "node:test";

const testRoot = await mkdtemp(path.join(os.tmpdir(), "new-api-k12-readiness-gate-"));
process.env.K12_INTERNAL_TOKEN = "readiness-gate-worker-token";
process.env.K12_AUTOMATION_ENABLED = "true";
process.env.K12_SENTINEL_ENABLED = "true";
process.env.K12_DATA_DIR = path.join(testRoot, "data");
process.env.K12_COMPAT_CONFIG_FILE = path.join(testRoot, "compat-config.json");
process.env.K12_JSON_OUT_DIR = path.join(testRoot, "json");
process.env.K12_SENTINEL_SDK_FILE = path.join(testRoot, "sdk.js");

await writeFile(process.env.K12_SENTINEL_SDK_FILE, "t.init=we,t.sessionObserverToken=async function(t){");

const {handler, initializeState} = await import("./index.js");

let baseUrl = "";
const server = createServer((request, response) => {
  void handler(request, response);
});

before(async () => {
  await initializeState();
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("test server did not bind");
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
  await rm(testRoot, {recursive: true, force: true});
});

test("returns 409 when execution is enabled but configuration is blocked", async () => {
  const response = await fetch(`${baseUrl}/api/tasks`, {
    method: "POST",
    headers: {
      authorization: "Bearer readiness-gate-worker-token",
      "content-type": "application/json",
    },
    body: "{}",
  });

  assert.equal(response.status, 409);
  const payload = await response.json() as {
    readiness: {
      executionEnabled: boolean;
      configurationReady: boolean;
      blockers: string[];
    };
  };
  assert.equal(payload.readiness.executionEnabled, true);
  assert.equal(payload.readiness.configurationReady, false);
  assert.ok(payload.readiness.blockers.includes("default_password"));
  assert.ok(payload.readiness.blockers.includes("workspace"));
  assert.ok(payload.readiness.blockers.includes("email_source"));
});
