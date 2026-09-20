# GovPortal LK — Frontend

**Civic Sentinel Gateway** — React frontend for the Grama Niladhari Smart Services System.

---

## Project Structure

```
src/
├── context/
│   └── AuthContext.js         # Global auth state (JWT + role management)
├── services/
│   └── api.js                 # Axios client wired to all backend endpoints
├── components/
│   ├── Sidebar.js             # Role-aware navigation sidebar
│   └── Topbar.js              # Top navigation bar
├── pages/
│   ├── LoginPage.js           # Civic Sentinel Gateway login (role selector)
│   ├── RegisterPage.js        # 4-step citizen registration form
│   ├── OTPVerifyPage.js       # 6-digit OTP verification
│   ├── RegistrationSuccessPage.js  # Animated success screen
│   ├── citizen/
│   │   ├── CitizenDashboard.js     # Service cards, stats, recent activity
│   │   └── ApplyServicePage.js     # 4-step application with AI doc validation
│   ├── officer/
│   │   └── OfficerDashboard.js     # Appointment queue, document reviews
│   └── admin/
│       └── AdminDashboard.js       # District heatmap, system alerts, audit log
├── index.css                  # Full GovPortal LK design system (CSS variables)
├── App.js                     # React Router — all routes + Protected wrappers
└── index.js                   # React entry point
```

---

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Set up environment
```bash
cp .env.example .env
# Edit .env — set REACT_APP_API_URL to your backend URL
```

### 3. Start the development server
```bash
npm start
# Runs on http://localhost:3000
```

> Make sure the backend (`gn-system-backend`) is running on port 5000 first.

---

## Design System

This frontend uses the **GovPortal LK Design System** defined in `src/index.css`.

| Token | Value | Usage |
|-------|-------|-------|
| `--primary` | `#000d29` | Primary headings, nav |
| `--primary-container` | `#0d2348` | Buttons, sidebar bg |
| `--secondary-container` | `#fe7033` | CTA buttons, active states |
| `--font-display` | Barlow Condensed | Bold headings |
| `--font-body` | Public Sans | Body copy, forms |

---

## Pages & Routes

| Route | Page | Role |
|-------|------|------|
| `/login` | Login (role selector) | Public |
| `/register` | 4-step registration | Public |
| `/verify-otp` | OTP verification | Public |
| `/register/success` | Registration success | Public |
| `/citizen/dashboard` | Citizen home + services | Citizen |
| `/citizen/apply/:type` | Apply for service | Citizen |
| `/officer/dashboard` | GN officer queue | GN Officer |
| `/admin/dashboard` | System oversight | Admin |

---

## Backend API Endpoints Used

```
POST   /api/auth/register/citizen
POST   /api/auth/login
POST   /api/auth/verify-otp
POST   /api/auth/refresh
POST   /api/auth/logout

GET    /api/citizen/profile
PATCH  /api/citizen/profile

GET    /api/documents/checklist/:type
GET    /api/documents/mine
POST   /api/documents
POST   /api/documents/upload-validate    ← AI validation (Anthropic)

GET    /api/appointments/slots
POST   /api/appointments
GET    /api/appointments/mine
DELETE /api/appointments/:id
GET    /api/appointments/gn
POST   /api/appointments/sign

GET    /api/queue/:gnId
POST   /api/broadcast
GET    /api/gn
```

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | React 18 |
| Routing | React Router v6 |
| HTTP | Axios (auto token refresh) |
| Auth | JWT (access + refresh tokens) |
| Real-time | Socket.io client |
| Fonts | Public Sans + Barlow Condensed |
| Styling | Pure CSS custom properties (no Tailwind needed) |

---

## Available Services

| Key | Service | Fee | Processing |
|-----|---------|-----|-----------|
| `residence` | Certificate of Residence | LKR 250 | 3 days |
| `character` | Character Certificate | LKR 300 | 5 days |
| `income` | Income Certificate | LKR 200 | 5 days |
| `land` | Land Ownership Confirmation | LKR 500 | 7 days |
| `family` | Family Registration | LKR 400 | 10 days |
| `business` | Business Permit | LKR 750 | 14 days |

---

*© 2024 Democratic Socialist Republic of Sri Lanka — GovPortal LK*
