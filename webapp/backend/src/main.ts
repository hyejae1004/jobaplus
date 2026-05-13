import Fastify from "fastify";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const app = Fastify({ logger: true });
const root = process.cwd();
const storePath = join(root, "data", "local-store.json");

async function readStore() {
  return JSON.parse(await readFile(storePath, "utf8"));
}

app.get("/api/health", async () => ({
  ok: true,
  service: "jobaplus-backend",
  sqlite: "configured",
  localOnly: true
}));

app.get("/api/admin/status", async () => {
  const store = await readStore();
  return {
    systemStatus: store.systemStatus,
    siteKeys: store.siteKeys,
    datasetProgress: store.datasetProgress,
    logs: store.logs
  };
});

app.get("/api/profile/mock", async () => {
  const store = await readStore();
  return {
    linkageState: store.profile.linkageState,
    profile: store.profile
  };
});

app.get("/api/recommendations", async () => {
  const store = await readStore();
  return store.recommendations;
});

app.get("/api/applications/draft", async () => {
  const store = await readStore();
  return store.applicationDraft;
});

const port = Number(process.env.BACKEND_PORT ?? 4173);
await app.listen({ port, host: "127.0.0.1" });

