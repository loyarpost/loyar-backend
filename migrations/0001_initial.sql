-- LOYAR D1 schema (migration 0001)
-- Each business record is stored independently; do not store the whole database as one JSON blob.
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS townships (id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS rates (id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, tracking TEXT UNIQUE, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS staff (id TEXT PRIMARY KEY, username TEXT UNIQUE, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS deposits (id TEXT PRIMARY KEY, staff_id TEXT, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS merchants (id TEXT PRIMARY KEY, merchant_key TEXT UNIQUE, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS merchant_payouts (id TEXT PRIMARY KEY, merchant_key TEXT, data TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_orders_tracking ON orders(tracking);
CREATE INDEX IF NOT EXISTS idx_orders_assigned_staff ON orders(json_extract(data, '$.assignedStaffId'));
CREATE INDEX IF NOT EXISTS idx_orders_pickup_staff ON orders(json_extract(data, '$.pickupAssignedStaffId'));
CREATE INDEX IF NOT EXISTS idx_deposits_staff ON deposits(staff_id);
CREATE INDEX IF NOT EXISTS idx_payouts_merchant ON merchant_payouts(merchant_key);
