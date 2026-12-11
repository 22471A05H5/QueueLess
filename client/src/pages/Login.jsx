import { useState } from "react";
import { Link } from "react-router-dom";
import "../styles/login.css";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Login() {
  const [values, setValues] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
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

    if (!values.email.trim()) {
      nextErrors.email = "Email is required.";
    } else if (!emailPattern.test(values.email.trim())) {
      nextErrors.email = "Enter a valid email address.";
    }

    if (!values.password) {
      nextErrors.password = "Password is required.";
    }

    setErrors(nextErrors);
    setSubmitted(Object.keys(nextErrors).length === 0);
  }

  return (
    <main className="login-page">
      <section className="form-card" aria-labelledby="login-heading">
        <p className="eyebrow">Welcome back</p>
        <h1 id="login-heading">Login</h1>
        <p className="form-intro">Sign in to continue to QueueLess.</p>

        <form noValidate onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="login-email">Email</label>
            <input
              autoComplete="email"
              id="login-email"
              name="email"
              onChange={updateField}
              type="email"
              value={values.email}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "login-email-error" : undefined}
            />
            {errors.email && (
              <p className="field-error" id="login-email-error" role="alert">
                {errors.email}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="login-password">Password</label>
            <div className="password-input">
              <input
                autoComplete="current-password"
                id="login-password"
                name="password"
                onChange={updateField}
                type={showPassword ? "text" : "password"}
                value={values.password}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={
                  errors.password ? "login-password-error" : undefined
                }
              />
              <button
                className="password-toggle"
                onClick={() => setShowPassword((visible) => !visible)}
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            {errors.password && (
              <p
                className="field-error"
                id="login-password-error"
                role="alert"
              >
                {errors.password}
              </p>
            )}
          </div>

          <button className="button button-primary button-full" type="submit">
            Login
          </button>
        </form>

        {submitted && (
          <p className="submit-message" role="status">
            Backend not connected yet
          </p>
        )}
        <p className="form-footer">
          New to QueueLess? <Link to="/register">Register</Link>
        </p>
      </section>
    </main>
  );
}

export default Login;
