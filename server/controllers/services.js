const mongoose = require("mongoose");
const Service = require("../models/Service");

const validStatuses = ["Active", "Inactive"];

function validateServiceInput(body, { requireStatus = false } = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) body = {};
  const errors = {};
  const serviceName = typeof body.serviceName === "string" ? body.serviceName.trim() : "";
  const location = typeof body.location === "string" ? body.location.trim() : "";
  const status = body.status;

  if (!serviceName) errors.serviceName = "Service name is required.";
  if (!location) errors.location = "Location is required.";
  if (requireStatus && !validStatuses.includes(status)) {
    errors.status = "Status must be Active or Inactive.";
  } else if (status !== undefined && !validStatuses.includes(status)) {
    errors.status = "Status must be Active or Inactive.";
  }

  return {
    errors,
    values: {
      serviceName,
      location,
      status: status === undefined ? "Active" : status,
    },
  };
}

function validationErrorResponse(error) {
  if (error.name !== "ValidationError") return null;

  const errors = Object.fromEntries(
    Object.entries(error.errors).map(([field, detail]) => [field, detail.message]),
  );
  return {
    status: 400,
    body: { message: "Please check the service details.", errors },
  };
}

async function listActiveServices(req, res, next) {
  try {
    const services = await Service.find({ status: "Active" }).sort({ serviceName: 1 });
    return res.json({ services });
  } catch (error) {
    return next(error);
  }
}

async function listServices(req, res, next) {
  try {
    const services = await Service.find().sort({ serviceName: 1 });
    return res.json({ services });
  } catch (error) {
    return next(error);
  }
}

async function createService(req, res, next) {
  const { errors, values } = validateServiceInput(req.body);
  if (Object.keys(errors).length > 0) {
    return res.status(400).json({ message: "Please fix the highlighted fields.", errors });
  }

  try {
    const service = await Service.create(values);
    return res.status(201).json({ message: "Service created.", service });
  } catch (error) {
    const validation = validationErrorResponse(error);
    if (validation) return res.status(validation.status).json(validation.body);
    return next(error);
  }
}

async function updateService(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Service ID is invalid." });
  }

  const { errors, values } = validateServiceInput(req.body, { requireStatus: true });
  if (Object.keys(errors).length > 0) {
    return res.status(400).json({ message: "Please fix the highlighted fields.", errors });
  }

  try {
    const service = await Service.findByIdAndUpdate(req.params.id, values, {
      new: true,
      runValidators: true,
    });
    if (!service) return res.status(404).json({ message: "Service not found." });
    return res.json({ message: "Service updated.", service });
  } catch (error) {
    const validation = validationErrorResponse(error);
    if (validation) return res.status(validation.status).json(validation.body);
    return next(error);
  }
}

async function toggleServiceStatus(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Service ID is invalid." });
  }

  try {
    const service = await Service.findById(req.params.id);
    if (!service) return res.status(404).json({ message: "Service not found." });

    service.status = service.status === "Active" ? "Inactive" : "Active";
    await service.save();
    return res.json({ message: "Service status updated.", service });
  } catch (error) {
    const validation = validationErrorResponse(error);
    if (validation) return res.status(validation.status).json(validation.body);
    return next(error);
  }
}

module.exports = {
  listActiveServices,
  listServices,
  createService,
  updateService,
  toggleServiceStatus,
};
