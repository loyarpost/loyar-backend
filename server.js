const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const PROJECT = path.resolve(ROOT, '..');
const DATA = path.join(ROOT, 'data', 'db.json');
const ADMIN_HTML = fs.existsSync(path.join(PROJECT, '02_ADMIN_WEB', 'admin.html'))
  ? path.join(PROJECT, '02_ADMIN_WEB', 'admin.html')
  : path.join(ROOT, 'public', 'admin.html');
const STAFF_HTML = fs.existsSync(path.join(PROJECT, '03_DELIVERY_STAFF', 'staff.html'))
  ? path.join(PROJECT, '03_DELIVERY_STAFF', 'staff.html')
  : path.join(ROOT, 'public', 'staff.html');

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.ADMIN_PASS || 'ChangeMe!2026';
const SECRET = process.env.TOKEN_SECRET || 'CHANGE_THIS_LONG_RANDOM_SECRET_BEFORE_DEPLOYMENT';

const ST = {
  CREATE: 'Order Create',
  TO_ASSIGN: 'To Assign',
  PICKING_UP: 'သွားယူနေပါပြီ',
  PICKED_UP: 'ပေးပို့သူထံမှ ယူပြီးပါပြီ',
  DELIVERING: 'လက်ခံသူထံ ပို့နေပါပြီ',
  DELIVERED: 'လက်ခံသူထံပို့ဆောင်ပြီးပါပြီ',
  RETURN: 'Return',
  CANCEL: 'Cancel'
};

const ALL_STATUSES = [
  'Order Create',
  'To Assign',
  'သွားယူနေပါပြီ',
  'ပေးပို့သူထံမှ ယူပြီးပါပြီ',
  'To Ship',
  'လက်ခံသူထံ ပို့နေပါပြီ',
  'Ship',
  'လက်ခံသူထံပို့ဆောင်ပြီးပါပြီ',
  'Delivered',
  'Return',
  'Cancel'
];

function isPickedUpOrLater(s) {
  return [
    ST.PICKED_UP, 'To Ship',
    ST.DELIVERING, 'Ship',
    ST.DELIVERED, 'Delivered'
  ].includes(s);
}

function isDeliveredStatus(s) {
  return s === ST.DELIVERED || s === 'Delivered';
}

const seed = { users: [], townships: [], rates: [], orders: [], staff: [], deposits: [], merchants: [], merchantPayouts: [] };
function db() {
  try {
    return { ...seed, ...JSON.parse(fs.readFileSync(DATA, 'utf8')) };
  } catch {
    return structuredClone(seed);
  }
}
function save(d) {
  fs.mkdirSync(path.dirname(DATA), { recursive: true });
  fs.writeFileSync(DATA, JSON.stringify(d, null, 2));
}
function dateInRange(value, from, to) {
  const day = String(value || '').slice(0, 10);
  return (!from || day >= from) && (!to || day <= to);
}

function staffMoney(d, staffId) {
  const delivered = d.orders.filter(o => o.assignedStaffId === staffId);
  const pickup = d.orders.filter(o => o.pickupAssignedStaffId === staffId);
  const receiver = delivered.reduce((n, o) => n + Number(o.codCollected || 0), 0);
  const sender = pickup.reduce((n, o) => n + Number(o.deliveryFeePaidBySender && (o.pickupConfirmedAt || isPickedUpOrLater(o.status)) ? o.deliveryFee || 0 : 0), 0);
  const received = d.deposits.filter(x => x.staffId === staffId && x.status === 'received').reduce((n, x) => n + Number(x.amount || 0), 0);
  return {
    receiverCollected: receiver,
    senderCollected: sender,
    collected: receiver + sender,
    received,
    balance: Math.max(0, receiver + sender - received)
  };
}

function send(res, status, obj) {
  if (res.headersSent || res.writableEnded) return;
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS'
  });
  res.end(JSON.stringify(obj));
}

function token(payload) {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + 12 * 3600e3 })).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return body + '.' + sig;
}

function auth(req, roles = []) {
  const t = (req.headers.authorization || '').replace(/^Bearer /, '').split('.');
  if (t.length !== 2) return null;
  const sig = crypto.createHmac('sha256', SECRET).update(t[0]).digest('base64url');
  if (sig !== t[1]) return null;
  try {
    const p = JSON.parse(Buffer.from(t[0], 'base64url'));
    if (p.exp < Date.now() || (roles.length && !roles.includes(p.role))) return null;
    return p;
  } catch {
    return null;
  }
}

function body(req) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (fn, val) => {
      if (settled) return;
      settled = true;
      fn(val);
    };
    let s = '';
    req.on('data', c => {
      if (settled) return;
      s += c;
      if (s.length > 2e6) done(reject, new Error('Body too large'));
    });
    req.on('end', () => {
      if (settled) return;
      try {
        done(resolve, s ? JSON.parse(s) : {});
      } catch {
        done(reject, new Error('Invalid JSON'));
      }
    });
    req.on('error', err => done(reject, err));
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, {});
  const u = new URL(req.url, 'http://localhost');
  const p = u.pathname;
  try {
    if (req.method === 'GET' && p === '/') {
      if (res.headersSent) return;
      res.writeHead(302, { Location: '/admin.html' });
      return res.end();
    }
    if (req.method === 'GET' && p === '/admin.html') {
      if (!fs.existsSync(ADMIN_HTML)) return send(res, 404, { error: 'admin.html not found' });
      if (res.headersSent) return;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(fs.readFileSync(ADMIN_HTML));
    }
    if (req.method === 'GET' && p === '/staff.html') {
      if (!fs.existsSync(STAFF_HTML)) return send(res, 404, { error: 'staff.html not found' });
      if (res.headersSent) return;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(fs.readFileSync(STAFF_HTML));
    }
    if (req.method === 'GET' && p.startsWith('/api/public/')) {
      const d = db();
      if (p === '/api/public/townships') {
        return send(res, 200, {
          pickup: d.townships.filter(x => x.type === 'pickup' && x.active),
          delivery: d.townships.filter(x => x.type === 'delivery' && x.active),
          rates: d.rates
        });
      }
      if (p === '/api/public/track') {
        const o = d.orders.find(x => x.tracking === u.searchParams.get('code'));
        return send(res, o ? 200 : 404, o ? { tracking: o.tracking, status: o.status, history: o.history } : { error: 'Tracking number not found' });
      }
    }
    if (req.method === 'POST' && p === '/api/auth/login') {
      const b = await body(req);
      if (b.role === 'admin' && b.username === ADMIN_USER && b.password === ADMIN_PASS) {
        return send(res, 200, { token: token({ role: 'admin', name: 'Administrator' }) });
      }
      const d = db();
      const s = d.staff.find(x => x.username === b.username && x.passwordHash === hash(b.password || ''));
      if (s && s.active !== false && b.role === 'staff') {
        return send(res, 200, { token: token({ role: 'staff', id: s.id, name: s.name }) });
      }
      return send(res, 401, { error: 'အသုံးပြုသူအမည် သို့မဟုတ် စကားဝှက် မှားယွင်းနေပါသည်' });
    }

    const who = auth(req, ['admin', 'staff']);
    if (!who) return send(res, 401, { error: 'Login ပြန်ဝင်ရန် လိုအပ်ပါသည်' });
    const d = db();
    let m;

    if (p === '/api/admin/customer-care' && req.method === 'GET') {
      if (who.role !== 'admin') return send(res, 403, { error: 'Admin only' });
      const groups = new Map();
      for (const o of d.orders) {
        const name = String(o.sender || o.customerName || '').trim();
        const phone = String(o.senderPhone || '').trim();
        if (!name && !phone) continue;
        const identity = (phone || name.toLowerCase()).replace(/\s+/g, '').toLowerCase();
        const key = crypto.createHash('sha256').update(identity + '|' + name.toLowerCase()).digest('hex').slice(0, 24);
        if (!groups.has(key)) groups.set(key, { key, name, phone, township: String(o.pickupTownship || ''), orders: [] });
        const g = groups.get(key);
        if (!g.township && o.pickupTownship) g.township = String(o.pickupTownship);
        g.orders.push(o);
      }
      const merchants = [...groups.values()].map(g => {
        const delivered = g.orders.filter(o => isDeliveredStatus(o.status));
        const totalCOD = delivered.reduce((n, o) => n + Number(o.codAmount || 0), 0);
        const paidCOD = d.merchantPayouts.filter(x => x.merchantKey === g.key).reduce((n, x) => n + Number(x.amount || 0), 0);
        const saved = d.merchants.find(x => x.key === g.key) || {};
        return {
          key: g.key,
          name: g.name,
          phone: g.phone,
          township: g.township,
          deliveredWays: delivered.length,
          totalCOD,
          paidCOD,
          toReceiveCOD: Math.max(0, totalCOD - paidCOD),
          account: { method: saved.method || '', accountName: saved.accountName || '', accountNumber: saved.accountNumber || '' }
        };
      }).sort((a, b) => a.name.localeCompare(b.name));
      return send(res, 200, { merchants, payouts: d.merchantPayouts.slice().sort((a, b) => String(b.at || '').localeCompare(String(a.at || ''))) });
    }

    m = p.match(/^\/api\/admin\/customer-care\/([^/]+)$/);
    if (m && req.method === 'PATCH') {
      if (who.role !== 'admin') return send(res, 403, { error: 'Admin only' });
      const b = await body(req);
      if (!['KPay', 'WavePay', 'Bank'].includes(b.method) || !String(b.accountName || '').trim() || !String(b.accountNumber || '').trim()) {
        return send(res, 400, { error: 'Payment method, account name and account number are required' });
      }
      let x = d.merchants.find(x => x.key === m[1]);
      if (!x) {
        x = { key: m[1] };
        d.merchants.push(x);
      }
      Object.assign(x, { method: b.method, accountName: String(b.accountName).trim(), accountNumber: String(b.accountNumber).trim(), updatedAt: new Date().toISOString() });
      save(d);
      return send(res, 200, { ok: true });
    }

    m = p.match(/^\/api\/admin\/customer-care\/([^/]+)\/payout$/);
    if (m && req.method === 'POST') {
      if (who.role !== 'admin') return send(res, 403, { error: 'Admin only' });
      const b = await body(req), key = m[1], method = String(b.method || ''), last6 = String(b.transactionLast6 || '').trim(), amount = Number(b.amount);
      if (!['KPay', 'WavePay', 'Bank'].includes(method)) return send(res, 400, { error: 'Invalid payment method' });
      if (!/^[A-Za-z0-9]{6}$/.test(last6)) return send(res, 400, { error: 'Transaction ID must contain its last 6 characters' });
      if (!Number.isFinite(amount) || amount <= 0) return send(res, 400, { error: 'Enter a valid payout amount' });
      const matching = d.orders.filter(o => {
        const name = String(o.sender || o.customerName || '').trim();
        const phone = String(o.senderPhone || '').trim();
        const identity = (phone || name.toLowerCase()).replace(/\s+/g, '').toLowerCase();
        return crypto.createHash('sha256').update(identity + '|' + name.toLowerCase()).digest('hex').slice(0, 24) === key && isDeliveredStatus(o.status);
      });
      if (!matching.length) return send(res, 404, { error: 'Merchant or delivered COD not found' });
      const merchantName = String(matching[0].sender || matching[0].customerName || '');
      const totalCOD = matching.reduce((n, o) => n + Number(o.codAmount || 0), 0);
      const paid = d.merchantPayouts.filter(x => x.merchantKey === key).reduce((n, x) => n + Number(x.amount || 0), 0);
      const balance = Math.max(0, totalCOD - paid);
      if (amount > balance) return send(res, 409, { error: `Payout exceeds remaining COD (${balance.toLocaleString()} MMK)` });
      const payout = { id: crypto.randomUUID(), merchantKey: key, merchantName, method, transactionLast6: last6, amount, at: new Date().toISOString(), paidBy: who.name };
      d.merchantPayouts.push(payout);
      save(d);
      return send(res, 201, payout);
    }

    if (p === '/api/townships' && req.method === 'GET') return send(res, 200, d.townships);
    if (p === '/api/townships' && req.method === 'POST') {
      if (who.role !== 'admin') return send(res, 403, { error: 'Admin only' });
      const b = await body(req);
      if (!b.name || !['pickup', 'delivery'].includes(b.type)) return send(res, 400, { error: 'name and type required' });
      const x = { id: crypto.randomUUID(), name: b.name.trim(), type: b.type, active: true };
      d.townships.push(x);
      save(d);
      return send(res, 201, x);
    }
    m = p.match(/^\/api\/townships\/([^/]+)$/);
    if (m && req.method === 'PATCH') {
      if (who.role !== 'admin') return send(res, 403, { error: 'Admin only' });
      const x = d.townships.find(x => x.id === m[1]);
      if (!x) return send(res, 404, { error: 'Not found' });
      Object.assign(x, await body(req));
      save(d);
      return send(res, 200, x);
    }
    if (m && req.method === 'DELETE') {
      if (who.role !== 'admin') return send(res, 403, { error: 'Admin only' });
      d.townships = d.townships.filter(x => x.id !== m[1]);
      save(d);
      return send(res, 200, { ok: true });
    }

    if (p === '/api/rates' && req.method === 'GET') return send(res, 200, d.rates);
    if (p === '/api/rates' && req.method === 'POST') {
      if (who.role !== 'admin') return send(res, 403, { error: 'Admin only' });
      const b = await body(req);
      const r = { id: crypto.randomUUID(), pickupId: b.pickupId, deliveryId: b.deliveryId, amount: Number(b.amount), baseKg: Number(b.baseKg || 1), extraKgFee: Number(b.extraKgFee || 0) };
      if (!r.pickupId || !r.deliveryId || r.pickupId === r.deliveryId || ![r.amount, r.baseKg, r.extraKgFee].every(Number.isFinite) || r.amount < 0 || r.baseKg < 0.1 || r.extraKgFee < 0) return send(res, 400, { error: 'Invalid rate' });
      const pairs = [{ pickupId: r.pickupId, deliveryId: r.deliveryId }, { pickupId: r.deliveryId, deliveryId: r.pickupId }];
      for (const pair of pairs) {
        const existing = d.rates.find(x => x.pickupId === pair.pickupId && x.deliveryId === pair.deliveryId);
        if (existing) Object.assign(existing, { amount: r.amount, baseKg: r.baseKg, extraKgFee: r.extraKgFee });
        else d.rates.push({ id: crypto.randomUUID(), ...pair, amount: r.amount, baseKg: r.baseKg, extraKgFee: r.extraKgFee });
      }
      save(d);
      return send(res, 200, { ok: true, ...r, reverseAutoSaved: true });
    }

    if (p === '/api/admin/staff-ledger' && req.method === 'GET') {
      if (who.role !== 'admin') return send(res, 403, { error: 'Admin only' });
      const from = u.searchParams.get('from') || '', to = u.searchParams.get('to') || '';
      const rows = d.staff.map(st => {
        const pickup = d.orders.filter(o => o.pickupAssignedStaffId === st.id && dateInRange(o.pickupAssignedAt || o.createdAt, from, to));
        const delivery = d.orders.filter(o => o.assignedStaffId === st.id && dateInRange(o.assignedAt || o.createdAt, from, to));
        const money = staffMoney(d, st.id);
        const dayReceiver = delivery.reduce((n, o) => n + Number(o.codCollected || 0), 0);
        const daySender = pickup.reduce((n, o) => n + Number(o.deliveryFeePaidBySender && (o.pickupConfirmedAt || isPickedUpOrLater(o.status)) ? o.deliveryFee || 0 : 0), 0);
        return {
          id: st.id,
          name: st.name,
          username: st.username,
          active: st.active !== false,
          createdAt: st.createdAt || '',
          pickupWays: pickup.length,
          deliveryWays: delivery.length,
          rangeReceiver: dayReceiver,
          rangeSender: daySender,
          rangeCollected: dayReceiver + daySender,
          ...money,
          pendingDeposits: d.deposits.filter(x => x.staffId === st.id && x.status !== 'received')
        };
      });
      return send(res, 200, { from, to, staff: rows, deposits: d.deposits.slice().sort((a, b) => String(b.at || '').localeCompare(String(a.at || ''))) });
    }

    m = p.match(/^\/api\/admin\/staff\/([^/]+)\/receive$/);
    if (m && req.method === 'POST') {
      if (who.role !== 'admin') return send(res, 403, { error: 'Admin only' });
      const st = d.staff.find(x => x.id === m[1]);
      if (!st) return send(res, 404, { error: 'Staff not found' });
      const money = staffMoney(d, st.id);
      if (money.balance <= 0) return send(res, 409, { error: 'လက်ခံရန် ကျန်ငွေမရှိပါ။' });
      const now = new Date().toISOString();
      const receipt = { id: crypto.randomUUID(), staffId: st.id, staffName: st.name, amount: money.balance, date: now.slice(0, 10), at: now, status: 'received', receivedBy: who.name, note: 'Admin confirmed full outstanding balance' };
      d.deposits.push(receipt);
      save(d);
      return send(res, 201, receipt);
    }

    m = p.match(/^\/api\/staff\/([^/]+)$/);
    if (m && req.method === 'PATCH') {
      if (who.role !== 'admin') return send(res, 403, { error: 'Admin only' });
      const st = d.staff.find(x => x.id === m[1]);
      if (!st) return send(res, 404, { error: 'Staff not found' });
      const b = await body(req);
      if (b.active !== undefined) st.active = !!b.active;
      save(d);
      const { passwordHash, ...out } = st;
      return send(res, 200, out);
    }

    if (p === '/api/staff' && req.method === 'GET') {
      if (who.role !== 'admin') return send(res, 403, { error: 'Admin only' });
      return send(res, 200, d.staff.map(({ passwordHash, ...x }) => x));
    }
    if (p === '/api/staff' && req.method === 'POST') {
      if (who.role !== 'admin') return send(res, 403, { error: 'Admin only' });
      const b = await body(req);
      if (!b.name || !b.username || !b.password) return send(res, 400, { error: 'name, username, password required' });
      if (d.staff.some(x => x.username === b.username)) return send(res, 409, { error: 'Username exists' });
      const s = { id: crypto.randomUUID(), name: b.name, username: b.username, passwordHash: hash(b.password), active: true, createdAt: new Date().toISOString() };
      d.staff.push(s);
      save(d);
      const { passwordHash, ...out } = s;
      return send(res, 201, out);
    }

    if (p === '/api/orders' && req.method === 'GET') {
      let a = d.orders;
      if (who.role === 'staff') a = a.filter(x => x.assignedStaffId === who.id || x.pickupAssignedStaffId === who.id);
      return send(res, 200, a);
    }

    if (p === '/api/staff/summary' && req.method === 'GET') {
      if (who.role !== 'staff') return send(res, 403, { error: 'Staff only' });
      const today = new Date().toISOString().slice(0, 10);
      const mine = d.orders.filter(x => x.assignedStaffId === who.id);
      const pickupMine = d.orders.filter(x => x.pickupAssignedStaffId === who.id);
      const done = mine.filter(x => isDeliveredStatus(x.status) && String(x.deliveredAt || x.updatedAt || x.createdAt).slice(0, 10) === today);
      const ledger = staffMoney(d, who.id);
      return send(res, 200, {
        today,
        total: mine.length,
        pickupWays: pickupMine.length,
        pickupGroups: [...new Set(pickupMine.map(x => x.groupId).filter(Boolean))].length,
        accepted: mine.filter(x => x.assignmentStatus === 'accepted').length,
        pending: mine.filter(x => x.assignmentStatus !== 'accepted').length,
        toShip: mine.filter(x => [ST.PICKED_UP, 'To Ship'].includes(x.status)).length,
        ship: mine.filter(x => [ST.DELIVERING, 'Ship'].includes(x.status)).length,
        delivered: done.length,
        cancelled: mine.filter(x => x.status === 'Cancel').length,
        returned: mine.filter(x => x.status === 'Return').length,
        codCollected: ledger.collected,
        deposited: ledger.received,
        balance: ledger.balance
      });
    }

    if (p === '/api/staff/deposits' && req.method === 'GET') {
      if (who.role !== 'staff') return send(res, 403, { error: 'Staff only' });
      return send(res, 200, d.deposits.filter(x => x.staffId === who.id));
    }
    if (p === '/api/staff/deposits' && req.method === 'POST') {
      if (who.role !== 'staff') return send(res, 403, { error: 'Staff only' });
      const b = await body(req), amount = Number(b.amount);
      if (!Number.isFinite(amount) || amount <= 0) return send(res, 400, { error: 'မှန်ကန်သော ငွေပမာဏ ထည့်သွင်းပါ' });
      const x = { id: crypto.randomUUID(), staffId: who.id, staffName: who.name, amount, date: new Date().toISOString().slice(0, 10), at: new Date().toISOString(), note: String(b.note || '') };
      d.deposits.push(x);
      save(d);
      return send(res, 201, x);
    }

    if (p === '/api/orders' && req.method === 'POST') {
      const b = await body(req);
      if (who.role === 'staff' && b.kind !== 'pickup') return send(res, 403, { error: 'Staff may submit pickup requests only' });
      const tracking = 'LYR' + Date.now().toString().slice(-9) + crypto.randomInt(10, 99);
      const initStatus = (who.role === 'staff' && b.kind === 'pickup') ? ST.TO_ASSIGN : ST.CREATE;
      const o = {
        ...b,
        id: crypto.randomUUID(),
        tracking,
        createdAt: new Date().toISOString(),
        status: initStatus,
        history: [{ status: initStatus, at: new Date().toISOString(), by: who.name }],
        assignedStaffId: null,
        assignedStaffName: null,
        codAmount: Number(b.codAmount || 0),
        deliveryFee: Number(b.deliveryFee || 0),
        deliveryFeePaidBySender: !!b.deliveryFeePaidBySender,
        codCollected: 0,
        codPaid: false
      };
      d.orders.unshift(o);
      save(d);
      return send(res, 201, o);
    }

    m = p.match(/^\/api\/orders\/([^/]+)$/);
    if (m && req.method === 'PATCH') {
      const o = d.orders.find(x => x.id === m[1]);
      if (!o) return send(res, 404, { error: 'Order not found' });
      if (who.role === 'staff' && o.assignedStaffId !== who.id) return send(res, 403, { error: 'သင့်ထံ Assign ချထားသော အော်ဒါ မဟုတ်ပါ' });
      const b = await body(req);
      const fields = ['receiver', 'receiverPhone', 'deliveryTownship', 'deliveryTownshipId', 'deliveryArea', 'deliveryAddress', 'addressText', 'codAmount', 'deliveryFee', 'deliveryFeePaidBySender'];
      for (const k of fields) {
        if (b[k] !== undefined) {
          o[k] = ['codAmount', 'deliveryFee'].includes(k)
            ? Math.max(0, Number(b[k] || 0))
            : k === 'deliveryFeePaidBySender'
              ? !!b[k]
              : String(b[k] ?? '');
        }
      }
      if (b.status !== undefined) {
        if (who.role === 'staff') return send(res, 403, { error: 'Only admin may edit status here' });
        if (!ALL_STATUSES.includes(b.status)) return send(res, 400, { error: 'Invalid status' });
        if (o.status !== b.status) {
          o.status = b.status;
          if (isDeliveredStatus(b.status)) o.deliveredAt = new Date().toISOString();
          o.history = o.history || [];
          o.history.push({ status: b.status, at: new Date().toISOString(), by: who.name });
        }
      }
      o.updatedAt = new Date().toISOString();
      save(d);
      return send(res, 200, o);
    }

    // 1. Admin assigns Pickup group
    if (p === '/api/pickup-groups/assign' && req.method === 'PATCH') {
      if (who.role !== 'admin') return send(res, 403, { error: 'Admin only' });
      const b = await body(req), groupId = String(b.groupId || ''), staff = d.staff.find(x => x.id === b.staffId && x.active);
      if (!groupId || !staff) return send(res, 400, { error: 'Pickup group and active staff are required' });
      const group = d.orders.filter(x => x.groupId === groupId);
      if (!group.length) return send(res, 404, { error: 'Pickup group not found' });
      const now = new Date().toISOString();
      for (const o of group) {
        o.pickupAssignedStaffId = staff.id;
        o.pickupAssignedStaffName = staff.name;
        o.pickupAssignmentStatus = 'pending';
        o.pickupAssignedAt = now;
      }
      save(d);
      return send(res, 200, { ok: true, groupId, count: group.length, staffName: staff.name });
    }

    // 2. Staff accepts/rejects Pickup assignment -> AUTO sets status to "သွားယူနေပါပြီ"
    if (p === '/api/pickup-groups/assignment' && req.method === 'PATCH') {
      if (who.role !== 'staff') return send(res, 403, { error: 'Staff only' });
      const b = await body(req), groupId = String(b.groupId || ''), group = d.orders.filter(x => x.groupId === groupId && x.pickupAssignedStaffId === who.id);
      if (!group.length) return send(res, 404, { error: 'သင့်ထံ တာဝန်ပေးထားသော Pickup မတွေ့ပါ' });
      if (!['accepted', 'rejected'].includes(b.action)) return send(res, 400, { error: 'Invalid action' });
      const now = new Date().toISOString();
      for (const o of group) {
        o.pickupAssignmentStatus = b.action;
        o.history = o.history || [];
        if (b.action === 'rejected') {
          o.pickupAssignedStaffId = null;
          o.pickupAssignedStaffName = null;
          o.history.push({ status: 'Pickup ငြင်းပယ်ခဲ့သည်', at: now, by: who.name });
        } else {
          o.pickupAcceptedAt = now;
          o.status = ST.PICKING_UP;
          o.updatedAt = now;
          o.history.push({ status: ST.PICKING_UP, at: now, by: who.name });
        }
      }
      save(d);
      return send(res, 200, { ok: true, count: group.length, status: b.action === 'accepted' ? ST.PICKING_UP : 'rejected' });
    }

    // 3. Staff confirms Pickup done ("ယူခဲ့ပြီးပြီ") -> AUTO sets status to "ပေးပို့သူထံမှ ယူပြီးပါပြီ"
    if (p === '/api/pickup-groups/confirm' && req.method === 'PATCH') {
      if (who.role !== 'staff') return send(res, 403, { error: 'Staff only' });
      const b = await body(req), groupId = String(b.groupId || ''), group = d.orders.filter(x => x.groupId === groupId && x.pickupAssignedStaffId === who.id);
      if (!group.length) return send(res, 404, { error: 'သင့်ထံ တာဝန်ပေးထားသော Pickup မတွေ့ပါ' });
      if (group.some(x => x.pickupAssignmentStatus !== 'accepted')) {
        return send(res, 403, { error: 'Pickup တာဝန်ကို အရင် "လက်ခံမည်" နှိပ်ရန် လိုအပ်ပါသည်' });
      }
      const now = new Date().toISOString();
      for (const o of group) {
        o.status = ST.PICKED_UP;
        o.updatedAt = now;
        o.pickupConfirmedAt = now;
        if (o.deliveryFeePaidBySender) o.pickupFeeCollected = Number(o.deliveryFee || 0);
        o.history = o.history || [];
        o.history.push({ status: ST.PICKED_UP, at: now, by: who.name });
      }
      save(d);
      return send(res, 200, { ok: true, count: group.length, status: ST.PICKED_UP });
    }

    // 4. Admin assigns Delivery order
    m = p.match(/^\/api\/orders\/([^/]+)\/assign$/);
    if (m && req.method === 'PATCH') {
      if (who.role !== 'admin') return send(res, 403, { error: 'Admin only' });
      const o = d.orders.find(x => x.id === m[1]);
      const b = await body(req);
      const s = d.staff.find(x => x.id === b.staffId && x.active);
      if (!o || !s) return send(res, 404, { error: 'Order or staff not found' });
      o.assignedStaffId = s.id;
      o.assignedStaffName = s.name;
      o.assignmentStatus = 'pending';
      o.assignedAt = new Date().toISOString();
      save(d);
      return send(res, 200, o);
    }

    // 5. Staff accepts/rejects Delivery assignment -> AUTO sets status to "လက်ခံသူထံ ပို့နေပါပြီ"
    m = p.match(/^\/api\/orders\/([^/]+)\/assignment$/);
    if (m && req.method === 'PATCH') {
      if (who.role !== 'staff') return send(res, 403, { error: 'Staff only' });
      const o = d.orders.find(x => x.id === m[1]);
      if (!o || o.assignedStaffId !== who.id) return send(res, 404, { error: 'သင့်ထံ Assign ချထားသော အော်ဒါ မတွေ့ပါ' });
      const b = await body(req);
      if (!['accepted', 'rejected'].includes(b.action)) return send(res, 400, { error: 'Invalid action' });
      const now = new Date().toISOString();
      o.history = o.history || [];
      if (b.action === 'rejected') {
        o.assignedStaffId = null;
        o.assignedStaffName = null;
        o.assignmentStatus = 'rejected';
        o.history.push({ status: 'Delivery ငြင်းပယ်ခဲ့သည်', at: now, by: who.name });
      } else {
        o.assignmentStatus = 'accepted';
        o.acceptedAt = now;
        o.status = ST.DELIVERING;
        o.updatedAt = now;
        o.history.push({ status: ST.DELIVERING, at: now, by: who.name });
      }
      save(d);
      return send(res, 200, o);
    }

    // 6. Status update
    m = p.match(/^\/api\/orders\/([^/]+)\/status$/);
    if (m && req.method === 'PATCH') {
      const o = d.orders.find(x => x.id === m[1]);
      const b = await body(req);
      if (!o) return send(res, 404, { error: 'အော်ဒါ ရှာမတွေ့ပါ' });

      let nextStatus = String(b.status || '').trim();
      if (who.role === 'staff') {
        if (o.assignedStaffId !== who.id) {
          return send(res, 403, { error: 'သင့်ထံ Delivery Assign ချထားသော အော်ဒါ မဟုတ်ပါ (Admin ထံမှ Delivery Assign အရင်ချပေးရန် လိုအပ်ပါသည်)' });
        }
        if (o.assignmentStatus !== 'accepted') {
          return send(res, 403, { error: 'Delivery တာဝန်ကို အရင် "လက်ခံမည်" နှိပ်ပေးရန် လိုအပ်ပါသည်' });
        }
        if (nextStatus === 'Ship' || nextStatus === ST.DELIVERING) {
          nextStatus = ST.DELIVERING;
        } else if (nextStatus === 'Delivered' || nextStatus === ST.DELIVERED) {
          nextStatus = ST.DELIVERED;
        } else if (nextStatus === 'Return' || nextStatus === 'Cancel') {
          // allowed if staff marks return/cancel
        } else {
          return send(res, 400, { error: 'Delivery Man သည် Ship နှင့် Delivered ကိုသာ ပြောင်းလဲခွင့်ရှိပါသည်' });
        }
      } else {
        if (!ALL_STATUSES.includes(nextStatus)) {
          return send(res, 400, { error: 'Status ပုံစံ မှားယွင်းနေပါသည်' });
        }
      }

      const now = new Date().toISOString();
      o.status = nextStatus;
      o.updatedAt = now;
      if (isDeliveredStatus(nextStatus)) o.deliveredAt = now;
      o.history = o.history || [];
      o.history.push({ status: nextStatus, at: now, by: who.name });

      if (b.codCollected !== undefined) {
        const n = Number(b.codCollected);
        if (!Number.isFinite(n) || n < 0) return send(res, 400, { error: 'ကောက်ခံရရှိငွေ ပမာဏ မှားယွင်းနေပါသည်' });
        o.codCollected = n;
        o.codPaid = n >= ((Number(o.codAmount || 0)) + (o.deliveryFeePaidBySender ? 0 : Number(o.deliveryFee || 0)));
      }
      if (b.addressText) o.addressText = b.addressText;
      save(d);
      return send(res, 200, o);
    }

    return send(res, 404, { error: 'API route not found' });
  } catch (e) {
    return send(res, 400, { error: e && e.message ? e.message : 'Bad request' });
  }
});

function hash(s) {
  return crypto.scryptSync(String(s), 'LOYAR-2026', 32).toString('hex');
}

server.listen(PORT, HOST, () => {
  console.log(`LOYAR API + Admin: http://localhost:${PORT}`);
  console.log(`Admin username: ${ADMIN_USER}`);
  console.log(`Staff portal: http://localhost:${PORT}/staff.html`);
  if (SECRET.startsWith('CHANGE_')) console.warn('WARNING: set TOKEN_SECRET before public deployment');
});
