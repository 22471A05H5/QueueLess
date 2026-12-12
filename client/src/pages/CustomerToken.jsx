import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { apiRequest } from "../utils/api.js";

function CustomerToken() {
  const { token } = useAuth();
  const [currentTokens, setCurrentTokens] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [cancellingTokenId, setCancellingTokenId] = useState(null);
  const displayStatus = (status) => status === "In Consultation" ? "In Service" : status;

  async function loadCurrentTokens() {
    try {
      const data = await apiRequest("/tokens/my/current", { token });
      setCurrentTokens(data.tokens);
      setError("");
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCurrentTokens();
    const intervalId = window.setInterval(loadCurrentTokens, 5000);
    return () => window.clearInterval(intervalId);
  }, [token]);

  async function cancelToken(tokenId) {
    setCancellingTokenId(tokenId);
    setActionError("");
    try {
      await apiRequest(`/tokens/${tokenId}/cancel`, { method: "PATCH", token });
      await loadCurrentTokens();
    } catch (cancelError) {
      setActionError(cancelError.message);
    } finally {
      setCancellingTokenId(null);
    }
  }

  return (
    <section className="dashboard-card customer-dashboard">
      <h1>My Current Token</h1>
      {loading ? (
        <p role="status">Loading...</p>
      ) : error ? (
        <p className="service-error" role="alert">Could not load your tokens: {error}</p>
      ) : currentTokens.length === 0 ? (
        <p>You have no active token.</p>
      ) : (
        <div className="current-token-grid">
          {currentTokens.map((item) => (
            <article className="current-token-card" key={item.id}>
              <div className="current-token-heading">
                <div>
                  <span className="token-caption">Your token</span>
                  <strong className="my-token-number">{item.tokenNumber}</strong>
                </div>
                <span className={`queue-status status-${displayStatus(item.status).toLowerCase().replaceAll(" ", "-")}`}>
                  {displayStatus(item.status)}
                </span>
              </div>
              <div className="current-token-service">
                <h2>{item.service?.serviceName || "Service unavailable"}</h2>
                <p>{item.service?.location || "Location unavailable"}</p>
              </div>
              <div className="token-queue-metrics">
                <div>
                  <strong>{item.position}</strong>
                  <span>Your position</span>
                </div>
                <div>
                  <strong>{item.peopleAhead}</strong>
                  <span>{item.peopleAhead === 1 ? "Person" : "People"} ahead</span>
                </div>
              </div>
              <div className="token-serving">
                <span>Currently serving</span>
                <strong>{item.currentlyServing || "Not started yet"}</strong>
              </div>
              {item.status === "Waiting" && (
                <button
                  className="button button-secondary token-cancel-button"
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
    </section>
  );
}

export default CustomerToken;
