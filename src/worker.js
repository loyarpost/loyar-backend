/**
 * LOYAR Cloudflare Worker migration foundation.
 *
 * IMPORTANT: This is not yet a production replacement for server.js.
 * It provides the Fetch entry point, D1 persistence primitives, health route,
 * and public read endpoints. Protected/admin/staff route parity is pending.
 */
const TABLES = {
  users: "users", townships: "townships", rates: "rates",
  orders: "orders", staff: "staff", deposits: "deposits",
  merchants: "merchants", merchantPayouts: "merchant_payouts"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "content-type,authorization",
      "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS"
    }
  });
}
function parse(row) {
  try { return JSON.parse(row.data); } catch { return null; }
}
async function all(db, table) {
  const rows = await db.prepare("SELECT data FROM " + TABLES[table]).all();
  return (rows.results || []).map(parse).filter(Boolean);
}
async function put(db, table, item) {
  const id = String(item.id);
  if (table === "orders") {
    await db.prepare("INSERT INTO orders(id, tracking, data) VALUES(?, ?, ?) ON CONFLICT(id) DO UPDATE SET tracking=excluded.tracking, data=excluded.data")
      .bind(id, item.tracking || null, JSON.stringify(item)).run();
  } else if (table === "staff") {
    await db.prepare("INSERT INTO staff(id, username, data) VALUES(?, ?, ?) ON CONFLICT(id) DO UPDATE SET username=excluded.username, data=excluded.data")
      .bind(id, item.username || null, JSON.stringify(item)).run();
  } else if (table === "deposits") {
    await db.prepare("INSERT INTO deposits(id, staff_id, data) VALUES(?, ?, ?) ON CONFLICT(id) DO UPDATE SET staff_id=excluded.staff_id, data=excluded.data")
      .bind(id, item.staffId || null, JSON.stringify(item)).run();
  } else if (table === "merchants") {
    await db.prepare("INSERT INTO merchants(id, merchant_key, data) VALUES(?, ?, ?) ON CONFLICT(id) DO UPDATE SET merchant_key=excluded.merchant_key, data=excluded.data")
      .bind(id, item.key || null, JSON.stringify(item)).run();
  } else if (table === "merchantPayouts") {
    await db.prepare("INSERT INTO merchant_payouts(id, merchant_key, data) VALUES(?, ?, ?) ON CONFLICT(id) DO UPDATE SET merchant_key=excluded.merchant_key, data=excluded.data")
      .bind(id, item.merchantKey || null, JSON.stringify(item)).run();
  } else {
    await db.prepare("INSERT INTO " + TABLES[table] + "(id, data) VALUES(?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data")
      .bind(id, JSON.stringify(item)).run();
  }
}
async function publicData(request, env) {
  const url = new URL(request.url);
  if (url.pathname === "/api/public/townships") {
    const [townships, rates] = await Promise.all([all(env.DB, "townships"), all(env.DB, "rates")]);
    return json({
      pickup: townships.filter(x => x.type === "pickup" && x.active),
      delivery: townships.filter(x => x.type === "delivery" && x.active),
      rates
    });
  }
  if (url.pathname === "/api/public/track") {
    const code = url.searchParams.get("code");
    const row = await env.DB.prepare("SELECT data FROM orders WHERE tracking = ?").bind(code).first();
    const order = row ? parse(row) : null;
    return order
      ? json({ tracking: order.tracking, status: order.status, history: order.history })
      : json({ error: "Tracking number not found" }, 404);
  }
  return json({ error: "API route not found" }, 404);
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return json({}, 204);
    const url = new URL(request.url);
    if (url.pathname === "/health") return json({ ok: true, service: "loyar-worker", database: Boolean(env.DB) });
    if (request.method === "GET" && ["/", "/admin.html"].includes(url.pathname) && env.ASSETS) {
      return env.ASSETS.fetch(new Request(new URL("/admin.html", request.url), request));
    }
    if (!env.DB) return json({ error: "D1 binding DB is not configured" }, 503);
    if (request.method === "GET" && url.pathname.startsWith("/api/public/")) {
      try { return await publicData(request, env); }
      catch (error) { return json({ error: "Database error", detail: error.message }, 500); }
    }
    return json({
      error: "This Cloudflare migration is incomplete; protected API routes have not been ported yet.",
      path: url.pathname
    }, 501);
  }
};

export { all, put };
