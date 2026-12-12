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

        const serviceSummaries = services.map((service, index) => {
          const tokens = queues[index].tokens || [];
          return {
            id: service._id,
            name: service.serviceName,
            location: service.location,
            status: service.status,
            waiting: tokens.filter((item) => item.status === "Waiting").length,
            inService: tokens.filter((item) => item.status === "In Consultation").length,
          };
        });
        const tokens = queues.flatMap((queue) => queue.tokens || []);
        setSummary({
          totalServices: services.length,
          activeServices: services.filter((service) => service.status === "Active").length,
          waitingTokens: tokens.filter((item) => item.status === "Waiting").length,
          currentlyServing: tokens.filter((item) => item.status === "In Consultation").length,
          services: serviceSummaries,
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
      {!loading && !error && (
        <section className="service-overview" aria-labelledby="service-overview-heading">
          <h2 id="service-overview-heading">Service-wise overview</h2>
          {summary.services.length === 0 ? (
            <p className="queue-empty">No services have been added.</p>
          ) : (
            <div className="service-overview-grid">
              {summary.services.map((service) => (
                <article className="service-overview-card" key={service.id}>
                  <div className="service-overview-heading">
                    <div>
                      <h3>{service.name}</h3>
                      <p>{service.location}</p>
                    </div>
                    <span className={`service-status-badge service-status-${service.status.toLowerCase()}`}>
                      {service.status}
                    </span>
                  </div>
                  <div className="service-overview-metrics">
                    <div>
                      <span>Waiting</span>
                      <strong>{service.waiting}</strong>
                    </div>
                    <div>
                      <span>Currently serving</span>
                      <strong>{service.inService}</strong>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </section>
  );
}

export default AdminDashboard;
