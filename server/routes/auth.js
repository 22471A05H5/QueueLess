const express = require("express");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { requireAuth } = require("../middleware/auth");
const {
  validateLogin,
  validateRegistration,
} = require("../utils/authValidation");

const router = express.Router();

function createToken(user) {
  return jwt.sign({ userId: user._id.toString() }, process.env.JWT_SECRET, {
    expiresIn: "1d",
  });
}

function publicUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

router.post("/register", async (req, res, next) => {
  const { errors, name, email, password } = validateRegistration(req.body);

  if (Object.keys(errors).length > 0) {
    return res.status(400).json({ message: "Please fix the highlighted fields.", errors });
  }

  try {
    const user = await User.create({ name, email, password });
    return res.status(201).json({
      message: "Account created. You can now log in.",
      user: publicUser(user),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "An account with this email already exists.",
        errors: { email: "An account with this email already exists." },
      });
    }

    if (error.name === "ValidationError") {
      const fieldErrors = Object.fromEntries(
        Object.entries(error.errors).map(([field, detail]) => [
          field,
          detail.message,
        ]),
      );
      return res.status(400).json({
        message: "Please check the account details.",
        errors: fieldErrors,
      });
    }

    return next(error);
  }
});

router.post("/login", async (req, res, next) => {
  const { errors, email, password } = validateLogin(req.body);

  if (Object.keys(errors).length > 0) {
    return res.status(400).json({ message: "Please fix the highlighted fields.", errors });
  }

  try {
    const user = await User.findOne({ email }).select("+password");
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: "Email or password is incorrect." });
    }

    return res.json({ token: createToken(user), user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

module.exports = router;
