const swaggerJsdoc = require("swagger-jsdoc");

const definition = {
  openapi: "3.0.3",
  info: {
    title: "GN Smart Appointment & Document Management System API",
    version: "1.0.0",
    description:
      "REST API for the Grama Niladhari Smart Appointment & Document Management System. " +
      "Covers citizen/officer/admin auth, document applications with AI + OCR verification, " +
      "appointments, the virtual queue, broadcasts, QR check-in, admin analytics, and the citizen chatbot.",
  },
  servers: [
    {
      url: "http://localhost:{port}/api",
      description: "Local development server",
      variables: {
        port: { default: "5000" },
      },
    },
  ],
  tags: [
    { name: "Auth", description: "Registration, login, MFA/OTP verification, tokens" },
    { name: "Citizen", description: "Citizen's own profile" },
    { name: "GN", description: "Grama Niladhari officer directory, dashboard, workload, duty schedule, MFA" },
    { name: "Documents", description: "Document applications, uploads, AI/OCR validation, review, certificates" },
    { name: "Appointments", description: "Booking, slots, smart slot recommendation, status, reschedule, signing" },
    { name: "Queue", description: "Virtual (MongoDB-backed) queue join/status/call-next" },
    { name: "Broadcast", description: "Division-wide announcements from officers to citizens" },
    { name: "QR", description: "Appointment QR code generation and scan-based check-in" },
    { name: "Admin", description: "Admin overview, user management, reports, analytics, audit log" },
    { name: "Chatbot", description: "Citizen-facing AI assistant" },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
        description: "Access token returned by /auth/login or /auth/verify-otp. Send as `Authorization: Bearer <token>`.",
      },
    },
    schemas: {
      ApiError: {
        type: "object",
        properties: {
          success: { type: "boolean", example: false },
          message: { type: "string", example: "Something went wrong" },
        },
      },
      UserSummary: {
        type: "object",
        properties: {
          id: { type: "string", example: "665f1a2b3c4d5e6f7a8b9c0d" },
          email: { type: "string", format: "email" },
          role: { type: "string", enum: ["citizen", "gn", "admin"] },
        },
      },
      Citizen: {
        type: "object",
        properties: {
          _id: { type: "string" },
          userId: { type: "string" },
          fullName: { type: "string", example: "Nimal Perera" },
          nic: { type: "string", example: "991234567V" },
          phone: { type: "string", example: "0771234567" },
          address: { type: "string" },
          divisionId: { type: "string", example: "western" },
          gnId: { type: "string" },
          notificationPreferences: {
            type: "object",
            properties: { email: { type: "boolean", default: true } },
          },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
        },
      },
      DutyScheduleEntry: {
        type: "object",
        required: ["day", "start", "end"],
        properties: {
          day: {
            type: "string",
            enum: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"],
          },
          start: { type: "string", example: "09:00" },
          end: { type: "string", example: "17:00" },
          type: {
            type: "string",
            enum: ["office", "field", "leave", "meeting"],
            default: "office",
          },
        },
      },
      GN: {
        type: "object",
        properties: {
          _id: { type: "string" },
          userId: { type: "string" },
          name: { type: "string", example: "W.M. Silva" },
          gnCode: { type: "string", example: "COL-001" },
          divisionId: { type: "string", example: "western" },
          divisionName: { type: "string", example: "Colombo 01" },
          phone: { type: "string" },
          status: { type: "string", enum: ["available", "away", "offline"] },
          lastStatusChange: { type: "string", format: "date-time" },
          dutySchedule: {
            type: "array",
            items: { $ref: "#/components/schemas/DutyScheduleEntry" },
          },
        },
      },
      Workload: {
        type: "object",
        properties: {
          score: { type: "integer", example: 5 },
          appointmentsToday: { type: "integer", example: 3 },
          docsToVerify: { type: "integer", example: 2 },
          band: { type: "string", enum: ["LOW", "MED", "HIGH"] },
        },
      },
      ChecklistItem: {
        type: "object",
        properties: {
          item: { type: "string" },
          required: { type: "boolean" },
          submitted: { type: "boolean" },
        },
      },
      DocumentVerification: {
        type: "object",
        description: "Advisory-only OCR document-type + name-match result. Never blocks upload/submission.",
        properties: {
          expectedType: { type: "string", enum: ["nic", "birth_certificate", "other"] },
          detectedType: { type: "string", nullable: true, example: "nic" },
          typeMatch: { type: "boolean", nullable: true },
          extractedIdNumber: { type: "string", nullable: true, example: "991234567V" },
          nameMatch: {
            type: "object",
            properties: {
              score: { type: "number", nullable: true },
              flag: { type: "string", enum: ["match", "partial", "mismatch"], nullable: true },
            },
          },
          status: { type: "string", enum: ["checked", "unchecked"] },
          checkedAt: { type: "string", format: "date-time" },
        },
      },
      UploadedFile: {
        type: "object",
        properties: {
          fieldName: { type: "string", example: "nic_copy" },
          fileName: { type: "string" },
          mimeType: { type: "string", enum: ["image/jpeg", "image/png", "application/pdf"] },
          aiValidation: {
            type: "object",
            properties: {
              isValid: { type: "boolean" },
              confidence: { type: "number" },
              issues: { type: "array", items: { type: "string" } },
              checkedAt: { type: "string", format: "date-time" },
            },
          },
          authenticityFlag: { type: "string", enum: ["clear", "suspicious", "unchecked"] },
          authenticityReasons: { type: "array", items: { type: "string" } },
          documentVerification: { $ref: "#/components/schemas/DocumentVerification" },
        },
      },
      DocumentApplication: {
        type: "object",
        properties: {
          _id: { type: "string" },
          citizenId: { type: "string" },
          gnId: { type: "string" },
          appointmentId: { type: "string", nullable: true },
          documentType: { type: "string", example: "birth_certificate" },
          uploadedFiles: { type: "array", items: { $ref: "#/components/schemas/UploadedFile" } },
          checklist: { type: "array", items: { $ref: "#/components/schemas/ChecklistItem" } },
          status: {
            type: "string",
            enum: ["draft", "submitted", "under_review", "approved", "rejected"],
          },
          rejectionReason: { type: "string", nullable: true },
          approvedAt: { type: "string", format: "date-time", nullable: true },
          readiness: { type: "integer", example: 80, description: "0-100, computed on read" },
          band: { type: "string", enum: ["Ready", "Almost Ready", "Incomplete"], description: "Computed on read" },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
        },
      },
      Appointment: {
        type: "object",
        properties: {
          _id: { type: "string" },
          citizenId: { type: "string" },
          gnId: { type: "string" },
          documentType: {
            type: "string",
            enum: [
              "birth_certificate",
              "character_certificate",
              "income_certificate",
              "residence_certificate",
              "marriage_certificate",
              "death_certificate",
              "land_certificate",
              "other",
            ],
          },
          appointmentDate: { type: "string", format: "date-time" },
          timeSlot: { type: "string", example: "09:00 - 09:30" },
          status: {
            type: "string",
            enum: ["pending", "confirmed", "in_progress", "completed", "cancelled"],
          },
          qrCode: { type: "string", description: "Base64 data URL of the QR image" },
          qrToken: { type: "string" },
          notes: { type: "string", nullable: true },
          statusReason: { type: "string", nullable: true },
          inQueue: { type: "boolean" },
          queuePosition: { type: "integer", nullable: true },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
        },
      },
      SlotRecommendation: {
        type: "object",
        properties: {
          slot: { type: "string", example: "09:00 - 09:30" },
          score: { type: "number", example: 72 },
          breakdown: {
            type: "object",
            properties: {
              workloadScore: { type: "number" },
              readinessScore: { type: "number" },
              priorityScore: { type: "number" },
              earlinessScore: { type: "number" },
            },
          },
          reason: { type: "string", example: "officer has a light schedule that day; your documents are 80% ready; earliest available slot" },
        },
      },
      Broadcast: {
        type: "object",
        properties: {
          _id: { type: "string" },
          gnId: { type: "string" },
          divisionId: { type: "string" },
          title: { type: "string" },
          message: { type: "string" },
          type: { type: "string", example: "general" },
          recipientCount: { type: "integer" },
          expiresAt: { type: "string", format: "date-time", nullable: true },
          readBy: { type: "array", items: { type: "string" } },
          createdAt: { type: "string", format: "date-time" },
        },
      },
      AnalyticsSummary: {
        type: "object",
        properties: {
          requestStats: {
            type: "object",
            properties: {
              total: { type: "integer" },
              completed: { type: "integer" },
              pending: { type: "integer" },
              cancelled: { type: "integer" },
            },
          },
          avgProcessingTimePerService: {
            type: "array",
            items: {
              type: "object",
              properties: {
                documentType: { type: "string" },
                avgProcessingDays: { type: "number" },
                count: { type: "integer" },
              },
            },
          },
          mostRequestedServices: {
            type: "array",
            items: {
              type: "object",
              properties: { documentType: { type: "string" }, count: { type: "integer" } },
            },
          },
          requestsPerDivision: {
            type: "array",
            items: {
              type: "object",
              properties: { division: { type: "string" }, count: { type: "integer" } },
            },
          },
          docRejectionRate: { type: "number", example: 12.5 },
          docApproved: { type: "integer" },
          docRejected: { type: "integer" },
          cancellationRate: { type: "number", example: 8.3 },
          peakHours: {
            type: "array",
            items: {
              type: "object",
              properties: { hour: { type: "integer" }, count: { type: "integer" } },
            },
          },
        },
      },
    },
  },
  security: [{ bearerAuth: [] }],
};

const options = {
  definition,
  apis: ["./src/docs/*.docs.js"],
};

const swaggerSpec = swaggerJsdoc(options);

module.exports = swaggerSpec;
