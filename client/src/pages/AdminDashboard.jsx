import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { apiRequest } from "../utils/api.js";

function AdminDashboard() {
  const { token } = useAuth();
  const [services, setServices] = useState([]);
  const [queues, setQueues] = useState({});
  const [queueErrors, setQueueErrors] = useState({});
  const [values, setValues] = useState({
    serviceName: "",
    location: "",
    status: "Active",
  });
  const [editingId, setEditingId] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [processingServiceId, setProcessingServiceId] = useState(null);
  const [processingQueueId, setProcessingQueueId] = useState(null);

  async function loadQueue(serviceId) {
    const data = await apiRequest(`/services/${serviceId}/queue`, { token });
    setQueues((current) => ({ ...current, [serviceId]: data }));
    setQueueErrors((current) => ({ ...current, [serviceId]: "" }));
  }

  async function loadServices() {
    setLoading(true);
    setApiError("");

    try {
      const data = await apiRequest("/services", { token });
      setServices(data.services);
      const queueResults = await Promise.all(
        data.services.map(async (service) => {
          try {
            const queue = await apiRequest(`/services/${service._id}/queue`, { token });
            return { serviceId: service._id, queue, error: "" };
          } catch (error) {
            return { serviceId: service._id, error: error.message };
          }
        }),
      );
      setQueues(Object.fromEntries(queueResults.filter((item) => item.queue).map(({ serviceId, queue }) => [serviceId, queue])));
      setQueueErrors(Object.fromEntries(queueResults.filter((item) => item.error).map(({ serviceId, error }) => [serviceId, error])));
    } catch (error) {
      setApiError(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadServices();
  }, [token]);

  useEffect(() => {
    if (services.length === 0) return undefined;
    const intervalId = window.setInterval(() => {
      services.forEach((service) => {
        loadQueue(service._id).catch(() => {});
      });
    }, 5000);
    return () => window.clearInterval(intervalId);
  }, [services, token]);

  function updateField(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: "" }));
    setApiError("");
    setNotice("");
  }

  function resetForm() {
    setValues({ serviceName: "", location: "", status: "Active" });
    setEditingId(null);
    setFieldErrors({});
  }

  function handleEdit(service) {
    setValues({
      serviceName: service.serviceName,
      location: service.location,
      status: service.status,
    });
    setEditingId(service._id);
    setFieldErrors({});
    setApiError("");
    setNotice("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const errors = {};
    if (!values.serviceName.trim()) errors.serviceName = "Service name is required.";
    if (!values.location.trim()) errors.location = "Location is required.";
    setFieldErrors(errors);
    setApiError("");
    setNotice("");
    if (Object.keys(errors).length > 0) return;

    setSaving(true);
    try {
      await apiRequest(editingId ? `/services/${editingId}` : "/services", {
        method: editingId ? "PUT" : "POST",
        body: values,
        token,
      });
      setNotice(editingId ? "Service updated." : "Service added.");
      resetForm();
      await loadServices();
    } catch (error) {
      setFieldErrors(error.fieldErrors || {});
      setApiError(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(service) {
    setApiError("");
    setNotice("");
    setProcessingServiceId(service._id);
    try {
      await apiRequest(`/services/${service._id}/status`, {
        method: "PATCH",
        token,
      });
      setNotice(
        service.status === "Active" ? "Service deactivated." : "Service activated.",
      );
      await loadServices();
    } catch (error) {
      setApiError(error.message);
    } finally {
      setProcessingServiceId(null);
    }
  }

  async function runQueueAction(service, action, tokenId) {
    setApiError("");
    setNotice("");
    setProcessingQueueId(service._id);
    try {
      const result = await apiRequest(`/services/${service._id}/queue/actions`, {
        method: "POST",
        body: { action, tokenId },
        token,
      });
      setNotice(result.message);
      await loadQueue(service._id);
    } catch (error) {
      setApiError(error.message);
      try {
        await loadQueue(service._id);
      } catch {
        // Keep the original action error visible.
      }
    } finally {
      setProcessingQueueId(null);
    }
  }

  return (
    <main className="dashboard-page">
      <section className="dashboard-card admin-dashboard">
        <h1>Admin Dashboard</h1>

        <form className="service-form" noValidate onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="service-name">Service Name</label>
            <input
              id="service-name"
              name="serviceName"
              onChange={updateField}
              value={values.serviceName}
              aria-invalid={Boolean(fieldErrors.serviceName)}
            />
            {fieldErrors.serviceName && (
              <p className="field-error" role="alert">{fieldErrors.serviceName}</p>
            )}
          </div>
          <div className="form-field">
            <label htmlFor="service-location">Location</label>
            <input
              id="service-location"
              name="location"
              onChange={updateField}
              value={values.location}
              aria-invalid={Boolean(fieldErrors.location)}
            />
            {fieldErrors.location && (
              <p className="field-error" role="alert">{fieldErrors.location}</p>
            )}
          </div>
          <div className="form-field">
            <label htmlFor="service-status">Status</label>
            <select
              id="service-status"
              name="status"
              onChange={updateField}
              value={values.status}
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
          <div className="service-form-actions">
            <button className="button button-primary" disabled={saving} type="submit">
              {saving ? "Saving..." : editingId ? "Update Service" : "Add Service"}
            </button>
            {editingId && (
              <button
                className="button button-secondary"
                disabled={saving}
                onClick={resetForm}
                type="button"
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        {apiError && <p className="service-error" role="alert">{apiError}</p>}
        {notice && <p className="service-notice" role="status">{notice}</p>}

        <h2>Services</h2>
        {loading ? (
          <p role="status">Loading services...</p>
        ) : (
          <div className="service-table-wrap">
            <table className="service-table">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Location</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {services.length === 0 ? (
                  <tr>
                    <td colSpan="4">No services have been added.</td>
                  </tr>
                ) : (
                  services.map((service) => (
                    <tr key={service._id}>
                      <td>{service.serviceName}</td>
                      <td>{service.location}</td>
                      <td>{service.status}</td>
                      <td className="service-actions">
                        <button
                          className="button button-secondary"
                          disabled={saving || processingServiceId !== null}
                          onClick={() => handleEdit(service)}
                          type="button"
                        >
                          Edit
                        </button>
                        <button
                          className="button button-secondary"
                          disabled={saving || processingServiceId !== null}
                          onClick={() => toggleStatus(service)}
                          type="button"
                        >
                          {service.status === "Active" ? "Deactivate" : "Activate"}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        <h2>Live queues</h2>
        <div className="admin-queue-list">
          {services.length === 0 ? (
            <p className="queue-empty">Add a service to begin managing its queue.</p>
          ) : services.map((service) => {
            const queue = queues[service._id];
            const tokens = queue?.tokens || [];
            const busy = processingQueueId === service._id;
            const active = tokens.some((item) => ["Called", "In Consultation"].includes(item.status));
            return (
              <section className="admin-queue-card" key={service._id}>
                <header className="queue-card-header">
                  <div>
                    <h3>{service.serviceName}</h3>
                    <p>{service.location}</p>
                  </div>
                  <button
                    className="button button-primary"
                    disabled={busy || active || !tokens.some((item) => item.status === "Waiting")}
                    onClick={() => runQueueAction(service, "call-next")}
                    type="button"
                  >
                    Call Next Patient
                  </button>
                </header>
                {!queue && queueErrors[service._id] ? (
                  <p className="queue-delay-note" role="status">Live queue is unavailable. Restart the QueueLess backend if it was updated recently.</p>
                ) : !queue ? <p role="status">Loading queue...</p> : tokens.length === 0 ? (
                  <p className="queue-empty">No tokens issued today.</p>
                ) : (
                  <div className="queue-token-list">
                    {tokens.map((item) => (
                      <article className="queue-token-row" key={item.id}>
                        <strong>{item.tokenNumber}</strong>
                        <span className={`queue-status status-${item.status.toLowerCase().replaceAll(" ", "-")}`}>
                          {item.status}
                        </span>
                        <div className="queue-token-actions">
                          {item.status === "Called" && <>
                            <button className="button button-primary" disabled={busy} onClick={() => runQueueAction(service, "start", item.id)} type="button">Start Consultation</button>
                            <button className="button button-secondary" disabled={busy} onClick={() => runQueueAction(service, "skip", item.id)} type="button">Skip Patient</button>
                          </>}
                          {item.status === "In Consultation" && (
                            <button className="button button-primary" disabled={busy} onClick={() => runQueueAction(service, "complete", item.id)} type="button">Complete Consultation</button>
                          )}
                          {item.status === "Skipped" && (
                            <button className="button button-secondary" disabled={busy || active} onClick={() => runQueueAction(service, "recall", item.id)} type="button">Recall Patient</button>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </section>
    </main>
  );
}

export default AdminDashboard;
