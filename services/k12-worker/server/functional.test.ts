import assert from "node:assert/strict";
import {mkdtemp, rm, stat} from "node:fs/promises";
import {createServer} from "node:http";
import os from "node:os";
import path from "node:path";
import {after, before, test} from "node:test";

const testRoot = await mkdtemp(path.join(os.tmpdir(), "new-api-k12-functional-"));
const dataDir = path.join(testRoot, "data");
process.env.K12_INTERNAL_TOKEN = "functional-worker-token";
process.env.K12_DATA_DIR = dataDir;
process.env.K12_COMPAT_CONFIG_FILE = path.join(testRoot, "compat-config.json");
process.env.K12_JSON_OUT_DIR = path.join(testRoot, "json");

const {handler, initializeState} = await import("./index.js");

let baseUrl = "";
const server = createServer((request, response) => {
  void handler(request, response);
});

function workerFetch(pathname: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("authorization", "Bearer functional-worker-token");
  return fetch(`${baseUrl}${pathname}`, {...init, headers});
}

function jsonRequest(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: {"content-type": "application/json"},
    body: JSON.stringify(body),
  };
}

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

test("completes readiness, mailbox, policy, and backup lifecycle", async () => {
  const initialConfigResponse = await workerFetch("/api/config");
  assert.equal(initialConfigResponse.status, 200);
  const initialConfig = (await initialConfigResponse.json()) as {config: Record<string, unknown>};
  assert.deepEqual(initialConfig.config.workspaceIds, []);
  assert.equal(initialConfig.config.defaultPasswordPresent, false);
  assert.equal(initialConfig.config.runSub2Api, false);

  const initialReadinessResponse = await workerFetch("/api/readiness");
  assert.equal(initialReadinessResponse.status, 200);
  const initialReadiness = await initialReadinessResponse.json() as {
    ready: boolean;
    configurationReady: boolean;
    executionEnabled: boolean;
    blockers: string[];
  };
  assert.equal(initialReadiness.ready, false);
  assert.equal(initialReadiness.configurationReady, false);
  assert.equal(initialReadiness.executionEnabled, false);
  assert.ok(initialReadiness.blockers.includes("default_password"));
  assert.ok(initialReadiness.blockers.includes("workspace"));
  assert.ok(initialReadiness.blockers.includes("email_source"));

  const configResponse = await workerFetch("/api/config", jsonRequest("PATCH", {
    defaultPassword: "FunctionalPass123!",
    workspaceIds: ["11111111-1111-4111-8111-111111111111"],
    runWorkspaceJoin: true,
    runSub2Api: false,
    openaiProxyUrls: [],
  }));
  assert.equal(configResponse.status, 200);

  const importResponse = await workerFetch("/api/emails/import", jsonRequest("POST", {
    text: "operator@example.com----MailboxPass123!",
    otpMode: "manual",
  }));
  assert.equal(importResponse.status, 200);
  const imported = await importResponse.json() as {added: number; total: number};
  assert.equal(imported.added, 1);
  assert.equal(imported.total, 1);

  const readyConfigResponse = await workerFetch("/api/readiness");
  const readyConfig = await readyConfigResponse.json() as {
    ready: boolean;
    configurationReady: boolean;
    executionEnabled: boolean;
    warnings: string[];
  };
  assert.equal(readyConfig.configurationReady, true);
  assert.equal(readyConfig.executionEnabled, false);
  assert.equal(readyConfig.ready, false);
  assert.ok(readyConfig.warnings.includes("openai_proxy"));

  const emailsResponse = await workerFetch("/api/emails");
  const emailList = await emailsResponse.json() as {items: Array<Record<string, unknown>>; count: number};
  assert.equal(emailList.count, 1);
  const email = emailList.items[0];
  assert.equal(email.email, "operator@example.com");
  assert.equal(email.passwordPresent, true);
  assert.equal("password" in email, false);
  assert.equal("refreshToken" in email, false);
  assert.equal("raw" in email, false);

  const blockedTaskResponse = await workerFetch("/api/tasks", jsonRequest("POST", {emailIds: [email.id]}));
  assert.equal(blockedTaskResponse.status, 403);
  const blockedTask = await blockedTaskResponse.json() as {readiness: {configurationReady: boolean}};
  assert.equal(blockedTask.readiness.configurationReady, true);

  const exportResponse = await workerFetch("/api/data/export");
  assert.equal(exportResponse.status, 200);
  const exported = await exportResponse.json() as Record<string, unknown>;

  const deleteResponse = await workerFetch("/api/emails/delete", jsonRequest("POST", {ids: [email.id]}));
  assert.equal(deleteResponse.status, 200);
  const emptyList = await (await workerFetch("/api/emails")).json() as {count: number};
  assert.equal(emptyList.count, 0);

  const restoreResponse = await workerFetch("/api/data/import", jsonRequest("POST", exported));
  assert.equal(restoreResponse.status, 200);
  const restored = await restoreResponse.json() as {emails: number; tasks: number; backupFile: string};
  assert.equal(restored.emails, 1);
  assert.equal(restored.tasks, 0);
  assert.ok(path.resolve(restored.backupFile).startsWith(path.resolve(dataDir)));
  assert.equal((await stat(restored.backupFile)).isFile(), true);

  const restoredList = await (await workerFetch("/api/emails")).json() as {count: number};
  assert.equal(restoredList.count, 1);
});
