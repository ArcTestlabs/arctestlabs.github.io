import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SLOTS_FILE = path.join(ROOT, "data", "slots.json");

const HANDLE_RE = /^@?[a-zA-Z0-9._-]{1,32}$/;
const PRODUCT_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const SERIAL_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,31}$/;
const PAYMENT_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

function fail(message) {
  console.error("Slot update rejected: " + message);
  process.exit(1);
}

function skip(message) {
  console.log("Slot update skipped: " + message);
  process.exit(0);
}

function isPlainObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function parsePayload() {
  const rawPayload = process.env.CLIENT_PAYLOAD;
  if (typeof rawPayload !== "string" || !rawPayload.trim()) {
    fail("CLIENT_PAYLOAD is empty.");
  }

  let payload;
  try {
    payload = JSON.parse(rawPayload);
  } catch {
    fail("CLIENT_PAYLOAD is not valid JSON.");
  }
  if (!isPlainObject(payload)) fail("CLIENT_PAYLOAD must be a JSON object.");
  return payload;
}

function readString(value, field) {
  if (typeof value !== "string") fail("missing or invalid " + field + ".");
  return value.trim();
}

function isRealDate(dateText) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateText);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
}

function resolveClaimedDate(raw, fallback) {
  if (typeof raw === "string" && raw.trim()) {
    const trimmed = raw.trim();
    if (isRealDate(trimmed.slice(0, 10))) return trimmed.slice(0, 10);
  }
  return fallback;
}

const payload = parsePayload();

const productId = readString(payload.productId, "productId");
const serial = readString(payload.serial, "serial");
const paymentId = readString(payload.paymentId, "paymentId");

if (!PRODUCT_RE.test(productId)) fail("productId has invalid characters.");
if (!SERIAL_RE.test(serial)) fail("serial has invalid characters.");
if (!PAYMENT_RE.test(paymentId)) fail("paymentId has invalid characters.");

let buyerHandle = "ANON";
if (typeof payload.buyerHandle === "string") {
  const candidate = payload.buyerHandle.trim();
  if (HANDLE_RE.test(candidate)) buyerHandle = candidate;
}

let rawSlots;
try {
  rawSlots = fs.readFileSync(SLOTS_FILE, "utf8");
} catch {
  fail("data/slots.json could not be read.");
}

let data;
try {
  data = JSON.parse(rawSlots);
} catch {
  fail("data/slots.json is not valid JSON.");
}
if (!isPlainObject(data) || !isPlainObject(data.products)) {
  fail("data/slots.json has an invalid shape.");
}
if (!Object.prototype.hasOwnProperty.call(data.products, productId)) {
  fail("productId is not present in data/slots.json.");
}

const product = data.products[productId];
const slots = isPlainObject(product) && Array.isArray(product.slots) ? product.slots : null;
if (!slots) fail("product has no slots array.");

for (const entry of Object.values(data.products)) {
  if (!isPlainObject(entry) || !Array.isArray(entry.slots)) continue;
  for (const slot of entry.slots) {
    if (isPlainObject(slot) && slot.paymentId === paymentId) {
      skip("paymentId is already recorded.");
    }
  }
}

const target = slots.find((slot) => isPlainObject(slot) && slot.serial === serial);
if (!target) fail("serial is not present for this product.");
if (target.status === "claimed") skip("serial is already claimed.");

const now = new Date();
const today = now.toISOString().slice(0, 10);
const claimedAt = resolveClaimedDate(payload.claimedAt, today);

target.status = "claimed";
target.buyerHandle = buyerHandle;
target.claimedAt = claimedAt;
target.paymentId = paymentId;
data.updatedAt = now.toISOString();

const nextSlots = JSON.stringify(data, null, 2) + "\n";
if (nextSlots === rawSlots) skip("no slot file change.");

fs.writeFileSync(SLOTS_FILE, nextSlots, "utf8");
console.log("Recorded Whop payment for product " + productId + " serial " + serial + ".");
