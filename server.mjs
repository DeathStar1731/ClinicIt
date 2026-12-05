import http from 'node:http';
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID, timingSafeEqual } from 'node:crypto';

const root = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(root, 'public');
const dataDir = path.join(root, 'data');
const dataFile = path.join(dataDir, 'carely.json');
const port = Number(process.env.PORT || 4173);
const demoPassword = process.env.DEMO_PASSWORD || '';
const seedClinics = [
  {id:1,name:'Greenpoint Family Health',doctor:'Dr. Maya Patel',specialty:'Primary care',emoji:'🏥',rating:4.9,reviews:248,distance:'0.8 mi',fee:85,tags:['Accepting new patients','Same-day visits'],slots:['10:30 AM','2:30 PM','4:00 PM']},
  {id:2,name:'Brightside Dental Studio',doctor:'Dr. Leo Chen',specialty:'Dentistry',emoji:'🦷',rating:4.8,reviews:186,distance:'1.2 mi',fee:110,tags:['Insurance accepted','Evening hours'],slots:['11:00 AM','1:30 PM','3:30 PM']},
  {id:3,name:'Northstar Heart & Wellness',doctor:'Dr. Amara Johnson',specialty:'Cardiology',emoji:'🫀',rating:5.0,reviews:132,distance:'1.7 mi',fee:160,tags:['Board certified','New patients'],slots:['9:30 AM','12:00 PM','3:00 PM']},
  {id:4,name:'Willow Wellness Center',doctor:'Dr. Sofia Rivera',specialty:'Mental health',emoji:'🌿',rating:4.9,reviews:204,distance:'2.1 mi',fee:125,tags:['In-person & virtual','Flexible scheduling'],slots:['10:00 AM','1:00 PM','4:30 PM']},
  {id:5,name:'Clearview Eye Clinic',doctor:'Dr. Noah Williams',specialty:'Ophthalmology',emoji:'👁️',rating:4.7,reviews:98,distance:'2.4 mi',fee:95,tags:['Vision exams','Modern equipment'],slots:['9:00 AM','11:30 AM','2:00 PM']},
  {id:6,name:'Juniper Skin & Laser',doctor:'Dr. Elena Brooks',specialty:'Dermatology',emoji:'✨',rating:4.8,reviews:156,distance:'3.0 mi',fee:130,tags:['Cosmetic & medical','Accepting patients'],slots:['10:30 AM','1:30 PM','3:30 PM']}
];
let pool;
if (process.env.DATABASE_URL) {
  const { Pool } = await import('pg');
  pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
  await pool.query('CREATE TABLE IF NOT EXISTS clinicit_state (id SMALLINT PRIMARY KEY CHECK (id = 1), state JSONB NOT NULL)');
  await pool.query(
    'INSERT INTO clinicit_state (id, state) VALUES (1, $1::jsonb) ON CONFLICT (id) DO NOTHING',
    [JSON.stringify({ clinics: seedClinics, appointments: [] })]
  );
} else {
  await mkdir(dataDir, { recursive: true });
  try { await readFile(dataFile); } catch { await writeFile(dataFile, JSON.stringify({ clinics: seedClinics, appointments: [] }, null, 2)); }
}
let writeQueue = Promise.resolve();
let mutationQueue = Promise.resolve();
function mutate(work) {
  const task = mutationQueue.then(work);
  mutationQueue = task.catch(() => {});
  return task;
}
async function db() {
  if (pool) return (await pool.query('SELECT state FROM clinicit_state WHERE id = 1')).rows[0].state;
  return JSON.parse(await readFile(dataFile, 'utf8'));
}
function save(state) {
  writeQueue = writeQueue.then(async () => {
    if (pool) {
      await pool.query('UPDATE clinicit_state SET state = $1::jsonb WHERE id = 1', [JSON.stringify(state)]);
      return;
    }
    const temp = `${dataFile}.${randomUUID()}.tmp`;
    await writeFile(temp, JSON.stringify(state, null, 2));
    await rename(temp, dataFile);
  });
  return writeQueue;
}
function send(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(body), 'cache-control': 'no-store' });
  res.end(body);
}
async function body(req) {
  let raw = ''; for await (const chunk of req) { raw += chunk; if (raw.length > 20000) throw new Error('Request too large'); }
  return raw ? JSON.parse(raw) : {};
}
function dateIsValid(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < new Date().toISOString().slice(0,10)) return false;
  return new Date(`${date}T00:00:00.000Z`).toISOString().slice(0,10) === date;
}
const server = http.createServer(async (req, res) => {
  try {
    if (demoPassword && req.headers['x-forwarded-proto'] !== 'https') {
      res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('HTTPS is required.');
      return;
    }
    if (demoPassword) {
      const expected = `Basic ${Buffer.from(`clinicit:${demoPassword}`).toString('base64')}`;
      const actual = req.headers.authorization || '';
      const valid = actual.length === expected.length && timingSafeEqual(Buffer.from(actual), Buffer.from(expected));
      if (!valid) {
        res.writeHead(401, { 'www-authenticate': 'Basic realm="ClinicIt demo", charset="UTF-8"', 'content-type': 'text/plain; charset=utf-8' });
        res.end('Enter the ClinicIt demo username and password.');
        return;
      }
    }
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) {
      if (req.method === 'GET' && url.pathname === '/api/clinics') {
        const state = await db();
        const query = (url.searchParams.get('q') || '').toLowerCase();
        const specialty = url.searchParams.get('specialty') || '';
        let clinics = state.clinics.filter(c => (!specialty || c.specialty === specialty) && (!query || `${c.name} ${c.doctor} ${c.specialty}`.toLowerCase().includes(query)));
        const sort = url.searchParams.get('sort');
        if (sort === 'rating') clinics.sort((a,b) => b.rating-a.rating);
        if (sort === 'price') clinics.sort((a,b) => a.fee-b.fee);
        return send(res, 200, clinics);
      }
      if (req.method === 'GET' && url.pathname === '/api/availability') {
        const clinicId = Number(url.searchParams.get('clinicId')); const date = url.searchParams.get('date');
        if (!dateIsValid(date)) return send(res, 400, {error:'Choose a valid future date.'});
        const state = await db(); const clinic = state.clinics.find(c => c.id === clinicId);
        if (!clinic) return send(res, 404, {error:'Clinic not found.'});
        const booked = new Set(state.appointments.filter(a => a.clinicId === clinicId && a.date === date && a.status === 'confirmed').map(a => a.time));
        return send(res, 200, { slots: clinic.slots.filter(t => !booked.has(t)) });
      }
      if (req.method === 'GET' && url.pathname === '/api/appointments') {
        const email = (url.searchParams.get('email') || '').trim().toLowerCase();
        if (!email) return send(res, 400, {error:'Enter the email used for booking.'});
        const state = await db(); return send(res, 200, state.appointments.filter(a => a.email.toLowerCase() === email));
      }
      if (req.method === 'GET' && url.pathname === '/api/clinic/appointments') {
        const clinicId = Number(url.searchParams.get('clinicId')); const state = await db();
        if (!state.clinics.some(c => c.id === clinicId)) return send(res, 404, {error:'Clinic not found.'});
        return send(res, 200, state.appointments.filter(a => a.clinicId === clinicId).sort((a,b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)));
      }
      if (req.method === 'POST' && url.pathname === '/api/appointments') {
        const input = await body(req); const name = String(input.name || '').trim(); const email = String(input.email || '').trim().toLowerCase();
        if (name.length < 2 || name.length > 100 || !/^\S+@\S+\.\S+$/.test(email)) return send(res, 400, {error:'Enter a valid name and email address.'});
        if (!dateIsValid(input.date)) return send(res, 400, {error:'Choose a valid future date.'});
        const appointment = await mutate(async () => {
          const state = await db(); const clinic = state.clinics.find(c => c.id === Number(input.clinicId));
          if (!clinic || !clinic.slots.includes(input.time)) return {error:'That clinic or appointment time is unavailable.',status:400};
          if (state.appointments.some(a => a.clinicId === clinic.id && a.date === input.date && a.time === input.time && a.status === 'confirmed')) return {error:'That time was just booked. Please choose another slot.',status:409};
          const created = {id:randomUUID(),clinicId:clinic.id,clinic:clinic.name,doctor:clinic.doctor,date:input.date,time:input.time,name,email,fee:clinic.fee,status:'confirmed',createdAt:new Date().toISOString()};
          state.appointments.push(created); await save(state); return {created};
        });
        if (appointment.error) return send(res, appointment.status, {error:appointment.error});
        return send(res, 201, appointment.created);
      }
      const cancel = url.pathname.match(/^\/api\/appointments\/([\w-]+)$/);
      const manage = url.pathname.match(/^\/api\/clinic\/appointments\/([\w-]+)$/);
      if (req.method === 'PATCH' && manage) {
        const input = await body(req);
        if (!['confirmed','cancelled'].includes(input.status)) return send(res, 400, {error:'Choose a valid appointment status.'});
        const result = await mutate(async () => {
          const state = await db(); const appointment = state.appointments.find(a => a.id === manage[1]);
          if (!appointment) return {error:'Appointment not found.',status:404};
          if (input.status === 'confirmed' && state.appointments.some(a => a.id !== appointment.id && a.clinicId === appointment.clinicId && a.date === appointment.date && a.time === appointment.time && a.status === 'confirmed')) return {error:'This slot has already been taken.',status:409};
          appointment.status = input.status; await save(state); return {appointment};
        });
        return result.error ? send(res, result.status, {error:result.error}) : send(res, 200, result.appointment);
      }
      const clinicSchedule = url.pathname.match(/^\/api\/clinics\/(\d+)\/slots$/);
      if (req.method === 'PUT' && clinicSchedule) {
        const input = await body(req); const slots = Array.isArray(input.slots) ? [...new Set(input.slots.map(s => String(s).trim()).filter(s => /^\d{1,2}:\d{2} (AM|PM)$/.test(s)))].slice(0,12) : null;
        if (!slots || !slots.length) return send(res, 400, {error:'Keep at least one valid slot.'});
        const result = await mutate(async () => {
          const state = await db(); const clinic = state.clinics.find(c => c.id === Number(clinicSchedule[1]));
          if (!clinic) return {error:'Clinic not found.',status:404};
          clinic.slots = slots; await save(state); return {clinic};
        });
        return result.error ? send(res, result.status, {error:result.error}) : send(res, 200, result.clinic);
      }
      if (req.method === 'DELETE' && cancel) {
        const email = (url.searchParams.get('email') || '').trim().toLowerCase();
        const result = await mutate(async () => {
          const state = await db(); const appointment = state.appointments.find(a => a.id === cancel[1] && a.email.toLowerCase() === email);
          if (!appointment) return {error:'Appointment not found for that email.',status:404};
          if (appointment.status !== 'confirmed') return {error:'This appointment is already cancelled.',status:409};
          appointment.status = 'cancelled'; await save(state); return {appointment};
        });
        return result.error ? send(res, result.status, {error:result.error}) : send(res, 200, result.appointment);
      }
      return send(res, 404, {error:'API route not found.'});
    }
    let pathname = decodeURIComponent(url.pathname);
    if (pathname === '/') pathname = '/index.html';
    const target = path.resolve(publicDir, `.${pathname}`);
    if (!target.startsWith(publicDir + path.sep)) return send(res, 403, {error:'Forbidden'});
    const content = await readFile(target);
    const ext = path.extname(target);
    const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg'};
    res.writeHead(200, {'content-type':types[ext] || 'application/octet-stream'}); res.end(content);
  } catch (error) {
    if (error.code === 'ENOENT') return send(res, 404, {error:'Not found.'});
    if (error instanceof SyntaxError) return send(res, 400, {error:'Invalid JSON body.'});
    console.error(error); send(res, 500, {error:'Server error.'});
  }
});
server.listen(port, '0.0.0.0', () => console.log(`Carely is listening on port ${port}`));
