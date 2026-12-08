let cachedApp = null;

async function loadApiApp() {
  if (cachedApp) return cachedApp;
  const t0 = Date.now();
  const mod = await import("./_server.mjs");
  cachedApp = mod.default;
  console.log(`[api/index] cold_load_server_ms=${Date.now() - t0}`);
  return cachedApp;
}

/**
 * Vercel Serverless Function entry point for all `/api/(.*)` requests.
 *
 * Maps incoming requests rewritten by `vercel.json` (`/api/(.*)` ->
 * `/api/index.mjs?__metis_path=$1`) back to their exact `/api/<subpath>` URL,
 * dispatches them through the Express application assembled from the `server/`
 * routers, and awaits full response completion so streaming/async responses
 * never terminate early on Vercel Lambda.
 */
export default async function handler(req, res) {
  try {
    const parsed = new URL(req.url || "/", "http://localhost");
    const rewrittenPath = parsed.searchParams.get("__metis_path");

    if (rewrittenPath !== null) {
      parsed.searchParams.delete("__metis_path");
      const cleanPath = rewrittenPath.replace(/^\/+/, "");
      const qs = parsed.searchParams.toString();
      req.url = cleanPath
        ? `/api/${cleanPath}${qs ? `?${qs}` : ""}`
        : `/api${qs ? `?${qs}` : ""}`;
    } else if (
      parsed.pathname === "/api/index" ||
      parsed.pathname === "/api/index.mjs" ||
      parsed.pathname === "/api/index.js"
    ) {
      const origHeader =
        req.headers["x-vercel-original-path"] ||
        req.headers["x-invoke-path"] ||
        req.headers["x-matched-path"] ||
        "";
      const headerStr = Array.isArray(origHeader) ? origHeader[0] : origHeader;
      const qs = parsed.searchParams.toString();

      if (
        headerStr &&
        headerStr !== "/api/index" &&
        headerStr !== "/api/index.mjs" &&
        headerStr !== "/api/index.js" &&
        headerStr.startsWith("/api/")
      ) {
        req.url = `${headerStr}${qs ? `?${qs}` : ""}`;
      } else {
        req.url = `/api${qs ? `?${qs}` : ""}`;
      }
    }
  } catch {
    // Fall back to existing req.url if URL parsing fails
  }

  let apiApp;
  try {
    apiApp = await loadApiApp();
  } catch (err) {
    console.error("Metis API cold-start error:", err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          error:
            err instanceof Error
              ? err.message
              : "Failed to initialize Metis API server.",
        })
      );
    }
    return;
  }

  await new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };
    res.once("finish", finish);
    res.once("close", finish);
    res.once("error", finish);

    try {
      apiApp(req, res);
    } catch (err) {
      console.error("Metis API dispatch error:", err);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader("Content-Type", "application/json");
        res.end(
          JSON.stringify({
            error:
              err instanceof Error
                ? err.message
                : "Unhandled Metis API error.",
          })
        );
      }
      finish();
    }
  });
}
