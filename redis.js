const rawUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const url = rawUrl ? rawUrl.trim().replace(/\/+$/, "") : "";

function configError() {
  if (!url) return "Missing Redis URL. Add KV_REST_API_URL in Vercel Environment Variables.";
  if (!token) return "Missing Redis token. Add KV_REST_API_TOKEN in Vercel Environment Variables.";
  if (!/^https:\/\/.+/.test(url)) return "Redis URL must start with https://.";
  return "";
}
async function request(endpoint, payload) {
  const issue = configError();
  if (issue) throw new Error(issue);
  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });
  } catch (e) {
    throw new Error("Could not reach Redis: " + (e.message || "network error"));
  }
  const raw = await response.text();
  let data;
  try { data = JSON.parse(raw); }
  catch (_) { throw new Error("Redis returned a non-JSON response (HTTP " + response.status + ")."); }
  if (!response.ok) {
    const detail = data.error || data.message || ("HTTP " + response.status);
    throw new Error("Redis request failed: " + detail);
  }
  if (data.error) throw new Error("Redis error: " + data.error);
  return data;
}
exports.r = async command => {
  const data = await request(url, command);
  return data.result;
};
exports.p = async commands => {
  const data = await request(url + "/pipeline", commands);
  if (!Array.isArray(data)) throw new Error("Unexpected Redis pipeline response.");
  const failed = data.find(x => x && x.error);
  if (failed) throw new Error("Redis pipeline error: " + failed.error);
  return data;
};
exports.cors = (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "content-type,x-pos-key");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,OPTIONS");
  if (req.method === "OPTIONS") { res.status(204).end(); return true; }
};
exports.auth = (req, res) => {
  if (process.env.POS_KEY && req.headers["x-pos-key"] !== process.env.POS_KEY) {
    res.status(401).json({ error: "Wrong POS key. Check POS_KEY in Vercel and the POS settings." });
    return false;
  }
  return true;
};
