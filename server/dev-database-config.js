export function resolveDevDatabase({ forceDb = false, forceMemory = false, envDatabaseUrl = "", pgPort = 54329 } = {}) {
  let embeddedLocal = false;
  if (envDatabaseUrl) {
    try {
      const parsed = new URL(envDatabaseUrl);
      embeddedLocal = ["localhost", "127.0.0.1"].includes(parsed.hostname)
        && Number(parsed.port) === pgPort && parsed.pathname === "/vicekey"
        && parsed.username === "vicekey";
    } catch { embeddedLocal = false; }
  }
  const useDb = !forceMemory;
  return {
    useDb,
    databaseUrl: useDb
      ? (forceDb && envDatabaseUrl
        ? envDatabaseUrl
        : embeddedLocal
          ? envDatabaseUrl
          : `postgres://vicekey:vicekey@127.0.0.1:${pgPort}/vicekey`)
      : "",
  };
}
