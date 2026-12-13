const mongoose = require("mongoose");
const QueueToken = require("../models/QueueToken");
const Service = require("../models/Service");
const { formatTokenNumber } = require("./queue");
const { getNextSequence } = require("../utils/dailyCounter");
const { getIndiaDate } = require("../utils/indiaDate");
const { expirePreviousDayTokens } = require("../utils/queueLifecycle");

const activeStatuses = ["Waiting", "Called", "In Consultation"];

function isCustomer(req, res) {
  if (req.user.role === "customer") return true;
  res.status(403).json({ message: "Customer access is required." });
  return false;
}

function tokenResponse(token, service) {
  return {
    id: String(token._id),
    tokenNumber: token.tokenNumber,
    status: token.status,
    createdAt: token.createdAt,
    service: service
      ? { id: String(service._id), serviceName: service.serviceName, location: service.location }
      : null,
  };
}

async function createCustomerToken(req, res, next) {
  if (!isCustomer(req, res)) return;
  const serviceId = req.body && req.body.serviceId;
  if (!mongoose.isValidObjectId(serviceId)) {
    return res.status(400).json({ message: "A valid serviceId is required." });
  }

  try {
    const service = await Service.findById(serviceId);
    if (!service || service.status !== "Active") {
      return res.status(404).json({ message: "Active service not found." });
    }

    const queueDate = getIndiaDate();
    await expirePreviousDayTokens(queueDate);
    const existingToken = await QueueToken.findOne({
      serviceId: service._id,
      userId: req.user._id,
      queueDate,
      status: { $in: activeStatuses },
    });
    if (existingToken) {
      return res.status(409).json({ message: "You already have an active token for this service." });
    }

    const counter = await getNextSequence(service._id, queueDate);
    const token = await QueueToken.create({
      serviceId: service._id,
      userId: req.user._id,
      queueDate,
      sequence: counter.sequence,
      tokenNumber: formatTokenNumber(service.serviceName, counter.sequence),
      status: "Waiting",
    });

    return res.status(201).json({ token: tokenResponse(token, service) });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "An active token already exists or this number was just issued. Please refresh and try again." });
    }
    return next(error);
  }
}

async function getCurrentCustomerTokens(req, res, next) {
  if (!isCustomer(req, res)) return;
  try {
    const queueDate = getIndiaDate();
    await expirePreviousDayTokens(queueDate);
    const tokens = await QueueToken.find({
      userId: req.user._id,
      queueDate,
      status: { $in: activeStatuses },
    })
      .sort({ createdAt: -1 })
      .populate("serviceId", "serviceName location");

    const currentTokens = await Promise.all(tokens.map(async (token) => {
      const service = token.serviceId;
      if (!service) return null;
      const dateKey = token.queueDate;

      const [peopleAhead, servingToken] = await Promise.all([
        QueueToken.countDocuments({
          serviceId: service._id,
          queueDate: dateKey,
          status: "Waiting",
          sequence: { $lt: token.sequence },
        }),
        QueueToken.findOne({
          serviceId: service._id,
          queueDate: dateKey,
          status: { $in: ["Called", "In Consultation"] },
        }).select("tokenNumber"),
      ]);

      return {
        ...tokenResponse(token, service),
        peopleAhead,
        position: peopleAhead + 1,
        currentlyServing: servingToken ? servingToken.tokenNumber : null,
      };
    }));

    return res.json({ tokens: currentTokens.filter(Boolean) });
  } catch (error) {
    return next(error);
  }
}

async function getCustomerTokenHistory(req, res, next) {
  if (!isCustomer(req, res)) return;
  try {
    await expirePreviousDayTokens();
    const tokens = await QueueToken.find({
      userId: req.user._id,
      status: { $in: ["Completed", "Skipped", "Cancelled", "Expired"] },
    })
      .sort({ createdAt: -1 })
      .populate("serviceId", "serviceName location");
    return res.json({
      tokens: tokens.map((token) => tokenResponse(token, token.serviceId)),
    });
  } catch (error) {
    return next(error);
  }
}

async function cancelCustomerToken(req, res, next) {
  if (!isCustomer(req, res)) return;
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Token ID is invalid." });
  }

  try {
    const queueDate = getIndiaDate();
    await expirePreviousDayTokens(queueDate);
    const existingToken = await QueueToken.findOne({
      _id: req.params.id,
      userId: req.user._id,
      queueDate,
    });
    if (!existingToken) return res.status(404).json({ message: "Token not found." });
    if (existingToken.status !== "Waiting") {
      return res.status(409).json({ message: "Only a waiting token can be cancelled." });
    }

    const token = await QueueToken.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id, queueDate, status: "Waiting" },
      { $set: { status: "Cancelled" } },
      { new: true },
    ).populate("serviceId", "serviceName location");
    if (!token) {
      return res.status(409).json({ message: "Only a waiting token can be cancelled." });
    }
    return res.json({ message: "Token cancelled.", token: tokenResponse(token, token.serviceId) });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  createCustomerToken,
  getCurrentCustomerTokens,
  getCustomerTokenHistory,
  cancelCustomerToken,
};
