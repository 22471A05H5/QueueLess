import { useAuth } from "../auth/AuthContext.jsx";

function CustomerDashboard() {
  const { user } = useAuth();

  return (
    <main className="dashboard-page">
      <section className="dashboard-card">
        <p className="eyebrow">Customer dashboard</p>
        <h1>Welcome, {user.name}</h1>
        <p>Your account is ready. Queue features will be available later.</p>
      </section>
    </main>
  );
}

export default CustomerDashboard;
