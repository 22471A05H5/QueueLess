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

## Run the backend

```bash
npm --prefix server start
```

The Express server listens on port `5000` by default. To use another port, set the `PORT` environment variable before starting the server.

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

The client includes a home page, customer registration form, and login form with client-side validation. Submitting a valid form displays “Backend not connected yet”; no credentials are sent or stored. Authentication, role selection, dashboards, database connections, and clinic queue functionality are not implemented.
