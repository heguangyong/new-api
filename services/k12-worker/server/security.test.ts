import assert from "node:assert/strict";
import {mkdtemp, rm} from "node:fs/promises";
import {createServer} from "node:http";
import os from "node:os";
import path from "node:path";
import {after, before, test} from "node:test";

const testRoot = await mkdtemp(path.join(os.tmpdir(), "new-api-k12-security-"));
process.env.K12_INTERNAL_TOKEN = "worker-test-token";
process.env.K12_DATA_DIR = path.join(testRoot, "data");
process.env.K12_COMPAT_CONFIG_FILE = path.join(testRoot, "compat-config.json");
process.env.K12_JSON_OUT_DIR = path.join(testRoot, "json");

const {automationMutationBlocked, boot, handler, initializeState, publicTask, secureTokenEqual} = await import("./index.js");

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

test("uses constant-time token digest comparison", () => {
  assert.equal(secureTokenEqual("same", "same"), true);
  assert.equal(secureTokenEqual("wrong", "same"), false);
});

test("requires an internal token at boot", async () => {
  const token = process.env.K12_INTERNAL_TOKEN;
  delete process.env.K12_INTERNAL_TOKEN;
  await assert.rejects(boot(), /K12_INTERNAL_TOKEN is required/);
  process.env.K12_INTERNAL_TOKEN = token;
});

test("keeps health minimal and rejects unauthenticated API calls", async () => {
  const health = await fetch(`${baseUrl}/healthz`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), {ok: true});

  const unauthorized = await fetch(`${baseUrl}/api/summary`);
  assert.equal(unauthorized.status, 401);
});

test("does not serve the legacy web UI by default", async () => {
  const response = await fetch(`${baseUrl}/`);
  assert.equal(response.status, 404);
});

test("blocks task creation and retry while automation switches are off", async () => {
  assert.equal(automationMutationBlocked("POST", "/api/tasks"), true);
  assert.equal(automationMutationBlocked("POST", "/api/tasks/task-1/retry"), true);
  assert.equal(automationMutationBlocked("POST", "/api/tasks/task-1/cancel"), false);

  const response = await fetch(`${baseUrl}/api/tasks`, {
    method: "POST",
    headers: {
      authorization: "Bearer worker-test-token",
      "content-type": "application/json",
    },
    body: "{}",
  });
  assert.equal(response.status, 403);
});

test("redacts raw access tokens from public task payloads", () => {
  const payload = publicTask({
    id: "task-1",
    emailId: "email-1",
    email: "user@example.com",
    status: "success",
    route: "request",
    workspaceIds: [],
    runWorkspaceJoin: true,
    runSub2Api: false,
    sub2apiGroupName: "k12",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    workspaceResults: [],
    accessToken: "secret-token",
    logs: [],
  });
  assert.equal("accessToken" in payload, false);
});
