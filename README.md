# QueueLess – Smart Clinic Queue Management System

QueueLess is a MERN stack-based clinic queue management application designed to simplify patient queue handling and reduce unnecessary waiting time in clinics.

The application allows patients to register, log in, explore available services, and generate queue tokens. Administrators can manage clinic services and control patient queues through an admin dashboard.

QueueLess aims to make clinic queue management more organized, transparent, and convenient for both patients and administrators.

## Problem Statement

In many clinics, patients have to wait in physical queues without knowing their current position or how many people are ahead of them.

This can lead to:
- Long and uncertain waiting times.
- Difficulty tracking patient queues.
- Manual queue management by clinic staff.
- Lack of real-time queue status information.

QueueLess addresses these problems by providing a digital token and queue management system.

## Features

### Patient Features
- Patient registration and login.
- View available clinic services.
- Generate queue tokens for available services.
- View current queue position and token status.
- Track queue progress.
- View token history (if implemented).

### Admin Features
- Secure admin login.
- Admin dashboard.
- Add, edit, and deactivate clinic services (if implemented).
- View service-wise patient queues.
- Call the next patient.
- Start and complete a patient's service.
- Skip or recall a patient (if implemented).

### General Features
- Role-based access control.
- JWT-based authentication.
- MongoDB database integration.
- Responsive user interface.

## Technology Stack

### Frontend
- React.js
- JavaScript
- HTML5
- CSS3
- Vite

### Backend
- Node.js
- Express.js

### Database
- MongoDB

### Authentication
- JSON Web Tokens (JWT)

### Development Tools
- Git and GitHub
- Visual Studio Code
- Postman (if used)

## Application Screenshots

### Home Page
![Home Page](screenshots/01-home.png)

### Login Page
![Login Page](screenshots/02-login.png)

### Registration Page
![Registration Page](screenshots/03-register.png)

### Patient Dashboard – Services
![Patient Services](screenshots/04-patient-services.png)

### Patient Dashboard – My Token
![Patient Token](screenshots/05-patient-token.png)

### Patient Dashboard – History
![Patient History](screenshots/06-patient-history.png)

### Admin Dashboard
![Admin Overview](screenshots/07-admin-overview.png)

### Admin Service Management
![Admin Services](screenshots/08-admin-services.png)

### Admin Live Queues
![Admin Queues](screenshots/09-admin-live-queues.png)


## Project Structure

```text
QueueLess/
│
├── client/
│   ├── public/
│   ├── src/
│   ├── package.json
│   └── vite.config.js
│
├── server/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── package.json
│   └── server.js
│
├── screenshots/
│
├── .gitignore
└── README.md
```

Note: Update this structure to match your actual project folders and filenames.

## Installation and Setup

### Prerequisites

Make sure you have installed:
- Node.js (version 18 or above)
- npm
- MongoDB or a MongoDB Atlas account
- Git

### 1. Clone the repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd QueueLess
```

### 2. Install backend dependencies

```bash
npm --prefix server install
```

### 3. Install frontend dependencies

```bash
npm --prefix client install
```

### 4. Configure environment variables

Create a `.env` file inside the `server` folder.

```env
PORT=5000
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_long_random_secret
```

Replace the placeholder values with your own configuration.

Do not upload your actual `.env` file or database credentials to GitHub.

### 5. Start the backend

```bash
npm --prefix server start
```

### 6. Start the frontend

Open another terminal and run:

```bash
npm --prefix client run dev
```

Open the local frontend URL displayed by Vite, usually:

```text
http://localhost:5173
```

## API Endpoints

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Register a patient |
| POST | `/api/auth/login` | User login |
| GET | `/api/auth/me` | Get logged-in user details |

### Dashboard

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/dashboard/customer` | Patient dashboard data |
| GET | `/api/dashboard/admin` | Admin dashboard data |

### Queue Management

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/services/:serviceId/tokens` | Generate a token |
| GET | `/api/services/:serviceId/queue` | View service queue |
| POST | `/api/services/:serviceId/queue/actions` | Perform queue actions |

Queue actions include `call-next`, `start`, `complete`, `skip`, and `recall`, where supported by the implementation.

## Queue Workflow

1. A patient registers and logs into QueueLess.
2. The patient views the available clinic services.
3. The patient selects a service and generates a token.
4. The token is added to that service's queue.
5. The patient can track their token status and queue position.
6. The administrator monitors the queue from the admin dashboard.
7. The administrator calls the next patient.
8. The administrator updates the patient's status as the service progresses.
9. The queue moves forward as patients are served.

## Daily Token Data Migration

Before deploying the daily queue changes to a database with existing tokens:

1. Back up the database and stop the running QueueLess server instances so they do not compete with the migration.
2. From the repository root, run `npm --prefix server run migrate:tokens` once using the server's configured MongoDB connection.
3. In MongoDB Atlas, verify that tokens have a `queueDate` in `YYYY-MM-DD` format and that the daily token and counter indexes exist before restarting the application.

The migration fills only missing `queueDate` values from each token's original `createdAt` in the `Asia/Kolkata` time zone. It preserves token numbers, sequence values, users, services, statuses, and creation times; it does not delete or renumber token history. It seeds daily counters from existing tokens and replaces only the legacy unique indexes that conflict with numbering per day. It is safe to rerun, and index or data conflicts are reported instead of ignored. Do not start the application against the database until the migration completes successfully.

## Testing

The following scenarios are used to test the application:

- Patient registration and login.
- Admin login and authorization.
- Access restrictions between patient and admin roles.
- Service creation and management.
- Token generation.
- Queue position calculation.
- Multiple patients joining the same service queue.
- Queue status updates.
- Data persistence after server restart.

## Future Improvements

- Real-time queue updates using Socket.IO.
- Estimated waiting time for patients.
- Email or SMS notifications.
- Appointment scheduling.
- Enhanced analytics for administrators.
- Multi-clinic support.