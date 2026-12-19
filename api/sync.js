// Have iin POS cloud sync endpoint for Vercel + Upstash Redis REST.
// Required Vercel environment variables:
// KV_REST_API_URL and KV_REST_API_TOKEN

const STORE_KEY = "haveiin:pos:fields:v1";
const VERSION_KEY = "haveiin:pos:version:v1";

function send(res, status, data) {
  res
    .status(status)
    .setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(data));
}

export default async function handler(req, res) {
  if (req.method !== "POST" && req.method !== "GET") {
    res.setHeader("Allow", "GET, POST");
    return send(res, 405, { error: "Method not allowed" });
  }

  const url = (process.env.KV_REST_API_URL || "").replace(/\/+$/, "");
  const token = process.env.KV_REST_API_TOKEN || "";
  if (!url || !token) {
    return send(res, 500, {
      error:
        "Missing KV_REST_API_URL or KV_REST_API_TOKEN environment variable",
    });
  }

  const runPipeline = async (commands) => {
    const response = await fetch(url + "/pipeline", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(commands),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message =
        payload.error ||
        payload.message ||
        "Upstash request failed (" + response.status + ")";
      throw new Error(message);
    }
    if (!Array.isArray(payload))
      throw new Error("Unexpected response from Upstash");
    const failed = payload.find((x) => x && x.error);
    if (failed) throw new Error(failed.error);
    return payload.map((x) => x && x.result);
  };

  try {
    if (req.method === "GET") {
      const result = await runPipeline([
        ["HGETALL", STORE_KEY],
        ["GET", VERSION_KEY],
      ]);
      return send(res, 200, {
        fields: result[0] || {},
        ver: Number(result[1] || 0),
      });
    }

    let body = req.body;
    if (typeof body === "string") {
      try {
        body = JSON.parse(body);
      } catch (_) {
        return send(res, 400, { error: "Invalid JSON body" });
      }
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return send(res, 400, { error: "Request body must be a JSON object" });
    }
    const changes =
      body.changes &&
      typeof body.changes === "object" &&
      !Array.isArray(body.changes)
        ? body.changes
        : {};
    const commands = [];
    for (const [field, value] of Object.entries(changes)) {
      if (typeof field !== "string" || !field || field.length > 500) continue;
      if (typeof value !== "string" || value.length > 2_000_000) continue;
      commands.push(["HSET", STORE_KEY, field, value]);
    }
    if (commands.length) commands.push(["INCR", VERSION_KEY]);
    commands.push(["HGETALL", STORE_KEY], ["GET", VERSION_KEY]);
    const result = await runPipeline(commands);
    const fields = result[result.length - 2] || {};
    const ver = Number(result[result.length - 1] || 0);
    return send(res, 200, { fields, ver });
  } catch (error) {
    return send(res, 502, {
      error:
        "Sync storage error: " +
        (error && error.message ? error.message : "unknown error"),
    });
  }
}
