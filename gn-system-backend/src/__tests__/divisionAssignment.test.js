process.env.JWT_SECRET = "gn-division-assignment-test-secret";
process.env.JWT_REFRESH_SECRET = "gn-division-assignment-refresh-secret";
process.env.EMAILJS_SERVICE_ID = "test-service";
process.env.EMAILJS_TEMPLATE_ID = "test-template";
process.env.EMAILJS_PUBLIC_KEY = "test-public";
process.env.EMAILJS_PRIVATE_KEY = "test-private";

global.fetch = jest.fn(async () => ({ ok: true }));
const sentOtpFor = (email) => {
  const call = global.fetch.mock.calls.findLast(([, options]) => {
    const body = JSON.parse(options.body);
    return body.template_params.to_email === email && body.template_params.message.includes("verification code is");
  });
  return call && JSON.parse(call[1].body).template_params.message.match(/\b\d{6}\b/)[0];
};

jest.mock("../utils/auditLog", () => ({ logAudit: jest.fn() }));

const mongoose = require("mongoose");
jest.setTimeout(30000);
mongoose.set("autoIndex", false);

const { MongoMemoryServer } = require("mongodb-memory-server");
const express = require("express");
const jwt = require("jsonwebtoken");
const request = require("supertest");
const User = require("../models/User.model");
const Citizen = require("../models/Citizen.model");
const GN = require("../models/GN.model");
const GNDivision = require("../models/GNDivision.model");
const Resident = require("../models/Resident.model");
const Document = require("../models/Document.model");
const Appointment = require("../models/Appointment.model");

let mongo;
let app;
let divisionA;
let divisionB;
let unassignedDivision;
let officerCreateDivision;
let adminUser;
let nimalUser;
let pathmaUser;
let otherOfficerUser;
let lateOfficerUser;
let nimal;
let pathma;
let otherOfficer;
let lateOfficer;
let citizenUser;
let citizen;
let resident;
let documentRecord;
let appointment;

const tokenFor = (user) => jwt.sign({ id: user._id }, process.env.JWT_SECRET);
const createUser = (email, role, isVerified = true) => User.create({
  email,
  password: "TestPassword123!",
  role,
  isVerified,
});

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());

  divisionA = await GNDivision.create({
    divisionCode: "TEST-A-01",
    divisionName: "Test Division A",
    dsDivision: "Test DS",
    district: "Test District",
    province: "Test Province",
  });
  divisionB = await GNDivision.create({
    divisionCode: "TEST-B-01",
    divisionName: "Test Division B",
    dsDivision: "Test DS",
    district: "Test District",
    province: "Test Province",
  });
  unassignedDivision = await GNDivision.create({
    divisionCode: "TEST-C-01",
    divisionName: "Unassigned Test Division",
    dsDivision: "Test DS",
    district: "Test District",
    province: "Test Province",
  });
  officerCreateDivision = await GNDivision.create({
    divisionCode: "TEST-D-01",
    divisionName: "Officer Create Test Division",
    dsDivision: "Test DS",
    district: "Test District",
    province: "Test Province",
  });

  [adminUser, nimalUser, pathmaUser, otherOfficerUser, lateOfficerUser, citizenUser] = await Promise.all([
    createUser("assignment-admin@example.test", "admin"),
    createUser("nimal-test@example.test", "gn"),
    createUser("pathma-test@example.test", "gn"),
    createUser("other-officer-test@example.test", "gn"),
    createUser("late-officer-test@example.test", "gn"),
    createUser("division-citizen@example.test", "citizen"),
  ]);

  nimal = await GN.create({
    userId: nimalUser._id,
    name: "Nimal Test Officer",
    gnCode: "TEST-A-NIMAL",
    divisionId: divisionA.divisionCode,
    divisionName: divisionA.divisionName,
    gnDivisionId: divisionA._id,
  });
  pathma = await GN.create({
    userId: pathmaUser._id,
    name: "Pathma Test Officer",
    gnCode: "TEST-A-PATHMA",
  });
  otherOfficer = await GN.create({
    userId: otherOfficerUser._id,
    name: "Other Test Officer",
    gnCode: "TEST-B-OFFICER",
    divisionId: divisionB.divisionCode,
    divisionName: divisionB.divisionName,
    gnDivisionId: divisionB._id,
  });
  lateOfficer = await GN.create({
    userId: lateOfficerUser._id,
    name: "Late Test Officer",
    gnCode: "TEST-LATE-OFFICER",
  });
  await GNDivision.findByIdAndUpdate(divisionA._id, { assignedOfficerId: nimal._id });
  await GNDivision.findByIdAndUpdate(divisionB._id, { assignedOfficerId: otherOfficer._id });

  citizen = await Citizen.create({
    userId: citizenUser._id,
    fullName: "Test Division Citizen",
    nic: "  test-nic-001v ",
    phone: "0770000000",
    address: "1 Test Road",
    gnDivisionId: divisionA._id,
    divisionId: divisionA.divisionCode,
    gnId: nimal._id,
  });
  resident = await Resident.create({
    fullName: "Test Division Resident",
    nic: "TEST-NIC-002V",
    gnId: nimal._id,
    gnDivisionId: divisionA._id,
  });
  documentRecord = await Document.create({
    citizenId: citizen._id,
    gnId: nimal._id,
    documentType: "residence_certificate",
    status: "under_review",
  });
  appointment = await Appointment.create({
    citizenId: citizen._id,
    gnId: nimal._id,
    documentType: "residence_certificate",
    appointmentDate: new Date("2030-01-15T00:00:00.000Z"),
    timeSlot: "09:00 - 09:30",
    status: "confirmed",
  });

  app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.io = { to: () => ({ emit: () => {} }) };
    next();
  });
  app.use("/api/auth", require("../routes/auth.routes"));
  app.use("/api/gn", require("../routes/gn.routes"));
  app.use("/api/gn-divisions", require("../routes/gnDivision.routes"));
  app.use("/api/citizen", require("../routes/citizen.routes"));
  app.use("/api/requests", require("../routes/serviceRequest.routes"));
  app.use("/api/admin", require("../routes/admin.routes"));
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

test("division search returns the actual division code and assigned officer", async () => {
  const response = await request(app)
    .get("/api/gn-divisions")
    .query({ search: divisionB.divisionName });

  expect(response.status).toBe(200);
  expect(response.body.data[0].divisionCode).toBe(divisionB.divisionCode);
  expect(response.body.data[0].assignedOfficerId.name).toBe(otherOfficer.name);
});

test("division search matches codes, respects district, and treats punctuation literally", async () => {
  const byCode = await request(app).get("/api/gn-divisions").query({ search: "TEST-B-01", district: "Test District" });
  expect(byCode.status).toBe(200);
  expect(byCode.body.data.map((division) => division.divisionCode)).toEqual(["TEST-B-01"]);

  const wrongDistrict = await request(app).get("/api/gn-divisions").query({ search: "TEST-B-01", district: "Another District" });
  expect(wrongDistrict.body.data).toEqual([]);

  const punctuation = await request(app).get("/api/gn-divisions").query({ search: "[" });
  expect(punctuation.status).toBe(200);
  expect(punctuation.body.data).toEqual([]);
});

test("an unassigned division is explicit and assignment management is admin-only", async () => {
  const divisionResponse = await request(app)
    .get("/api/gn-divisions")
    .query({ search: unassignedDivision.divisionName });
  expect(divisionResponse.status).toBe(200);
  expect(divisionResponse.body.data[0].assignedOfficerId).toBeNull();

  const denied = await request(app)
    .patch(`/api/admin/divisions/${unassignedDivision._id}/officer`)
    .set("Authorization", `Bearer ${tokenFor(citizenUser)}`)
    .send({ officerId: String(otherOfficer._id) });
  expect(denied.status).toBe(403);
});

test("registration follows the selected division despite a conflicting officer ID", async () => {
  const response = await request(app)
    .post("/api/auth/register/citizen")
    .send({
      fullName: "Registration Test Citizen",
      nic: "REG-TEST-100V",
      phone: "0771234567",
      email: "registration-test@example.test",
      password: "CitizenPassword123!",
      address: "2 Test Road",
      gnDivisionId: divisionB._id,
      gnId: nimal._id,
    });

  expect(response.status).toBe(201);
  const registeredCitizen = await Citizen.findOne({ userId: response.body.user.id });
  expect(String(registeredCitizen.gnDivisionId)).toBe(String(divisionB._id));
  expect(String(registeredCitizen.gnId)).toBe(String(otherOfficer._id));
  expect(registeredCitizen.divisionId).toBe(divisionB.divisionCode);
  expect(registeredCitizen.phone).toBe("0771234567");
  expect(typeof registeredCitizen.phone).toBe("string");
});

test("registration refuses to create an account when EmailJS is not configured", async () => {
  const serviceId = process.env.EMAILJS_SERVICE_ID;
  process.env.EMAILJS_SERVICE_ID = "";
  try {
    const response = await request(app)
      .post("/api/auth/register/citizen")
      .send({
        fullName: "Email Delivery Test",
        nic: "EMAIL-TEST-100V",
        phone: "0773333333",
        email: "delivery-test@example.test",
        password: "CitizenPassword123!",
        address: "4 Test Road",
        gnDivisionId: divisionB._id,
      });
    expect(response.status).toBe(503);
    expect(response.body.otp).toBeUndefined();
    expect(await User.findOne({ email: "delivery-test@example.test" })).toBeNull();
  } finally {
    process.env.EMAILJS_SERVICE_ID = serviceId;
  }
});

test.each([
  ["07712345678", "more than 10 digits"],
  ["07712345ab", "non-digit characters"],
  ["077123456", "fewer than 10 digits"],
  [771234567, "numeric JSON value"],
])("registration rejects %s before creating an OTP account (%s)", async (phone, reason) => {
  const email = `invalid-phone-${reason.replace(/\W+/g, '-')}@example.test`;
  const response = await request(app)
    .post("/api/auth/register/citizen")
    .send({
      fullName: "Invalid Phone Test",
      nic: `INVALID-${reason}`,
      phone,
      email,
      password: "CitizenPassword123!",
      address: "2 Test Road",
      gnDivisionId: divisionB._id,
    });
  expect(response.status).toBe(400);
  expect(response.body.message).toMatch(/10 digits/);
  expect(response.body.tempToken).toBeUndefined();
  expect(await User.findOne({ email })).toBeNull();
});

test("citizen can register before officer assignment and sees an officer added later", async () => {
  const response = await request(app)
    .post("/api/auth/register/citizen")
    .send({
      fullName: "No Officer Test Citizen",
      nic: "REG-TEST-200V",
      phone: "0772222222",
      email: "citizen-first-test@example.test",
      password: "CitizenPassword123!",
      address: "3 Test Road",
      gnDivisionId: unassignedDivision._id,
      gnId: otherOfficer._id,
    });

  expect(response.status).toBe(201);
  const registeredCitizen = await Citizen.findOne({ userId: response.body.user.id });
  expect(String(registeredCitizen.gnDivisionId)).toBe(String(unassignedDivision._id));
  expect(registeredCitizen.gnId).toBeFalsy();

  const citizenToken = tokenFor(await User.findById(response.body.user.id));
  const beforeAssignment = await request(app)
    .get("/api/citizen/profile")
    .set("Authorization", `Bearer ${citizenToken}`);
  expect(beforeAssignment.body.data.gnDivisionId.divisionName).toBe(unassignedDivision.divisionName);
  expect(beforeAssignment.body.data.gnId).toBeNull();
  const pendingRequest = await request(app)
    .post("/api/requests")
    .set("Authorization", `Bearer ${citizenToken}`)
    .send({ requestType: "other", description: "A test request while no officer is assigned" });
  expect(pendingRequest.status).toBe(201);
  expect(pendingRequest.body.data.routingStatus).toBe("awaiting_officer");

  const assigned = await request(app)
    .patch(`/api/admin/divisions/${unassignedDivision._id}/officer`)
    .set("Authorization", `Bearer ${tokenFor(adminUser)}`)
    .send({ officerId: String(lateOfficer._id) });
  expect(assigned.status).toBe(200);

  const afterAssignment = await request(app)
    .get("/api/citizen/profile")
    .set("Authorization", `Bearer ${citizenToken}`);
  expect(afterAssignment.body.data.gnId.name).toBe(lateOfficer.name);
  const updatedRequests = await request(app)
    .get("/api/requests/mine")
    .set("Authorization", `Bearer ${citizenToken}`);
  expect(updatedRequests.body.data[0].routingStatus).toBe("officer_assigned");
  const officerCitizens = await request(app)
    .get("/api/gn/citizens")
    .set("Authorization", `Bearer ${tokenFor(lateOfficerUser)}`);
  expect(officerCitizens.body.data.map((record) => String(record._id))).toContain(String(registeredCitizen._id));
});

test("admin creates an assigned officer who can log in without OTP", async () => {
  const created = await request(app)
    .post("/api/admin/officers")
    .set("Authorization", `Bearer ${tokenFor(adminUser)}`)
    .send({
      gnDivisionId: String(officerCreateDivision._id),
      name: "New Test Officer",
      email: "new-officer-test@example.test",
      password: "InitialPass123!",
    });
  expect(created.status).toBe(201);
  expect(String(created.body.data.officer.gnDivisionId)).toBe(String(officerCreateDivision._id));
  expect(String((await GNDivision.findById(officerCreateDivision._id)).assignedOfficerId)).toBe(String(created.body.data.officer._id));

  const conflict = await request(app)
    .post("/api/admin/officers")
    .set("Authorization", `Bearer ${tokenFor(adminUser)}`)
    .send({ gnDivisionId: String(officerCreateDivision._id), name: "Duplicate Officer", email: "second-officer-test@example.test", password: "InitialPass123!" });
  expect(conflict.status).toBe(409);
  expect(await User.findOne({ email: "second-officer-test@example.test" })).toBeNull();

  const login = await request(app).post("/api/auth/login").send({ email: "new-officer-test@example.test", password: "InitialPass123!" });
  expect(login.status).toBe(200);
  expect(login.body.mfaRequired).toBeUndefined();
  expect(login.body.accessToken).toBeTruthy();
  const dashboard = await request(app)
    .get("/api/gn/dashboard")
    .set("Authorization", `Bearer ${login.body.accessToken}`);
  expect(dashboard.status).toBe(200);
});

test("admin replacement moves current citizen/resident visibility but preserves history", async () => {
  const response = await request(app)
    .patch(`/api/admin/divisions/${divisionA._id}/officer`)
    .set("Authorization", `Bearer ${tokenFor(adminUser)}`)
    .send({ officerId: String(pathma._id) });

  expect(response.status).toBe(200);
  const savedCitizen = await Citizen.findById(citizen._id);
  const savedResident = await Resident.findById(resident._id);
  expect(String(savedCitizen.gnId)).toBe(String(pathma._id));
  expect(String(savedCitizen.gnDivisionId)).toBe(String(divisionA._id));
  expect(savedCitizen.divisionId).toBe(divisionA.divisionCode);
  expect(String(savedResident.gnId)).toBe(String(pathma._id));
  expect(String(savedResident.gnDivisionId)).toBe(String(divisionA._id));

  const savedDocument = await Document.findById(documentRecord._id);
  const savedAppointment = await Appointment.findById(appointment._id);
  expect(String(savedDocument.gnId)).toBe(String(nimal._id));
  expect(String(savedAppointment.gnId)).toBe(String(nimal._id));
  expect(savedAppointment.appointmentDate.toISOString()).toBe("2030-01-15T00:00:00.000Z");
  expect(savedAppointment.timeSlot).toBe("09:00 - 09:30");

  const pathmaCitizens = await request(app)
    .get("/api/gn/citizens")
    .set("Authorization", `Bearer ${tokenFor(pathmaUser)}`);
  const nimalCitizens = await request(app)
    .get("/api/gn/citizens")
    .set("Authorization", `Bearer ${tokenFor(nimalUser)}`);
  const pathmaResidents = await request(app)
    .get("/api/gn/residents")
    .set("Authorization", `Bearer ${tokenFor(pathmaUser)}`);
  const nimalResidents = await request(app)
    .get("/api/gn/residents")
    .set("Authorization", `Bearer ${tokenFor(nimalUser)}`);

  expect(pathmaCitizens.body.data.map((item) => String(item._id))).toContain(String(citizen._id));
  expect(nimalCitizens.body.data).toEqual([]);
  expect(pathmaResidents.body.data.residents.map((item) => String(item._id))).toContain(String(resident._id));
  expect(nimalResidents.body.data.residents).toEqual([]);

  const citizenProfile = await request(app)
    .get("/api/citizen/profile")
    .set("Authorization", `Bearer ${tokenFor(citizenUser)}`);
  expect(citizenProfile.body.data.gnDivisionId.divisionName).toBe(divisionA.divisionName);
  expect(citizenProfile.body.data.gnId.name).toBe(pathma.name);
  expect((await User.findById(nimalUser._id)).isActive).toBe(false);
});

test("Remove from Division preserves linked history and prevents officer sign-in", async () => {
  const removed = await request(app)
    .delete(`/api/admin/officers/${pathma._id}`)
    .set("Authorization", `Bearer ${tokenFor(adminUser)}`);
  expect(removed.status).toBe(200);
  expect(removed.body.data.permanentlyDeleted).toBe(false);
  expect(removed.body.data.deactivated).toBe(true);

  const savedCitizen = await Citizen.findById(citizen._id);
  expect(String(savedCitizen.gnDivisionId)).toBe(String(divisionA._id));
  expect(savedCitizen.gnId).toBeFalsy();
  expect(String((await Document.findById(documentRecord._id)).gnId)).toBe(String(nimal._id));
  expect(String((await Appointment.findById(appointment._id)).gnId)).toBe(String(nimal._id));

  const profile = await request(app)
    .get("/api/citizen/profile")
    .set("Authorization", `Bearer ${tokenFor(citizenUser)}`);
  expect(profile.body.data.gnDivisionId.divisionName).toBe(divisionA.divisionName);
  expect(profile.body.data.gnId).toBeNull();

  const login = await request(app).post("/api/auth/login").send({ email: "pathma-test@example.test", password: "TestPassword123!" });
  expect(login.status).toBe(403);
});

test("unreferenced officer removal permanently deletes its login and profile", async () => {
  const officer = otherOfficer;
  const user = otherOfficerUser;
  const removed = await request(app)
    .delete(`/api/admin/officers/${officer._id}`)
    .set("Authorization", `Bearer ${tokenFor(adminUser)}`);
  expect(removed.status).toBe(200);
  expect(removed.body.data.permanentlyDeleted).toBe(true);
  expect(await GN.findById(officer._id)).toBeNull();
  expect(await User.findById(user._id)).toBeNull();
});

test("admin and enrolled GN officer log in without OTP or email delivery", async () => {
  const before = global.fetch.mock.calls.length;
  await User.updateOne({ _id: pathmaUser._id }, { $set: { mfaEnabled: true, mfaSecret: "unused-test-secret" } });

  for (const email of [adminUser.email, pathmaUser.email]) {
    const response = await request(app).post("/api/auth/login").send({ email, password: "TestPassword123!" });
    expect(response.status).toBe(200);
    expect(response.body.accessToken).toBeTruthy();
    expect(response.body.mfaRequired).toBeUndefined();
    expect(response.body.tempToken).toBeUndefined();
  }
  expect(global.fetch.mock.calls.length).toBe(before);
  const oldChallenge = jwt.sign({ id: pathmaUser._id, mfaPending: true, mfaType: "email-login" }, process.env.JWT_SECRET);
  const rejected = await request(app).post("/api/auth/verify-otp").send({ tempToken: oldChallenge, otp: "123456" });
  expect(rejected.status).toBe(403);
});

test("citizen still needs registration OTP before login", async () => {
  const email = "citizen-otp-required@example.test";
  const registration = await request(app).post("/api/auth/register/citizen").send({
    fullName: "Citizen OTP Test", nic: "OTP-TEST-100V", phone: "0775554444",
    email, password: "CitizenPassword123!", address: "5 Test Road", gnDivisionId: divisionB._id,
  });
  expect(registration.status).toBe(201);
  expect(registration.body.mfaRequired).toBe(true);
  const beforeVerification = await request(app).post("/api/auth/login").send({ email, password: "CitizenPassword123!" });
  expect(beforeVerification.status).toBe(403);
  const verification = await request(app).post("/api/auth/verify-otp").send({
    tempToken: registration.body.tempToken, otp: sentOtpFor(email),
  });
  expect(verification.status).toBe(200);
  const afterVerification = await request(app).post("/api/auth/login").send({ email, password: "CitizenPassword123!" });
  expect(afterVerification.status).toBe(200);
  expect(afterVerification.body.accessToken).toBeTruthy();
});
