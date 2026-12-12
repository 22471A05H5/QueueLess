import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { apiRequest } from "../utils/api.js";

function CustomerHistory() {
  const { token } = useAuth();
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest("/tokens/my/history", { token })
      .then((data) => {
        if (active) setHistory(data.tokens);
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

  return (
    <section className="dashboard-card customer-dashboard">
      <h1>Token History</h1>
      {loading ? (
        <p role="status">Loading...</p>
      ) : error ? (
        <p className="service-error" role="alert">Could not load token history: {error}</p>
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
                  <td>
                    <span className={`queue-status status-${item.status.toLowerCase().replaceAll(" ", "-")}`}>
                      {item.status}
                    </span>
                  </td>
                  <td>{new Date(item.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default CustomerHistory;
