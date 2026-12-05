# ClinicIt

ClinicIt is a clinic discovery and appointment booking demo built with Node.js. It includes clinic search, availability, patient booking lookup, cancellations, and a clinic portal.

## Run locally

Install Node.js 18 or newer, then run `npm start` from this folder. Open http://localhost:4173. The server initializes sample clinic data in `data/carely.json` on first launch and saves demo appointments there.

## Deploying

This app needs a Node.js host because its booking API runs in `server.mjs`; GitHub Pages alone cannot run it. For shared online bookings, set `DATABASE_URL` to a PostgreSQL connection string. The app creates its `clinicit_state` table automatically and uses PostgreSQL whenever that setting is present. Without it, the app uses `data/carely.json` for local development. Keep database credentials in your host's secret environment variables; do not commit `.env` files or booking data.

`render.yaml` defines a free Render web service. When creating it, connect this GitHub repository and supply `DATABASE_URL` and a strong `DEMO_PASSWORD` as secrets. The password protects the demo behind the browser's sign-in prompt, and production requests require HTTPS. Render's free web services sleep when idle, and their local filesystem is temporary, so PostgreSQL is required to retain demo bookings across restarts. Free hosting is for demos, not production.

## Demo limitations

This is a prototype with sample clinics and fees. The clinic management endpoints have no authentication, and appointment lookup relies on email rather than account sign-in. Keep any deployed instance limited to demonstration data. Do not enter real patient information or use this for medical care until authentication, access controls, secure persistent storage, privacy protections, and HTTPS deployment are in place.
