import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import scryptPackage from "scrypt-js";
const { scrypt: scryptJs } = scryptPackage;
import { scryptSync } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const worker = await readFile(new URL("../src/worker.js", import.meta.url), "utf8");
const admin = await readFile(new URL("../public/admin.html", import.meta.url), "utf8");
const staff = await readFile(new URL("../public/staff.html", import.meta.url), "utf8");
const migration = await readFile(new URL("../migrations/0001_initial.sql", import.meta.url), "utf8");

test("Worker verifies UTF-8 token payloads after signature validation", () => {
  assert.match(worker, /new TextDecoder\(\)\.decode\(bytes\)/);
  assert.match(worker, /crypto\.subtle\.verify\("HMAC"/);
});

test("scrypt-js staff password hashes match the original Node scrypt parameters", async () => {
  const password = "LOYAR-test-မြန်မာ-123";
  const expected = scryptSync(password, "LOYAR-2026", 32).toString("hex");
  const actualBytes = await scryptJs(
    new TextEncoder().encode(password),
    new TextEncoder().encode("LOYAR-2026"),
    16384, 8, 1, 32
  );
  const actual = [...actualBytes].map(x => x.toString(16).padStart(2, "0")).join("");
  assert.equal(actual, expected);
});

test("D1 migration executes successfully in SQLite and creates every Worker table", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(migration);
  const names = db.prepare("SELECT name FROM sqlite_master WHERE type = ?").all("table").map(x => x.name);
  for (const table of ["users","townships","rates","orders","staff","deposits","merchants","merchant_payouts"]) assert.ok(names.includes(table), "SQLite should contain " + table);
  db.close();
  for (const table of ["users","townships","rates","orders","staff","deposits","merchants","merchant_payouts"]) {
    assert.match(migration, new RegExp("CREATE TABLE IF NOT EXISTS " + table + "\\b"));
  }
});

test("order writes update only changed rows and cannot replace the whole table from a stale snapshot", () => {
  assert.equal(worker.includes("saveState("), false);
  assert.match(worker, /d\.orders\.unshift\(x\);await put\(env\.DB,"orders",x\)/);
  assert.match(worker, /pickupAssignedAt=now;await put\(env\.DB,"orders",o\)/);
  assert.match(worker, /o\.assignedAt=new Date\(\)\.toISOString\(\);await put\(env\.DB,"orders",o\)/);
  assert.match(worker, /if\(b\.addressText\)o\.addressText=b\.addressText;await put\(env\.DB,"orders",o\)/);
});

test("admin portal API paths have matching Worker handlers", () => {
  const paths = [
    "/api/auth/login", "/api/orders", "/api/townships", "/api/rates",
    "/api/staff", "/api/admin/staff-ledger", "/api/admin/customer-care"
  ];
  for (const path of paths) {
    const route = path.replace("/api", "");
    assert.ok(admin.includes(route) || admin.includes(path), "Admin UI should reference " + route);
    assert.ok(worker.includes(path) || worker.includes('p==="' + path + '"') || worker.includes('p==="' + route + '"') || worker.includes("p===" + JSON.stringify(path)) || worker.includes("p===" + JSON.stringify(route)),
      "Worker should implement " + path);
  }
});

test("staff portal calls implemented staff workflow endpoints", () => {
  for (const path of ["/staff/summary","/staff/deposits","/pickup-groups/assignment","/pickup-groups/confirm"]) {
    assert.ok(staff.includes(path), "Staff UI should call " + path);
    assert.ok(worker.includes(path), "Worker should implement " + path);
  }
  assert.ok(staff.includes("/orders/") && worker.includes("/assignment"));
});

test("staff COD dashboard total excludes pickup delivery-fee collections", () => {
  assert.match(worker, /collected:receiver,received,balance/);
  assert.match(staff, /COD ကောက်ယူရရှိငွေ စုစုပေါင်း/);
  assert.match(staff, /To Assign/);
  assert.match(staff, /Pickup Way/);
  assert.match(staff, /Delivery Way/);
  assert.match(staff, /Return Way/);
});

test("delivery staff cannot edit collected COD and Worker fixes it to COD plus receiver-paid delivery fee", () => {
  assert.equal(staff.includes("prompt('COD ကောက်ခံရရှိငွေ"), false);
  assert.ok(staff.includes("'/status','PATCH',{status}"));
  assert.ok(worker.includes("const fixedAmount=Math.max(0,Number(o.codAmount||0))+(o.deliveryFeePaidBySender?0:Math.max(0,Number(o.deliveryFee||0)))"));
  assert.ok(worker.includes("o.codCollected=fixedAmount;o.codPaid=true"));
});

test("admin receipt clears current COD totals for both staff and admin ledger", () => {
  assert.match(worker, /const balance=Math\.max\(0,receiver-received\);return\{receiverCollected:receiver,senderCollected:sender,collected:receiver,received,balance\}/);
  assert.match(worker, /\.\.\.money/);
  assert.match(worker, /status:"received"/);
});

test("staff summary retains completed pickup way records and monthly count", () => {
  assert.match(worker, /pickupCompletedThisMonth=pickup\.filter\(x=>x\.pickupConfirmedAt&&String\(x\.pickupConfirmedAt\)\.slice\(0,7\)===month\)/);
  assert.match(worker, /pickupCompletedRecords:pickupCompletedThisMonth\.map/);
  assert.match(staff, /ဒီလ Pickup ပြီးစီးမှတ်တမ်း/);
  assert.match(staff, /renderPickupMonthHistory/);
});


test("HR payroll uses completed work only, keeps COD separate, and supports payslip and absence deductions", () => {
  assert.match(worker, /pickupCompletedStaffId=who\.id/);
  assert.match(worker, /deliveryCompletedStaffId=who\.id/);
  assert.match(worker, /pickupWaysFee=groups\.size\*Number\(settings\.pickupBase\|\|0\)/);\n  assert.match(worker, /pickupParcelFee=\[\.\.\.groups\.values\(\)\]\.reduce/);
  assert.match(worker, /deliveryPerParcel\|\|0\)/);
  assert.match(worker, /absenceDeduction=absenceDays\*Number\(settings\.absencePerDay\|\|0\)/);
  assert.match(worker, /type:"payroll"/);
  assert.match(admin, /Salary Payslip/);
  assert.match(admin, /Print Payslip/);
  assert.match(admin, /payroll\/settings/);
});
