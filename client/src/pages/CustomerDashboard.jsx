import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { apiRequest } from "../utils/api.js";

function CustomerDashboard() {
  const { user, token } = useAuth();
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let isCurrent = true;

    apiRequest("/services/active", { token })
      .then((data) => {
        if (isCurrent) setServices(data.services);
      })
      .catch(() => {
        if (isCurrent) setLoadError(true);
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [token]);

  return (
    <main className="dashboard-page">
      <section className="dashboard-card customer-dashboard">
        <h1>Welcome, {user.name}</h1>
        <h2>Available Services</h2>
        {loading ? (
          <p role="status">Loading...</p>
        ) : loadError ? (
          <p role="alert">Could not load services</p>
        ) : services.length === 0 ? (
          <p>No services available right now.</p>
        ) : (
          <div className="service-grid">
            {services.map((service) => (
              <article className="service-card" key={service._id}>
                <h3>{service.serviceName}</h3>
                <p>{service.location}</p>
                <button className="button button-primary" disabled type="button">
                  Get Token
                </button>
                <span className="service-coming-soon">Coming soon</span>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

export default CustomerDashboard;
