# QueueLess

QueueLess is a clinic queue management system built with the MERN stack. The project keeps its React frontend and Express backend in separate folders.

## Prerequisites

- Node.js 18 or newer
- npm (included with Node.js)

## Install dependencies

From the repository root, install each app's dependencies:

```bash
npm --prefix server install
npm --prefix client install
```

Copy `server/.env.example` to `server/.env` and set `MONGODB_URI` and a long, private `JWT_SECRET`. Do not commit `server/.env`.

## Run the backend

```bash
npm --prefix server start
```

The Express server listens on port `5000` by default. It connects to MongoDB using `MONGODB_URI` from `server/.env`. To use another port, set the `PORT` environment variable there.

Check that it is running by opening [http://localhost:5000/api/health](http://localhost:5000/api/health). The endpoint responds with:

```json
{"status":"ok"}
```

## Run the frontend

In a separate terminal, start the React development server:

```bash
npm --prefix client run dev
```

Open the local URL printed by Vite (by default, [http://localhost:5173](http://localhost:5173)).

## Project structure

```text
client/   React application powered by Vite
server/   Express API server
```

The client includes a home page, customer registration and login forms, and protected customer/admin dashboards. Public registration always creates a customer account; only a trusted administrator can assign the admin role. Login returns a JWT that the client keeps in session storage until logout or the session expires. Queue services and token features are not implemented.

## Authentication API

- `POST /api/auth/register` — create a customer account with `name`, `email`, and `password`.
- `POST /api/auth/login` — return a signed token and the user's role.
- `GET /api/auth/me` — return the signed-in user's account; requires `Authorization: Bearer <token>`.
- `GET /api/dashboard/customer` and `GET /api/dashboard/admin` — role-protected starter endpoints; require the same bearer token.

The client development server forwards `/api` requests to the local Express server on port `5000`.
