process.env.JWT_SECRET = 'service-catalog-test-secret';
process.env.DOCUMENT_ENCRYPTION_KEY = require('crypto').randomBytes(32).toString('base64');
process.env.DOCUMENT_ENCRYPTION_KEY_VERSION = 'catalog-test-v1';
process.env.EMAILJS_SERVICE_ID = '';
jest.mock('../utils/email', () => ({ sendNotificationEmail: jest.fn() }));
jest.mock('../utils/inAppNotification', () => ({ notifyInApp: jest.fn() }));
jest.mock('../utils/auditLog', () => ({ logAudit: jest.fn() }));
jest.mock('../services/aiValidation.service', () => ({
  validateDocumentWithAI: jest.fn(async () => ({ isValid: true, documentTypeMatch: true, issues: [], summary: 'Document readable.' })),
  checkAuthenticity: jest.fn(async () => ({ flag: 'clear', reasons: [] })),
}));
jest.mock('../services/ocrVerification.service', () => ({
  deriveExpectedType: (label) => /\bnic\b|national id card/i.test(label) ? 'nic' : 'other',
  verifyDocumentImage: jest.fn(async () => ({ status: 'checked', detectedType: 'nic', typeMatch: true })),
}));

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
const ServiceCatalog = require('../models/ServiceCatalog.model');
const Document = require('../models/Document.model');
const Appointment = require('../models/Appointment.model');
const { seedServiceCatalog } = require('../scripts/seedServiceCatalog');
jest.setTimeout(30000);

let mongo;
let app;
let token;
let officerToken;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.io = { to: () => ({ emit: () => {} }) }; next(); });
  app.use('/api/services', require('../routes/serviceCatalog.routes'));
  app.use('/api/documents', require('../routes/document.routes'));
  app.use('/api/appointments', require('../routes/appointment.routes'));

  const officerUser = await User.create({ email: 'gn-catalog@example.test', password: 'TestPassword123!', role: 'gn', isVerified: true });
  const citizenUser = await User.create({ email: 'citizen-catalog@example.test', password: 'TestPassword123!', role: 'citizen', isVerified: true });
  const officer = await GN.create({ userId: officerUser._id, name: 'Catalog Test GN', gnCode: 'CAT-01', divisionId: 'CAT-01', divisionName: 'Catalog Division' });
  const division = await GNDivision.create({ divisionCode: 'CAT-01', divisionName: 'Catalog Division', dsDivision: 'Test DS', district: 'Test District', province: 'Test Province', assignedOfficerId: officer._id });
  await Citizen.create({ userId: citizenUser._id, fullName: 'Catalog Citizen', nic: '990000001V', gnDivisionId: division._id, divisionId: division.divisionCode, gnId: officer._id, notificationPreferences: { email: false } });
  token = jwt.sign({ id: String(citizenUser._id) }, process.env.JWT_SECRET);
  officerToken = jwt.sign({ id: String(officerUser._id) }, process.env.JWT_SECRET);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

test('seed is idempotent and preserves stored fees', async () => {
  const first = await seedServiceCatalog();
  expect(first.inserted).toBe(11);
  await ServiceCatalog.updateOne({ key: 'residence' }, { $set: { fee: 975 } });
  const second = await seedServiceCatalog();
  expect(second.inserted).toBe(0);
  expect(second.total).toBe(11);
  expect((await ServiceCatalog.findOne({ key: 'residence' })).fee).toBe(975);
});

test('catalog lists existing and new services and submits a new application', async () => {
  const catalog = await request(app).get('/api/services').set('Authorization', `Bearer ${token}`);
  expect(catalog.status).toBe(200);
  expect(catalog.body.data.map(s => s.key)).toEqual(expect.arrayContaining(['residence', 'character', 'income', 'dependents_certificate', 'nic_application_certification', 'valuation_recommendation']));
  const checklist = await request(app).get('/api/documents/checklist/valuation_recommendation').set('Authorization', `Bearer ${token}`);
  expect(checklist.status).toBe(200);
  expect(checklist.body.data).toEqual([{ label: 'Applicant National Identity Card (NIC)', required: true }]);
  const nicChecklist = await request(app).get('/api/documents/checklist/nic_application_certification').set('Authorization', `Bearer ${token}`);
  expect(nicChecklist.status).toBe(200);
  expect(nicChecklist.body.data).toHaveLength(5);
  const draft = await request(app).post('/api/documents').set('Authorization', `Bearer ${token}`).send({ documentType: 'valuation_recommendation' });
  expect(draft.status).toBe(201);
  expect(draft.body.data.documentType).toBe('valuation_recommendation');
  const withoutNic = await request(app).patch(`/api/documents/${draft.body.data._id}/submit`).set('Authorization', `Bearer ${token}`);
  expect(withoutNic.status).toBe(409);
  const nic = await request(app).post('/api/documents/upload-validate').set('Authorization', `Bearer ${token}`)
    .field('documentId', draft.body.data._id).field('fieldName', 'Applicant National Identity Card (NIC)')
    .attach('documentFile', Buffer.from('synthetic-nic-catalog'), { filename: 'nic.png', contentType: 'image/png' });
  expect(nic.status).toBe(200);
  const submitted = await request(app).patch(`/api/documents/${draft.body.data._id}/submit`).set('Authorization', `Bearer ${token}`);
  expect(submitted.status).toBe(200);
  expect(submitted.body.data.status).toBe('submitted');
  const appointment = await request(app).post('/api/appointments').set('Authorization', `Bearer ${token}`).send({ documentType: 'valuation_recommendation', appointmentDate: '2030-01-08T00:00:00.000Z', timeSlot: '08:30 - 09:00' });
  expect(appointment.body).toEqual(expect.objectContaining({ success: true }));
  expect(appointment.status).toBe(201);
  expect(appointment.body.data.appointment.documentId).toBe(draft.body.data._id);
  expect(appointment.body.data.appointment.status).toBe('pending');
  const rejected = await request(app).patch(`/api/appointments/${appointment.body.data.appointment._id}/reject`)
    .set('Authorization', `Bearer ${officerToken}`).send({ reason: 'NIC photo needs a clearer scan' });
  expect(rejected.status).toBe(200);
  expect(rejected.body.data.status).toBe('cancelled');
  expect(rejected.body.data.statusReason).toBe('NIC photo needs a clearer scan');
});

test('starred checklist items do not block submission or appointment and remain visible to the GN officer', async () => {
  const draft = await request(app).post('/api/documents').set('Authorization', `Bearer ${token}`)
    .send({ documentType: 'nic_application_certification' });
  expect(draft.status).toBe(201);
  expect(draft.body.data.checklist.some(item => item.required)).toBe(true);
  const nic = await request(app).post('/api/documents/upload-validate').set('Authorization', `Bearer ${token}`)
    .field('documentId', draft.body.data._id).field('fieldName', 'Applicant National Identity Card (NIC)')
    .attach('documentFile', Buffer.from('synthetic-nic-certification'), { filename: 'nic.png', contentType: 'image/png' });
  expect(nic.status).toBe(200);
  const submitted = await request(app).patch(`/api/documents/${draft.body.data._id}/submit`)
    .set('Authorization', `Bearer ${token}`);
  expect(submitted.status).toBe(200);
  expect(submitted.body.data.nicVerification.status).toBe('pending');
  expect(submitted.body.data.missingReviewDocuments.length).toBeGreaterThan(0);
  const appointment = await request(app).post('/api/appointments').set('Authorization', `Bearer ${token}`)
    .send({ documentType: 'nic_application_certification', appointmentDate: '2030-01-08T00:00:00.000Z', timeSlot: '09:00 - 09:30' });
  expect(appointment.status).toBe(201);
  expect(appointment.body.data.appointment.documentId).toBe(draft.body.data._id);
  expect(appointment.body.data.appointment.status).toBe('pending');
  const pendingRequests = await request(app).get('/api/appointments/gn?status=pending').set('Authorization', `Bearer ${officerToken}`);
  expect(pendingRequests.status).toBe(200);
  expect(pendingRequests.body.data.some(item => item._id === appointment.body.data.appointment._id)).toBe(true);
  const approveBeforeNic = await request(app).patch(`/api/appointments/${appointment.body.data.appointment._id}/status`)
    .set('Authorization', `Bearer ${officerToken}`).send({ status: 'confirmed' });
  expect(approveBeforeNic.status).toBe(409);
  const officerQueue = await request(app).get('/api/documents/gn').set('Authorization', `Bearer ${officerToken}`);
  expect(officerQueue.status).toBe(200);
  const queued = officerQueue.body.data.find(item => item._id === draft.body.data._id);
  expect(queued.missingReviewDocuments.length).toBeGreaterThan(0);
  expect(queued.nicVerification.status).toBe('pending');
  const prematureSign = await request(app).post('/api/appointments/sign').set('Authorization', `Bearer ${officerToken}`)
    .send({ appointmentId: appointment.body.data.appointment._id, signatureData: 'synthetic-signature' });
  expect(prematureSign.status).toBe(409);

  const verified = await request(app).patch(`/api/documents/${draft.body.data._id}/verify-nic`)
    .set('Authorization', `Bearer ${officerToken}`).send({ confirmed: true });
  expect(verified.status).toBe(200);
  const approvedAppointment = await request(app).patch(`/api/appointments/${appointment.body.data.appointment._id}/status`)
    .set('Authorization', `Bearer ${officerToken}`).send({ status: 'confirmed' });
  expect(approvedAppointment.status).toBe(200);
  const approvedDocument = await request(app).patch(`/api/documents/${draft.body.data._id}/review`)
    .set('Authorization', `Bearer ${officerToken}`).send({ status: 'approved' });
  expect(approvedDocument.status).toBe(200);
  const signed = await request(app).post('/api/appointments/sign').set('Authorization', `Bearer ${officerToken}`)
    .send({ appointmentId: appointment.body.data.appointment._id, signatureData: 'synthetic-signature' });
  expect(signed.status).toBe(200);
});

test('citizen can delete an unfinished application; ownership, approval and active appointments are protected', async () => {
  const draft = await request(app).post('/api/documents').set('Authorization', `Bearer ${token}`)
    .send({ documentType: 'valuation_recommendation' });
  const id = draft.body.data._id;
  const forbidden = await request(app).delete(`/api/documents/${id}`).set('Authorization', `Bearer ${officerToken}`);
  expect(forbidden.status).toBe(403);

  const citizen = await Citizen.findOne({ userId: jwt.verify(token, process.env.JWT_SECRET).id });
  const otherUser = await User.create({ email: 'other-delete@example.test', password: 'TestPassword123!', role: 'citizen' });
  await Citizen.create({ userId: otherUser._id, fullName: 'Other Citizen', nic: '990000002V',
    gnDivisionId: citizen.gnDivisionId, divisionId: citizen.divisionId });
  const otherToken = jwt.sign({ id: String(otherUser._id) }, process.env.JWT_SECRET);
  expect((await request(app).delete(`/api/documents/${id}`).set('Authorization', `Bearer ${otherToken}`)).status).toBe(404);
  await Appointment.create({
    citizenId: citizen._id, gnId: draft.body.data.gnId, documentId: id,
    documentType: 'valuation_recommendation', appointmentDate: new Date('2030-01-10T00:00:00.000Z'),
    timeSlot: '10:00 - 10:30', qrToken: 'delete-test-active-appointment', status: 'confirmed', slotActive: true,
  });
  const blocked = await request(app).delete(`/api/documents/${id}`).set('Authorization', `Bearer ${token}`);
  expect(blocked.status).toBe(409);
  expect(blocked.body.message).toMatch(/cancel the appointment/i);
  await Appointment.updateOne({ documentId: id }, { status: 'cancelled', slotActive: false });
  const deleted = await request(app).delete(`/api/documents/${id}`).set('Authorization', `Bearer ${token}`);
  expect(deleted.status).toBe(200);
  expect((await Document.findById(id)).status).toBe('withdrawn');
  expect((await request(app).get('/api/documents/mine').set('Authorization', `Bearer ${token}`)).body.data.some(item => item._id === id)).toBe(false);
  expect((await request(app).get('/api/documents/gn').set('Authorization', `Bearer ${officerToken}`)).body.data.some(item => item._id === id)).toBe(false);
  expect((await request(app).delete(`/api/documents/${id}`).set('Authorization', `Bearer ${token}`)).status).toBe(404);

  const approved = await request(app).post('/api/documents').set('Authorization', `Bearer ${token}`)
    .send({ documentType: 'valuation_recommendation' });
  await Document.updateOne({ _id: approved.body.data._id }, { status: 'approved' });
  expect((await request(app).delete(`/api/documents/${approved.body.data._id}`).set('Authorization', `Bearer ${token}`)).status).toBe(404);

  const submitted = await request(app).post('/api/documents').set('Authorization', `Bearer ${token}`)
    .send({ documentType: 'valuation_recommendation' });
  await request(app).post('/api/documents/upload-validate').set('Authorization', `Bearer ${token}`)
    .field('documentId', submitted.body.data._id).field('fieldName', 'Applicant National Identity Card (NIC)')
    .attach('documentFile', Buffer.from('synthetic-nic-to-withdraw'), { filename: 'nic.png', contentType: 'image/png' });
  expect((await request(app).patch(`/api/documents/${submitted.body.data._id}/submit`).set('Authorization', `Bearer ${token}`)).status).toBe(200);
  expect((await request(app).delete(`/api/documents/${submitted.body.data._id}`).set('Authorization', `Bearer ${token}`)).status).toBe(200);
});
