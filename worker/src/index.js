const PARKS = [
  "75ea578a-adc8-4116-a54d-dccb60765ef9", // MK
  "47f90d2c-e191-4239-a466-5892ef59a88b", // EPCOT
  "288747d1-8b4f-4a64-867e-ea7c9b27bad8", // HS
  "1c84a229-8862-4648-9c71-378ddd2c7693", // AK
];
const REALERT_MS = 45 * 60 * 1000; // don't repeat an alert for the same ride within 45 min
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const cors = (env) => ({
  "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
});
const json = (env, body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...cors(env) } });

const getSubs = async (env) => (await env.WDW_KV.get("subs", "json")) || {};
const putSubs = (env, subs) => env.WDW_KV.put("subs", JSON.stringify(subs));

async function sendEmail(env, to, subject, html) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.FROM_EMAIL, to: [to], subject, html }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

async function fetchLive() {
  const results = await Promise.allSettled(
    PARKS.map((id) => fetch(`https://api.themeparks.wiki/v1/entity/${id}/live`).then((r) => r.json()))
  );
  const map = {};
  for (const r of results) {
    if (r.status !== "fulfilled") continue;
    for (const item of r.value.liveData || []) {
      if (item.entityType !== "ATTRACTION") continue;
      const w = item.queue?.STANDBY?.waitTime;
      map[item.id] = { status: item.status, wait: typeof w === "number" ? w : null };
    }
  }
  return map;
}

async function checkAlerts(env) {
  const subs = await getSubs(env);
  const emails = Object.keys(subs);
  if (!emails.length) return;
  const live = await fetchLive();
  const now = Date.now();
  let dirty = false;

  for (const email of emails) {
    const sub = subs[email];
    const hits = [];
    for (const w of sub.watched) {
      const l = live[w.id];
      const inWindow = l && l.status === "OPERATING" && l.wait != null && l.wait >= w.minWait && l.wait <= w.maxWait;
      if (!inWindow) {
        if (sub.alerted[w.id]) { delete sub.alerted[w.id]; dirty = true; } // re-arm once it leaves the window
        continue;
      }
      if (!sub.alerted[w.id] || now - sub.alerted[w.id] > REALERT_MS) hits.push({ ...w, wait: l.wait });
    }
    if (!hits.length) continue;
    const rows = hits.map((h) => `<li><b>${esc(h.name)}</b>: ${h.wait} min (your window ${h.minWait}–${h.maxWait})</li>`).join("");
    try {
      await sendEmail(env, email, `🎢 ${hits.length === 1 ? hits[0].name : hits.length + " rides"} in your wait window`,
        `<p>Wait times just hit your alert window:</p><ul>${rows}</ul><p style="color:#666;font-size:12px">Open the app to edit or remove alerts.</p>`);
      hits.forEach((h) => (sub.alerted[h.id] = now));
      dirty = true;
    } catch (e) {
      console.error("send failed", email, e.message);
    }
  }
  if (dirty) await putSubs(env, subs);
}

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { headers: cors(env) });
    const { pathname } = new URL(req.url);
    if (req.method !== "POST") return json(env, { error: "Not found" }, 404);
    let body;
    try { body = await req.json(); } catch { return json(env, { error: "Bad JSON" }, 400); }
    const email = String(body.email || "").trim().toLowerCase();
    if (!EMAIL_RE.test(email)) return json(env, { error: "Invalid email" }, 400);

    if (pathname === "/api/subscribe") {
      const subs = await getSubs(env);
      const watched = (Array.isArray(body.watched) ? body.watched : []).slice(0, 50)
        .map((w) => ({ id: String(w.id), name: String(w.name || "").slice(0, 100), minWait: Number(w.minWait), maxWait: Number(w.maxWait) }))
        .filter((w) => w.name && isFinite(w.minWait) && isFinite(w.maxWait) && w.maxWait >= w.minWait);
      if (!watched.length) delete subs[email];
      else subs[email] = { watched, alerted: subs[email]?.alerted || {} };
      await putSubs(env, subs);
      return json(env, { ok: true, watching: watched.length });
    }

    if (pathname === "/api/test-email") {
      const key = `test:${email}`;
      if (await env.WDW_KV.get(key)) return json(env, { error: "Wait a minute before another test" }, 429);
      try {
        await sendEmail(env, email, "WDW Companion test email", "<p>Alerts are working ✅</p>");
      } catch (e) {
        return json(env, { error: e.message }, 502);
      }
      await env.WDW_KV.put(key, "1", { expirationTtl: 60 });
      return json(env, { ok: true });
    }
    return json(env, { error: "Not found" }, 404);
  },
  async scheduled(_event, env, ctx) { ctx.waitUntil(checkAlerts(env)); },
};
