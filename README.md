# Voice AI Patient Registration System

An end-to-end conversational Voice AI patient intake system built for medical clinic registration. The platform connects inbound PSTN telephony to an LLM-driven intake coordinator that validates patient demographics in real time, persists structured records to PostgreSQL, and surfaces live registrations on a web dashboard.

## Live Environment & Deliverables
- **US Inbound Phone Number:** +1 (901) 699-8157
- **Live Patient Dashboard:** https://voice-patient-registration-kappa.vercel.app/dashboard
- **REST API Base URL:** https://voice-patient-registration-kappa.vercel.app
- **GitHub Repository:** https://github.com/SamWalker0070/voice-patient-registration

---

## Architecture & Technology Stack

| Layer | Technology | Implementation Details |
| :--- | :--- | :--- |
| **Telephony & Orchestration** | **Vapi.ai** | Manages inbound U.S. PSTN call routing (`+1-901-699-8157`), audio streaming, turn-taking, and tool-call execution webhooks. |
| **Speech-to-Text (ASR)** | **Deepgram (`en-US`)** | Transcribes caller speech with `1.0s` endpointing so multi-digit phone numbers and street addresses are captured without premature interruption. |
| **LLM & Tool Reasoning** | **Google Gemini 2.5 Flash** | Drives natural multi-turn intake dialogue, normalizes spoken dates/numbers, enforces conversational guardrails, and invokes backend tools. |
| **Text-to-Speech (TTS)** | **Vapi Voice (`Elliot`)** | Delivers low-latency conversational responses and handles blocking farewell playback prior to call disconnect. |
| **Backend API & Webhooks** | **Node.js & Express (Vercel)** | Exposes RESTful CRUD endpoints (`/patients`), handles Vapi tool-call webhooks (`/webhooks/vapi`), enforces strict payload validation, and serves the live dashboard UI. |
| **Database** | **Supabase (PostgreSQL)** | Stores patient records in the `patients` table with UUID primary keys, `deleted_at` soft-delete filtering, and automatic `updated_at` timestamps. |

---

## End-to-End Call & Tool Workflow

```text
Caller (+1 901-699-8157)
       │
       ▼
[Vapi Telephony + Deepgram ASR] ──► [Google Gemini 2.5 Flash]
                                           │
       ┌───────────────────────────────────┼───────────────────────────────────┐
       ▼                                   ▼                                   ▼
1. lookup_patient                  2. create_patient /                 3. end_call_tool
   (Check 10-digit phone)             update_patient                      (Blocking TTS farewell
       │                              (Validate & persist)                 before hang-up)
       └───────────────────────────────────┼───────────────────────────────────┘
                                           ▼
                         [Node.js / Express Webhook on Vercel]
                                           │
                                           ▼
                         [Supabase PostgreSQL + Live Dashboard]
