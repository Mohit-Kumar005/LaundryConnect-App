# LaundryConnect — Task Status (2026-10-27)

## Completed
- Project restored from uploaded ZIP; database schema + seed data applied; auth enabled
- Checkout + add-address validation (React Hook Form + Zod); shared Axios client; security warnings fixed
- Razorpay: order creation, Checkout window, server-side payment verification (amount/currency/status checked with Razorpay), webhook endpoint with signature verification, idempotent duplicate handling, refund flow with duplicate-refund guard
- Map address picker (Leaflet/OpenStreetMap, no API key) in profile + checkout; coordinates saved; coordinate range constraints in DB
- "Shops Near You": geolocation, nearest-first sorting, distance badges, city fallback when permission denied
- Coupons: percentage/fixed, min order, expiry, usage limit (atomic), shop restriction, active toggle; server-side validation and tamper-proof totals; checkout field; discount on order detail + invoice; admin coupon management page
- Admin CSV exports: orders, payouts, shops — date-range filter, formula-injection escaping, admin-only
- Shop availability: weekly off days + holidays, owner settings UI, checkout blocks closed dates with next-open suggestion, server-side validation, shown on public shop page
- PWA: manifest, icons (192/512/maskable), favicon, service worker (static assets cached; API/auth/payments never cached), installable on HTTPS
- Order chat (customer ↔ shop): OrderChat component, realtime, per-order access rules, blocked on cancelled/rejected orders; verified end-to-end in browser
- Transactional email system: templates + dispatcher wired into order/payment events, per-user email preference, idempotency keys, failures never break order flow
- Notifications: DB trigger creates notifications on order placement and status changes (customer + vendor owner); verified
- Hindi: dictionary expanded and wired into chat, notification bell, customer order page, vendor orders page; switcher verified
- Business-rule tests: 12% commission, delivered-only delivery payout, coupon math, vendor status transitions — 16/16 passing
- Security scan: clean (3 informational notes, all intentional public-read catalog data)
- Browser E2E: customer signup → browse shop (66 prices) → checkout → COD order LC-1001 placed → chat message sent

## Half completed
- Razorpay end-to-end: code complete and webhook tested with signed test events, but a live test payment + refund needs a manual Razorpay test-card payment; webhook URL must be added in the Razorpay Dashboard after publishing
- Transactional emails: code complete but blocked — needs a sender domain you own connected and verified before anything sends
- English/Hindi switching: navigation, checkout, orders, chat, vendor orders done; some home/marketing page body sections remain English-only
- Standalone Node.js/Express/MongoDB backend: models, business-rule utils, JWT auth, auth + vendor routes done; app entry, orders/payments/chat/coupons/reviews/notifications routes, seed script, and tests not yet written

## Not completed
- Full regression test pass across all four roles (customer verified; vendor, delivery, admin pending)

## Manual steps remaining
1. Publish the app, then add the webhook URL `/api/public/razorpay-webhook` in the Razorpay Dashboard with events payment.captured and refund.processed
2. Run one Razorpay test-card payment and one refund (customer cancellation) to verify end-to-end
3. Connect a sender domain for transactional emails
