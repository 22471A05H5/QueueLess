import { useAuth } from "../auth/AuthContext.jsx";

function AdminDashboard() {
  const { user } = useAuth();

  return (
    <main className="dashboard-page">
      <section className="dashboard-card">
        <p className="eyebrow">Admin dashboard</p>
        <h1>Welcome, {user.name}</h1>
        <p>Administrator access is ready. Management features will be added later.</p>
      </section>
    </main>
  );
}

export default AdminDashboard;
