import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { apiRequest } from "../utils/api.js";

function AdminDashboard() {
  const { user, token } = useAuth();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let isCurrent = true;

    async function loadOverview() {
      setLoading(true);
      setError("");
      try {
        const { services } = await apiRequest("/services", { token });
        const queues = await Promise.all(
          services.map((service) =>
            apiRequest(`/services/${service._id}/queue`, { token }),
          ),
        );
        if (!isCurrent) return;

        const tokens = queues.flatMap((queue) => queue.tokens || []);
        setSummary({
          totalServices: services.length,
          activeServices: services.filter((service) => service.status === "Active").length,
          waitingTokens: tokens.filter((item) => item.status === "Waiting").length,
          currentlyServing: tokens.filter((item) =>
            ["Called", "In Consultation"].includes(item.status),
          ).length,
        });
      } catch (loadError) {
        if (isCurrent) setError(loadError.message);
      } finally {
        if (isCurrent) setLoading(false);
      }
    }

    loadOverview();
    return () => {
      isCurrent = false;
    };
  }, [token]);

  const cards = summary
    ? [
      { label: "Total Services", value: summary.totalServices },
      { label: "Active Services", value: summary.activeServices },
      { label: "Waiting Tokens", value: summary.waitingTokens },
      { label: "Currently Serving", value: summary.currentlyServing },
    ]
    : [];

  return (
    <section className="dashboard-card admin-dashboard">
      <h1>Overview</h1>
      <p className="admin-welcome">Welcome back, {user.name}. Here is your clinic at a glance.</p>
      {loading ? (
        <p role="status">Loading overview...</p>
      ) : error ? (
        <p className="service-error" role="alert">
          Could not load overview data: {error}
        </p>
      ) : (
        <div className="overview-summary-grid">
          {cards.map((card) => (
            <article className="overview-summary-card" key={card.label}>
              <span>{card.label}</span>
              <strong>{card.value}</strong>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export default AdminDashboard;
