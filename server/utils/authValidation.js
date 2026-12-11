const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateRegistration(body = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) body = {};
  const errors = {};
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!name) errors.name = "Name is required.";
  if (!email) {
    errors.email = "Email is required.";
  } else if (!emailPattern.test(email)) {
    errors.email = "Enter a valid email address.";
  }
  if (!password) {
    errors.password = "Password is required.";
  } else if (password.length < 6) {
    errors.password = "Password must be at least 6 characters.";
  }

  return { errors, name, email: email.toLowerCase(), password };
}

function validateLogin(body = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) body = {};
  const errors = {};
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email) {
    errors.email = "Email is required.";
  } else if (!emailPattern.test(email)) {
    errors.email = "Enter a valid email address.";
  }
  if (!password) errors.password = "Password is required.";

  return { errors, email: email.toLowerCase(), password };
}

module.exports = { validateLogin, validateRegistration };
