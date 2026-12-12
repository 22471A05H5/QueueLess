import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { apiRequest } from "../utils/api.js";

function AdminServices() {
  const { token } = useAuth();
  const [services, setServices] = useState([]);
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

  async function loadServices() {
    setLoading(true);
    setApiError("");
    try {
      const data = await apiRequest("/services", { token });
      setServices(data.services);
    } catch (error) {
      setApiError(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadServices();
  }, [token]);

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

  return (
    <section className="dashboard-card admin-dashboard">
      <h1>Services</h1>
      <div className="admin-panel">
        <h2>{editingId ? "Edit Service" : "Add Service"}</h2>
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
      </div>

      {apiError && <p className="service-error" role="alert">{apiError}</p>}
      {notice && <p className="service-notice" role="status">{notice}</p>}

      <div className="admin-panel">
        <h2>All Services</h2>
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
                  <tr><td colSpan="4">No services have been added.</td></tr>
                ) : services.map((service) => (
                  <tr key={service._id}>
                    <td>{service.serviceName}</td>
                    <td>{service.location}</td>
                    <td>
                      <span className={`service-status-badge service-status-${service.status.toLowerCase()}`}>
                        {service.status}
                      </span>
                    </td>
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
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

export default AdminServices;
