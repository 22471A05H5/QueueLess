import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { apiRequest } from "../utils/api.js";

function CustomerDashboard() {
  const { user, token } = useAuth();
  const [currentTokens, setCurrentTokens] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest("/tokens/my/current", { token }),
      apiRequest("/tokens/my/history", { token }),
    ])
      .then(([current, previous]) => {
        if (!active) return;
        setCurrentTokens(current.tokens);
        setHistory(previous.tokens);
      })
      .catch((loadError) => {
        if (active) setError(loadError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  const completedTokens = history.filter((item) => item.status === "Completed").length;
  const previewToken = currentTokens[0];

  return (
    <section className="dashboard-card customer-dashboard">
      <h1>Welcome, {user.name}</h1>
      <p className="customer-welcome-copy">Here is a quick look at your clinic queue.</p>

      {loading ? (
        <p role="status">Loading...</p>
      ) : error ? (
        <p className="service-error" role="alert">Could not load your dashboard: {error}</p>
      ) : (
        <>
          <div className="overview-summary-grid customer-summary-grid">
            <article className="overview-summary-card">
              <span>Active Tokens</span>
              <strong>{currentTokens.length}</strong>
            </article>
            <article className="overview-summary-card">
              <span>Completed Tokens</span>
              <strong>{completedTokens}</strong>
            </article>
          </div>

          <section className="customer-token-preview">
            <div>
              <h2>Your current token</h2>
              {previewToken ? (
                <p>
                  {previewToken.tokenNumber} · {previewToken.service?.serviceName || "Service"}
                </p>
              ) : (
                <p>You have no active token</p>
              )}
            </div>
            <Link
              className="button button-primary"
              to={previewToken ? "/dashboard/token" : "/dashboard/services"}
            >
              {previewToken ? "Open My Token" : "Open Services"}
            </Link>
          </section>
        </>
      )}
    </section>
  );
}

export default CustomerDashboard;
