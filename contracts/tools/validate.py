#!/usr/bin/env python3
"""Validate contracts/examples and test-vectors against the JSON Schemas.

Usage:  python -I contracts/tools/validate.py
Needs:  pip install jsonschema referencing

Checks beyond JSON Schema:
  * catalog: tests[i].index == i, unique codes, profile items reference
    existing tests available on the profile platform, checksum matches.
  * QR: every envelope decodes (Base45 -> CRC32 -> inflate -> JSON), equals the
    vector payload, matches the canonical JSON and only references valid indexes
    of the catalog version.
  * Session engine: every expected payload in test-session.json is a valid QR
    payload, matches its canonical JSON, and the first case reproduces the
    qr-codec example.
  * Seed documents fit their schema; the finance categories match the kinds used
    by the categorisation vectors; the starter rules have normalised keywords and
    a category that suits their type.
  * Ledger effects: every transaction fits its schema, uses a seeded category, the
    summary explains what left or entered the accounts, and the entity counts +1;
    a card payment is allocated in full, to statements of the card that receives it.
  * Card statements: dues, credit, status and allocation follow the rules.
  * Third party's part: percentages, fixed amounts and refusals follow the rules, and
    the parts in the ledger effects are the ones their percentage gives.
  * Recurring: the months to create, the next date and what is left follow the rules.
  * Month comparison: the same day of the previous month, the savings rate and the top
    categories follow the rules.
  * Bridge: the account proposed for an event, the transaction it becomes and the
    refusals follow the rules.
  * Parts: costs, purchase events, supplier warranty and what a new quote or the last part
    to arrive changes follow the rules.
  * Claims to suppliers: how one starts, what it costs and when, what is still missing, its
    events and its notifications follow the rules.
  * Consumables and tools: totals, purchase events and the register follow the rules, and the
    profit of each month and year is the one of its work orders and expenses, also up to the same
    day of the previous month.
  * Alerts: what needs attention on a day and the dates of the notifications follow the rules.
  * Recommendations: ranking, sources and the summary of the home screen follow the rules.
  * Work orders: changes of state and the last day of warranty follow the rules.
  * Site content: checksum matches; public tracking ids are the SHA-256 of their input.
  * WO document: subtotal/total/labour arithmetic is consistent; its model, versions, file names
    and the room for photos follow the rules.
"""
import binascii
import calendar
import hashlib
import json
import re
import sys
import unicodedata
import zlib
from datetime import date, timedelta
from fractions import Fraction
from pathlib import Path

from jsonschema import Draft202012Validator, FormatChecker
from referencing import Registry, Resource

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://castros-labs.github.io/castros-hub/contracts/"
B45 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:"
ENVELOPE = re.compile(r"^CT1:([1-4])/([1-4]):([0-9A-Z]{6}):([0-9A-F]{8}):(.+)$")
errors: list[str] = []


def load(rel: str):
    return json.loads((ROOT / rel).read_text(encoding="utf-8"))


def normalize_text(text: str) -> str:
    """Twin of normalizeText in castros_contracts."""
    plain = "".join(c for c in unicodedata.normalize("NFD", text) if not unicodedata.combining(c))
    return " ".join(plain.lower().split())


def canon(obj) -> str:
    return json.dumps(obj, separators=(",", ":"), ensure_ascii=False)


registry = Registry()
schemas = {}
for f in ROOT.glob("*.schema.json"):
    s = json.loads(f.read_text(encoding="utf-8"))
    registry = registry.with_resource(BASE + f.name, Resource.from_contents(s))
    schemas[f.name] = s


def check(schema_name: str, instance, label: str):
    v = Draft202012Validator(schemas[schema_name], registry=registry, format_checker=FormatChecker())
    for e in sorted(v.iter_errors(instance), key=lambda e: list(e.path)):
        errors.append(f"{label}: {'/'.join(map(str, e.path))}: {e.message}")


def b45decode(s: str) -> bytes:
    out = bytearray()
    for i in range(0, len(s), 3):
        chunk = [B45.index(c) for c in s[i:i + 3]]
        if len(chunk) == 3:
            n = chunk[0] + chunk[1] * 45 + chunk[2] * 2025
            if n > 0xFFFF:
                raise ValueError("invalid Base45 triplet")
            out += bytes([n // 256, n % 256])
        elif len(chunk) == 2:
            n = chunk[0] + chunk[1] * 45
            if n > 0xFF:
                raise ValueError("invalid Base45 pair")
            out.append(n)
        else:
            raise ValueError("dangling Base45 char")
    return bytes(out)


def decode_envelopes(parts: list[str]) -> dict:
    parsed = []
    for p in parts:
        m = ENVELOPE.match(p)
        if not m:
            raise ValueError(f"bad envelope header: {p[:30]}")
        parsed.append((int(m[1]), int(m[2]), m[3], m[4], m[5]))
    total, sid, crc = parsed[0][1], parsed[0][2], parsed[0][3]
    if any(x[1] != total or x[2] != sid or x[3] != crc for x in parsed) or len(parsed) != total:
        raise ValueError("inconsistent or missing parts")
    data = b45decode("".join(x[4] for x in sorted(parsed)))
    if f"{binascii.crc32(data) & 0xFFFFFFFF:08X}" != crc:
        raise ValueError("CRC32 mismatch")
    raw = zlib.decompress(data, -15)
    if len(raw) > 4096:
        raise ValueError("decoded payload larger than 4096 bytes")
    return json.loads(raw.decode("utf-8"))


# ---------------------------------------------------------------- catalog
catalog = load("examples/test-catalog.example.json")
check("test-catalog.schema.json", catalog, "catalog")
codes = {}
for i, t in enumerate(catalog["tests"]):
    if t["index"] != i:
        errors.append(f"catalog: tests[{i}].index is {t['index']}")
    if t["code"] in codes:
        errors.append(f"catalog: duplicated code {t['code']}")
    codes[t["code"]] = t
for p in catalog["profiles"]:
    for it in p["items"]:
        t = codes.get(it["code"])
        if t is None:
            errors.append(f"catalog: profile {p['code']} references unknown {it['code']}")
        elif p["platform"] not in t["platforms"]:
            errors.append(f"catalog: {it['code']} not available on {p['platform']} ({p['code']})")
body = {k: catalog[k] for k in ("catalogVersion", "tests", "profiles")}
if hashlib.sha256(canon(body).encode()).hexdigest() != catalog["checksum"]:
    errors.append("catalog: checksum mismatch")

# ---------------------------------------------------------------- QR
payload = load("examples/qr-payload.example.json")
check("qr-payload.schema.json", payload, "qr example")
vectors = load("test-vectors/qr-codec.json")
for case in vectors["cases"]:
    label = f"qr vector {case['name']}"
    check("qr-payload.schema.json", case["payload"], label)
    if canon(case["payload"]) != case["canonicalJson"]:
        errors.append(f"{label}: canonical JSON mismatch")
    try:
        decoded = decode_envelopes(case["envelopes"])
        if decoded != case["payload"]:
            errors.append(f"{label}: decoded payload differs")
        if decoded["cv"] == catalog["catalogVersion"]:
            n = len(catalog["tests"])
            bad = [r[0] for r in decoded["r"] if r[0] >= n] + [x[0] for x in decoded.get("n", []) if x[0] >= n]
            if bad:
                errors.append(f"{label}: indexes out of catalog range {bad}")
            idx = [r[0] for r in decoded["r"]]
            if len(idx) != len(set(idx)):
                errors.append(f"{label}: duplicated result index")
        print(f"  {label}: {sum(len(e) for e in case['envelopes'])} QR chars in {len(case['envelopes'])} part(s)")
    except Exception as exc:  # noqa: BLE001
        errors.append(f"{label}: {exc}")

# ---------------------------------------------------------------- session engine
sv = load("test-vectors/test-session.json")
for case in sv["sessions"]:
    exp = case["expected"]
    if "payload" not in exp:
        continue
    label = f"session vector {case['name']}"
    check("qr-payload.schema.json", exp["payload"], label)
    if canon(exp["payload"]) != exp["canonicalJson"]:
        errors.append(f"{label}: canonical JSON mismatch")
    if any(r[0] >= len(catalog["tests"]) for r in exp["payload"]["r"]):
        errors.append(f"{label}: index out of catalog range")
if sv["sessions"][0]["expected"]["canonicalJson"] != vectors["cases"][0]["canonicalJson"]:
    errors.append("session vector 0 must reproduce the qr-codec example")

# ---------------------------------------------------------------- bridge
for i, ev in enumerate(load("examples/bridge-events.example.json")):
    check("bridge-event.schema.json", ev, f"bridge[{i}]")

# ---------------------------------------------------------------- Tech setup
def check_def(ref: str, doc, label: str) -> None:
    v = Draft202012Validator({"$ref": BASE + ref}, registry=registry, format_checker=FormatChecker())
    errors.extend(f"{label}: {'/'.join(map(str, e.path))}: {e.message}" for e in v.iter_errors(doc))


workshop = load("examples/tech-setup.example.json")
check_def("tech-setup.schema.json#/$defs/techSettings", workshop["settings"], "tech settings")
for client_id, client in workshop["clients"].items():
    check_def("tech-setup.schema.json#/$defs/techClient", client, f"tech client {client_id}")
    if client["nameNormalized"] != normalize_text(client["name"]):
        errors.append(f"tech client {client_id}: nameNormalized")
    if client["referral"]["answer"].get("referredByClientId") == client_id:
        errors.append(f"tech client {client_id}: recommends itself")
for device_id, device in workshop["devices"].items():
    check_def("tech-setup.schema.json#/$defs/techDevice", device, f"tech device {device_id}")
    if device["clientId"] not in workshop["clients"] or not (device.get("brand") or device.get("model")):
        errors.append(f"tech device {device_id}: needs its client, and a brand or a model")

for supplier_id, supplier in workshop["suppliers"].items():
    check_def("tech-setup.schema.json#/$defs/techSupplier", supplier, f"tech supplier {supplier_id}")


MAIN_STATES = ["received", "diagnosing", "awaitingApproval", "awaitingParts", "awaitingRepair", "repairing", "ready", "delivered"]


def change_status(c: dict) -> str:
    """Reference for the changes of state of a work order."""
    old, new, rework = c["from"], c["to"], c.get("delivered", False)
    path = ["delivered", "inWarranty", "ready", "delivered"] if rework else MAIN_STATES
    if old == "closed":
        return "allowed" if new == c["before"] else "notAllowed"
    if new == "closed":
        if rework or old == "delivered":
            return "notAllowed"
        return "allowed" if c.get("reason") else "needsReason"
    if old == "delivered" and new == "inWarranty":
        covered = c.get("until", "") >= c["today"]
        return "allowed" if covered or c.get("confirmed") else "needsConfirmation"
    if old == "delivered":
        path = MAIN_STATES if c.get("reopenCount", 0) == 0 else []
    if old not in path or new not in path or old == new:
        return "notAllowed"
    if old == "awaitingApproval" and new == "diagnosing" and c.get("previous"):
        return "notAllowed"
    at = path.index(old)
    is_back = at > 0 and path[at - 1] == new
    if is_back:
        return "allowed" if c.get("reason") else "needsReason"
    if new not in path[at + 1:]:
        return "notAllowed"
    if new == "awaitingApproval" and "quote" not in c:
        return "needsQuote"
    if not rework and c.get("quote") == "sent" and MAIN_STATES.index(new) > MAIN_STATES.index("awaitingApproval"):
        return "needsApproval"
    if MAIN_STATES.index(new) >= MAIN_STATES.index("ready") and not c.get("resolution"):
        return "needsResolution"
    if new == "delivered":
        if "finalPriceCents" not in c:
            return "needsFinalPrice"
        if c["finalPriceCents"] % 500:
            return "priceNotMultipleOf5"
    return "allowed"


def quote_action(c: dict) -> tuple[str, str | None]:
    """Reference for what a quote or its parts do to the state."""
    old, quote, action = c["from"], c.get("quote"), c["action"]
    after_approval = "awaitingParts" if c.get("missingParts") else "awaitingRepair"
    if action == "issue":
        if c.get("delivered") or old not in MAIN_STATES[:6]:
            return "notAllowed", None
        return ("needsReason", None) if quote == "approved" and not c.get("reason") else ("allowed", "awaitingApproval")
    if action == "approve":
        return ("allowed", after_approval) if quote == "sent" else ("notAllowed", None)
    if action == "restore":
        return ("allowed", c["previousStatus"]) if "previousStatus" in c else ("notAllowed", None)
    return "allowed", after_approval if old == "awaitingParts" else old


def warranty_until(c: dict) -> str | None:
    """Reference for the last day of the repair warranty."""
    if not c["enabled"]:
        return None
    if "redeliveredOn" in c and not c["partReplaced"]:
        return c.get("until")
    start = c.get("redeliveredOn", c.get("deliveredOn"))
    return (date.fromisoformat(start) + timedelta(days=c["days"])).isoformat()


rules = load("test-vectors/tech-work-orders.json")
for c in rules["transitions"]:
    if change_status(c) != c["expected"]:
        errors.append(f"work order transition: {c['note']}")
for c in rules["quotes"]:
    if quote_action(c) != (c["expected"], c.get("expectedStatus")):
        errors.append(f"work order quote: {c['note']}")
for c in rules["warranty"]:
    if warranty_until(c) != c["expectedUntil"]:
        errors.append(f"work order warranty: {c['note']}")



def signed(p: dict) -> int:
    return -p["amountCents"] if p["kind"] == "refund" else p["amountCents"]


def payment_totals(payments: list[dict], final: int | None) -> dict:
    counted = [p for p in payments if not p.get("annulled") and "annulledAt" not in p]
    paid = sum(map(signed, counted))
    return {
        "paidCents": paid,
        "dueCents": None if final is None else max(final - paid, 0),
        "depositCents": sum(p["amountCents"] for p in counted if p["kind"] == "deposit"),
    }


def payment_events(before: dict | None, status: str | None, after: dict | None) -> list[dict]:
    def event(name: str, p: dict, status: str = "pending", turned: bool = False) -> dict:
        money_out = (p["kind"] == "refund") != turned
        return {"event": name, "direction": "out" if money_out else "in", "amountCents": p["amountCents"],
                "occurredOn": p["receivedOn"], "fundingKey": p["fundingKey"], "status": status}

    if before is None:
        return [event("new", after)]
    if after is not None and event("", before) == event("", after):
        return []
    if status == "pending":
        return [event("same", before, "dismissed") if after is None else event("same", after)]
    return [event("reversal", before, turned=True)] + ([] if after is None else [event("new", after)])


payments = load("test-vectors/tech-payments.json")
for c in payments["totals"]:
    if payment_totals(c["payments"], c["finalPriceCents"]) != c["expected"]:
        errors.append(f"payment totals: {c['note']}")
for c in payments["changes"]:
    paid = c["paidCents"] - (signed(c["before"]) if "before" in c else 0) + (signed(c["after"]) if "after" in c else 0)
    if ("allowed" if paid >= 0 else "belowZero") != c["expected"]:
        errors.append(f"payment change: {c['note']}")
for c in payments["events"]:
    if payment_events(c.get("before"), c.get("eventStatus"), c.get("after")) != c["expected"]:
        errors.append(f"payment events: {c['note']}")
for c in payments["profit"]:
    if c["finalPriceCents"] - c["partsCostCents"] - c["shippingCostCents"] != c["expectedCents"]:
        errors.append(f"payment profit: {c['note']}")

repairs = load("examples/tech-work-order.example.json")
check_def("tech-work-order.schema.json#/$defs/techCounter", repairs["counter"], "tech counter")
for wo_id, w in repairs["workOrders"].items():
    check_def("tech-work-order.schema.json#/$defs/techWorkOrder", w, f"tech work order {wo_id}")
    if workshop["devices"].get(w["deviceId"], {}).get("clientId") != w["clientId"]:
        errors.append(f"tech work order {wo_id}: the device is of another client")
    if (w["woNumber"] is None) != (w["numberStatus"] == "provisional"):
        errors.append(f"tech work order {wo_id}: number")
    last = w["statusHistory"][-1]
    if (last["status"], last["at"]) != (w["status"], w["lastStatusChangeAt"]):
        errors.append(f"tech work order {wo_id}: history")
    if ("closure" in w) != (w["status"] == "closed") or (w.get("finalPriceCents") or 0) % 500:
        errors.append(f"tech work order {wo_id}: closure or price")
    if "deliveredOn" in w and w["repairWarranty"].get("until") != warranty_until({**w["repairWarranty"], "deliveredOn": w["deliveredOn"]}):
        errors.append(f"tech work order {wo_id}: warranty")

    totals = payment_totals(list(w.get("payments", {}).values()), w.get("finalPriceCents"))
    if (w["payment"]["paidCents"], w["payment"]["depositCents"]) != (totals["paidCents"], totals["depositCents"]):
        errors.append(f"tech work order {wo_id}: payment summary")
    for payment_id, p in w.get("payments", {}).items():
        if p["eventId"] != f"wo-{wo_id}-pay-{payment_id}":
            errors.append(f"tech work order {wo_id}: event of the payment")
        if p["fundingKey"] != workshop["settings"]["paymentMethodFunding"][p["method"]]:
            errors.append(f"tech work order {wo_id}: funding key of the payment")

    # The final price may still change at the delivery; what was sent always adds up.
    if "quote" in w:
        q, internal = w["quote"], w["quoteInternal"]
        parts = sum(x["quantity"] * x["clientUnitCents"] for x in q["lines"])
        typed = {x["id"]: x for x in internal["input"]["lines"]}
        if parts + q["shippingCents"] + q["laborCents"] != q["totalCents"] or q["totalCents"] % 500:
            errors.append(f"tech work order {wo_id}: the quote does not add up")
        if [x["partId"] for x in q["lines"]] != list(typed) or any(x["clientUnitCents"] % 100 for x in q["lines"]):
            errors.append(f"tech work order {wo_id}: lines of the quote")
        cost = sum(x["quantity"] * x["unitCostCents"] for x in typed.values())
        if cost != internal["partsCostCents"] or internal["profitCents"] != q["totalCents"] - cost - internal["input"]["shippingCostCents"]:
            errors.append(f"tech work order {wo_id}: cost or profit of the quote")
for part_id, part in repairs["parts"].items():
    check_def("tech-work-order.schema.json#/$defs/techPart", part, f"tech part {part_id}")
    if part["priceBookId"] not in repairs["priceBook"]:
        errors.append(f"tech part {part_id}: not in the price book")


# ---------------------------------------------------------------- parts of a work order
def parts_cost(parts: list[dict], estimate: int) -> dict:
    here = [p for p in parts if not p.get("isDeleted") and "deletedAt" not in p]
    quoted = [p for p in here if not p.get("isDropped") and not p.get("isExtra")]
    paid = sum(p.get("shippingCents", 0) for p in quoted)
    bought = [p for p in quoted if p.get("bought") or "orderedOn" in p]
    if any(p["state"] == "planned" for p in quoted) or not bought:
        paid = max(paid, estimate)
    others = sum(p.get("shippingCents", 0) for p in here if p not in quoted)
    return {"partsCostCents": sum(p["quantity"] * p["unitCostCents"] for p in here), "shippingCostCents": paid + others}


def purchase_events(before: dict | None, status: str | None, after: dict | None) -> list[dict]:
    def purchase(p: dict | None) -> dict | None:
        amount = 0 if p is None else p["quantity"] * p["unitCostCents"] + p.get("shippingCents", 0)
        if p is None or "orderedOn" not in p or "fundingKey" not in p or amount == 0:
            return None
        return {"direction": "out", "amountCents": amount, "occurredOn": p["orderedOn"], "fundingKey": p["fundingKey"], "status": "pending"}

    old, new = purchase(before), purchase(after)
    if old == new:
        return []
    if old is None:
        return [{"event": "new", **new}]
    if status == "pending":
        return [{"event": "same", **(new or {**old, "status": "dismissed"})}]
    return [{"event": "reversal", **old, "direction": "in"}] + ([{"event": "new", **new}] if new else [])


def next_part_event(part_id: str, last: str | None) -> str:
    if last is None:
        return f"part-{part_id}"
    rest = last.removeprefix(f"part-{part_id}")
    return f"part-{part_id}n{int(rest[1:]) + 1 if rest else 2}"


def supplier_until(received: str, warranty: dict | None) -> str | None:
    if warranty is None:
        return None
    start = date.fromisoformat(received)
    if warranty["unit"] == "days":
        return (start + timedelta(days=warranty["value"])).isoformat()
    year, month = divmod(start.year * 12 + start.month - 1 + warranty["value"], 12)
    return date(year, month + 1, min(start.day, calendar.monthrange(year, month + 1)[1])).isoformat()


def part_after_quote(part: dict, line: dict | None) -> dict:
    kept = {"result": "kept", "state": part["state"], "unitCostCents": part["unitCostCents"]}
    if part.get("isExtra"):
        return kept
    if line is not None:
        return kept if part.get("bought") else {**kept, "unitCostCents": line["unitCostCents"]}
    return {"result": "left"} if part["state"] == "planned" else {**kept, "result": "dropped"}


def status_from_parts(status: str, parts: list[dict]) -> str:
    waiting = any(p["state"] in ("planned", "ordered") for p in parts if not p.get("isDropped"))
    return "awaitingRepair" if status in ("awaitingParts", "awaitingApproval") and not waiting else status


def part_alerts(part: dict, today: str, days: int) -> list[str]:
    if part["state"] != "ordered":
        return []
    late = today > part["expectedOn"] if "expectedOn" in part else (date.fromisoformat(today) - date.fromisoformat(part["orderedOn"])).days >= days
    return ["partOrderLate"] if late else []


orders = load("test-vectors/tech-part-orders.json")
for c in orders["costs"]:
    if parts_cost(c["parts"], c.get("estimateCents", 0)) != c["expected"]:
        errors.append(f"part costs: {c['note']}")
for c in orders["events"]:
    if purchase_events(c.get("before"), c.get("eventStatus"), c.get("after")) != c["expected"]:
        errors.append(f"part events: {c['note']}")
for c in orders["eventIds"]:
    if next_part_event(c["partId"], c.get("last")) != c["expected"]:
        errors.append(f"part event id: {c}")
for c in orders["warranty"]:
    if supplier_until(c["receivedOn"], c.get("warranty")) != c["expectedUntil"]:
        errors.append(f"supplier warranty: {c}")
for c in orders["quotes"]:
    if part_after_quote(c["part"], c.get("line")) != c["expected"]:
        errors.append(f"part after a new quote: {c['note']}")
for c in load("test-vectors/tech-warranty.json")["woStatusFromParts"]:
    if status_from_parts(c["woStatus"], c["parts"]) != c["expectedWoStatus"]:
        errors.append(f"state from parts: {c['note']}")
for c in load("test-vectors/tech-dates-alerts.json")["partAlerts"]:
    if part_alerts(c["part"], c["today"], c["thresholds"]["partLateDays"]) != c["expectedAlerts"]:
        errors.append(f"part alerts: {c}")

example = list(repairs["parts"].values())
order = repairs["workOrders"]["woC"]
costs = parts_cost(example, order["quoteInternal"]["input"]["shippingCostCents"])
if costs != {k: order[k] for k in costs}:
    errors.append("tech parts: the costs of the work order")
on_the_way = {i: {k: p[k] for k in ("description", "orderedOn", "expectedOn") if k in p} for i, p in repairs["parts"].items() if p["state"] == "ordered"}
if order.get("openOrders", {}) != on_the_way:
    errors.append("tech parts: openOrders")


def part_key(e: dict) -> str:
    last = normalize_text(e["description"]) if e["partType"] in ("other", "accessory") else e["partType"]
    return f"{normalize_text(e['deviceCategory'])}|{normalize_text(e['model'])}|{last}"


for entry_id, entry in repairs["priceBook"].items():
    check_def("tech-price-book.schema.json#/$defs/techPriceBookEntry", entry, f"price book {entry_id}")
    if entry["partKey"] != part_key(entry):
        errors.append(f"price book {entry_id}: partKey")
for observation_id, observation in repairs["observations"].items():
    check_def("tech-price-book.schema.json#/$defs/techPriceObservation", observation, f"observation {observation_id}")
pricing, defaults = workshop["settings"]["pricing"], load("test-vectors/tech-pricing.json")["settings"]
for key, value in defaults.items():
    if key != "referenceShops" and pricing[key] != value:
        errors.append(f"tech settings: {key} is not the default of tech-pricing.json")


def normalize_phone(text: str) -> str | None:
    digits = re.sub(r"^00", "+", re.sub(r"[\s().-]", "", text))
    if re.fullmatch(r"[239][0-9]{8}", digits):
        digits = "+351" + digits
    return digits if re.fullmatch(r"\+[1-9][0-9]{7,14}", digits) else None


phones = load("test-vectors/phone-numbers.json")
tracking = load("test-vectors/public-tracking.json")
for text, expected in [
    *((c["input"], c["phoneE164"]) for c in phones["cases"]),
    *((c["input"], None) for c in phones["rejected"]),
    *((c["contactInput"], c["contact"]) for c in tracking["cases"] if "@" not in c["contact"]),
]:
    if normalize_phone(text) != expected:
        errors.append(f"phone-numbers: {text!r} -> {normalize_phone(text)}, expected {expected}")

# ---------------------------------------------------------------- stock of parts
def stock_after(item: dict, m: dict) -> dict:
    """Totals of an item after one movement. Taking something back also takes back its weight in the average."""
    q, avg, n = item["quantityOnHand"], item["avgUnitCostCents"], m["quantity"]
    expensed = item["expensedQuantity"] + (1 if n > 0 else -1) * m.get("expensedUnits", 0)
    if m["kind"] == "in" or "undoes" in m:
        value = q * avg + n * m["unitCostCents"]
        if n > 0:
            avg = m["unitCostCents"] if q <= 0 else round(Fraction(value, q + n))
        elif q + n > 0 and value >= 0:
            avg = round(Fraction(value, q + n))
    return {"quantityOnHand": q + n, "avgUnitCostCents": avg, "expensedQuantity": expensed}


EMPTY = {"quantityOnHand": 0, "avgUnitCostCents": 0, "expensedQuantity": 0}


def stock_run(movements: list[dict]) -> tuple[dict, list[dict]]:
    item, consumptions, made = dict(EMPTY), [], []
    for m in movements:
        q, expensed = item["quantityOnHand"], max(item["expensedQuantity"], 0)
        # What the app fills in when it writes the movement.
        if m["kind"] == "out" and "undoes" not in m:
            m = {**m, "unitCostCents": item["avgUnitCostCents"], "expensedUnits": min(expensed, -m["quantity"])}
            consumptions.append({"woId": m["woId"], "quantity": -m["quantity"], "pricingUnitCostCents": m["unitCostCents"], "expensedUnits": m["expensedUnits"], "costCents": (-m["quantity"] - m["expensedUnits"]) * m["unitCostCents"]})
        elif m["kind"] == "adjust":
            m = {**m, "unitCostCents": item["avgUnitCostCents"], "expensedUnits": max(expensed - max(q + m["quantity"], 0), 0) if m["quantity"] < 0 else 0}
        elif "undoes" in m:
            first = next(x for x in made if x["id"] == m["undoes"])
            m = {**m, "unitCostCents": first["unitCostCents"], "expensedUnits": first.get("expensedUnits", 0)}
            if m["quantity"] != -first["quantity"]:
                errors.append(f"stock: {m} does not take back the whole movement")
        made.append(m)
        item = stock_after(item, m)
    return item, consumptions, made


def stock_recalculated(movements: list[dict]) -> dict:
    undone = {m["undoes"] for m in movements if "undoes" in m}
    item = dict(EMPTY)
    for m in movements:
        if "undoes" not in m and m.get("id") not in undone:
            item = stock_after(item, m)
    return item


stock = load("test-vectors/tech-stock.json")
for c in stock["cases"]:
    item, consumptions, made = stock_run(c["movements"])
    if {**item, "consumptions": consumptions} != c["expected"]:
        errors.append(f"stock: {c['note']}: {item} {consumptions}")
    if (again := stock_recalculated(made)) != c["expectedRecalculated"]:
        errors.append(f"stock recalculated: {c['note']}: {again}")
for c in stock["lots"]:
    if round(Fraction(c["totalCents"], c["quantity"])) != c["expectedUnitCostCents"]:
        errors.append(f"stock lot: {c}")

workshop_stock = load("examples/tech-stock.example.json")
for item_id, item in workshop_stock["items"].items():
    check_def("tech-stock.schema.json#/$defs/techStockItem", item, f"tech stock item {item_id}")
    name = item["description"].lower() if item["partType"] in ("accessory", "other") else item["partType"]
    if item_id != "|".join([item["category"], item.get("model", "").lower(), name]).replace("/", "-"):
        errors.append(f"tech stock item {item_id}: id")
    moves = [m for m in workshop_stock["movements"].values() if m["itemId"] == item_id]
    totals = stock_recalculated(sorted(moves, key=lambda m: m["at"]))
    if totals != {k: item[k] for k in totals}:
        errors.append(f"tech stock item {item_id}: totals {totals}")
for movement_id, m in workshop_stock["movements"].items():
    check_def("tech-stock.schema.json#/$defs/techStockMovement", m, f"tech stock movement {movement_id}")
    if "partId" in m and movement_id.rsplit("-", 1)[0] != m["partId"]:
        errors.append(f"tech stock movement {movement_id}: id")


# ---------------------------------------------------------------- parts of a cancelled work order
def is_undecided(p: dict) -> bool:
    return p["source"] == "purchase" and p["state"] in ("ordered", "received", "installed") and not p.get("keepOnArrival")


def cancelled_cost(status: str, parts: list[dict], estimate: int, returns: list[dict]) -> dict:
    closed = status == "closed"
    counted = [
        {**p, "unitCostCents": 0, "partCents": (p["quantity"] - p.get("expensedUnits", 0)) * p["unitCostCents"]}
        for p in parts
        if p["state"] != "backToStock" and not (closed and p["state"] == "planned")
    ]
    if closed:
        shipping = sum(p.get("shippingCents", 0) for p in counted)
    else:
        shipping = parts_cost(counted, estimate)["shippingCostCents"]
    cost = sum(p["partCents"] for p in counted)
    back = sum(r["shippingCents"] for r in returns)
    refund = sum(r["refundCents"] for r in returns if r["refund"] != "none")
    return {"partsCostCents": cost, "shippingCostCents": shipping, "returnShippingCents": back, "refundCents": refund, "totalCents": cost + shipping + back - refund}


def reopened(part: dict, item: dict | None) -> dict:
    n = part["quantity"]
    if part["state"] == "backToStock":
        return {"state": "received", "movement": "out"}
    if part["state"] == "keptInInventory" and item and min(item["quantityOnHand"], item["expensedQuantity"]) >= n:
        return {"state": "received", "movement": "out"}
    return {"state": part["state"], "movement": None}


def shipment_events(before: dict | None, after: dict | None, statuses: dict) -> list[dict]:
    def shipping(s: dict | None) -> dict | None:
        if s is None or "shippingFundingKey" not in s or not s["shippingCents"]:
            return None
        return {"event": "ret", "direction": "out", "amountCents": s["shippingCents"], "occurredOn": s["sentOn"], "fundingKey": s["shippingFundingKey"]}

    def refund(s: dict | None) -> dict | None:
        if s is None or s["refund"] != "received" or "refundFundingKey" not in s or not s["refundCents"]:
            return None
        return {"event": "rfd", "direction": "in", "amountCents": s["refundCents"], "occurredOn": s["refundedOn"], "fundingKey": s["refundFundingKey"]}

    written = []
    for kind, money in (("ret", shipping), ("rfd", refund)):
        old, new = money(before), money(after)
        if old == new:
            continue
        if old is None:
            written.append({**new, "write": "new", "status": "pending"})
        elif statuses[kind] == "pending":
            written.append({**(new or old), "write": "same", "status": "pending" if new else "dismissed"})
        else:
            written.append({**old, "write": "reversal", "direction": "in" if old["direction"] == "out" else "out", "status": "pending"})
            if new:
                written.append({**new, "write": "new", "status": "pending"})
    return written


cancelled = load("test-vectors/tech-cancelled-parts.json")
for c in cancelled["undecided"]:
    if is_undecided(c["part"]) != c["expected"]:
        errors.append(f"cancelled parts, undecided: {c['note']}")
for c in cancelled["costs"]:
    cost = cancelled_cost(c["status"], c["parts"], c.get("estimateCents", 0), c.get("returns", []))
    if cost != c["expected"]:
        errors.append(f"cancelled parts, cost: {c['note']}: {cost}")
for c in cancelled["reopen"]:
    if reopened(c["part"], c.get("item")) != c["expected"]:
        errors.append(f"cancelled parts, reopened: {c['note']}")
for c in cancelled["events"]:
    written = shipment_events(c.get("before"), c.get("after"), c.get("statuses", {}))
    if written != c["expected"]:
        errors.append(f"cancelled parts, events: {c['note']}: {written}")

# ---------------------------------------------------------------- claims to suppliers
def claim_start(c: dict) -> dict:
    part, today = c["part"], c["today"]
    since = c.get("boughtOn") if part.get("source") == "stock" else part.get("receivedOn")
    until = since and supplier_until(since, c["warranty"])
    if until is None:
        status = "notReceived" if part["state"] == "ordered" else "noWarranty"
        return {"status": status, "until": None, "startsAs": "exceptionRequested", "warning": "noWarranty"}
    expired = (date.fromisoformat(today) - date.fromisoformat(until)).days
    if expired <= 0:
        return {"status": "inWarranty", "until": until, "startsAs": "rmaOpen"}
    status, warning = ("exceptionWindow", "expiredRecently") if expired <= 30 else ("expired", "refusalLikely")
    return {"status": status, "until": until, "daysExpired": expired, "startsAs": "exceptionRequested", "warning": warning}


def refund_asked(c: dict) -> bool:
    return c["status"].startswith("confirmed") and c.get("shipment", {}).get("shippingCents", 0) > 0


def claim_open(c: dict) -> bool:
    if "deletedAt" in c:
        return False
    if c["status"] in ("exceptionRequested", "rmaOpen", "shipped"):
        return True
    return (
        (c["status"] == "confirmedReplacement" and "replacement" not in c)
        or any(c.get(k, {}).get("state") == "expected" for k in ("partRefund", "shippingRefund"))
        or (refund_asked(c) and "shippingRefund" not in c)
    )


def claim_last(c: dict) -> str:
    days = [c.get(k) for k in ("openedOn", "exceptionDecidedOn", "rmaOpenedOn", "resolvedOn")]
    days += [c.get("shipment", {}).get("shippedOn"), c.get("replacement", {}).get("receivedOn")]
    days += [c.get(k, {}).get("receivedOn") for k in ("partRefund", "shippingRefund")]
    return max(d for d in days if d)


def claim_costs(c: dict) -> list[dict]:
    costs = []
    if c.get("shipment", {}).get("shippingCents"):
        costs.append({"on": c["shipment"]["shippedOn"], "amountCents": c["shipment"]["shippingCents"]})
    for k in ("partRefund", "shippingRefund"):
        if (r := c.get(k)) and r["state"] == "received" and r["amountCents"]:
            costs.append({"on": r["receivedOn"], "amountCents": -r["amountCents"]})
    return costs


def claim_back(c: dict) -> str | None:
    if "replacement" in c:
        return None
    if "resolvedOn" in c:
        return "shipped" if "shipment" in c else "rmaOpen"
    if c["status"] == "shipped":
        return "rmaOpen"
    return "exceptionRequested" if c["isException"] and "exceptionDecidedOn" in c else None


def claim_figures(c: dict, cap: int | None) -> dict:
    costs, asked = claim_costs(c), refund_asked(c)
    paid = c["shipment"]["shippingCents"] if asked else None
    return {
        "isOpen": claim_open(c),
        "lastStepOn": claim_last(c),
        "costs": costs,
        "warrantyCostCents": sum(x["amountCents"] for x in costs),
        "shippingRefundAsked": asked,
        "shippingRefundProposedCents": paid if cap is None or paid is None else min(paid, cap),
        "back": claim_back(c),
    }


def claim_events(before: dict | None, after: dict, statuses: dict) -> list[dict]:
    def money(c: dict | None, event: str) -> dict | None:
        key, day, direction = {
            "ret": ("shipment", "shippedOn", "out"),
            "rfd": ("partRefund", "receivedOn", "in"),
            "retrfd": ("shippingRefund", "receivedOn", "in"),
        }[event]
        m = (c or {}).get(key, {})
        amount = m.get("shippingCents" if event == "ret" else "amountCents", 0)
        if "fundingKey" not in m or not amount or m.get("state", "received") != "received":
            return None
        return {"event": event, "direction": direction, "amountCents": amount, "occurredOn": m[day], "fundingKey": m["fundingKey"]}

    written = []
    for event in ("ret", "rfd", "retrfd"):
        old, new = money(before, event), money(after, event)
        if old == new:
            continue
        if old and statuses[event] == "pending":
            written.append({**(new or old), "write": "same", "status": "pending" if new else "dismissed"})
            continue
        if old:
            written.append({**old, "direction": "in" if old["direction"] == "out" else "out", "write": "reversal", "status": "pending"})
        if new:
            written.append({**new, "write": "new", "status": "pending"})
    return written


def next_claim_event(part_id: str, kind: str, last: str | None) -> str:
    return f"{next_part_event(part_id, last and last.removesuffix(f'-{kind}'))}-{kind}"


def claim_stats(claims: list[dict]) -> dict:
    kept = [c for c in claims if "deletedAt" not in c]
    return {
        "open": sum(1 for c in kept if claim_open(c)),
        "accepted": sum(1 for c in kept if c["status"].startswith("confirmed")),
        "decided": sum(1 for c in kept if c["status"].startswith("confirmed") or c["status"] in ("rejected", "exceptionRefused")),
    }


claims = load("test-vectors/tech-warranty.json")
for c in claims["warrantyEligibility"]:
    if (start := claim_start(c)) != c["expected"]:
        errors.append(f"claim, how it starts: {c['note']}: {start}")
    if c["warranty"] != claims["suppliers"][c["supplier"]]["warranty"]:
        errors.append(f"claim, warranty of the supplier: {c['note']}")
for c in claims["claims"]:
    if (figures := claim_figures(c["claim"], c["returnShippingRefundCapCents"])) != c["expected"]:
        errors.append(f"claim: {c['note']}: {figures}")
for c in claims["claimEvents"]:
    if (written := claim_events(c.get("before"), c["after"], c.get("statuses", {}))) != c["expected"]:
        errors.append(f"claim events: {c['note']}: {written}")
for c in claims["claimEventIds"]:
    if next_claim_event(c["partId"], c["kind"], c.get("last")) != c["expected"]:
        errors.append(f"claim event id: {c}")
for c in claims["claimStats"]:
    if (stats := claim_stats(c["claims"])) != c["expected"]:
        errors.append(f"claims of a supplier: {c['note']}: {stats}")
for c in claims["videoRoom"]:
    if (c["count"] < 5) != c["expected"]:
        errors.append(f"room for videos: {c}")
for part_id, c in load("examples/tech-claims.example.json").items():
    check_def("tech-claims.schema.json#/$defs/techClaim", c, f"tech claim {part_id}")
    for key, kind in (("shippingEventId", "ret"), ("partRefundEventId", "rfd"), ("shippingRefundEventId", "retrfd")):
        if c[key] != next_claim_event(part_id, kind, None):
            errors.append(f"tech claim {part_id}: {key}")
    if not c["videos"]:
        errors.append(f"tech claim {part_id}: no video")

# ---------------------------------------------------------------- consumables, tools and profit
def within(day: str, period: str, until: str) -> bool:
    """In a month (YYYY-MM) or a year (YYYY), and not after until."""
    return day.startswith(period) and day <= until


def overhead_totals(expenses: list[dict], period: str, until: str = "9999") -> dict:
    counted = [e for e in expenses if "deletedAt" not in e and within(e["spentOn"], period, until)]
    by_kind = {k: sum(e["totalCents"] for e in counted if e["kind"] == k) for k in ("consumable", "tool")}
    return {"consumableCents": by_kind["consumable"], "toolCents": by_kind["tool"]}


def overhead_events(before: dict | None, status: str | None, after: dict) -> list[dict]:
    def purchase(e: dict | None) -> dict | None:
        if e is None or "deletedAt" in e or "fundingKey" not in e or not e["totalCents"]:
            return None
        return {"kind": e["kind"], "direction": "out", "amountCents": e["totalCents"], "occurredOn": e["spentOn"], "fundingKey": e["fundingKey"], "status": "pending"}

    def money(p: dict | None) -> dict | None:
        return p and {k: v for k, v in p.items() if k != "kind"}

    old, new = purchase(before), purchase(after)
    # Another kind is only another description: it matters while the owner did not confirm it.
    if old == new or (money(old) == money(new) and status != "pending"):
        return []
    if old is None:
        return [{"event": "new", **new}]
    if status == "pending":
        return [{"event": "same", **(new or {**old, "status": "dismissed"})}]
    return [{"event": "reversal", **old, "direction": "in"}] + ([{"event": "new", **new}] if new else [])


def next_overhead_event(expense_id: str, last: str | None) -> str:
    return next_part_event(expense_id, last and last.replace("ovh-", "part-", 1)).replace("part-", "ovh-", 1)


def tool_state(tool: dict, today: str) -> dict:
    here = "deletedAt" not in tool and "gone" not in tool
    return {"isHere": here, "inWarranty": here and tool.get("warrantyUntil", "") >= today}


def profit_of(orders: list[dict], expenses: list[dict], claims: list[dict], period: str, until: str = "9999") -> dict:
    """period: a month (YYYY-MM) or a year (YYYY)."""
    delivered = [w for w in orders if within(w.get("deliveredOn", ""), period, until)]
    closed = [w for w in orders if w["status"] == "closed" and within(w["closure"]["closedOn"], period, until)]

    def rework(w: dict) -> int:
        return sum(w.get("warrantyCost", {}).values())

    def sent_back(w: dict) -> int:
        returns = w.get("returnShipments", {}).values()
        return sum(r["shippingCents"] for r in returns) - sum(r["refundCents"] for r in returns if r["refund"] != "none")

    def rework_day(w: dict) -> str:
        return w.get("redeliveredOn") or (w["deliveredOn"] if w["status"] == "delivered" else "")

    revenue = sum(w["finalPriceCents"] for w in delivered)
    parts = sum(w["partsCostCents"] - w.get("warrantyCost", {}).get("partsCents", 0) for w in delivered)
    shipping = sum(w["shippingCostCents"] - w.get("warrantyCost", {}).get("shippingCents", 0) + sent_back(w) for w in delivered)
    warranty = sum(rework(w) for w in orders if "deliveredOn" in w and rework_day(w) and within(rework_day(w), period, until))
    warranty += sum(x["amountCents"] for c in claims for x in claim_costs(c) if within(x["on"], period, until))
    loss = sum(w["partsCostCents"] + w["shippingCostCents"] + sent_back(w) for w in closed)
    overhead = sum(overhead_totals(expenses, period, until).values())
    margin = revenue - parts - shipping - warranty
    categories: dict[str, int] = {}
    for w in delivered:
        categories[w["category"]] = categories.get(w["category"], 0) + 1
    return {
        "deliveredCount": len(delivered),
        "closedCount": len(closed),
        "undecidedCount": sum(
            1 for w in closed
            if w["closure"].get("undecidedParts", w["partsCostCents"] + w["shippingCostCents"]) > 0
        ),
        "revenueCents": revenue,
        "partsCents": parts,
        "shippingCents": shipping,
        "warrantyCostCents": warranty,
        "closedLossCents": loss,
        "overheadCents": overhead,
        "profitCents": margin - loss - overhead,
        "byCategory": categories,
        "avgProfitPerWoCents": round(Fraction(margin, len(delivered))) if delivered else None,
    }


overheads = load("test-vectors/tech-overhead.json")
for c in overheads["totals"]:
    if overhead_totals(c["expenses"], c["period"]) != c["expected"]:
        errors.append(f"overhead totals: {c['note']}")
for c in overheads["events"]:
    if overhead_events(c.get("before"), c.get("eventStatus"), c["after"]) != c["expected"]:
        errors.append(f"overhead events: {c['note']}")
for c in overheads["eventIds"]:
    if next_overhead_event(c["expenseId"], c.get("last")) != c["expected"]:
        errors.append(f"overhead event id: {c}")
for c in overheads["tools"]:
    if tool_state(c["tool"], c["today"]) != c["expected"]:
        errors.append(f"overhead tool: {c['note']}")
for expense_id, e in load("examples/tech-overhead.example.json").items():
    check_def("tech-overhead.schema.json#/$defs/techOverheadExpense", e, f"tech overhead expense {expense_id}")
    if e["kind"] != "tool" and ("warrantyUntil" in e or "gone" in e):
        errors.append(f"tech overhead expense {expense_id}: only a tool has a warranty or is gone")
    told = "fundingKey" in e and e["totalCents"] > 0 and "deletedAt" not in e
    if told and not e.get("bridgeEventId", "").startswith(f"ovh-{expense_id}"):
        errors.append(f"tech overhead expense {expense_id}: event")

for c in load("test-vectors/tech-profit.json")["cases"]:
    for period, expected in {**c["expectedMonthly"], **c.get("expectedYearly", {})}.items():
        if (figures := profit_of(c["workOrders"], c["overheadExpenses"], c.get("claims", []), period)) != expected:
            errors.append(f"profit of {period}: {c['note']}: {figures}")


def compared(orders: list[dict], expenses: list[dict], claims: list[dict], today: str) -> dict:
    day = date.fromisoformat(today)
    last = day.replace(day=1) - timedelta(days=1)
    whole = day.day >= last.day or (day + timedelta(days=1)).day == 1
    until = last if whole else last.replace(day=day.day)
    keys = ("deliveredCount", "revenueCents", "profitCents", "avgProfitPerWoCents")

    def figures(month: str, until: str = "9999") -> dict:
        profit = profit_of(orders, expenses, claims, month, until)
        return {k: profit[k] for k in keys}

    before = last.isoformat()[:7]
    happened = [w.get("deliveredOn") for w in orders] + [w.get("closure", {}).get("closedOn") for w in orders]
    happened += [w.get("redeliveredOn") for w in orders if any(w.get("warrantyCost", {}).values())]
    happened += [e["spentOn"] for e in expenses if "deletedAt" not in e]
    happened += [x["on"] for c in claims for x in claim_costs(c)]
    has_previous = any(d and d.startswith(before) for d in happened)
    return {
        "current": figures(today[:7]),
        "previous": {"date": until.isoformat(), **figures(before, until.isoformat())} if has_previous else None,
    }


for c in load("test-vectors/tech-profit.json")["comparisons"]:
    if (figures := compared(c["workOrders"], c["overheadExpenses"], c.get("claims", []), c["today"])) != c["expected"]:
        errors.append(f"month comparison: {c['note']}: {figures}")

# ---------------------------------------------------------------- attention, notifications and recommendations
DAYS = {"partLateDays": 14, "stalledDays": 14, "readyDays": 7}


def plus(day: str, days: int) -> str:
    return (date.fromisoformat(day) + timedelta(days=days)).isoformat()


def alert_starts(w: dict, days: dict) -> list[tuple[str, str]]:
    """First day of each alert of a work order, the most urgent first."""
    status, changed = w["status"], w["lastStatusChangeOn"]
    late = [plus(o["expectedOn"], 1) if "expectedOn" in o else plus(o["orderedOn"], days["partLateDays"]) for o in w.get("openOrders", [])]
    starts = [("partOrderLate", min(late))] if late else []
    if status not in ("ready", "delivered", "closed"):
        starts.append(("woStalled", plus(changed, days["stalledDays"])))
    if status == "ready":
        starts.append(("woReadyNotPicked", plus(changed, days["readyDays"])))
    if status in ("delivered", "inWarranty") and w["paymentStatus"] != "paid":
        starts.append(("woDeliveredUnpaid", plus(changed, 1)))
    if status == "closed" and w["paymentStatus"] == "depositToRefund":
        starts.append(("woClosedDepositToRefund", plus(changed, 1)))
    return starts


def reminders(w: dict, today: str, horizon: int, days: dict) -> list[dict]:
    found = []
    for n in range(horizon + 1):
        day = plus(today, n)
        for alert, start in alert_starts(w, days):
            since = (date.fromisoformat(day) - date.fromisoformat(start)).days
            if since >= 0 and since % 7 == 0:
                age = (date.fromisoformat(day) - date.fromisoformat(w["lastStatusChangeOn"])).days
                found.append({"on": day, "alert": alert, "days": age})
                break
    return found


def claim_reminders(c: dict, today: str, horizon: int, days: int) -> list[dict]:
    if not claim_open(c):
        return []
    ages = {(day := plus(today, n)): (date.fromisoformat(day) - date.fromisoformat(claim_last(c))).days for n in range(horizon + 1)}
    return [{"on": day, "days": age} for day, age in ages.items() if age >= days and (age - days) % 7 == 0]


def attention(orders: list[dict], today: str, days: dict) -> dict:
    def count(test) -> int:
        return sum(1 for w in orders if test(w))

    def has(w: dict, alert: str) -> bool:
        return any(a == alert and start <= today for a, start in alert_starts(w, days))

    return {
        "ready": count(lambda w: w["status"] == "ready"),
        "readyLong": count(lambda w: has(w, "woReadyNotPicked")),
        "unpaid": count(lambda w: w["status"] in ("delivered", "inWarranty") and w["paymentStatus"] != "paid"),
        "depositToRefund": count(lambda w: w["status"] == "closed" and w["paymentStatus"] == "depositToRefund"),
        "late": count(lambda w: has(w, "partOrderLate")),
        "arriving": count(lambda w: any(o.get("expectedOn") == today for o in w.get("openOrders", []))),
        "stalled": count(lambda w: has(w, "woStalled")),
        "undecided": count(lambda w: w["status"] == "closed" and w.get("undecidedParts", 0) > 0),
    }


alerts = load("test-vectors/tech-dates-alerts.json")
if load("examples/tech-setup.example.json")["settings"]["alerts"] != DAYS:
    errors.append("tech alerts: the example is not the default")
for c in alerts["alerts"]:
    w, days = c["workOrder"], {**DAYS, **c["thresholds"]}
    now = attention([w], c["today"], days)
    names = {"stalled": "woStalled", "readyLong": "woReadyNotPicked", "unpaid": "woDeliveredUnpaid", "depositToRefund": "woClosedDepositToRefund"}
    if [n for k, n in names.items() if now[k]] != c["expectedAlerts"]:
        errors.append(f"tech alerts: {c}")
for c in alerts["claimReminders"]:
    if (found := claim_reminders(c["claim"], c["today"], c["horizonDays"], c["claimStalledDays"])) != c["expected"]:
        errors.append(f"claim notifications: {c['note']}: {found}")
for c in alerts["reminders"]:
    if (found := reminders(c["workOrder"], c["today"], c["horizonDays"], c["thresholds"])) != c["expected"]:
        errors.append(f"tech reminders: {c['note']}: {found}")
for c in alerts["attention"]:
    if (found := attention(c["workOrders"], c["today"], c["thresholds"])) != c["expected"]:
        errors.append(f"tech attention: {c['note']}: {found}")


def ranking(clients: list[dict], orders: list[dict]) -> list[dict]:
    rows: dict[str, dict] = {}
    for client in clients:
        referrer = client["referral"].get("referredByClientId")
        if client["referral"]["source"] != "client" or not referrer:
            continue
        row = rows.setdefault(referrer, {"referrerClientId": referrer, "referredClients": 0, "deliveredWos": 0, "revenueCents": 0, "profitCents": 0})
        delivered = [w for w in orders if w["clientId"] == client["id"] and (w["status"] == "delivered" or "deliveredOn" in w)]
        row["referredClients"] += 1
        row["deliveredWos"] += len(delivered)
        row["revenueCents"] += sum(w["finalPriceCents"] for w in delivered)
        row["profitCents"] += sum(w["profitCents"] for w in delivered)
    return sorted(rows.values(), key=lambda r: (-r["referredClients"], -r["revenueCents"], r["referrerClientId"]))


def referral_stats(clients: list[dict], orders: list[dict]) -> dict:
    by_source: dict[str, int] = {}
    for client in clients:
        by_source[client["referral"]["source"]] = by_source.get(client["referral"]["source"], 0) + 1
    known = len(clients) - by_source.get("unknown", 0)
    mouth = by_source.get("client", 0) + by_source.get("person", 0)
    return {"ranking": ranking(clients, orders), "bySource": by_source, "wordOfMouthShareBp": round(Fraction(mouth * 10000, known)) if known else None}


referrals = load("test-vectors/tech-referrals.json")
if (found := referral_stats(referrals["clients"], referrals["workOrders"])) != referrals["expected"]:
    errors.append(f"tech referrals: {found}")
change = referrals["reattribution"]["change"]
later = [{**r, "referral": change["to"]} if r["id"] == change["clientId"] else r for r in referrals["clients"]]
if (found := referral_stats(later, referrals["workOrders"])) != referrals["reattribution"]["expected"]:
    errors.append(f"tech referrals, answered later: {found}")
for c in referrals["summaries"]:
    month = [r for r in c["clients"] if r["createdOn"].startswith(c["today"][:7])]
    top = ranking([r for r in c["clients"] if r["createdOn"].startswith(c["today"][:4])], c["workOrders"])
    found = {
        "newClients": len(month),
        "recommended": sum(1 for r in month if r["referral"]["source"] in ("client", "person")),
        "top": {k: top[0][k] for k in ("referrerClientId", "referredClients")} if top else None,
    }
    if found != c["expected"]:
        errors.append(f"tech referrals, home: {c['note']}: {found}")

# ---------------------------------------------------------------- WO documents
for name in ("wo-document.intake.example.json", "wo-document.summary.example.json"):
    d = load(f"examples/{name}")
    check("wo-document.schema.json", d, name)
    if not d["device"].keys() & {"brand", "model"}:
        errors.append(f"{name}: brand or model")
    c = d.get("costs")
    if c:
        parts = sum(p["totalCents"] for p in c["parts"])
        if any(p["quantity"] * p["unitPriceCents"] != p["totalCents"] for p in c["parts"]):
            errors.append(f"{name}: part total != quantity x unit price")
        if c["subtotalCents"] != parts + c["shippingCents"]:
            errors.append(f"{name}: subtotal != parts + shipping")
        if c["totalCents"] != c["subtotalCents"] + c["laborCents"]:
            errors.append(f"{name}: total != subtotal + labour")

# ---------------------------------------------------------------- files of a repair
def code_provided(order_id: str, order: dict, code: dict | None) -> bool:
    if code is None:
        return False
    if "updatedInWo" in code:
        return code["updatedInWo"] == order_id
    return code["updatedOn"] >= order["receivedOn"]


def document_issue(kind: str, w: dict) -> str | None:
    if kind == "intakeReceipt":
        return None
    if w["status"] == "closed":
        return "cancelled"
    if w["status"] not in ("ready", "delivered", "inWarranty"):
        return "notReady"
    if "finalPriceCents" not in w:
        return "needsPrice"
    return None if w.get("resolution") else "needsResolution"


def wo_document(kind: str, order_id: str, w: dict, code: dict | None, settings: dict, defaults: list[str], issued_at: str) -> dict:
    def only(source: dict, *keys: str) -> dict:
        return {k: source[k] for k in keys if k in source}

    client = {"name": w["clientSnapshot"]["name"]}
    if "phoneE164" in w["clientSnapshot"]:
        client["phone"] = w["clientSnapshot"]["phoneE164"]
    issuer = {"brandName": "castro's", "logoAsset": "logo-v1"}
    if "phoneE164" in settings:
        issuer["phone"] = settings["phoneE164"]
    issuer |= only(settings, "website")
    doc = {"kind": kind, "issuedAt": issued_at, "number": w["woNumber"] or w["provisionalNumber"], "issuer": issuer,
           "client": client, "device": only(w["deviceSnapshot"], "category", "brand", "model", "serialOrImei")}
    if kind == "intakeReceipt":
        doc["intake"] = only(w, "receivedOn", "reportedProblem", "visibleDamage") | {
            "conditions": settings.get("conditions", defaults), "unlockCodeProvided": code_provided(order_id, w, code)}
        return doc | {"footerNotice": "Documento informativo sem valor fiscal."}
    doc["service"] = only(w, "diagnosis", "resolution", "deliveredOn")
    lines = w["quote"]["lines"] if w.get("quote", {}).get("approvedOn") else []
    parts = [{"description": x["description"], "quantity": x["quantity"], "unitPriceCents": x["clientUnitCents"],
              "totalCents": x["quantity"] * x["clientUnitCents"]} | ({"isGift": True} if x["isGift"] else {}) for x in lines]
    shipping, total = w.get("shippingClientCents", 0), w["finalPriceCents"]
    subtotal = sum(p["totalCents"] for p in parts) + shipping
    paid = payment_totals(list(w.get("payments", {}).values()), total)
    doc["costs"] = {"parts": parts, "shippingCents": shipping, "laborCents": total - subtotal, "subtotalCents": subtotal,
                    "totalCents": total, "paidCents": max(paid["paidCents"], 0), "dueCents": max(total - paid["paidCents"], 0)}
    if w["repairWarranty"]["enabled"] and "until" in w["repairWarranty"]:
        doc["repairWarranty"] = only(w["repairWarranty"], "days", "until")
    return doc | {"footerNotice": "Documento informativo sem valor fiscal \u2014 não serve de fatura"}


def document_hash(doc: dict) -> str:
    """What the owner sets for every document does not make the old ones out of date."""
    said = {k: v for k, v in doc.items() if k not in ("issuedAt", "issuer")}
    if "intake" in said:
        said["intake"] = {k: v for k, v in said["intake"].items() if k not in ("conditions", "unlockCodeProvided")}
    return hashlib.sha256(canon(said).encode()).hexdigest()


def document_versions(stored: list[dict], kind: str, now: str | None) -> dict:
    latest = max((d for d in stored if d["kind"] == kind), key=lambda d: (d["version"], d["generatedAt"]), default=None)
    return {"latest": latest and latest["version"], "isStale": latest is not None and now is not None and latest["inputHash"] != now,
            "next": latest["version"] + 1 if latest else 1}


files = load("test-vectors/tech-documents.json")
for c in files["models"]:
    w = c["workOrder"]
    if "expectedIssue" in c:
        if document_issue(c["kind"], w) != c["expectedIssue"]:
            errors.append(f"WO document: {c['note']}")
        continue
    found = wo_document(c["kind"], c["workOrderId"], w, c.get("unlockCode"), c["settings"], files["defaultConditions"], c["issuedAt"])
    check("wo-document.schema.json", found, f"WO document: {c['note']}")
    if document_issue(c["kind"], w) or found != c["expected"] or document_hash(found) != c["expectedHash"]:
        errors.append(f"WO document: {c['note']}: {json.dumps(found, ensure_ascii=False)} {document_hash(found)}")
for c in files["versions"]:
    if (found := document_versions(c["documents"], c["kind"], c.get("inputHash"))) != c["expected"]:
        errors.append(f"WO document versions: {c['note']}: {found}")
for c in files["names"]:
    suffix = f"{'rececao' if c['kind'] == 'intakeReceipt' else 'resumo'}_v{c['version']}.pdf" if "kind" in c else f"{c['takenOn']}_{c['takenTime']}_{c['photoId'][-4:]}.jpg"
    if {"folder": f"Tech/WO/{c['number']}", "name": f"{c['number']}_{suffix}"} != c["expected"]:
        errors.append(f"file name: {c}")
for c in files["photoRoom"]:
    if min(c["adding"], max(20 - c["count"], 0)) != c["accepted"]:
        errors.append(f"photo room: {c}")
for c in files["invoicePlaces"]:
    year, end = c["boughtOn"][:4], f"fatura_{c['boughtOn']}_{c['invoiceId'][-4:]}.pdf"
    found = {
        "parts": lambda: {"folder": f"Tech/WO/{c['number']}", "name": f"{c['number']}_{end}"},
        "stock": lambda: {"folder": f"Tech/Stock/{year}", "name": end},
        "overhead": lambda: {"folder": f"Tech/Consumiveis/{year}", "name": end},
    }[c["purchase"]]()
    if found != c["expected"]:
        errors.append(f"invoice name: {c}: {found}")
for c in files["samePurchase"]:
    bought = lambda p: (p.get("supplierId"), p.get("orderedOn"), p.get("orderRef"))
    this = next(p for p in c["parts"] if p["id"] == c["partId"])
    if [p["id"] for p in c["parts"] if p is this or (this.get("supplierId") and not p.get("deleted") and bought(p) == bought(this))] != c["expected"]:
        errors.append(f"same purchase: {c['note']}")
for c in files["invoiceRoom"]:
    if min(c["adding"], max(5 - c["count"], 0)) != c["accepted"]:
        errors.append(f"invoice room: {c}")
for c in files["invoicesAfterAnnul"]:
    left = {i["id"]: [p for p in i["partIds"] if p != c["partId"]] for i in c["invoices"] if c["partId"] in i["partIds"]}
    if {"trash": [i for i, p in left.items() if not p], "keep": {i: p for i, p in left.items() if p}} != c["expected"]:
        errors.append(f"invoices after annulling: {c['note']}: {left}")
stored_files = load("examples/tech-files.example.json")
for group, name in (("photos", "techPhoto"), ("documents", "techDocument"), ("invoices", "techInvoice")):
    for file_id, f in stored_files[group].items():
        check_def(f"tech-files.schema.json#/$defs/{name}", f, f"{name} {file_id}")
for invoice_id, i in stored_files["invoices"].items():
    if {k for k in i if k.endswith(("Id", "Ids"))} not in ({"woId", "partIds"}, {"stockItemId", "movementId"}, {"expenseId"}):
        errors.append(f"techInvoice {invoice_id}: one purchase, and only one")

# ---------------------------------------------------------------- public site
site = load("examples/site-content.example.json")
check("site-content.schema.json", site, "site content")
if hashlib.sha256(canon({k: v for k, v in site.items() if k not in ("checksum", "publishedAt")}).encode()).hexdigest() != site["checksum"]:
    errors.append("site content: checksum mismatch")
for i, lead in enumerate(load("examples/lead.example.json")):
    check("lead.schema.json", lead, f"lead[{i}]")
for i, message in enumerate(load("examples/site-message.example.json")):
    check("site-message.schema.json", message, f"site-message[{i}]")
invited = load("examples/review.example.json")
for e in Draft202012Validator({"$ref": BASE + "review.schema.json#/$defs/reviewInvite"}, registry=registry, format_checker=FormatChecker()).iter_errors(invited["invite"]):
    errors.append(f"review invite: {e.message}")
for i, review in enumerate(invited["reviews"]):
    check("review.schema.json", review, f"review[{i}]")
    if any(review[k] != invited["invite"][k] for k in ("deviceCategory", "month")):
        errors.append(f"review[{i}]: deviceCategory and month must come from the invite")
check("public-tracking.schema.json", load("examples/public-tracking.example.json"), "public tracking")
for case in load("test-vectors/public-tracking.json")["cases"]:
    if hashlib.sha256(f"{case['woNumber']}|{case['contact']}".encode()).hexdigest() != case["id"]:
        errors.append(f"public-tracking: wrong id for {case['contactInput']!r}")

# ---------------------------------------------------------------- seed documents
for f in sorted((ROOT / "seed").glob("*.json")):
    seed = json.loads(f.read_text(encoding="utf-8"))
    v = Draft202012Validator({"$ref": BASE + seed["schema"]}, registry=registry, format_checker=FormatChecker())
    for doc_id, item in seed["items"].items():
        errors += [f"{f.name}: {doc_id}: {e.message}" for e in v.iter_errors(item)]
categories = load("seed/finance-categories.json")["items"]
if len(categories) != 23:
    errors.append(f"finance-categories: {len(categories)} categories, expected 23")
for cat, kind in load("test-vectors/finance-categorization.json")["categoryKinds"].items():
    if categories.get(cat, {}).get("kind") != kind:
        errors.append(f"finance-categories: {cat} must exist with kind {kind} (finance-categorization.json)")
for rule_id, rule in load("seed/finance-category-rules.json")["items"].items():
    label = f"finance-category-rules: {rule_id}"
    kind = categories.get(rule["categoryId"], {}).get("kind")
    if rule["keyword"] != normalize_text(rule["keyword"]):
        errors.append(f"{label}: the keyword is not normalised")
    if kind not in ("income", "expense", "activity"):
        errors.append(f"{label}: {rule['categoryId']} is not a category that a rule can give")
    elif kind != "activity" and rule.get("transactionType", kind) != kind:
        errors.append(f"{label}: {rule['categoryId']} ({kind}) does not suit {rule['transactionType']}")

# ---------------------------------------------------------------- third party's part
def third_party_share(amount: int, pct: int | None = None, fixed: int | None = None) -> dict | None:
    # round() of a Fraction is half-even, like Money.ratio.
    if fixed is not None:
        if not 0 < fixed <= amount:
            return None
        return {"sharePct": min(max(round(Fraction(fixed * 100, amount)), 1), 100), "shareCents": fixed, "fixed": True}
    if not 1 <= pct <= 100:
        return None
    return {"sharePct": pct, "shareCents": round(Fraction(amount * pct, 100))}


for case in load("test-vectors/finance-third-party-share.json")["cases"]:
    share = third_party_share(case["amountCents"], case.get("sharePct"), case.get("fixedCents"))
    if share != case["expected"]:
        errors.append(f"finance-third-party-share: {case['note']}: expected {share}")

# ---------------------------------------------------------------- ledger effects
MONTH_DAYS = ("incomeByDay", "expenseByDay", "activityByDay")


def month_figures(summary: dict) -> dict:
    """Totals of a month, by the name of the map that has their days."""
    activity = summary.get("activityInCents", 0) - summary.get("activityOutCents", 0)
    return dict(zip(MONTH_DAYS, (summary.get("incomeCents", 0), summary.get("expenseCents", 0), activity)))


tx_schema = Draft202012Validator(
    {"$ref": BASE + "finance-ledger.schema.json#/$defs/financeTransaction"}, registry=registry, format_checker=FormatChecker()
)
for case in load("test-vectors/finance-effects.json")["cases"]:
    label, tx, expected = f"finance-effects: {case['note']}", case["transaction"], case["expected"]
    errors += [f"{label}: {e.message}" for e in tx_schema.iter_errors(tx)]
    if "categoryId" in tx and tx["categoryId"] not in categories:
        errors.append(f"{label}: unknown category {tx['categoryId']}")
    kind = categories.get(tx.get("categoryId"), {}).get("kind", "neutral")
    counts = "entityId" in tx and tx["status"] == "confirmed" and kind != "neutral"
    if expected.get("entities") != ({tx["entityId"]: {tx["categoryId"]: 1}} if counts else None):
        errors.append(f"{label}: wrong entity statistics")
    if party := tx.get("thirdParty"):
        fixed = party["shareCents"] if party.get("fixed") else None
        if {"thirdPartyId": party["thirdPartyId"], **(third_party_share(tx["amountCents"], party["sharePct"], fixed) or {})} != party:
            errors.append(f"{label}: wrong part of the third party")
    payments = tx.get("statementPayments")
    if expected.get("statementPayments") != payments:
        errors.append(f"{label}: wrong statement payments")
    if payments and (sum(payments.values()) != tx["amountCents"] or any(k.rsplit("_", 1)[0] != tx["toAccountId"] for k in payments)):
        errors.append(f"{label}: the allocation does not match the payment")
    for month, summary in expected.get("summaries", {}).items():
        if month != tx["accountingMonth"]:
            errors.append(f"{label}: summary {month} is not the accounting month")
        # The same amounts on their day; a card purchase made before the month counts on day 1.
        day = tx["transactionDate"][8:] if tx["transactionDate"][:7] == month else "01"
        by_day = {f: {day: v} for f, v in month_figures(summary).items() if v}
        if {f: summary[f] for f in MONTH_DAYS if f in summary} != by_day:
            errors.append(f"{label}: expected days {by_day}")
        # Income and expense: account movement = own part + third party's part + Round Up.
        if tx["type"] in ("income", "expense"):
            total = sum(summary.get(k, 0) for k in ("incomeCents", "expenseCents", "activityInCents", "activityOutCents", "neutralCents", "roundUpCents"))
            if abs(expected["accounts"][tx["accountId"]]) != total:
                errors.append(f"{label}: the summary adds up to {total}, the account moves {expected['accounts'][tx['accountId']]}")

# ---------------------------------------------------------------- card statements
def card_dues(statements: list[dict]) -> tuple[list[int], int]:
    dues, credit, excess = [], 0, 0
    for s in statements:
        left = s["totalCents"] - s["paidCents"]
        from_payments = min(max(s["paidCents"], 0), max(-left, 0))
        excess += from_payments
        credit += max(-left, 0) - from_payments
        used = min(max(left, 0), credit)
        credit -= used
        dues.append(max(left, 0) - used)
    for i, due in enumerate(dues):
        used = min(due, excess)
        dues[i] -= used
        excess -= used
    return dues, credit + excess


card_vectors = load("test-vectors/finance-card-statements.json")
for case in card_vectors["balances"]:
    label = f"finance-card-statements: {case['note']}"
    dues, credit = card_dues(case["statements"])
    if [e["dueCents"] for e in case["expected"]] != dues or case["expectedCreditCents"] != credit:
        errors.append(f"{label}: expected {dues}, credit {credit}")
    for s, e in zip(case["statements"], case["expected"]):
        year, month = map(int, s["closingMonth"].split("-"))
        end = date(year, month, min(case["creditCard"]["closingDay"], calendar.monthrange(year, month)[1]))
        status = "open" if date.fromisoformat(case["today"]) <= end else "closed" if e["dueCents"] else "paid"
        if e["status"] != status:
            errors.append(f"{label}: {s['closingMonth']} must be {status}")
for case in card_vectors["allocation"]:
    left, expected = case["amountCents"], {}
    for s, due in zip(case["statements"], card_dues(case["statements"])[0]):
        if pay := min(left, due):
            expected[s["closingMonth"]] = pay
            left -= pay
    if left:
        expected[case["openMonth"]] = expected.get(case["openMonth"], 0) + left
    if case["expected"] != expected:
        errors.append(f"finance-card-statements: {case['note']}: expected {expected}")

# ---------------------------------------------------------------- recurring
def month_index(month: str) -> int:
    return int(month[:4]) * 12 + int(month[5:7]) - 1


def month_date(index: int, day: int) -> date:
    return date(index // 12, index % 12 + 1, day)


recurring = load("test-vectors/finance-recurring.json")
for case in recurring["due"]:
    day, index = case["dayOfMonth"], month_index(case["nextDueDate"])
    end = month_index(case["endMonth"]) if "endMonth" in case else None
    months = []
    while (end is None or index <= end) and month_date(index, day) <= date.fromisoformat(case["today"]):
        months.append(month_date(index, day).isoformat()[:7])
        index += 1
    expected = {"months": months, "nextDueDate": month_date(index, day).isoformat(), "active": end is None or index <= end}
    if end is not None:
        expected["remaining"] = max(end - index + 1, 0)
    if case["nextDueDate"][8:] != f"{day:02d}" or case["expected"] != expected:
        errors.append(f"finance-recurring: {case['note']}: expected {expected}")
for case in recurring["first"]:
    index = month_index(case["from"])
    if month_date(index, case["dayOfMonth"]) < date.fromisoformat(case["from"]):
        index += 1
    if "after" in case:
        index = max(index, month_index(case["after"]) + 1)
    if case["expected"] != month_date(index, case["dayOfMonth"]).isoformat():
        errors.append(f"finance-recurring: {case['note']}: expected {month_date(index, case['dayOfMonth'])}")

# ---------------------------------------------------------------- bridge, on the side of castros-finance
def bridge_account(event: dict, original: dict | None, v: dict) -> str | None:
    if event["kind"] == "reversal" and original and "accountId" in original:
        return original["accountId"]
    account = v["fundingKeyMap"].get(event["fundingKey"])
    return account if account in v["accounts"] and not v["accounts"][account]["archived"] else None


def bridge_outcome(event: dict, account_id: str | None, v: dict) -> dict | str:
    if account_id is None:
        return "accountMissing"
    day, account = event["occurredOn"], v["accounts"][account_id]
    if day > v["today"]:
        return "dateInFuture"
    if day < account["openingDate"]:
        return "dateBeforeOpening"
    tx = {
        "type": "income" if event["direction"] == "in" else "expense",
        "status": "confirmed", "transactionDate": day, "accountingMonth": day[:7],
        "description": event["description"], "categoryId": "castrosTech", "categorySource": "manual",
        "amountCents": event["amountCents"], "accountId": account_id,
        "bridgeEventId": event["eventId"], "schemaVersion": 1,
    }
    if card := account.get("creditCard"):
        closing = month_index(day[:7]) + (int(day[8:]) > card["closingDay"])
        month = lambda i: month_date(i, 1).isoformat()[:7]
        tx["statementId"] = f"{account_id}_{month(closing)}"
        tx["accountingMonth"] = month(closing + (card["paymentDay"] <= card["closingDay"]))
    return tx


bridge = load("test-vectors/finance-bridge.json")
for case in bridge["cases"]:
    label = f"finance-bridge: {case['note']}"
    check("bridge-event.schema.json", case["event"], label)
    proposed = bridge_account(case["event"], case.get("original"), bridge)
    if case["expectedAccountId"] != proposed:
        errors.append(f"{label}: expected account {proposed}")
    outcome = bridge_outcome(case["event"], case.get("chosenAccountId") or proposed, bridge)
    if (case.get("expected") or case.get("expectedIssue")) != outcome:
        errors.append(f"{label}: expected {outcome}")
    if isinstance(outcome, dict):
        errors += [f"{label}: {e.message}" for e in tx_schema.iter_errors(outcome)]

# ---------------------------------------------------------------- month comparison
def month_kpis(figures: dict) -> dict:
    income, expense, activity = figures.values()
    rate = round(Fraction((income + activity - expense) * 100, income)) if income > 0 else None
    return {"incomeCents": income, "expenseCents": expense, "activityCents": activity, "savingsRatePct": rate}


for case in load("test-vectors/finance-month-comparison.json")["cases"]:
    today, current, previous = date.fromisoformat(case["today"]), case["current"], case["previous"]
    index = month_index(case["today"]) - 1
    last = calendar.monthrange(index // 12, index % 12 + 1)[1]
    whole = today.day >= last or today.day == calendar.monthrange(today.year, today.month)[1]
    before = None
    if previous is not None:
        figures = month_figures(previous)
        days = {f: previous.get(f, {}) for f in MONTH_DAYS}
        if whole or all(sum(days[f].values()) == figures[f] for f in MONTH_DAYS):
            if not whole:
                figures = {f: sum(v for d, v in days[f].items() if int(d) <= today.day) for f in MONTH_DAYS}
            before = {"date": month_date(index, last if whole else today.day).isoformat(), **month_kpis(figures)}
    spent = {c: v for c, v in current.get("byCategory", {}).items() if categories[c]["kind"] == "expense"}
    top = sorted(spent.items(), key=lambda e: (-e[1], e[0])) + [(None, current.get("expenseCents", 0) - sum(spent.values()))]
    top = sorted((e for e in top if e[1] > 0), key=lambda e: -e[1])[:3]
    expected = {
        "current": month_kpis(month_figures(current)),
        "previous": before,
        "topCategories": [{"categoryId": c, "cents": v} for c, v in top],
    }
    if case["expected"] != expected:
        errors.append(f"finance-month-comparison: {case['note']}: expected {expected}")

if errors:
    print("FAILED")
    print("\n".join(f"  - {e}" for e in errors))
    sys.exit(1)
print("OK — all contracts examples and vectors are valid")
