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
    return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  const ymd = trimmed.match(/^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/);
  if (ymd) {
    const year = Number(ymd[1]);
    const month = Number(ymd[2]);
    const day = Number(ymd[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day ||
      date > new Date()
    ) {
      return null;
    }
    return trimmed;
  }

  return null;
}

function formatIsoToMdy(isoStr) {
  if (!isoStr) return isoStr;
  const parts = String(isoStr).split('-');
  if (parts.length !== 3) return isoStr;
  return `${parts[1]}/${parts[2]}/${parts[0]}`;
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
    dashboard_url: 'https://voice-patient-registration-kappa.vercel.app/dashboard'
  });
});

app.get('/dashboard', (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Patient Registration Dashboard</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #0f172a; color: #f8fafc; margin: 0; padding: 24px; }
    .wrap { max-width: 1150px; margin: 0 auto; }
    .top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; flex-wrap: wrap; gap: 10px; }
    h1 { margin: 0; font-size: 22px; color: #38bdf8; }
    button { background: #0284c7; color: #fff; border: 0; padding: 10px 16px; border-radius: 6px; cursor: pointer; font-weight: 600; }
    .stats { display: flex; gap: 16px; margin-bottom: 16px; flex-wrap: wrap; }
    .box { background: #1e293b; border: 1px solid #334155; border-radius: 8px; padding: 14px 18px; min-width: 180px; }
    .box small { color: #94a3b8; display: block; font-size: 12px; }
    .box strong { font-size: 20px; margin-top: 4px; display: block; }
    input { width: 100%; box-sizing: border-box; background: #1e293b; border: 1px solid #334155; color: #fff; padding: 10px 12px; border-radius: 6px; margin-bottom: 16px; }
    .tbl { overflow-x: auto; background: #1e293b; border: 1px solid #334155; border-radius: 8px; }
    table { width: 100%; border-collapse: collapse; font-size: 14px; }
    th, td { padding: 10px 12px; text-align: left; border-bottom: 1px solid #334155; white-space: nowrap; }
    th { background: #0b1120; color: #94a3b8; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="top">
      <div>
        <h1>CareCloud Voice AI — Patient Intake Dashboard</h1>
        <div style="color:#94a3b8;font-size:13px;">Live records from Vapi.ai &rarr; Express API &rarr; Supabase</div>
      </div>
      <button onclick="load()">Refresh</button>
    </div>
    <div class="stats">
      <div class="box"><small>Active Patients</small><strong id="cnt">-</strong></div>
      <div class="box"><small>Database Status</small><strong style="color:#34d399;">Connected</strong></div>
    </div>
    <input id="q" placeholder="Search by name, phone, city, state, or insurance..." oninput="draw()" />
    <div class="tbl">
      <table>
        <thead>
          <tr>
            <th>Name</th><th>DOB</th><th>Sex</th><th>Phone</th><th>Address</th><th>Insurance</th><th>Member ID</th><th>Emergency Contact</th><th>Language</th>
          </tr>
        </thead>
        <tbody id="rows"><tr><td colspan="9">Loading...</td></tr></tbody>
      </table>
    </div>
  </div>
  <script>
    var list = [];
    function s(v) { return v ? String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') : '-'; }
    function draw() {
      var q = document.getElementById('q').value.toLowerCase();
      var f = list.filter(function(p) { return JSON.stringify(p).toLowerCase().indexOf(q) !== -1; });
      document.getElementById('rows').innerHTML = f.length ? f.map(function(p) {
        var addr = s(p.address_line_1) + (p.address_line_2 ? ', ' + s(p.address_line_2) : '') + ', ' + s(p.city) + ', ' + s(p.state) + ' ' + s(p.zip_code);
        var ec = p.emergency_contact_name ? s(p.emergency_contact_name) + ' (' + s(p.emergency_contact_phone) + ')' : '-';
        return '<tr><td><b>' + s(p.first_name) + ' ' + s(p.last_name) + '</b></td><td>' + s(p.date_of_birth) + '</td><td>' + s(p.sex) + '</td><td>' + s(p.phone_number) + '</td><td>' + addr + '</td><td>' + s(p.insurance_provider) + '</td><td>' + s(p.insurance_member_id) + '</td><td>' + ec + '</td><td>' + s(p.preferred_language) + '</td></tr>';
      }).join('') : '<tr><td colspan="9">No patients found.</td></tr>';
    }
    async function load() {
      var r = await fetch('/patients');
      var j = await r.json();
      list = j.data || [];
      document.getElementById('cnt').textContent = list.length;
      draw();
    }
    load();
  </script>
</body>
</html>`);
});

app.get('/patients', async (req, res) => {
  try {
    const supabase = getSupabase();
    let query = supabase
      .from('patients')
      .select('*')
      .is('deleted_at', null)
      .order('created_at', { ascending: false });

    if (req.query.last_name) {
      query = query.ilike('last_name', String(req.query.last_name).trim());
    }
    if (req.query.date_of_birth) {
      const isoDob = parseDobToIso(String(req.query.date_of_birth));
      if (!isoDob) {
        return sendResponse(res, 400, null, 'Invalid date_of_birth query parameter. Use MM/DD/YYYY.');
      }
      query = query.eq('date_of_birth', isoDob);
    }
    if (req.query.phone_number) {
      const digits = cleanPhone(req.query.phone_number);
      query = query.eq('phone_number', digits);
    }

    const { data, error } = await query;
    if (error) return sendResponse(res, 500, null, error.message);

    return sendResponse(res, 200, data.map(formatPatient));
  } catch (err) {
    return sendResponse(res, 500, null, err.message);
  }
});

app.get('/patients/:id', async (req, res) => {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return sendResponse(res, 400, null, 'Invalid patient_id UUID format.');
  }

  try {
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('patients')
      .select('*')
      .eq('patient_id', id)
      .is('deleted_at', null)
      .maybeSingle();

    if (error) return sendResponse(res, 500, null, error.message);
    if (!data) return sendResponse(res, 404, null, 'Patient not found.');

    return sendResponse(res, 200, formatPatient(data));
  } catch (err) {
    return sendResponse(res, 500, null, err.message);
  }
});

app.post('/patients', async (req, res) => {
  const { errors, clean } = validatePatientPayload(req.body || {}, false);
  if (errors.length > 0) {
    return sendResponse(res, 422, null, errors.join(' '));
  }

  try {
    const supabase = getSupabase();
    console.log('[PATIENT_CREATE_PAYLOAD]', JSON.stringify(clean));
    const { data, error } = await supabase
      .from('patients')
      .insert([clean])
      .select()
      .single();

    if (error) return sendResponse(res, 400, null, error.message);
    return sendResponse(res, 201, formatPatient(data));
  } catch (err) {
    return sendResponse(res, 500, null, err.message);
  }
});

app.put('/patients/:id', async (req, res) => {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return sendResponse(res, 400, null, 'Invalid patient_id UUID format.');
  }

  const { errors, clean } = validatePatientPayload(req.body || {}, true);
  if (errors.length > 0) {
    return sendResponse(res, 422, null, errors.join(' '));
  }
  if (Object.keys(clean).length === 0) {
    return sendResponse(res, 400, null, 'No valid fields provided for update.');
  }

  try {
    const supabase = getSupabase();
    const { data: existing } = await supabase
      .from('patients')
      .select('patient_id')
      .eq('patient_id', id)
      .is('deleted_at', null)
      .maybeSingle();

    if (!existing) {
      return sendResponse(res, 404, null, 'Patient not found.');
    }

    console.log('[PATIENT_UPDATE_PAYLOAD]', id, JSON.stringify(clean));
    const { data, error } = await supabase
      .from('patients')
      .update(clean)
      .eq('patient_id', id)
      .select()
      .single();

    if (error) return sendResponse(res, 400, null, error.message);
    return sendResponse(res, 200, formatPatient(data));
  } catch (err) {
    return sendResponse(res, 500, null, err.message);
  }
});

app.delete('/patients/:id', async (req, res) => {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return sendResponse(res, 400, null, 'Invalid patient_id UUID format.');
  }

  try {
    const supabase = getSupabase();
    const { data: existing } = await supabase
      .from('patients')
      .select('patient_id')
      .eq('patient_id', id)
      .is('deleted_at', null)
      .maybeSingle();

    if (!existing) {
      return sendResponse(res, 404, null, 'Patient not found.');
    }

    const { data, error } = await supabase
      .from('patients')
      .update({ deleted_at: new Date().toISOString() })
      .eq('patient_id', id)
      .select()
      .single();

    if (error) return sendResponse(res, 500, null, error.message);
    return sendResponse(res, 200, formatPatient(data));
  } catch (err) {
    return sendResponse(res, 500, null, err.message);
  }
});

app.post('/webhooks/vapi', async (req, res) => {
  try {
    const supabase = getSupabase();
    const message = req.body?.message || {};
    if (message.type === 'end-of-call-report') {
      console.log('[VAPI_CALL_SUMMARY]', JSON.stringify({
        summary: message.summary,
        transcript: message.transcript
      }));
      return res.status(200).json({ received: true });
    }

    const toolCalls = message.toolCallList || [];
    const results = [];

    for (const tc of toolCalls) {
      const fnName = tc.function?.name;
      const rawArgs = tc.function?.arguments;
      const args = typeof rawArgs === 'string' ? JSON.parse(rawArgs) : (rawArgs || {});

      if (fnName === 'lookup_patient') {
        const digits = cleanPhone(args.phone_number);
        const { data } = await supabase
          .from('patients')
          .select('*')
          .eq('phone_number', digits)
          .is('deleted_at', null)
          .limit(1);

        if (data && data.length > 0) {
          results.push({
            toolCallId: tc.id,
            result: JSON.stringify({ found: true, patient: formatPatient(data[0]) })
          });
        } else {
          results.push({
            toolCallId: tc.id,
            result: JSON.stringify({ found: false })
          });
        }
      } else if (fnName === 'create_patient') {
        const { errors, clean } = validatePatientPayload(args, false);
        if (errors.length > 0) {
          results.push({
            toolCallId: tc.id,
            result: JSON.stringify({ success: false, error: errors.join(' ') })
          });
        } else {
          console.log('[VAPI_PATIENT_REGISTER]', JSON.stringify(clean));
          const { data, error } = await supabase
            .from('patients')
            .insert([clean])
            .select()
            .single();

          if (error) {
            results.push({
              toolCallId: tc.id,
              result: JSON.stringify({ success: false, error: error.message })
            });
          } else {
            results.push({
              toolCallId: tc.id,
              result: JSON.stringify({ success: true, patient: formatPatient(data) })
            });
          }
        }
      } else if (fnName === 'update_patient') {
        const { patient_id, ...updates } = args;
        const { errors, clean } = validatePatientPayload(updates, true);
        if (!patient_id || !UUID_REGEX.test(patient_id)) {
          results.push({
            toolCallId: tc.id,
            result: JSON.stringify({ success: false, error: 'Valid patient_id is required to update.' })
          });
        } else if (errors.length > 0) {
          results.push({
            toolCallId: tc.id,
            result: JSON.stringify({ success: false, error: errors.join(' ') })
          });
        } else {
          console.log('[VAPI_PATIENT_UPDATE]', patient_id, JSON.stringify(clean));
          const { data, error } = await supabase
            .from('patients')
            .update(clean)
            .eq('patient_id', patient_id)
            .select()
            .single();

          if (error) {
            results.push({
              toolCallId: tc.id,
              result: JSON.stringify({ success: false, error: error.message })
            });
          } else {
            results.push({
              toolCallId: tc.id,
              result: JSON.stringify({ success: true, patient: formatPatient(data) })
            });
          }
        }
      } else {
        results.push({
          toolCallId: tc.id,
          result: JSON.stringify({ error: `Unknown function: ${fnName}` })
        });
      }
    }

    return res.status(200).json({ results });
  } catch (err) {
    console.error('[VAPI_WEBHOOK_ERROR]', err);
    return res.status(200).json({
      results: [{ toolCallId: 'error', result: JSON.stringify({ success: false, error: err.message }) }]
    });
  }
});

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
}

module.exports = app;
