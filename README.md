# Shipment Tracking System

[![E2E tests](https://github.com/Harshupadhyay-10/Shipment_tracking_System/actions/workflows/e2e.yml/badge.svg)](https://github.com/Harshupadhyay-10/Shipment_tracking_System/actions/workflows/e2e.yml)

A full-stack app for tracking shipments end to end, booking, status updates, and customer notifications, with separate access levels for admins, employees, and customers.

## What it does

Create a shipment with sender and receiver details, package weight and dimensions, number of packages, and transport mode (air, road, or sea). Every shipment gets a unique tracking number, prefixed by mode, so you can tell at a glance how something's moving.

Status updates (Booked, Picked Up, In Transit, Out for Delivery, Delivered) build a timeline that customers can check without logging in.

There are three roles. Admins manage everything, including employees and customer records. Employees can create and update shipments but can't see customer data. Customers can sign up to track their own shipments in one place.

The first admin account gets created through a one-time setup form, not a hardcoded password sitting in the codebase. Receivers get an email with a direct tracking link the moment a shipment is booked. Buying and selling rates can be entered per shipment, with margin worked out automatically. Indian pincode lookup auto-fills state and city. Shipments, customers, and employees can all be exported to Excel, and shipment details can be edited after creation without disturbing the status history.

## Stack

React (Vite) on the frontend, Express and MongoDB on the backend, JWT for auth, Nodemailer for email, SheetJS for the Excel exports. Deployed on Vercel and Render, database on Atlas.

## Structure

- client/   React app: dashboards for admin and employee, plus the public tracking page
- server/
- models/       User and Shipment schemas
- controllers/  Route logic
- routes/       Endpoints, wired up with auth middleware
- middleware/   JWT checks and role guards
- utils/        Tracking number generation, email sending, token signing

## Security

No admin password is hardcoded anywhere. The setup endpoint that creates the first admin account locks itself permanently after one use, so it can't be run again even if someone finds the URL.

The public tracking page only shows city-level location and status, never full addresses or phone numbers. Passwords are hashed with bcrypt, and every protected route checks the JWT's role claim server-side, not just in the frontend.

## Testing

116 automated Playwright tests cover the API, the security controls (lockout, rate limiting, role checks, token tampering), and the React UI on desktop and mobile, including axe accessibility scans. They run against the real server and client with an in-memory MongoDB, on every push in GitHub Actions. The suite found 8 bugs, which are now fixed and covered by regression tests. See [e2e/README.md](e2e/README.md) for the test strategy and the bug list.

```bash
cd e2e && npm ci && npx playwright install chromium && npm test
```

## Status

Live and handling real shipments in real time.