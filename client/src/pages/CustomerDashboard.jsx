import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { apiRequest } from "../utils/api.js";

function CustomerDashboard() {
  const { user, token } = useAuth();
  const [services, setServices] = useState([]);
  const [currentTokens, setCurrentTokens] = useState([]);
  const [history, setHistory] = useState([]);
  const [servicesLoading, setServicesLoading] = useState(true);
  const [tokensLoading, setTokensLoading] = useState(true);
  const [servicesError, setServicesError] = useState("");
  const [tokensError, setTokensError] = useState("");
  const [actionError, setActionError] = useState("");
  const [workingServiceId, setWorkingServiceId] = useState(null);
  const [cancellingTokenId, setCancellingTokenId] = useState(null);

  async function loadServices() {
    setServicesError("");
    try {
      const data = await apiRequest("/services/active", { token });
      setServices(data.services);
    } catch (error) {
      setServicesError(error.message);
    } finally {
      setServicesLoading(false);
    }
  }

  async function loadTokens() {
    setTokensError("");
    try {
      const [current, previous] = await Promise.all([
        apiRequest("/tokens/my/current", { token }),
        apiRequest("/tokens/my/history", { token }),
      ]);
      setCurrentTokens(current.tokens);
      setHistory(previous.tokens);
    } catch (error) {
      setTokensError(error.message);
    } finally {
      setTokensLoading(false);
    }
  }

  useEffect(() => {
    loadServices();
    loadTokens();
    const intervalId = window.setInterval(loadTokens, 5000);
    return () => window.clearInterval(intervalId);
  }, [token]);

  async function getToken(service) {
    setWorkingServiceId(service._id);
    setActionError("");
    try {
      await apiRequest("/tokens", {
        method: "POST",
        body: { serviceId: service._id },
        token,
      });
      await loadTokens();
    } catch (error) {
      setActionError(error.message);
      await loadTokens();
    } finally {
      setWorkingServiceId(null);
    }
  }

  async function cancelToken(tokenId) {
    setCancellingTokenId(tokenId);
    setActionError("");
    try {
      await apiRequest(`/tokens/${tokenId}/cancel`, { method: "PATCH", token });
      await loadTokens();
    } catch (error) {
      setActionError(error.message);
    } finally {
      setCancellingTokenId(null);
    }
  }

  return (
    <main className="dashboard-page">
      <section className="dashboard-card customer-dashboard">
        <h1>Welcome, {user.name}</h1>
        <h2>Available Services</h2>
        {servicesLoading ? (
          <p role="status">Loading...</p>
        ) : servicesError ? (
          <p className="service-error" role="alert">
            Could not load services: {servicesError}
          </p>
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
                  <h3>{service.serviceName}</h3>
                  <p>{service.location}</p>
                  <button
                    className="button button-primary"
                    disabled={tokensLoading || hasActiveToken || workingServiceId === service._id}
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

        <h2>My Current Token</h2>
        {tokensLoading ? (
          <p role="status">Loading...</p>
        ) : tokensError ? (
          <p className="service-error" role="alert">
            Could not load your tokens: {tokensError}
          </p>
        ) : currentTokens.length === 0 ? (
          <p>You have no active token.</p>
        ) : (
          <div className="current-token-grid">
            {currentTokens.map((item) => (
              <article className="current-token-card" key={item.id}>
                <div className="current-token-heading">
                  <div>
                    <span className="token-caption">Token</span>
                    <strong className="my-token-number">{item.tokenNumber}</strong>
                  </div>
                  <span className={`queue-status status-${item.status.toLowerCase().replaceAll(" ", "-")}`}>
                    {item.status}
                  </span>
                </div>
                <h3>{item.service?.serviceName || "Service unavailable"}</h3>
                <p>{item.service?.location || ""}</p>
                <p>Your position: {item.position}</p>
                <p>
                  {item.peopleAhead} {item.peopleAhead === 1 ? "person" : "people"} ahead of you
                </p>
                <p>
                  Currently serving: {item.currentlyServing || "Not started yet"}
                </p>
                {item.status === "Waiting" && (
                  <button
                    className="button button-secondary"
                    disabled={cancellingTokenId === item.id}
                    onClick={() => cancelToken(item.id)}
                    type="button"
                  >
                    {cancellingTokenId === item.id ? "Cancelling..." : "Cancel Token"}
                  </button>
                )}
              </article>
            ))}
          </div>
        )}

        {actionError && <p className="service-error" role="alert">{actionError}</p>}

        <h2>Token History</h2>
        {tokensLoading ? (
          <p role="status">Loading...</p>
        ) : tokensError ? (
          <p className="service-error" role="alert">
            Could not load token history: {tokensError}
          </p>
        ) : history.length === 0 ? (
          <p>No previous tokens.</p>
        ) : (
          <div className="service-table-wrap">
            <table className="service-table token-history-table">
              <thead>
                <tr>
                  <th scope="col">Token</th>
                  <th scope="col">Service</th>
                  <th scope="col">Status</th>
                  <th scope="col">Date</th>
                </tr>
              </thead>
              <tbody>
                {history.map((item) => (
                  <tr key={item.id}>
                    <td>{item.tokenNumber}</td>
                    <td>{item.service?.serviceName || "Service unavailable"}</td>
                    <td>{item.status}</td>
                    <td>{new Date(item.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

export default CustomerDashboard;
