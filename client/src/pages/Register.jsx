import { useState } from "react";
import { Link } from "react-router-dom";
import "../styles/register.css";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Register() {
  const [values, setValues] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [errors, setErrors] = useState({});
  const [submitted, setSubmitted] = useState(false);

  function updateField(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: "" }));
    setSubmitted(false);
  }

  function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = {};

    if (!values.name.trim()) {
      nextErrors.name = "Name is required.";
    }

    if (!values.email.trim()) {
      nextErrors.email = "Email is required.";
    } else if (!emailPattern.test(values.email.trim())) {
      nextErrors.email = "Enter a valid email address.";
    }

    if (!values.password) {
      nextErrors.password = "Password is required.";
    } else if (values.password.length < 6) {
      nextErrors.password = "Password must be at least 6 characters.";
    }

    if (!values.confirmPassword) {
      nextErrors.confirmPassword = "Please confirm your password.";
    } else if (values.password !== values.confirmPassword) {
      nextErrors.confirmPassword = "Passwords do not match.";
    }

    setErrors(nextErrors);
    setSubmitted(Object.keys(nextErrors).length === 0);
  }

  return (
    <main className="register-page">
      <section className="form-card" aria-labelledby="register-heading">
        <p className="eyebrow">Create your account</p>
        <h1 id="register-heading">Register</h1>
        <p className="form-intro">Get started with QueueLess today.</p>

        <form noValidate onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="register-name">Name</label>
            <input
              autoComplete="name"
              id="register-name"
              name="name"
              onChange={updateField}
              type="text"
              value={values.name}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={
                errors.name ? "register-name-error" : undefined
              }
            />
            {errors.name && (
              <p className="field-error" id="register-name-error" role="alert">
                {errors.name}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="register-email">Email</label>
            <input
              autoComplete="email"
              id="register-email"
              name="email"
              onChange={updateField}
              type="email"
              value={values.email}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={
                errors.email ? "register-email-error" : undefined
              }
            />
            {errors.email && (
              <p className="field-error" id="register-email-error" role="alert">
                {errors.email}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="register-password">Password</label>
            <input
              autoComplete="new-password"
              id="register-password"
              name="password"
              onChange={updateField}
              type="password"
              value={values.password}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={
                errors.password ? "register-password-error" : undefined
              }
            />
            {errors.password && (
              <p
                className="field-error"
                id="register-password-error"
                role="alert"
              >
                {errors.password}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="register-confirm-password">Confirm Password</label>
            <input
              autoComplete="new-password"
              id="register-confirm-password"
              name="confirmPassword"
              onChange={updateField}
              type="password"
              value={values.confirmPassword}
              aria-invalid={Boolean(errors.confirmPassword)}
              aria-describedby={
                errors.confirmPassword
                  ? "register-confirm-password-error"
                  : undefined
              }
            />
            {errors.confirmPassword && (
              <p
                className="field-error"
                id="register-confirm-password-error"
                role="alert"
              >
                {errors.confirmPassword}
              </p>
            )}
          </div>

          <button className="button button-primary button-full" type="submit">
            Create Account
          </button>
        </form>

        {submitted && (
          <p className="submit-message" role="status">
            Backend not connected yet
          </p>
        )}
        <p className="form-footer">
          Already have an account? <Link to="/login">Login</Link>
        </p>
      </section>
    </main>
  );
}

export default Register;
