import { mock } from "node:test";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import * as fakeDb from "./fake-db";

// Test-only signing secret; not a real credential.
export const TEST_AUTH_SECRET = "levelupauto-test-signing-secret";

export type TestServer = {
  url: string;
  close: () => Promise<void>;
};

/**
 * Boots the real Express app (CORS, JSON parsing, every router) on an
 * ephemeral port with @workspace/db replaced by the in-memory fake.
 */
export async function startApp(
  env: Record<string, string | undefined> = {},
): Promise<TestServer> {
  process.env.NODE_ENV = "production";
  process.env.LOG_LEVEL = "silent";
  process.env.ALSET_AUTH_SECRET = TEST_AUTH_SECRET;
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }

  mock.module("@workspace/db", {
    namedExports: { db: fakeDb.db, pool: {} },
  });

  const { default: app } = await import("../../src/app");
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      ),
  };
}

export { fakeDb };
