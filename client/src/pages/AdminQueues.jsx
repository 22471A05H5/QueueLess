import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { apiRequest } from "../utils/api.js";

function AdminQueues() {
  const { token } = useAuth();
  const [services, setServices] = useState([]);
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [queue, setQueue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [queueError, setQueueError] = useState("");
  const [apiError, setApiError] = useState("");
  const [notice, setNotice] = useState("");
  const [processing, setProcessing] = useState(false);

  async function loadServices() {
    setLoading(true);
    setApiError("");
    try {
      const data = await apiRequest("/services", { token });
      setServices(data.services);
      setSelectedServiceId((current) => current || data.services[0]?._id || "");
    } catch (error) {
      setApiError(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadQueue(serviceId = selectedServiceId) {
    if (!serviceId) {
      setQueue(null);
      return;
    }
    try {
      const data = await apiRequest(`/services/${serviceId}/queue`, { token });
      setQueue(data);
      setQueueError("");
    } catch (error) {
      setQueueError(error.message);
    }
  }

  useEffect(() => {
    loadServices();
  }, [token]);

  useEffect(() => {
    setQueue(null);
    loadQueue(selectedServiceId);
    if (!selectedServiceId) return undefined;
    const intervalId = window.setInterval(() => loadQueue(selectedServiceId), 5000);
    return () => window.clearInterval(intervalId);
  }, [selectedServiceId, token]);

  async function runQueueAction(action, tokenId) {
    setApiError("");
    setNotice("");
    setProcessing(true);
    try {
      const result = await apiRequest(`/services/${selectedServiceId}/queue/actions`, {
        method: "POST",
        body: { action, tokenId },
        token,
      });
      setNotice(result.message);
      await loadQueue();
    } catch (error) {
      setApiError(error.message);
      try {
        await loadQueue();
      } catch {
        setQueueError("Could not refresh this queue.");
      }
    } finally {
      setProcessing(false);
    }
  }

  const tokens = queue?.tokens || [];
  const active = tokens.some((item) => ["Called", "In Consultation"].includes(item.status));
  const displayStatus = (status) => status === "In Consultation" ? "In Service" : status;

  return (
    <section className="dashboard-card admin-dashboard">
      <h1>Live Queues</h1>
      {apiError && <p className="service-error" role="alert">{apiError}</p>}
      {notice && <p className="service-notice" role="status">{notice}</p>}

      <div className="admin-panel">
        <div className="queue-select-row">
          <label htmlFor="queue-service">Select service</label>
          <select
            id="queue-service"
            className="queue-service-select"
            disabled={loading || services.length === 0}
            onChange={(event) => setSelectedServiceId(event.target.value)}
            value={selectedServiceId}
          >
            {services.length === 0 && <option value="">No services available</option>}
            {services.map((service) => (
              <option key={service._id} value={service._id}>
                {service.serviceName} — {service.location}
              </option>
            ))}
          </select>
          <button
            className="button button-primary"
            disabled={!queue || processing || active || !tokens.some((item) => item.status === "Waiting")}
            onClick={() => runQueueAction("call-next")}
            type="button"
          >
            Call Next
          </button>
        </div>
      </div>

      {loading ? (
        <p role="status">Loading services...</p>
      ) : services.length === 0 ? (
        <div className="admin-panel"><p className="queue-empty">Add a service to begin managing its queue.</p></div>
      ) : queueError && !queue ? (
        <p className="service-error" role="alert">{queueError}</p>
      ) : !queue ? (
        <p role="status">Loading queue...</p>
      ) : (
        <div className="admin-panel">
          <h2>{queue.service.serviceName}</h2>
          {tokens.length === 0 ? (
            <p className="queue-empty">No tokens issued today.</p>
          ) : (
            <div className="service-table-wrap">
              <table className="service-table live-queue-table">
                <thead>
                  <tr>
                    <th scope="col">Token</th>
                    <th scope="col">Status</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {tokens.map((item) => (
                    <tr key={item.id}>
                      <td><strong>{item.tokenNumber}</strong></td>
                      <td>
                        <span className={`queue-status status-${displayStatus(item.status).toLowerCase().replaceAll(" ", "-")}`}>
                          {displayStatus(item.status)}
                        </span>
                      </td>
                      <td className="service-actions">
                        {item.status === "Called" && (
                          <>
                            <button className="button button-primary" disabled={processing} onClick={() => runQueueAction("start", item.id)} type="button">Start Service</button>
                            <button className="button button-secondary" disabled={processing} onClick={() => runQueueAction("skip", item.id)} type="button">Skip Patient</button>
                          </>
                        )}
                        {item.status === "In Consultation" && (
                          <button className="button button-primary" disabled={processing} onClick={() => runQueueAction("complete", item.id)} type="button">Complete Service</button>
                        )}
                        {item.status === "Skipped" && (
                          <button className="button button-secondary" disabled={processing || active} onClick={() => runQueueAction("recall", item.id)} type="button">Recall Patient</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export default AdminQueues;
