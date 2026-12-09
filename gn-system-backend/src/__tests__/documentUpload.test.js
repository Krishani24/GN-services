const crypto = require("crypto");
process.env.JWT_SECRET = "document-upload-test-secret";
process.env.JWT_REFRESH_SECRET = "document-upload-test-refresh-secret";
process.env.DOCUMENT_ENCRYPTION_KEY = crypto.randomBytes(32).toString("base64");
process.env.DOCUMENT_ENCRYPTION_KEY_VERSION = "test-v1";

jest.mock("../services/aiValidation.service", () => {
  const fs = require("fs");
  const readText = (filePath) => fs.readFileSync(filePath, "utf8");
  return {
    validateDocumentWithAI: jest.fn(async (filePath) => {
      const text = readText(filePath);
      if (/ai-unavailable|unreadable/.test(text)) {
        return { isValid: null, documentTypeMatch: null, confidence: null, issues: ["AI validation unavailable"] };
      }
      if (/wrong-document|unrelated-photo/.test(text)) {
        return { isValid: false, documentTypeMatch: false, confidence: 0.96, issues: ["Wrong requested document type"] };
      }
      if (/vision-wrong-type/.test(text)) {
        return { isValid: false, documentTypeMatch: false, confidence: 0.5, issues: ["Vision classification uncertain"] };
      }
      return { isValid: true, documentTypeMatch: true, confidence: 0.96, issues: [], summary: "Synthetic document checks passed." };
    }),
    checkAuthenticity: jest.fn(async () => ({ flag: "clear", reasons: [] })),
  };
});

jest.mock("../services/ocrVerification.service", () => {
  const fs = require("fs");
  return {
    deriveExpectedType: (fieldName) => /nic|national\s+(identity|id)|identity\s+card|\bid\s+card\b/i.test(fieldName) ? "nic" : "other",
    verifyDocumentImage: jest.fn(async ({ filePath, expectedType }) => {
      const text = fs.readFileSync(filePath, "utf8");
      if (expectedType === "other") return { status: "unchecked" };
      if (/ocr-unavailable|unreadable/.test(text)) return { status: "unchecked" };
      if (/ocr-unknown/.test(text)) return { status: "checked", detectedType: "unknown", typeMatch: null };
      if (/wrong-document|unrelated-photo/.test(text)) {
        return { status: "checked", detectedType: "birth_certificate", typeMatch: false };
      }
      if (/foreign-nic/.test(text)) {
        return { status: "checked", detectedType: "nic", typeMatch: true, extractedIdNumber: "200012345678" };
      }
      if (/labelled-foreign-name/.test(text)) {
        return { status: "checked", detectedType: "nic", typeMatch: true, nameMatch: { score: 0.1, flag: "mismatch", source: "label" } };
      }
      if (/labelled-own-name/.test(text)) {
        return { status: "checked", detectedType: "nic", typeMatch: true, nameMatch: { score: 1, flag: "match", source: "label" } };
      }
      return { status: "checked", detectedType: expectedType, typeMatch: true };
    }),
  };
});

jest.mock("../utils/inAppNotification", () => ({ notifyInApp: jest.fn() }));
jest.mock("../utils/auditLog", () => ({ logAudit: jest.fn() }));
jest.mock("../models/ServiceCatalog.model", () => ({
  findOne: jest.fn(() => ({ select() { return this; }, lean: async () => null })),
}));

const mockDocuments = new Map();
const mockCitizens = new Map();
const mockUsers = new Map();
const mockGNs = new Map();
const mockIdentityClaims = new Map();
let mockDocumentSequence = 0;

jest.mock("../models/IdentityFileClaim.model", () => ({
  findOneAndUpdate: jest.fn(async ({ _id }, update) => {
    if (!mockIdentityClaims.has(_id)) mockIdentityClaims.set(_id, { citizenId: update.$setOnInsert.citizenId });
    return mockIdentityClaims.get(_id);
  }),
  findById: jest.fn(async (id) => mockIdentityClaims.get(id) || null),
}));

jest.mock("../models/Document.model", () => ({
  findById: jest.fn((id) => {
    const result = Promise.resolve(mockDocuments.get(String(id)) || null);
    result.populate = () => result;
    result.select = () => result;
    return result;
  }),
  findOne: jest.fn(async ({ _id, citizenId }) => {
    const record = mockDocuments.get(String(_id));
    return record && String(record.citizenId) === String(citizenId) ? record : null;
  }),
  find: jest.fn((query = {}) => {
    let records = [...mockDocuments.values()];
    if (query.citizenId?.$ne) {
      records = records.filter((record) => String(record.citizenId) !== String(query.citizenId.$ne));
    } else if (query.citizenId) {
      records = records.filter((record) => String(record.citizenId) === String(query.citizenId));
    }
    const fieldRegex = query["uploadedFiles.fieldName"]?.$regex;
    if (fieldRegex) {
      records = records.filter((record) => record.uploadedFiles.some((file) => fieldRegex.test(file.fieldName || "")));
    }
    return {
      select() { return this; },
      sort() { return this; },
      then(resolve, reject) { return Promise.resolve(records).then(resolve, reject); },
    };
  }),
}));

jest.mock("../models/Citizen.model", () => ({
  findOne: jest.fn(async ({ userId }) => mockCitizens.get(String(userId)) || null),
  findById: jest.fn((id) => {
    const result = Promise.resolve([...mockCitizens.values()].find((citizen) => String(citizen._id) === String(id)) || null);
    result.populate = () => result;
    return result;
  }),
}));

jest.mock("../models/GN.model", () => ({
  findOne: jest.fn(async ({ userId }) => mockGNs.get(String(userId)) || null),
  findById: jest.fn(async (id) => [...mockGNs.values()].find((gn) => String(gn._id) === String(id)) || null),
}));

jest.mock("../models/GNDivision.model", () => ({}));

jest.mock("../middlewares/auth.middleware", () => ({
  protect: (req, res, next) => {
    const userId = req.headers.authorization?.replace(/^Bearer\s+/, "");
    const user = mockUsers.get(userId);
    if (!user) return res.status(401).json({ success: false, message: "Unauthorized" });
    req.user = { _id: user._id, role: user.role };
    next();
  },
  authorize: (...roles) => (req, res, next) => roles.includes(req.user.role)
    ? next()
    : res.status(403).json({ success: false, message: "Forbidden" }),
}));

const fs = require("fs");
const path = require("path");
const express = require("express");
const request = require("supertest");
const { decryptBuffer } = require("../services/documentEncryption.service");
const { migrateDocumentFiles } = require("../services/documentMigration.service");
const { APPLICANT_NIC_LABEL } = require("../utils/applicantNic");

let app;
const officer = { _id: "upload-test-officer" };
const officerUser = { _id: "upload-test-officer-user", role: "gn" };
const uploadedPaths = new Set();
const uploadDirectory = path.resolve(__dirname, "../../uploads/documents");
const tokenFor = (user) => user._id;

const createCitizen = (suffix) => {
  const user = {
    _id: `upload-user-${suffix}`,
    email: `upload-${suffix}@example.test`,
    role: "citizen",
  };
  const citizen = {
    _id: `upload-citizen-${suffix}`,
    userId: user._id,
    fullName: `Synthetic Citizen ${suffix}`,
    nic: `SYNTHETIC-${suffix}`,
    save: async function save() {},
  };
  mockUsers.set(user._id, user);
  mockCitizens.set(user._id, citizen);
  return { user, citizen, token: tokenFor(user) };
};

const createOfficer = (suffix) => {
  const user = { _id: `upload-gn-user-${suffix}`, role: "gn" };
  const gn = { _id: `upload-gn-${suffix}`, userId: user._id };
  mockUsers.set(user._id, user);
  mockGNs.set(user._id, gn);
  return { user, gn, token: tokenFor(user) };
};

const createDocument = (citizen, fieldName, documentType = "other", uploadedFiles = []) => {
  const doc = {
    _id: `upload-document-${++mockDocumentSequence}`,
    citizenId: citizen._id,
    gnId: officer._id,
    documentType,
    status: "draft",
    checklist: [{ item: fieldName, required: true, submitted: false }],
    uploadedFiles,
    save: async function save() {
      for (const file of this.uploadedFiles) {
        if (!file._id) file._id = `upload-file-${++mockDocumentSequence}`;
      }
    },
    toObject() {
      return {
        _id: this._id,
        citizenId: this.citizenId,
        gnId: this.gnId,
        documentType: this.documentType,
        status: this.status,
        checklist: this.checklist.map((item) => ({ ...item })),
        uploadedFiles: this.uploadedFiles.map((file) => {
          const { fileHash: _fileHash, ...publicFile } = file;
          return { ...publicFile, aiValidation: file.aiValidation ? { ...file.aiValidation } : undefined };
        }),
        createdAt: new Date(),
      };
    },
  };
  mockDocuments.set(doc._id, doc);
  return doc;
};

const upload = async ({ actor, document, fieldName, bytes, slotIndex, filename }) => {
  const previousFiles = new Set(document.uploadedFiles);
  let call = request(app)
    .post("/api/documents/upload-validate")
    .set("Authorization", `Bearer ${actor.token}`)
    .field("documentId", String(document._id))
    .field("fieldName", fieldName);
  if (slotIndex !== undefined) call = call.field("slotIndex", String(slotIndex));
  const response = await call.attach("documentFile", Buffer.from(bytes), {
    filename: filename || `synthetic-${Date.now()}.png`,
    contentType: "image/png",
  });
  if (response.status === 200) {
    const savedFile = document.uploadedFiles.find((file) =>
      !previousFiles.has(file) && file.fieldName === fieldName && (slotIndex === undefined || file.slotIndex === slotIndex)
    );
    if (savedFile?.fileUrl) uploadedPaths.add(savedFile.fileUrl);
  }
  return response;
};
const uploadApplicantNic = (actor, document, bytes = "synthetic-valid-nic") =>
  upload({ actor, document, fieldName: document.checklist.find(item => /\bnic\b|national id card/i.test(item.item))?.item || APPLICANT_NIC_LABEL, bytes });

beforeAll(async () => {
  fs.mkdirSync(uploadDirectory, { recursive: true });
  mockUsers.set(officerUser._id, officerUser);
  mockGNs.set(officerUser._id, { ...officer, userId: officerUser._id });
  app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.io = { to: () => ({ emit: () => {} }) };
    next();
  });
  app.use("/api/documents", require("../routes/document.routes"));
});

afterEach(async () => {
  mockDocuments.clear();
  mockIdentityClaims.clear();
  mockCitizens.clear();
  mockUsers.clear();
  mockUsers.set(officerUser._id, officerUser);
  mockGNs.clear();
  mockGNs.set(officerUser._id, { ...officer, userId: officerUser._id });
  for (const filePath of uploadedPaths) {
    try { fs.unlinkSync(filePath); } catch (_err) { /* already removed on replacement/rejection */ }
  }
  uploadedPaths.clear();
});

afterAll(async () => {
  // Uploads are cleaned after each test; no external database/process is used.
});

test("uncertain NIC type recognition saves the file for officer review", async () => {
  const actor = await createCitizen("type-check");
  const fieldName = "National ID Card";
  const document = await createDocument(actor.citizen, fieldName);

  const wrong = await upload({ actor, document, fieldName, bytes: "unrelated-photo-selfie" });
  expect(wrong.status).toBe(200);
  expect(wrong.body.data.validationResult.requiresManualReview).toBe(true);
  expect(wrong.body.data.validationResult.isValid).toBeNull();
  expect(wrong.body.data.validationResult.documentTypeMatch).toBeNull();
  expect(require('../utils/applicationReview').missingReviewDocuments(document, actor.citizen)).toEqual([]);

  const differentDocument = await upload({ actor, document, fieldName, bytes: "wrong-document-birth-certificate" });
  expect(differentDocument.status).toBe(200);
  expect(differentDocument.body.data.validationResult.isValid).toBeNull();

  const visionGuess = await upload({ actor, document, fieldName, bytes: "vision-wrong-type" });
  expect(visionGuess.status).toBe(200);
  expect(visionGuess.body.data.validationResult.isValid).toBeNull();
  expect(visionGuess.body.data.validationResult.summary).toMatch(/officer review/i);

  const valid = await upload({ actor, document, fieldName, bytes: "synthetic-valid-nic" });
  expect(valid.body.data.validationResult.isValid).toBe(true);
  expect(valid.body.data.file.fileHash).toBeUndefined();
  expect(valid.body.data.file.fileUrl).toBeUndefined();
  expect(valid.body.data.file.encryption).toBeUndefined();

  const unreadable = await upload({ actor, document, fieldName, bytes: "unreadable" });
  expect(unreadable.body.data.validationResult.isValid).toBeNull();

  const unavailable = await upload({ actor, document, fieldName, bytes: "ocr-unavailable" });
  expect(unavailable.body.data.validationResult.isValid).toBeNull();

  const aiUnavailable = await upload({ actor, document, fieldName, bytes: "ai-unavailable" });
  expect(aiUnavailable.body.data.validationResult.isValid).toBeNull();

  const ocrUnknown = await upload({ actor, document, fieldName, bytes: "ocr-unknown" });
  expect(ocrUnknown.body.data.validationResult.documentTypeMatch).toBeNull();
  expect(ocrUnknown.body.data.validationResult.isValid).toBeNull();

  const visionWrong = await upload({ actor, document, fieldName, bytes: "vision-wrong-type" });
  expect(visionWrong.body.data.validationResult.documentTypeMatch).toBe(true);
  expect(visionWrong.body.data.validationResult.isValid).toBeNull();
});

test("the same NIC image is rejected for another citizen, while same-account retries remain valid", async () => {
  const accountA = await createCitizen("duplicate-a");
  const fieldName = "National ID Card";
  const firstDocument = await createDocument(accountA.citizen, fieldName);
  const sameAccountRetryDocument = await createDocument(accountA.citizen, fieldName);
  const fileBytes = "synthetic-shared-id-file";

  const first = await upload({ actor: accountA, document: firstDocument, fieldName, bytes: fileBytes });
  expect(first.body.data.validationResult.isValid).toBe(true);
  const retry = await upload({ actor: accountA, document: sameAccountRetryDocument, fieldName, bytes: fileBytes });
  expect(retry.body.data.validationResult.isValid).toBe(true);

  const accountB = await createCitizen("duplicate-b");
  const secondDocument = await createDocument(accountB.citizen, fieldName);
  const duplicate = await upload({ actor: accountB, document: secondDocument, fieldName, bytes: fileBytes });
  expect(duplicate.status).toBe(409);
  expect(duplicate.body.message).toMatch(/already attached to another citizen account/i);
  expect(secondDocument.uploadedFiles).toHaveLength(0);
  expect(JSON.stringify(duplicate.body)).not.toContain(accountA.user.email);
  expect(JSON.stringify(duplicate.body)).not.toContain(accountA.citizen.fullName);
  const duplicateSubmitted = await request(app).patch(`/api/documents/${secondDocument._id}/submit`)
    .set("Authorization", `Bearer ${accountB.token}`);
  expect(duplicateSubmitted.status).toBe(409);

  const photoRequirement = "Two passport-size photographs";
  const accountAPhotoDocument = await createDocument(accountA.citizen, photoRequirement);
  const accountBPhotoDocument = await createDocument(accountB.citizen, photoRequirement);
  const samePhoto = "synthetic-cross-account-passport-photo";
  await upload({ actor: accountA, document: accountAPhotoDocument, fieldName: photoRequirement, slotIndex: 0, bytes: samePhoto });
  const duplicatePhoto = await upload({ actor: accountB, document: accountBPhotoDocument, fieldName: photoRequirement, slotIndex: 0, bytes: samePhoto });
  expect(duplicatePhoto.body.data.validationResult.duplicateMatch).toBe(true);
  expect(duplicatePhoto.body.data.validationResult.isValid).toBeNull();
});

test("simultaneous citizens cannot both claim the same NIC image", async () => {
  const firstCitizen = await createCitizen("race-first");
  const secondCitizen = await createCitizen("race-second");
  const firstDocument = await createDocument(firstCitizen.citizen, "National ID Card");
  const secondDocument = await createDocument(secondCitizen.citizen, "National ID Card");
  const [first, second] = await Promise.all([
    upload({ actor: firstCitizen, document: firstDocument, fieldName: "National ID Card", bytes: "same-synthetic-race-card" }),
    upload({ actor: secondCitizen, document: secondDocument, fieldName: "National ID Card", bytes: "same-synthetic-race-card" }),
  ]);
  expect([first.status, second.status].sort()).toEqual([200, 409]);
  expect(firstDocument.uploadedFiles.length + secondDocument.uploadedFiles.length).toBe(1);
});

test("resubmitting a NIC image already claimed by another citizen is rejected", async () => {
  const firstCitizen = await createCitizen("resubmit-owner");
  const secondCitizen = await createCitizen("resubmit-other");
  const firstDocument = await createDocument(firstCitizen.citizen, "National ID Card");
  const secondDocument = await createDocument(secondCitizen.citizen, "National ID Card");
  await upload({ actor: firstCitizen, document: firstDocument, fieldName: "National ID Card", bytes: "first-card" });
  await upload({ actor: secondCitizen, document: secondDocument, fieldName: "National ID Card", bytes: "second-card" });
  const secondFile = secondDocument.uploadedFiles[0];
  const oldPath = secondFile.fileUrl;
  secondFile.rejectionReason = "Please replace this image";
  secondDocument.status = "rejected";
  const response = await request(app)
    .post(`/api/documents/${secondDocument._id}/files/${secondFile._id}/resubmit`)
    .set("Authorization", `Bearer ${secondCitizen.token}`)
    .attach("documentFile", Buffer.from("first-card"), { filename: "synthetic-card.png", contentType: "image/png" });
  expect(response.status).toBe(409);
  expect(secondFile.fileUrl).toBe(oldPath);
  expect(secondDocument.status).toBe("rejected");
});

test("unavailable historical bytes are reported and prevent an automatic validation pass", async () => {
  const oldCitizen = await createCitizen("legacy");
  createDocument(oldCitizen.citizen, "National ID Card", "other", [
    { fieldName: "National ID Card", fileUrl: "uploads/documents/missing-historical-file.png" },
  ]);

  const currentCitizen = await createCitizen("legacy-check");
  const document = await createDocument(currentCitizen.citizen, "National ID Card");
  const response = await upload({ actor: currentCitizen, document, fieldName: "National ID Card", bytes: "different-synthetic-id" });

  expect(response.body.data.validationResult.duplicateCheck.status).toBe("unchecked");
  expect(response.body.data.validationResult.duplicateCheck.uncheckedHistoricalUploads).toBeGreaterThan(0);
  expect(response.body.data.validationResult.isValid).toBeNull();
});

test("two-photo checklist requires distinct slots, persists both, allows replacement, and rejects a third", async () => {
  const actor = await createCitizen("photos");
  const fieldName = "Two passport-size photographs";
  const document = await createDocument(actor.citizen, fieldName);

  const first = await upload({ actor, document, fieldName, slotIndex: 0, bytes: "synthetic-passport-photo-one", filename: "photo-one.png" });
  expect(first.status).toBe(200);

  const afterOne = await request(app)
    .get("/api/documents/mine")
    .set("Authorization", `Bearer ${actor.token}`);
  expect(afterOne.body.data[0].checklist[0].submitted).toBe(false);
  const incompleteSubmit = await request(app)
    .patch(`/api/documents/${document._id}/submit`)
    .set("Authorization", `Bearer ${actor.token}`);
  expect(incompleteSubmit.status).toBe(409);
  expect(incompleteSubmit.body.message).toMatch(/own NIC/i);
  await uploadApplicantNic(actor, document);
  const withNicSubmit = await request(app).patch(`/api/documents/${document._id}/submit`).set("Authorization", `Bearer ${actor.token}`);
  expect(withNicSubmit.status).toBe(200);
  expect(document.status).toBe("submitted");

  const duplicate = await upload({ actor, document, fieldName, slotIndex: 1, bytes: "synthetic-passport-photo-one", filename: "duplicate-photo.png" });
  expect(duplicate.status).toBe(400);

  const second = await upload({ actor, document, fieldName, slotIndex: 1, bytes: "synthetic-passport-photo-two", filename: "photo-two.png" });
  expect(second.status).toBe(200);
  const beforeReplacePath = document.uploadedFiles.find((file) => file.slotIndex === 1).fileUrl;

  const afterTwo = await request(app)
    .get("/api/documents/mine")
    .set("Authorization", `Bearer ${actor.token}`);
  expect(afterTwo.body.data[0].checklist.find(item => item.item === fieldName).submitted).toBe(true);
  expect(afterTwo.body.data[0].uploadedFiles).toHaveLength(3);
  expect(afterTwo.body.data[0].uploadedFiles.filter(file => file.fieldName === fieldName).map((file) => file.slotIndex).sort()).toEqual([0, 1]);
  expect(afterTwo.body.data[0].uploadedFiles.map((file) => file.fileName)).toEqual(expect.arrayContaining(["photo-one.png", "photo-two.png"]));
  expect(document.uploadedFiles[0].encryption.nonce).not.toBe(document.uploadedFiles[1].encryption.nonce);

  const replaceFirst = await upload({ actor, document, fieldName, slotIndex: 0, bytes: "synthetic-replacement-photo", filename: "photo-one-replaced.png" });
  expect(replaceFirst.status).toBe(200);
  const tooMany = await upload({ actor, document, fieldName, slotIndex: 2, bytes: "synthetic-third-photo", filename: "photo-three.png" });
  expect(tooMany.status).toBe(400);

  const afterReplace = await request(app)
    .get("/api/documents/mine")
    .set("Authorization", `Bearer ${actor.token}`);
  const savedFiles = afterReplace.body.data[0].uploadedFiles;
  expect(savedFiles).toHaveLength(3);
  expect(savedFiles.find((file) => file.slotIndex === 0).fileName).toBe("photo-one-replaced.png");
  expect(savedFiles.find((file) => file.slotIndex === 1).fileName).toBe("photo-two.png");
  expect(fs.existsSync(beforeReplacePath)).toBe(true);

  const submitted = await request(app)
    .patch(`/api/documents/${document._id}/submit`)
    .set("Authorization", `Bearer ${actor.token}`);
  expect(submitted.status).toBe(400); // already submitted above
});

test("ordinary single-file checklist item remains one upload", async () => {
  const actor = await createCitizen("single");
  const fieldName = "Completed application form";
  const document = await createDocument(actor.citizen, fieldName);

  const response = await upload({ actor, document, fieldName, bytes: "synthetic-completed-form" });
  expect(response.status).toBe(200);
  expect(response.body.data.file.slotIndex).toBeUndefined();

  await uploadApplicantNic(actor, document);
  const submitted = await request(app)
    .patch(`/api/documents/${document._id}/submit`)
    .set("Authorization", `Bearer ${actor.token}`);
  expect(submitted.status).toBe(200);
});

test("a wrong optional supporting document is flagged as not validated", async () => {
  const actor = createCitizen("wrong-support");
  const document = createDocument(actor.citizen, "Address proof");
  document.checklist[0].required = false;
  const response = await upload({ actor, document, fieldName: "Address proof", bytes: "wrong-document-birth-certificate" });
  expect(response.status).toBe(200);
  expect(response.body.data.validationResult.isValid).toBe(false);
  expect(response.body.data.validationResult.documentTypeMatch).toBe(false);
  expect(response.body.data.validationResult.summary).toMatch(/does not appear to match/i);
});

test("an application requires the applicant NIC and can be approved without supporting files", async () => {
  const actor = createCitizen("zero-uploads");
  actor.citizen.nic = "991234567V";
  const document = createDocument(actor.citizen, "Address proof");

  const submitted = await request(app).patch(`/api/documents/${document._id}/submit`)
    .set("Authorization", `Bearer ${actor.token}`);
  expect(submitted.status).toBe(409);
  expect(submitted.body.message).toMatch(/own NIC/i);
  expect((await uploadApplicantNic(actor, document)).status).toBe(200);
  const afterNic = await request(app).patch(`/api/documents/${document._id}/submit`).set("Authorization", `Bearer ${actor.token}`);
  expect(afterNic.status).toBe(200);
  expect(afterNic.body.data.nicVerification.status).toBe("pending");
  expect(afterNic.body.data.missingReviewDocuments).toEqual(["Address proof"]);

  const beforeIdentity = await request(app).patch(`/api/documents/${document._id}/review`)
    .set("Authorization", `Bearer ${officerUser._id}`).send({ status: "approved" });
  expect(beforeIdentity.status).toBe(409);
  expect(beforeIdentity.body.message).toMatch(/NIC verification pending/);

  const verified = await request(app).patch(`/api/documents/${document._id}/verify-nic`)
    .set("Authorization", `Bearer ${officerUser._id}`).send({ confirmed: true });
  expect(verified.status).toBe(200);
  expect(verified.body.data.status).toBe("verified");

  const approved = await request(app).patch(`/api/documents/${document._id}/review`)
    .set("Authorization", `Bearer ${officerUser._id}`).send({ status: "approved" });
  expect(approved.status).toBe(200);
  expect(document.status).toBe("approved");
});

test("optional uploads can be included before submission", async () => {
  const actor = createCitizen("optional-upload");
  const document = createDocument(actor.citizen, "Address proof");
  document.checklist[0].required = false;
  const uploaded = await upload({ actor, document, fieldName: "Address proof", bytes: "synthetic-optional-proof" });
  expect(uploaded.status).toBe(200);
  expect((await uploadApplicantNic(actor, document)).status).toBe(200);
  const submitted = await request(app).patch(`/api/documents/${document._id}/submit`)
    .set("Authorization", `Bearer ${actor.token}`);
  expect(submitted.status).toBe(200);
  expect(submitted.body.data.uploadedFiles).toHaveLength(2);
});

test("a different citizen's NIC cannot be approved without officer identity confirmation", async () => {
  const actor = createCitizen("foreign-card");
  actor.citizen.nic = "991234567V";
  const other = createCitizen("other-card-owner");
  other.citizen.nic = "200012345678";
  const document = createDocument(actor.citizen, "National ID Card");
  const uploaded = await upload({ actor, document, fieldName: "National ID Card", bytes: "foreign-nic" });
  expect(uploaded.status).toBe(200);
  expect(uploaded.body.data.validationResult.requiresManualReview).toBe(true);

  const submitted = await request(app).patch(`/api/documents/${document._id}/submit`)
    .set("Authorization", `Bearer ${actor.token}`);
  expect(submitted.status).toBe(200);
  expect(submitted.body.data.nicVerification.status).toBe("pending");

  const approved = await request(app).patch(`/api/documents/${document._id}/review`)
    .set("Authorization", `Bearer ${officerUser._id}`).send({ status: "approved" });
  expect(approved.status).toBe(409);
  expect(document.status).toBe("submitted");
});

test("officer can clear a false OCR number mismatch after checking the original NIC", async () => {
  const actor = createCitizen("ocr-misread");
  actor.citizen.nic = "991234567V";
  const document = createDocument(actor.citizen, "National ID Card");
  expect((await upload({ actor, document, fieldName: "National ID Card", bytes: "foreign-nic" })).status).toBe(200);
  expect((await request(app).patch(`/api/documents/${document._id}/submit`)
    .set("Authorization", `Bearer ${actor.token}`)).status).toBe(200);
  const verified = await request(app).patch(`/api/documents/${document._id}/verify-nic`)
    .set("Authorization", `Bearer ${officerUser._id}`).send({ confirmed: true });
  expect(verified.status).toBe(200);
  expect(verified.body.data.status).toBe("verified");
  const approved = await request(app).patch(`/api/documents/${document._id}/review`)
    .set("Authorization", `Bearer ${officerUser._id}`).send({ status: "approved" });
  expect(approved.status).toBe(200);
});

test("an OCR name concern does not reject a genuine NIC image", async () => {
  const actor = createCitizen("name-match");
  const document = createDocument(actor.citizen, "National ID Card");
  const foreignName = await upload({ actor, document, fieldName: "National ID Card", bytes: "labelled-foreign-name" });
  expect(foreignName.status).toBe(200);
  expect(foreignName.body.data.validationResult.requiresManualReview).toBe(true);
  const ownName = await upload({ actor, document, fieldName: "National ID Card", bytes: "labelled-own-name" });
  expect(ownName.status).toBe(200);
  const submitted = await request(app).patch(`/api/documents/${document._id}/submit`)
    .set("Authorization", `Bearer ${actor.token}`);
  expect(submitted.status).toBe(200);
});

test("a previously confirmed NIC still needs an upload on a new application", async () => {
  const actor = createCitizen("verified-on-file");
  actor.citizen.nic = "991234567V";
  const first = createDocument(actor.citizen, "Address proof");
  await uploadApplicantNic(actor, first);
  await request(app).patch(`/api/documents/${first._id}/submit`)
    .set("Authorization", `Bearer ${actor.token}`);
  const verified = await request(app).patch(`/api/documents/${first._id}/verify-nic`)
    .set("Authorization", `Bearer ${officerUser._id}`).send({ confirmed: true });
  expect(verified.status).toBe(200);

  const later = createDocument(actor.citizen, "National ID Card");
  const submitted = await request(app).patch(`/api/documents/${later._id}/submit`)
    .set("Authorization", `Bearer ${actor.token}`);
  expect(submitted.status).toBe(409);
  await uploadApplicantNic(actor, later);
  const withNic = await request(app).patch(`/api/documents/${later._id}/submit`).set("Authorization", `Bearer ${actor.token}`);
  expect(withNic.status).toBe(200);
  expect(withNic.body.data.nicVerification.status).toBe("verified");
  expect(withNic.body.data.missingReviewDocuments).toEqual([]);
  const approved = await request(app).patch(`/api/documents/${later._id}/review`)
    .set("Authorization", `Bearer ${officerUser._id}`).send({ status: "approved" });
  expect(approved.status).toBe(200);
});

test("OCR recognizes national ID checklist label variants", () => {
  const { deriveExpectedType } = jest.requireActual("../services/ocrVerification.service");
  expect(deriveExpectedType("National ID Card")).toBe("nic");
  expect(deriveExpectedType("National Identity Card (NIC)")).toBe("nic");
});

test("encrypted bytes are private and only the owner and assigned GN can preview them", async () => {
  const actor = await createCitizen("encrypted-owner");
  const fieldName = "National ID Card";
  const document = await createDocument(actor.citizen, fieldName);
  const plaintext = Buffer.from("synthetic-approved-local-document-content");
  const response = await upload({ actor, document, fieldName, bytes: plaintext, filename: "synthetic-id.png" });
  expect(response.status).toBe(200);

  const file = document.uploadedFiles[0];
  const ciphertext = fs.readFileSync(file.fileUrl);
  expect(ciphertext).not.toEqual(plaintext);
  expect(decryptBuffer(ciphertext, file.encryption)).toEqual(plaintext);
  expect(file.encryption.algorithm).toBe("aes-256-gcm");
  expect(Buffer.from(file.encryption.nonce, "base64")).toHaveLength(12);
  expect(Buffer.from(file.encryption.authenticationTag, "base64")).toHaveLength(16);
  expect(file.encryption.keyVersion).toBe("test-v1");

  const listed = await request(app)
    .get("/api/documents/mine")
    .set("Authorization", `Bearer ${actor.token}`);
  expect(listed.status).toBe(200);
  expect(listed.body.data[0].uploadedFiles[0].fileUrl).toBeUndefined();
  expect(listed.body.data[0].uploadedFiles[0].fileHash).toBeUndefined();
  expect(listed.body.data[0].uploadedFiles[0].encryption).toBeUndefined();

  const fileId = String(file._id);
  const ownerPreview = await request(app)
    .get(`/api/documents/${document._id}/files/${fileId}/download?disposition=inline`)
    .set("Authorization", `Bearer ${actor.token}`);
  expect(ownerPreview.status).toBe(200);
  expect(ownerPreview.headers["content-disposition"]).toMatch(/^inline/);
  expect(ownerPreview.body).toEqual(plaintext);

  const unrelatedCitizen = await createCitizen("encrypted-unrelated-citizen");
  const deniedCitizen = await request(app)
    .get(`/api/documents/${document._id}/files/${fileId}/download`)
    .set("Authorization", `Bearer ${unrelatedCitizen.token}`);
  expect(deniedCitizen.status).toBe(403);

  const gnPreview = await request(app)
    .get(`/api/documents/${document._id}/files/${fileId}/download?disposition=inline`)
    .set("Authorization", `Bearer ${tokenFor(officerUser)}`);
  expect(gnPreview.status).toBe(200);
  expect(gnPreview.body).toEqual(plaintext);

  const unrelatedOfficer = createOfficer("unrelated-reader");
  const deniedOfficer = await request(app)
    .get(`/api/documents/${document._id}/files/${fileId}/download`)
    .set("Authorization", `Bearer ${unrelatedOfficer.token}`);
  expect(deniedOfficer.status).toBe(403);
});

test("ciphertext and authentication-tag tampering fail without returning plaintext", async () => {
  const actor = await createCitizen("tamper-check");
  const fieldName = "National ID Card";
  const document = await createDocument(actor.citizen, fieldName);
  const plaintext = Buffer.from("synthetic-integrity-check");
  await upload({ actor, document, fieldName, bytes: plaintext });
  const file = document.uploadedFiles[0];
  const originalCiphertext = fs.readFileSync(file.fileUrl);
  const fileEndpoint = `/api/documents/${document._id}/files/${file._id}/download`;

  const modifiedCiphertext = Buffer.from(originalCiphertext);
  modifiedCiphertext[0] ^= 0x01;
  fs.writeFileSync(file.fileUrl, modifiedCiphertext);
  const damagedFileResponse = await request(app).get(fileEndpoint).set("Authorization", `Bearer ${actor.token}`);
  expect(damagedFileResponse.status).toBe(422);
  expect(damagedFileResponse.text).not.toContain(plaintext.toString());

  fs.writeFileSync(file.fileUrl, originalCiphertext);
  const originalTag = file.encryption.authenticationTag;
  file.encryption.authenticationTag = Buffer.alloc(16, 0).toString("base64");
  const damagedTagResponse = await request(app).get(fileEndpoint).set("Authorization", `Bearer ${actor.token}`);
  expect(damagedTagResponse.status).toBe(422);
  expect(damagedTagResponse.text).not.toContain(plaintext.toString());
  file.encryption.authenticationTag = originalTag;
});

test("rejected-file resubmission encrypts the replacement and returns to officer review", async () => {
  const actor = await createCitizen("encrypted-resubmit");
  const fieldName = "National ID Card";
  const document = await createDocument(actor.citizen, fieldName);
  await upload({ actor, document, fieldName, bytes: "synthetic-original-id" });
  const file = document.uploadedFiles[0];
  const oldPath = file.fileUrl;
  file.rejectionReason = "Please provide a clearer copy.";
  document.status = "rejected";

  const replacementBytes = Buffer.from("synthetic-resubmitted-id");
  const response = await request(app)
    .post(`/api/documents/${document._id}/files/${file._id}/resubmit`)
    .set("Authorization", `Bearer ${actor.token}`)
    .attach("documentFile", replacementBytes, { filename: "synthetic-resubmitted.png", contentType: "image/png" });

  expect(response.status).toBe(200);
  expect(response.body.data.documentStatus).toBe("under_review");
  expect(response.body.data.file.fileUrl).toBeUndefined();
  expect(file.fileUrl).not.toBe(oldPath);
  expect(fs.existsSync(oldPath)).toBe(false);
  expect(decryptBuffer(fs.readFileSync(file.fileUrl), file.encryption)).toEqual(replacementBytes);
  uploadedPaths.add(file.fileUrl);
});

test("encryption migration verifies and switches a local synthetic copy idempotently", async () => {
  const testDirectory = fs.mkdtempSync(path.join(require("os").tmpdir(), "gn-migration-test-"));
  try {
    const sourcePath = path.join(testDirectory, "legacy-synthetic.png");
    const syntheticBytes = Buffer.from("synthetic-legacy-document-only");
    fs.writeFileSync(sourcePath, syntheticBytes, { mode: 0o600 });
    const legacyDocument = {
      uploadedFiles: [{ fieldName: "Synthetic requirement", fileUrl: sourcePath }],
      save: jest.fn(async () => {}),
    };

    const firstRun = await migrateDocumentFiles([legacyDocument], { storageDir: testDirectory });
    expect(firstRun.filesMigrated).toBe(1);
    expect(firstRun.legacyFilesRemaining).toBe(0);
    expect(fs.existsSync(sourcePath)).toBe(false);
    expect(legacyDocument.uploadedFiles[0].encryption.algorithm).toBe("aes-256-gcm");
    const encryptedPath = legacyDocument.uploadedFiles[0].fileUrl;
    expect(decryptBuffer(fs.readFileSync(encryptedPath), legacyDocument.uploadedFiles[0].encryption)).toEqual(syntheticBytes);

    const retry = await migrateDocumentFiles([legacyDocument], { storageDir: testDirectory });
    expect(retry.filesMigrated).toBe(0);
    expect(retry.encryptedFilesVerified).toBe(1);
    expect(retry.legacyFilesRemaining).toBe(0);
  } finally {
    fs.rmSync(testDirectory, { recursive: true, force: true });
  }
});

test("missing encryption configuration returns a clear error before accepting uploads", async () => {
  const actor = await createCitizen("missing-key");
  const document = await createDocument(actor.citizen, "National ID Card");
  const configuredKey = process.env.DOCUMENT_ENCRYPTION_KEY;
  delete process.env.DOCUMENT_ENCRYPTION_KEY;
  try {
    const response = await request(app)
      .post("/api/documents/upload-validate")
      .set("Authorization", `Bearer ${actor.token}`)
      .field("documentId", String(document._id))
      .field("fieldName", "National ID Card");
    expect(response.status).toBe(503);
    expect(response.body.code).toBe("DOCUMENT_ENCRYPTION_CONFIG");
    expect(response.body.message).toMatch(/DOCUMENT_ENCRYPTION_KEY/);
  } finally {
    process.env.DOCUMENT_ENCRYPTION_KEY = configuredKey;
  }

  const validKey = process.env.DOCUMENT_ENCRYPTION_KEY;
  process.env.DOCUMENT_ENCRYPTION_KEY = "not-a-32-byte-base64-key";
  try {
    const invalidKeyResponse = await request(app)
      .post("/api/documents/upload-validate")
      .set("Authorization", `Bearer ${actor.token}`)
      .field("documentId", String(document._id))
      .field("fieldName", "National ID Card");
    expect(invalidKeyResponse.status).toBe(503);
    expect(invalidKeyResponse.body.code).toBe("DOCUMENT_ENCRYPTION_CONFIG");
    expect(invalidKeyResponse.body.message).toMatch(/base64-encoded 32-byte key/i);
  } finally {
    process.env.DOCUMENT_ENCRYPTION_KEY = validKey;
  }
});
