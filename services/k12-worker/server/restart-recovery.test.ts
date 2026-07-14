import assert from "node:assert/strict";
import {mkdtemp, mkdir, rm, writeFile} from "node:fs/promises";
import {createServer} from "node:http";
import os from "node:os";
import path from "node:path";
import {after, before, test} from "node:test";

const testRoot = await mkdtemp(path.join(os.tmpdir(), "new-api-k12-restart-"));
const dataDir = path.join(testRoot, "data");
process.env.K12_INTERNAL_TOKEN = "restart-worker-token";
process.env.K12_DATA_DIR = dataDir;
process.env.K12_COMPAT_CONFIG_FILE = path.join(testRoot, "compat-config.json");
process.env.K12_JSON_OUT_DIR = path.join(testRoot, "json");

const now = new Date().toISOString();
await mkdir(dataDir, {recursive: true});
await writeFile(path.join(dataDir, "config.json"), JSON.stringify({
  defaultPassword: "RestartPass123!",
  workspaceIds: ["22222222-2222-4222-8222-222222222222"],
  runWorkspaceJoin: true,
  runSub2Api: false,
}, null, 2));
await writeFile(path.join(dataDir, "emails.json"), JSON.stringify([
  {
    id: "email-queued",
    email: "queued@example.com",
    otpMode: "manual",
    password: "MailboxPass123!",
    mailboxUrl: "",
    raw: "queued@example.com",
    status: "running",
    importedAt: now,
    updatedAt: now,
  },
  {
    id: "email-running",
    email: "running@example.com",
    otpMode: "manual",
    password: "MailboxPass123!",
    mailboxUrl: "",
    raw: "running@example.com",
    status: "running",
    importedAt: now,
    updatedAt: now,
  },
], null, 2));
await writeFile(path.join(dataDir, "tasks.json"), JSON.stringify([
  {
    id: "task-queued",
    emailId: "email-queued",
    email: "queued@example.com",
    status: "queued",
    route: "request",
    workspaceIds: ["22222222-2222-4222-8222-222222222222"],
    runWorkspaceJoin: true,
    runSub2Api: false,
    sub2apiGroupName: "k12",
    createdAt: now,
    updatedAt: now,
    workspaceResults: [],
    logs: [],
  },
  {
    id: "task-running",
    emailId: "email-running",
    email: "running@example.com",
    status: "running",
    route: "request",
    workspaceIds: ["22222222-2222-4222-8222-222222222222"],
    runWorkspaceJoin: true,
    runSub2Api: false,
    sub2apiGroupName: "k12",
    createdAt: now,
    updatedAt: now,
    startedAt: now,
    workspaceResults: [],
    logs: [],
  },
], null, 2));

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

test("retains queued tasks and fails interrupted running tasks", async () => {
  const response = await fetch(`${baseUrl}/api/tasks`, {
    headers: {authorization: "Bearer restart-worker-token"},
  });
  assert.equal(response.status, 200);
  const payload = await response.json() as {items: Array<Record<string, unknown>>};
  const queued = payload.items.find((item) => item.id === "task-queued");
  const running = payload.items.find((item) => item.id === "task-running");
  assert.equal(queued?.status, "queued");
  assert.equal(running?.status, "failed");
  assert.equal(running?.error, "server restarted before task finished");
  assert.ok((running?.logs as Array<{message: string}>).some((log) => log.message.includes("服务重启")));
});
