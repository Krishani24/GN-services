process.env.JWT_SECRET = 'meeting-test-secret';
const mongoose = require('mongoose');
mongoose.set('autoIndex', false);
const { MongoMemoryServer } = require('mongodb-memory-server');
const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const User = require('../models/User.model');
const Citizen = require('../models/Citizen.model');
const GN = require('../models/GN.model');
const GNDivision = require('../models/GNDivision.model');
const Appointment = require('../models/Appointment.model');
const MeetingRequest = require('../models/MeetingRequest.model');
jest.setTimeout(30000);

let mongo, app, officer, tokens;
const auth = (token) => ({ Authorization: `Bearer ${token}` });
const day = '2030-01-08';

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await Appointment.createIndexes();
  app = express();
  app.use(express.json());
  app.use('/api/meeting-requests', require('../routes/meetingRequest.routes'));
  app.use('/api/appointments', require('../routes/appointment.routes'));
  tokens = {};
  for (const [name, role] of [['officer', 'gn'], ['otherOfficer', 'gn'], ['a', 'citizen'], ['b', 'citizen']]) {
    const user = await User.create({ email: `${name}@meeting.test`, password: 'TestPassword123!', role });
    tokens[name] = jwt.sign({ id: String(user._id) }, process.env.JWT_SECRET);
    if (name === 'officer') officer = await GN.create({ userId: user._id, name: 'Officer One', gnCode: 'MEET-1' });
    if (name === 'otherOfficer') await GN.create({ userId: user._id, name: 'Officer Two', gnCode: 'MEET-2' });
    if (role === 'citizen') tokens[name + 'User'] = user;
  }
  const division = await GNDivision.create({ divisionCode: 'MEET-1', divisionName: 'Meeting Division', assignedOfficerId: officer._id });
  for (const name of ['a', 'b']) {
    await Citizen.create({ userId: tokens[name + 'User']._id, fullName: 'Citizen ' + name, nic: name === 'a' ? '900000001V' : '900000002V', gnDivisionId: division._id, divisionId: 'MEET-1' });
  }
});
afterAll(async () => { await mongoose.disconnect(); if (mongo) await mongo.stop(); });

test('request, assigned officer decision, and citizen booking access', async () => {
  const created = await request(app).post('/api/meeting-requests').set(auth(tokens.a)).send({ reason: 'Discuss a local issue' });
  expect(created.status).toBe(201);
  expect(created.body.data.status).toBe('pending');
  const id = created.body.data._id;
  expect((await request(app).get('/api/meeting-requests/officer').set(auth(tokens.officer))).body.data[0].citizenId.fullName).toBe('Citizen a');
  expect((await request(app).patch(`/api/meeting-requests/${id}/respond`).set(auth(tokens.otherOfficer)).send({ decision: 'accepted' })).status).toBe(404);
  expect((await request(app).post(`/api/meeting-requests/${id}/book`).set(auth(tokens.a)).send({ date: day, timeSlot: '08:30 - 09:00' })).status).toBe(403);
  expect((await request(app).patch(`/api/meeting-requests/${id}/respond`).set(auth(tokens.officer)).send({ decision: 'accepted', note: 'Please visit the office' })).status).toBe(200);
  expect((await request(app).get(`/api/meeting-requests/${id}/slots?date=${day}`).set(auth(tokens.b))).status).toBe(403);
  expect((await request(app).post(`/api/meeting-requests/${id}/book`).set(auth(tokens.b)).send({ date: day, timeSlot: '08:30 - 09:00' })).status).toBe(403);
  const booked = await request(app).post(`/api/meeting-requests/${id}/book`).set(auth(tokens.a)).send({ date: day, timeSlot: '08:30 - 09:00' });
  expect(booked.status).toBe(201);
  expect((await request(app).post(`/api/meeting-requests/${id}/book`).set(auth(tokens.a)).send({ date: day, timeSlot: '09:00 - 09:30' })).status).toBe(403);
  const mine = await request(app).get('/api/appointments/mine').set(auth(tokens.a));
  expect(mine.body.data.find(a => a.meetingRequestId === id)).toEqual(expect.objectContaining({ documentType: 'gn_meeting', timeSlot: '08:30 - 09:00', status: 'confirmed' }));
});

test('declined request cannot be booked', async () => {
  const created = await request(app).post('/api/meeting-requests').set(auth(tokens.a)).send({ reason: 'Another matter' });
  const id = created.body.data._id;
  expect((await request(app).patch(`/api/meeting-requests/${id}/respond`).set(auth(tokens.officer)).send({ decision: 'declined', note: 'Please call instead' })).status).toBe(200);
  expect((await request(app).post(`/api/meeting-requests/${id}/book`).set(auth(tokens.a)).send({ date: day, timeSlot: '09:00 - 09:30' })).status).toBe(403);
});

test('field duty and fully booked date expose no slots; two citizens cannot book one slot', async () => {
  const second = await request(app).post('/api/meeting-requests').set(auth(tokens.b)).send({ reason: 'Ask about division matters' });
  const id = second.body.data._id;
  await request(app).patch(`/api/meeting-requests/${id}/respond`).set(auth(tokens.officer)).send({ decision: 'accepted' });
  await GN.updateOne({ _id: officer._id }, { dutySchedule: [{ day: 'tuesday', start: '08:00', end: '17:00', type: 'field' }] });
  expect((await request(app).get(`/api/meeting-requests/${id}/slots?date=${day}`).set(auth(tokens.b))).body.data.available).toEqual([]);
  await GN.updateOne({ _id: officer._id }, { dutySchedule: [] });
  const taken = await request(app).post(`/api/meeting-requests/${id}/book`).set(auth(tokens.b)).send({ date: day, timeSlot: '08:30 - 09:00' });
  expect(taken.status).toBe(409);
  const next = await request(app).post(`/api/meeting-requests/${id}/book`).set(auth(tokens.b)).send({ date: day, timeSlot: '09:00 - 09:30' });
  expect(next.status).toBe(201);
  expect(await Appointment.countDocuments({ gnId: officer._id, appointmentDate: new Date(day + 'T00:00:00'), timeSlot: '08:30 - 09:00' })).toBe(1);
  expect(await MeetingRequest.countDocuments({ _id: id, status: 'booked' })).toBe(1);
});

test('simultaneous booking attempts for one slot produce one confirmation', async () => {
  const ids = [];
  for (const name of ['a', 'b']) {
    const created = await request(app).post('/api/meeting-requests').set(auth(tokens[name])).send({ reason: 'Concurrent booking test' });
    ids.push(created.body.data._id);
    await request(app).patch(`/api/meeting-requests/${ids[ids.length - 1]}/respond`).set(auth(tokens.officer)).send({ decision: 'accepted' });
  }
  const sameSlot = { date: '2030-01-09', timeSlot: '10:00 - 10:30' };
  const results = await Promise.all(ids.map((id, index) => request(app)
    .post(`/api/meeting-requests/${id}/book`).set(auth(tokens[index ? 'b' : 'a'])).send(sameSlot)));
  expect(results.map(result => result.status).sort()).toEqual([201, 409]);
  expect(await Appointment.countDocuments({ gnId: officer._id, appointmentDate: new Date('2030-01-09T00:00:00'), timeSlot: sameSlot.timeSlot, slotActive: true })).toBe(1);
});
