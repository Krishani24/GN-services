# GN Services Frontend

A modern React frontend for the GN Services system - Smart Appointment & Document Management for Grama Niladhari Service.

## Features

- **Role-based Authentication**: Support for Citizens, GN Officers, and Administrators
- **Appointment Management**: Book, manage, and track appointments
- **Document Management**: Upload, verify, and manage documents
- **Queue Management**: Real-time queue status and management
- **Real-time Notifications**: Live updates and broadcasts
- **Responsive Design**: Mobile-friendly interface

## Tech Stack

- **React 18** - Modern React with hooks
- **React Router** - Client-side routing
- **Axios** - HTTP client for API calls
- **Context API** - State management
- **CSS Modules** - Component styling

## Project Structure

```
src/
├── api/                    # Axios API calls (connect to backend)
│   ├── axios.js           # Axios base config
│   ├── auth.api.js        # Authentication API
│   ├── citizen.api.js     # Citizen API
│   ├── gn.api.js          # GN Officer API
│   ├── appointment.api.js # Appointment API
│   ├── document.api.js    # Document API
│   ├── queue.api.js       # Queue API
│   ├── broadcast.api.js   # Broadcast API
│   └── qr.api.js          # QR Code API
├── assets/                # Images, icons
├── components/            # Reusable UI components
│   ├── common/           # Basic components (Button, Input, etc.)
│   ├── layout/           # Layout components (Sidebar, Navbar)
│   └── dashboard/        # Dashboard components (StatsCard, Chart)
├── layouts/               # Page layouts (Dashboard, Auth)
├── pages/                 # Main pages (route-based)
│   ├── auth/             # Authentication pages
│   ├── citizen/          # Citizen dashboard pages
│   ├── gn/               # GN Officer pages
│   ├── admin/            # Admin pages
│   └── shared/           # Shared pages (Notifications, 404)
├── routes/                # Route protection & routing
├── services/              # Business logic (optional)
├── store/                 # State management (Context/Redux)
├── utils/                 # Helper functions
├── hooks/                 # Custom hooks
├── constants/             # Static values (roles, URLs)
├── App.jsx
└── main.jsx
```

## Getting Started

### Prerequisites

- Node.js (v16 or higher)
- npm or yarn
- Running GN Services Backend (see backend README)

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd gn-system-frontend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Environment Setup**
   Create a `.env` file in the root directory:
   ```env
   REACT_APP_API_URL=http://localhost:5000/api
   ```

4. **Start the development server**
   ```bash
   npm start
   ```

5. **Open your browser**
   Navigate to `http://localhost:3000`

## Available Scripts

- `npm start` - Start development server
- `npm build` - Build for production
- `npm test` - Run tests
- `npm eject` - Eject from Create React App

## User Roles & Features

### Citizen
- Register/Login
- Book appointments
- Upload documents
- Check queue status
- View appointment history
- Receive notifications

### GN Officer
- Manage appointments
- Verify documents
- Manage queue
- Send broadcasts
- View statistics

### Administrator
- User management
- GN officer management
- System monitoring
- Broadcast management

## API Integration

The frontend connects to the GN Services backend API. Make sure the backend is running on `http://localhost:5000`.

### Key API Endpoints Used:
- `POST /api/auth/login` - User login
- `POST /api/auth/register/citizen` - Citizen registration
- `GET /api/appointments` - Get appointments
- `POST /api/appointments` - Create appointment
- `GET /api/documents` - Get documents
- `POST /api/documents/upload` - Upload document

## Development Guidelines

### Code Style
- Use functional components with hooks
- Follow React best practices
- Use meaningful component and variable names
- Keep components small and focused

### State Management
- Use Context API for global state
- Use local state for component-specific data
- Avoid prop drilling with proper context usage

### API Calls
- All API calls go through the `api/` directory
- Use axios interceptors for auth tokens
- Handle errors gracefully with user feedback

### Routing
- Protected routes based on user roles
- Lazy loading for better performance
- Proper redirect handling

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

This project is licensed under the MIT License.