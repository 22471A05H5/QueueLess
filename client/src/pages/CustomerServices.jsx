import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { apiRequest } from "../utils/api.js";

function CustomerServices() {
  const { token } = useAuth();
  const [services, setServices] = useState([]);
  const [currentTokens, setCurrentTokens] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [workingServiceId, setWorkingServiceId] = useState(null);
  const [createdToken, setCreatedToken] = useState(null);

  useEffect(() => {
    let active = true;

    async function loadData() {
      try {
        const [serviceData, tokenData] = await Promise.all([
          apiRequest("/services/active", { token }),
          apiRequest("/tokens/my/current", { token }),
        ]);
        if (!active) return;
        setServices(serviceData.services);
        setCurrentTokens(tokenData.tokens);
      } catch (loadError) {
        if (active) setError(loadError.message);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadData();
    return () => {
      active = false;
    };
  }, [token]);

  async function getToken(service) {
    setWorkingServiceId(service._id);
    setActionError("");
    setCreatedToken(null);
    try {
      const result = await apiRequest("/tokens", {
        method: "POST",
        body: { serviceId: service._id },
        token,
      });
      setCreatedToken(result.token);
      const data = await apiRequest("/tokens/my/current", { token });
      setCurrentTokens(data.tokens);
    } catch (requestError) {
      setActionError(requestError.message);
      try {
        const data = await apiRequest("/tokens/my/current", { token });
        setCurrentTokens(data.tokens);
      } catch {
        // Keep the original token-creation error visible.
      }
    } finally {
      setWorkingServiceId(null);
    }
  }

  return (
    <section className="dashboard-card customer-dashboard">
      <h1>Available Services</h1>
      {createdToken && (
        <div className="service-notice customer-token-success" role="status">
          Token {createdToken.tokenNumber} created successfully.
          <Link className="button button-primary" to="/dashboard/token">
            Open My Token
          </Link>
        </div>
      )}
      {actionError && <p className="service-error" role="alert">{actionError}</p>}
      {loading ? (
        <p role="status">Loading...</p>
      ) : error ? (
        <p className="service-error" role="alert">Could not load services: {error}</p>
      ) : services.length === 0 ? (
        <p>No services available right now.</p>
      ) : (
        <div className="service-grid">
          {services.map((service) => {
            const hasActiveToken = currentTokens.some(
              (item) => item.service?.id === service._id,
            );
            return (
              <article className="service-card" key={service._id}>
                <h2>{service.serviceName}</h2>
                <p>{service.location}</p>
                <button
                  className="button button-primary"
                  disabled={hasActiveToken || workingServiceId === service._id}
                  onClick={() => getToken(service)}
                  type="button"
                >
                  {hasActiveToken
                    ? "Token active"
                    : workingServiceId === service._id
                      ? "Getting token..."
                      : "Get Token"}
                </button>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default CustomerServices;
