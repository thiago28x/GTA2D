import { describe, expect, test } from "bun:test";
import { resolveDevDatabase } from "../dev-database-config.js";

describe("resolveDevDatabase", () => {
  test("uses the embedded database by default when DATABASE_URL is blank", () => {
    expect(resolveDevDatabase({ pgPort: 54329 })).toEqual({
      useDb: true,
      databaseUrl: "postgres://vicekey:vicekey@127.0.0.1:54329/vicekey",
    });
  });

  test("allows disposable memory mode to override persistent defaults", () => {
    expect(resolveDevDatabase({ forceMemory: true })).toEqual({ useDb: false, databaseUrl: "" });
  });

  test("uses embedded PostgreSQL by default and custom URLs only when explicitly requested", () => {
    const localUrl = "postgres://vicekey:vicekey@localhost:54329/vicekey";
    expect(resolveDevDatabase({ envDatabaseUrl: localUrl, pgPort: 54329 })).toEqual({
      useDb: true, databaseUrl: localUrl,
    });
    const customUrl = "postgres://user:pass@localhost:5432/vicekey";
    expect(resolveDevDatabase({ envDatabaseUrl: customUrl, pgPort: 54329 })).toEqual({
      useDb: true, databaseUrl: "postgres://vicekey:vicekey@127.0.0.1:54329/vicekey",
    });
    expect(resolveDevDatabase({ forceDb: true, envDatabaseUrl: customUrl })).toEqual({
      useDb: true, databaseUrl: customUrl,
    });
  });
});
