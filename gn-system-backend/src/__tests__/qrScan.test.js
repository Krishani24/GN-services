jest.mock('../models/Appointment.model', () => ({ findOne: jest.fn(), findOneAndUpdate: jest.fn() }));
jest.mock('../models/GN.model', () => ({ findOne: jest.fn() }));
jest.mock('../models/Citizen.model', () => ({}));

const Appointment = require('../models/Appointment.model');
const GN = require('../models/GN.model');
const { scanQR } = require('../controllers/qr.controller');

const token = 'd0293c35-954d-4ee1-94d3-a90b1de68dc9';
const appointment = {
  _id: 'appointment-1',
  gnId: { _id: 'officer-1' },
  citizenId: { fullName: 'Test Citizen', nic: 'test', phone: 'test', address: 'test' },
  documentType: 'service',
  timeSlot: '09:00 - 09:30',
};

function response() {
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
  return res;
}

function request(qrToken) {
  return { body: { qrToken }, user: { _id: 'user-1' }, io: { to: jest.fn(() => ({ emit: jest.fn() })) } };
}

beforeEach(() => {
  jest.clearAllMocks();
  const query = { populate: jest.fn() };
  query.populate.mockReturnValueOnce(query).mockResolvedValueOnce(appointment);
  Appointment.findOne.mockReturnValue(query);
  Appointment.findOneAndUpdate.mockResolvedValue({ ...appointment, status: 'in_progress' });
  GN.findOne.mockResolvedValue({ _id: 'officer-1' });
});

test('accepts the JSON stored in the citizen QR image and checks in once', async () => {
  const res = response();
  await scanQR(request(JSON.stringify({ token })), res);
  expect(Appointment.findOne).toHaveBeenCalledWith({ qrToken: token });
  expect(Appointment.findOneAndUpdate).toHaveBeenCalledWith(
    expect.objectContaining({ status: 'confirmed', qrScannedAt: { $exists: false } }),
    expect.objectContaining({ status: 'in_progress' }),
    { new: true }
  );
  expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
});

test('rejects a second scan instead of checking in again', async () => {
  Appointment.findOneAndUpdate.mockResolvedValue(null);
  const res = response();
  await scanQR(request(token), res);
  expect(res.status).toHaveBeenCalledWith(409);
});

test('rejects malformed codes and another officer', async () => {
  const bad = response();
  await scanQR(request('not a QR'), bad);
  expect(bad.status).toHaveBeenCalledWith(400);
  GN.findOne.mockResolvedValue({ _id: 'officer-2' });
  const foreign = response();
  await scanQR(request(token), foreign);
  expect(foreign.status).toHaveBeenCalledWith(403);
});
