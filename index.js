const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');

const app = express();
app.use(cors());
app.use(express.json());

app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ data: null, error: 'Invalid JSON request body.' });
  }
  next(err);
});

const supabaseUrl =
  process.env.SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL;

const supabaseKey =
  process.env.SUPABASE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

function getSupabase() {
  if (!supabaseUrl || !supabaseKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_KEY in Vercel Environment Variables.');
  }
  return createClient(supabaseUrl, supabaseKey);
}

const US_STATES = new Set([
  'AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA',
  'HI','ID','IL','IN','IA','KS','KY','LA','ME','MD',
  'MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ',
  'NM','NY','NC','ND','OH','OK','OR','PA','RI','SC',
  'SD','TN','TX','UT','VT','VA','WA','WV','WI','WY','DC'
]);

const SEX_MAP = {
  'male': 'Male',
  'female': 'Female',
  'other': 'Other',
  'decline to answer': 'Decline to Answer'
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sendResponse(res, status, data, error = null) {
  return res.status(status).json({ data, error });
}

function cleanPhone(value) {
  if (!value) return '';
  const digits = String(value).replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) return digits.slice(1);
  return digits;
}

function parseDobToIso(dobStr) {
  if (!dobStr || typeof dobStr !== 'string') return null;
  const trimmed = dobStr.trim();

  const mdy = trimmed.match(/^(0?[1-9]|1[0-2])\/(0?[1-9]|[12][0-9]|3[01])\/(\d{4})$/);
  if (mdy) {
    const month = Number(mdy[1]);
    const day = Number(mdy[2]);
    const year = Number(mdy[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day ||
      date > new Date()
    ) {
      return null;
    }
    return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`; }  const ymd = trimmed.match(/^(\d{4})-(0[1-9]\vert{}1[0-2])-(0[1-9]\vert{}[12][0-9]\vert{}3[01])$/); if (ymd) { const year = Number(ymd[1]); const month = Number(ymd[2]); const day = Number(ymd[3]); const date = new Date(Date.UTC(year, month - 1, day)); if ( date.getUTCFullYear() !== year \vert{}\vert{} date.getUTCMonth() !== month - 1 \vert{}\vert{} date.getUTCDate() !== day \vert{}\vert{} date > new Date() ) { return null; } return trimmed; }  return null; }  function formatIsoToMdy(isoStr) { if (!isoStr) return isoStr; const parts = String(isoStr).split('-'); if (parts.length !== 3) return isoStr; return `${parts[1]}/${parts[2]}/${parts[0]}`;
}

function formatPatient(row) {
  if (!row) return null;
  return {
    ...row,
    date_of_birth: formatIsoToMdy(row.date_of_birth)
  };
}

function validatePatientPayload(body, isPartial = false) {
  const errors = [];
  const clean = {};

  if (!isPartial || body.first_name !== undefined) {
    const val = typeof body.first_name === 'string' ? body.first_name.trim() : '';
    if (!val || val.length > 50 || !/^[A-Za-z' -]+$/.test(val)) {
      errors.push('first_name must be 1-50 alphabetic characters (hyphens and apostrophes allowed).');
    } else {
      clean.first_name = val;
    }
  }

  if (!isPartial || body.last_name !== undefined) {
    const val = typeof body.last_name === 'string' ? body.last_name.trim() : '';
    if (!val || val.length > 50 || !/^[A-Za-z' -]+$/.test(val)) {
      errors.push('last_name must be 1-50 alphabetic characters (hyphens and apostrophes allowed).');
    } else {
      clean.last_name = val;
    }
  }

  if (!isPartial || body.date_of_birth !== undefined) {
    const iso = parseDobToIso(body.date_of_birth);
    if (!iso) {
      errors.push('date_of_birth must be a valid past date in MM/DD/YYYY format.');
    } else {
      clean.date_of_birth = iso;
    }
  }

  if (!isPartial || body.sex !== undefined) {
    const normalized = typeof body.sex === 'string' ? SEX_MAP[body.sex.trim().toLowerCase()] : null;
    if (!normalized) {
      errors.push('sex must be one of: Male, Female, Other, Decline to Answer.');
    } else {
      clean.sex = normalized;
    }
  }

  if (!isPartial || body.phone_number !== undefined) {
    const digits = cleanPhone(body.phone_number);
    if (!/^[0-9]{10}$/.test(digits)) {
      errors.push('phone_number must be a valid U.S. 10-digit phone number.');
    } else {
      clean.phone_number = digits;
    }
  }

  if (body.email !== undefined) {
    if (body.email === null || body.email === '') {
      clean.email = null;
    } else {
      const val = String(body.email).trim();
      if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(val)) {
        errors.push('email must be a valid email address.');
      } else {
        clean.email = val;
      }
    }
  }

  if (!isPartial || body.address_line_1 !== undefined) {
    const val = typeof body.address_line_1 === 'string' ? body.address_line_1.trim() : '';
    if (!val) {
      errors.push('address_line_1 is required.');
    } else {
      clean.address_line_1 = val;
    }
  }

  if (body.address_line_2 !== undefined) {
    clean.address_line_2 = body.address_line_2 ? String(body.address_line_2).trim() : null;
  }

  if (!isPartial || body.city !== undefined) {
    const val = typeof body.city === 'string' ? body.city.trim() : '';
    if (!val || val.length > 100) {
      errors.push('city must be 1-100 characters.');
    } else {
      clean.city = val;
    }
  }

  if (!isPartial || body.state !== undefined) {
    const val = typeof body.state === 'string' ? body.state.trim().toUpperCase() : '';
    if (!US_STATES.has(val)) {
      errors.push('state must be a valid 2-letter U.S. state abbreviation.');
    } else {
      clean.state = val;
    }
  }

  if (!isPartial || body.zip_code !== undefined) {
    const val = typeof body.zip_code === 'string' ? body.zip_code.trim() : '';
    if (!/^[0-9]{5}(-[0-9]{4})?$/.test(val)) {
      errors.push('zip_code must be a valid 5-digit or ZIP+4 U.S. postal code.');
    } else {
      clean.zip_code = val;
    }
  }

  if (body.insurance_provider !== undefined) {
    clean.insurance_provider = body.insurance_provider ? String(body.insurance_provider).trim() : null;
  }

  if (body.insurance_member_id !== undefined) {
    if (!body.insurance_member_id) {
      clean.insurance_member_id = null;
    } else {
      const val = String(body.insurance_member_id).trim();
      if (!/^[A-Za-z0-9]+$/.test(val)) {
        errors.push('insurance_member_id must be alphanumeric.');
      } else {
        clean.insurance_member_id = val;
      }
    }
  }

  if (body.preferred_language !== undefined) {
    clean.preferred_language = body.preferred_language ? String(body.preferred_language).trim() : 'English';
  } else if (!isPartial) {
    clean.preferred_language = 'English';
  }

  if (body.emergency_contact_name !== undefined) {
    clean.emergency_contact_name = body.emergency_contact_name ? String(body.emergency_contact_name).trim() : null;
  }

  if (body.emergency_contact_phone !== undefined) {
    if (!body.emergency_contact_phone) {
      clean.emergency_contact_phone = null;
    } else {
      const digits = cleanPhone(body.emergency_contact_phone);
      if (!/^[0-9]{10}$/.test(digits)) {
        errors.push('emergency_contact_phone must be a valid U.S. 10-digit phone number.');
      } else {
        clean.emergency_contact_phone = digits;
      }
    }
  }

  return { errors, clean };
}

app.get('/', (req, res) => {
  return sendResponse(res, 200, {
    status: 'ok',
    service: 'Patient Registration Voice AI API',
    dashboard_url: 'https://voice-patient-registration-kappa.vercel.app/dashboard',
    endpoints: ['/patients', '/patients/:id', '/webhooks/vapi', '/dashboard']
  });
});

app.get('/dashboard', (req, res) => {
  res.setHeader('Content-Type', 'text/html');
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>CareCloud Voice AI — Patient Intake Dashboard</title>
  <style>
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body { margin: 0; background: #0f172a; color: #f8fafc; padding: 24px; }
    .container { max-width: 1200px; margin: 0 auto; }
    .header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 24px; }
    h1 { margin: 0; font-size: 1.5rem; color: #38bdf8; }
    .sub { color: #94a3b8; font-size: 0.9rem; margin-top: 4px; }
    .btn { background: #0284c7; color: #fff; border: none; padding: 10px 16px; border-radius: 8px; cursor: pointer; font-weight: 600; }
    .btn:hover { background: #0369a1; }
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin-bottom: 24px; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 16px; }
    .card-label { color: #94a3b8; font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.05em; }
    .card-val { font-size: 1.6rem; font-weight: 700; margin-top: 6px; color: #f1f5f9; }
    .toolbar { display: flex; gap: 12px; margin-bottom: 16px; }
    input { flex: 1; background: #1e293b; border: 1px solid #334155; color: #f8fafc; padding: 10px 14px; border-radius: 8px; font-size: 0.95rem; }
    .table-wrap { background: #1e293b; border: 1px solid #334155; border-radius: 12px; overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
    th, td { padding: 12px 14px; text-align: left; border-bottom: 1px solid #334155; white-space: nowrap; }
    th { background: #0f172a; color: #94a3b8; font-weight: 600; }
    tr:hover { background: #263349; }
    .badge { background: #064e3b; color: #34d399; padding: 3px 8px; border-radius: 999px; font-size: 0.75rem; font-weight: 600; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div>
        <h1>Patient Intake Voice AI — Live Dashboard</h1>
        <div class="sub">Real-time patient records synced from Vapi.ai &rarr; REST API &rarr; Supabase</div>
      </div>
      <button class="btn" onclick="loadPatients()">Refresh Records</button>
    </div>

    <div class="cards">
      <div class="card">
        <div class="card-label">Total Active Patients</div>
        <div class="card-val" id="totalCount">-</div>
      </div>
      <div class="card">
        <div class="card-label">API &amp; Database Status</div>
        <div class="card-val" style="color:#34d399;">Connected</div>
      </div>
      <div class="card">
        <div class="card-label">Latest Registration</div>
        <div class="card-val" id="latestPatient" style="font-size:1.1rem;">-</div>
      </div>
    </div>

    <div class="toolbar">
      <input type="text" id="searchInput" placeholder="Filter by name, phone, city, state, or insurance..." oninput="renderTable()" />
    </div>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Status</th>
            <th>Patient Name</th>
            <th>DOB</th>
            <th>Sex</th>
            <th>Phone</th>
            <th>Address</th>
            <th>Insurance</th>
            <th>Member ID</th>
            <th>Emergency Contact</th>
            <th>Language</th>
            <th>Patient ID</th>
          </tr>
        </thead>
        <tbody id="tableBody">
          <tr><td colspan="11">Loading patient records...</td></tr>
        </tbody>
      </table>
    </div>
  </div>

  <script>
    var allPatients = [];

    function esc(str) {
      if (str === null || str === undefined) return '-';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }

    function renderTable() {
      var q = document.getElementById('searchInput').value.toLowerCase().trim();
      var filtered = allPatients.filter(function(p) {
        return JSON.stringify(p).toLowerCase().indexOf(q) !== -1;
      });

      var tbody = document.getElementById('tableBody');
      if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="11">No matching patient records found.</td></tr>';
        return;
      }

      tbody.innerHTML = filtered.map(function(p) {
        var addr = esc(p.address_line_1) + (p.address_line_2 ? ', ' + esc(p.address_line_2) : '') + ', ' + esc(p.city) + ', ' + esc(p.state) + ' ' + esc(p.zip_code);
        var emerg = p.emergency_contact_name ? esc(p.emergency_contact_name) + ' (' + esc(p.emergency_contact_phone) + ')' : '-';
        return '<tr>' +
          '<td><span class="badge">Active</span>
