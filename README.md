# Voice AI Patient Registration System

End-to-end medical clinic patient intake voice agent integrated with **Vapi.ai**, **Google Gemini 2.5 Flash**, **Node.js/Express** (hosted on **Vercel**), and **Supabase (PostgreSQL)**.

## Live Submission Links
- **US Phone Number to Call:** +1 (901) 699-8157
- **Live Patient Dashboard:** https://voice-patient-registration-kappa.vercel.app/dashboard
- **REST API Base URL:** https://voice-patient-registration-kappa.vercel.app
- **GitHub Repository:** https://github.com/SamWalker0070/voice-patient-registration

## Architecture
- **Telephony & Voice Orchestration:** Vapi.ai inbound US number (`+1 (901) 699-8157`) routed to `Patient Intake Coordinator` assistant.
- **LLM & Function Calling:** Google Gemini 2.5 Flash with structured function tools (`lookup_patient`, `create_patient`, `update_patient`, `end_call_tool`).
- **Backend REST API & Webhook:** Node.js + Express deployed on Vercel with strict field validation (U.S. state codes, 10-digit U.S. phones, past `MM/DD/YYYY` DOB, ZIP/ZIP+4, soft deletes).
- **Database:** Supabase PostgreSQL (`patients` table with `deleted_at` soft-delete support and automatic `updated_at` triggers).

## API Endpoints
- `GET /patients` — List all active patients (supports `?last_name=`, `?date_of_birth=`, `?phone_number=`)
- `GET /patients/:id` — Retrieve single patient by UUID
- `POST /patients` — Register a new patient (`201 Created` or `422 Unprocessable Entity` on validation errors)
- `PUT /patients/:id` — Update an existing patient record
- `DELETE /patients/:id` — Soft-delete a patient (`sets deleted_at`)
- `POST /webhooks/vapi` — Vapi tool-call and end-of-call report handler
- `GET /dashboard` — Live web UI to inspect and filter registered patients

## Testing Notes & Seeded Records
- No authentication headers or login credentials are required to test the Dashboard, REST API, or inbound phone number.
- Pre-seeded test patients for duplicate lookup (`lookup_patient`) and update (`update_patient`) testing:
  - **Jane Doe** — Phone: `5550101234` | DOB: `05/14/1990`
  - **Marcus Vance-O'Connor** — Phone: `5550198765` | DOB: `11/02/1984`
