const mockState = {
  users: [],
  officers: [],
  divisions: [],
  citizens: [],
  assignments: [],
  dependencies: {},
  unmappedDivisionCount: 0,
  failUserDelete: false,
  auditLogs: [],
};

jest.mock("../models/User.model", () => ({
  find: jest.fn((filter = {}) => ({
    select() { return this; },
    lean: async () => mockState.users
      .filter((user) => (!filter.role || user.role === filter.role)
        && (filter.isActive === undefined || user.isActive === filter.isActive))
      .map((user) => ({ _id: user._id })),
  })),
  findByIdAndUpdate: jest.fn(async (id, update) => {
    const user = mockState.users.find((item) => String(item._id) === String(id));
    if (!user) return null;
    Object.assign(user, update);
    return user;
  }),
  findById: jest.fn(async (id) => mockState.users.find((user) => String(user._id) === String(id)) || null),
  deleteOne: jest.fn(async ({ _id, role, isActive }) => {
    if (mockState.failUserDelete) return { deletedCount: 0 };
    const index = mockState.users.findIndex((user) => String(user._id) === String(_id)
      && (role === undefined || user.role === role)
      && (isActive === undefined || user.isActive === isActive));
    if (index < 0) return { deletedCount: 0 };
    mockState.users.splice(index, 1);
    return { deletedCount: 1 };
  }),
}));

jest.mock("../models/GN.model", () => ({
  distinct: jest.fn(async (_path, filter = {}) => [...new Set(mockState.officers
    .filter((officer) => officer.archivedAt === null
      && (filter.userId?.$in || []).some((id) => String(id) === String(officer.userId)))
    .map((officer) => String(officer.userId))) ]),
  aggregate: jest.fn(async () => []),
  find: jest.fn((filter = {}) => ({
    select() { return this; },
    populate() { return this; },
    sort() { return this; },
    lean: async () => mockState.officers.filter((officer) => !filter.archivedAt || officer.archivedAt === null),
  })),
  findById: jest.fn((id) => ({
    populate: async () => {
      const officer = mockState.officers.find((item) => String(item._id) === String(id));
      if (!officer) return null;
      const hydrated = { ...officer, userId: mockState.users.find((user) => String(user._id) === String(officer.userId)) || null };
      hydrated.toObject = () => ({ ...hydrated, toObject: undefined });
      return hydrated;
    },
  })),
  findOne: jest.fn((filter = {}) => ({
    populate: async () => {
      const officer = mockState.officers.find((item) => String(item._id) === String(filter._id));
      if (!officer) return null;
      return { ...officer, userId: mockState.users.find((user) => String(user._id) === String(officer.userId)) || null };
    },
  })),
  updateOne: jest.fn(async ({ _id }, update = {}) => {
    const officer = mockState.officers.find((item) => String(item._id) === String(_id));
    if (!officer) return { modifiedCount: 0 };
    if (update.$unset) Object.keys(update.$unset).forEach((key) => { delete officer[key]; });
    return { modifiedCount: 1 };
  }),
  deleteOne: jest.fn(async ({ _id }) => {
    const index = mockState.officers.findIndex((officer) => String(officer._id) === String(_id));
    if (index < 0) return { deletedCount: 0 };
    mockState.officers.splice(index, 1);
    return { deletedCount: 1 };
  }),
  create: jest.fn(async (officer) => { mockState.officers.push(officer); return officer; }),
}));

jest.mock("../models/GNDivision.model", () => ({
  distinct: jest.fn(async () => [...new Set(mockState.divisions
    .map((division) => division.district)
    .filter((district) => typeof district === "string" && /\S/.test(district)))]),
  find: jest.fn((filter = {}) => ({
    select() { return this; },
    populate() { return this; },
    sort() { return this; },
    lean: async () => filter.$or
      ? mockState.divisions.filter((division) => filter.$or.some((clause) =>
          (clause.assignedOfficerId && String(division.assignedOfficerId) === String(clause.assignedOfficerId))
          || (clause._id && String(division._id) === String(clause._id))))
      : mockState.divisions.filter((division) => typeof filter.district === "string"
        ? division.district === filter.district
        : typeof division.district === "string" && /\S/.test(division.district)),
  })),
  findOne: jest.fn((filter = {}) => ({
    select() { return this; },
    then(resolve, reject) {
      const clauses = filter.$or || [];
      const found = mockState.divisions.find((division) => clauses.some((clause) =>
        (clause.assignedOfficerId && String(division.assignedOfficerId) === String(clause.assignedOfficerId))
        || (clause._id && String(division._id) === String(clause._id))));
      return Promise.resolve(found || null).then(resolve, reject);
    },
  })),
  countDocuments: jest.fn(async (filter = {}) => filter.$or?.some((clause) => clause.assignedOfficerId)
    ? mockState.assignments.length
    : mockState.divisions.filter((division) => typeof division.district !== "string" || !division.district.trim()).length),
  updateOne: jest.fn(async (filter = {}, update = {}) => {
    const division = mockState.divisions.find((item) => String(item._id) === String(filter._id)
      && (!Object.prototype.hasOwnProperty.call(filter, "assignedOfficerId")
        || String(item.assignedOfficerId || "") === String(filter.assignedOfficerId || "")));
    if (!division) return { modifiedCount: 0 };
    if (update.$set) Object.assign(division, update.$set);
    return { modifiedCount: 1 };
  }),
  updateMany: jest.fn(async (filter = {}, update = {}) => {
    const ids = filter._id?.$in || [];
    let modifiedCount = 0;
    for (const division of mockState.divisions) {
      if (ids.some((id) => String(id) === String(division._id))
        && (!filter.assignedOfficerId || String(filter.assignedOfficerId) === String(division.assignedOfficerId))) {
        if (update.$set) Object.assign(division, update.$set);
        modifiedCount += 1;
      }
    }
    return { modifiedCount };
  }),
}));

jest.mock("../models/Citizen.model", () => ({
  countDocuments: jest.fn(async (filter = {}) => filter.gnId
    ? mockState.citizens.filter((citizen) => String(citizen.gnId) === String(filter.gnId)).length
    : mockState.citizens.length),
  aggregate: jest.fn(async (pipeline) => {
    const ids = pipeline[0]?.$match?.gnDivisionId?.$in || [];
    return ids.map((id) => ({
      _id: id,
      count: mockState.citizens.filter((citizen) => String(citizen.gnDivisionId) === String(id)).length,
    })).filter((item) => item.count > 0);
  }),
  updateMany: jest.fn(async (filter = {}, update = {}) => {
    let modifiedCount = 0;
    for (const citizen of mockState.citizens) {
      if (filter.gnId && String(citizen.gnId) === String(filter.gnId)) {
        if (update.$set) Object.assign(citizen, update.$set);
        modifiedCount += 1;
      }
    }
    return { modifiedCount };
  }),
}));

jest.mock("../models/Appointment.model", () => ({
  countDocuments: jest.fn(async () => mockState.dependencies.appointments || 0),
  find: jest.fn(() => ({ populate() { return this; }, sort() { return this; }, limit: async () => [] })),
}));
jest.mock("../models/Document.model", () => ({
  countDocuments: jest.fn(async () => mockState.dependencies.documents || 0),
  find: jest.fn(() => ({ populate() { return this; }, sort() { return this; }, limit: async () => [] })),
}));
jest.mock("../models/Resident.model", () => ({
  countDocuments: jest.fn(async () => mockState.dependencies.residents || 0),
  find: jest.fn(() => ({ select() { return this; }, lean: async () => [] })),
}));
jest.mock("../models/AuditLog.model", () => ({ countDocuments: jest.fn(async (filter) => filter.actor ? mockState.dependencies.auditActor || 0 : mockState.dependencies.auditTarget || 0) }));
jest.mock("../models/Broadcast.model", () => ({ countDocuments: jest.fn(async () => mockState.dependencies.broadcasts || 0) }));
jest.mock("../models/ServiceRequest.model", () => ({ countDocuments: jest.fn(async () => mockState.dependencies.serviceRequests || 0) }));
jest.mock("../models/Notification.model", () => ({ countDocuments: jest.fn(async () => mockState.dependencies.notifications || 0) }));
jest.mock("../models/InAppNotification.model", () => ({ countDocuments: jest.fn(async () => mockState.dependencies.inAppNotifications || 0) }));
jest.mock("../utils/auditLog", () => ({ logAudit: jest.fn() }));
jest.mock("../utils/email", () => ({ sendNotificationEmail: jest.fn() }));
jest.mock("../middlewares/auth.middleware", () => ({
  protect: (req, _res, next) => { req.user = { _id: "test-admin", role: req.get("x-test-role") || "admin" }; next(); },
  authorize: (...roles) => (req, res, next) => roles.includes(req.user.role)
    ? next()
    : res.status(403).json({ success: false, message: "Forbidden" }),
}));

const express = require("express");
const request = require("supertest");
const app = express();
app.use(express.json());
app.use("/api/admin", require("../routes/admin.routes"));

const resetState = () => {
  mockState.users = [
    { _id: "user-a", role: "gn", isActive: true },
    { _id: "user-b", role: "gn", isActive: true },
    { _id: "user-inactive", role: "gn", isActive: false },
    { _id: "user-citizen", role: "citizen", isActive: true },
  ];
  mockState.officers = [
    { _id: "officer-a", userId: "user-a", archivedAt: null, name: "Officer A", gnCode: "A", gnDivisionId: "division-col-a", divisionId: "COL-A", divisionName: "Colombo A" },
    { _id: "officer-b", userId: "user-b", archivedAt: null, name: "Officer B", gnCode: "B", gnDivisionId: "division-kan-b", divisionId: "KAN-B", divisionName: "Kandy B" },
    { _id: "officer-inactive", userId: "user-inactive", archivedAt: null, name: "Inactive Officer", gnCode: "I" },
    { _id: "duplicate-officer-record", userId: "user-a", archivedAt: null, name: "Duplicate Profile", gnCode: "A2" },
    { _id: "orphan-officer", userId: "missing-user", archivedAt: null, name: "Orphan", gnCode: "O" },
  ];
  mockState.divisions = [
    { _id: "division-col-a", divisionCode: "COL-A", divisionName: "Colombo A", dsDivision: "Colombo", district: "Colombo", province: "Western", centerLat: 6.9, centerLon: 79.8, assignedOfficerId: "officer-a" },
    { _id: "division-kan-b", divisionCode: "KAN-B", divisionName: "Kandy B", dsDivision: "Kandy", district: "Kandy", province: "Central", centerLat: 7.3, centerLon: 80.6, assignedOfficerId: "officer-b" },
    { _id: "division-unmapped", divisionCode: "UNKNOWN-A", divisionName: "Unmapped Division", district: null },
    { _id: "division-blank", divisionCode: "UNKNOWN-B", divisionName: "Blank Mapping Division", district: "   " },
  ];
  mockState.citizens = [
    { _id: "citizen-a", gnDivisionId: "division-col-a", gnId: "officer-a" },
    { _id: "citizen-b", gnDivisionId: "division-col-a" },
  ];
  mockState.assignments = [];
  mockState.dependencies = {};
  mockState.unmappedDivisionCount = 2;
  mockState.failUserDelete = false;
};

const invokeController = async (handler, req) => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  await handler(req, res);
  return res;
};

beforeEach(resetState);

test("overview counts unique active GN accounts and follows activation changes through zero", async () => {
  const overview = await request(app).get("/api/admin/overview");
  expect(overview.status).toBe(200);
  expect(overview.body.data.stats.officers).toBe(2);

  const deactivate = await request(app)
    .patch("/api/admin/officers/officer-a/status")
    .send({ isActive: false });
  expect(deactivate.status).toBe(200);
  const afterDeactivation = await request(app).get("/api/admin/overview");
  expect(afterDeactivation.body.data.stats.officers).toBe(1);

  const activate = await request(app)
    .patch("/api/admin/officers/officer-a/status")
    .send({ isActive: true });
  expect(activate.status).toBe(200);
  const afterActivation = await request(app).get("/api/admin/overview");
  expect(afterActivation.body.data.stats.officers).toBe(2);

  const deactivateAgain = await request(app)
    .patch("/api/admin/officers/officer-a/status")
    .send({ isActive: false });
  expect(deactivateAgain.status).toBe(200);

  const deactivateSecond = await request(app)
    .patch("/api/admin/officers/officer-b/status")
    .send({ isActive: false });
  expect(deactivateSecond.status).toBe(200);
  const zero = await request(app).get("/api/admin/overview");
  expect(zero.body.data.stats.officers).toBe(0);
});

test("removing an assigned officer with history preserves records and deactivates the account", async () => {
  const response = await request(app).delete("/api/admin/officers/officer-a");
  expect(response.status).toBe(200);
  expect(response.body.data.permanentlyDeleted).toBe(false);
  expect(response.body.data.deactivated).toBe(true);
  expect(mockState.officers.some((officer) => officer._id === "officer-a")).toBe(true);
  expect(mockState.users.find((user) => user._id === "user-a").isActive).toBe(false);
  expect(mockState.divisions.find((division) => division._id === "division-col-a").assignedOfficerId).toBeNull();
  expect(mockState.citizens.find((citizen) => citizen._id === "citizen-a").gnId).toBeNull();
  expect(mockState.citizens.find((citizen) => citizen._id === "citizen-a").gnDivisionId).toBe("division-col-a");
});

test("removing an assigned officer without history deletes both profile and login", async () => {
  const response = await request(app).delete("/api/admin/officers/officer-b");
  expect(response.status).toBe(200);
  expect(response.body.data.permanentlyDeleted).toBe(true);
  expect(mockState.officers.some((officer) => officer._id === "officer-b")).toBe(false);
  expect(mockState.users.some((user) => user._id === "user-b")).toBe(false);
  expect(mockState.divisions.find((division) => division._id === "division-kan-b").assignedOfficerId).toBeNull();
});

test("unassigned officer cannot be removed through the division action", async () => {
  const response = await request(app).delete("/api/admin/officers/officer-inactive");
  expect(response.status).toBe(409);
  expect(response.body.message).toMatch(/no current division assignment/i);
  expect(mockState.officers.some((officer) => officer._id === "officer-inactive")).toBe(true);
});

test.each([
  ["citizen", () => { mockState.citizens.push({ _id: "linked-citizen", gnId: "officer-b" }); }],
  ["resident", () => { mockState.dependencies.residents = 1; }],
  ["appointment", () => { mockState.dependencies.appointments = 1; }],
  ["document", () => { mockState.dependencies.documents = 1; }],
  ["audit history", () => { mockState.dependencies.auditTarget = 1; }],
  ["broadcast", () => { mockState.dependencies.broadcasts = 1; }],
  ["service request", () => { mockState.dependencies.serviceRequests = 1; }],
  ["notification", () => { mockState.dependencies.notifications = 1; }],
  ["in-app notification", () => { mockState.dependencies.inAppNotifications = 1; }],
])("dependent %s records are preserved and deactivate the removed officer", async (_label, addDependency) => {
  addDependency();
  const response = await request(app).delete("/api/admin/officers/officer-b");
  expect(response.status).toBe(200);
  expect(response.body.data.deactivated).toBe(true);
  expect(mockState.officers.some((officer) => officer._id === "officer-b")).toBe(true);
  expect(mockState.users.find((user) => user._id === "user-b").isActive).toBe(false);
});

test("failed linked-user deletion restores the officer profile", async () => {
  mockState.failUserDelete = true;
  const response = await request(app).delete("/api/admin/officers/officer-b");
  expect(response.status).toBe(500);
  expect(response.body.message).toMatch(/profile and division assignment were restored/);
  expect(mockState.officers.some((officer) => officer._id === "officer-b")).toBe(true);
  expect(mockState.users.some((user) => user._id === "user-b")).toBe(true);
  expect(mockState.divisions.find((division) => division._id === "division-kan-b").assignedOfficerId).toBe("officer-b");
});

test("officer deletion is Admin-only", async () => {
  const denied = await request(app)
    .delete("/api/admin/officers/officer-inactive")
    .set("x-test-role", "gn");
  expect(denied.status).toBe(403);
  expect(mockState.officers.some((officer) => officer._id === "officer-inactive")).toBe(true);
});

test("district overview uses the selected authoritative mapping and returns empty for no records", async () => {
  const colombo = await request(app).get("/api/admin/district-overview?district=Colombo");
  expect(colombo.status).toBe(200);
  expect(colombo.body.data.selectedDistrict).toBe("Colombo");
  expect(colombo.body.data.divisions.map((division) => division.divisionCode)).toEqual(["COL-A"]);
  expect(colombo.body.data.summary.citizens).toBe(2);
  expect(colombo.body.data.summary.unmappedDivisionCount).toBe(2);

  const kandy = await request(app).get("/api/admin/district-overview?district=Kandy");
  expect(kandy.status).toBe(200);
  expect(kandy.body.data.selectedDistrict).toBe("Kandy");
  expect(kandy.body.data.divisions.map((division) => division.divisionCode)).toEqual(["KAN-B"]);

  const empty = await request(app).get("/api/admin/district-overview?district=Empty District");
  expect(empty.status).toBe(200);
  expect(empty.body.data.selectedDistrict).toBe("Empty District");
  expect(empty.body.data.divisions).toEqual([]);
});

test("All Districts summary returns district totals without thousands of division records", async () => {
  const response = await request(app).get("/api/admin/district-overview?summaryOnly=true");
  expect(response.status).toBe(200);
  expect(response.body.data.divisions).toEqual([]);
  expect(response.body.data.districtSummaries.map((item) => [item.district, item.totalDivisions]))
    .toEqual([["Colombo", 1], ["Kandy", 1]]);
  expect(response.body.data.summary.totalDivisions).toBe(2);
});

test("All Districts returns all mapped divisions and explicit zero values", async () => {
  const response = await request(app).get("/api/admin/district-overview");
  expect(response.status).toBe(200);
  expect(response.body.data.selectedDistrict).toBe("All Districts");
  expect(response.body.data.divisions).toHaveLength(2);
  expect(response.body.data.districts).toEqual(["Colombo", "Kandy"]);
  expect(response.body.data.summary.unmappedDivisionCount).toBe(2);
});
