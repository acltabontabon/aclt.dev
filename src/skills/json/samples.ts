/**
 * Specimens for a first visit: a realistic API response (with the kind of
 * numbers that JSON.parse quietly changes), a document written by someone
 * who mostly writes JavaScript, and two versions of an order to compare.
 * All invented.
 */

export const RESPONSE = `{"data":{"order":{"id":12345678901234567890,"reference":"ORD-2026-000187","status":"fulfilled","placedAt":1765843200,"customer":{"id":"7f3c9a2e-41d8-4b6f-9c1e-5a0b2d7e8f13","name":"Noodle Enjoyer","email":"noodles@example.com","tier":"gold"},"items":[{"sku":"PCN-001","name":"Pancit Canton, extra spicy","quantity":3,"unitPrice":25.50,"discount":0.0},{"sku":"RMN-114","name":"Tonkotsu ramen kit","quantity":1,"unitPrice":349.00,"discount":0.10},{"sku":"EGG-002","name":"Soft-boiled egg (emotional support)","quantity":2,"unitPrice":18.00,"discount":0}],"totals":{"subtotal":461.50,"tax":55.38,"total":516.88,"currency":"PHP","exchangeRate":0.017241379310344827586},"shipping":{"method":"same-day","address":{"line1":"Unit 2B, 14 Kalye Street","city":"Quezon City","country":"PH","geo":{"lat":14.6760413,"lng":121.0437003}},"trackingIds":["SHP-88A1-0001","SHP-88A1-0002"]},"flags":{"fragile":false,"gift":true,"giftMessage":null}},"links":{"self":"/v2/orders/12345678901234567890","invoice":"/v2/orders/12345678901234567890/invoice"}},"meta":{"requestId":"req_01JF3X7Q9ZK2M8V4N6P0R5T1W3","token":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyXzg4NDEiLCJzY29wZSI6Im9yZGVyczpyZWFkIiwiaWF0IjoxNzY1ODQzMjAwfQ.not-a-real-signature","durationMs":42,"cached":false,"warnings":[]}}`;

export const BROKEN = `{
  // shipped on a Friday
  name: 'Pancit Canton',
  "flavours": ["original", "chilimansi", "sweet & spicy",],
  "price": 25.50
  "stock": 0120,
  "available": True,
  "notes": "Cook for 3 minutes.
}`;

export const BEFORE = `{
  "id": 9007199254740993,
  "status": "pending",
  "total": 461.50,
  "currency": "PHP",
  "items": [
    { "sku": "PCN-001", "quantity": 3, "unitPrice": 25.50 },
    { "sku": "RMN-114", "quantity": 1, "unitPrice": 349.00 }
  ],
  "shipping": { "method": "standard", "eta": "2026-12-18" },
  "coupon": "NOODLES10"
}`;

export const AFTER = `{"id":9007199254740992,"status":"fulfilled","currency":"PHP","total":461.5,"items":[{"sku":"EGG-002","quantity":2,"unitPrice":18.00},{"sku":"PCN-001","quantity":4,"unitPrice":25.50},{"sku":"RMN-114","quantity":1,"unitPrice":349.00}],"shipping":{"method":"same-day","eta":null},"giftWrap":true}`;
