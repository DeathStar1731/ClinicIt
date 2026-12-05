# ClinicIt

ClinicIt is a clinic discovery and appointment booking demo built with Node.js. It includes clinic search, availability, patient booking lookup, cancellations, and a clinic portal.

## Run locally

Install Node.js 18 or newer, then run `npm start` from this folder. Open http://localhost:4173. The server initializes sample clinic data in `data/carely.json` on first launch and saves demo appointments there.

## Deploying

This app needs a Node.js host because its booking API runs in `server.mjs`; GitHub Pages alone cannot run it. Configure the host to run `npm start` and provide a persistent disk mounted at the app's `data` directory if you need the JSON bookings to survive restarts and redeploys. The host should set `PORT` when required. Do not commit `data/carely.json` or `.env` files; they are ignored by Git.

## Demo limitations

This is a prototype with sample clinics and fees. The clinic management endpoints have no authentication, and appointment lookup relies on email rather than account sign-in. Keep any deployed instance limited to demonstration data. Do not enter real patient information or use this for medical care until authentication, access controls, secure persistent storage, privacy protections, and HTTPS deployment are in place.
