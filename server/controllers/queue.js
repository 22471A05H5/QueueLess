const mongoose = require("mongoose");
const QueueToken = require("../models/QueueToken");
const Service = require("../models/Service");
const { getNextSequence } = require("../utils/dailyCounter");
const { getIndiaDate } = require("../utils/indiaDate");
const { expirePreviousDayTokens } = require("../utils/queueLifecycle");

const activeStatuses = ["Waiting", "Called", "In Consultation"];

function tokenPrefix(serviceName) {
  const words = serviceName.match(/[A-Za-z0-9]+/g) || ["Q"];
  return words.length > 1
    ? words.slice(0, 2).map((word) => word[0]).join("").toUpperCase()
    : words[0].slice(0, 2).toUpperCase();
}

function formatTokenNumber(serviceName, sequence) {
  return `${tokenPrefix(serviceName)}-${String(sequence).padStart(3, "0")}`;
}

function publicToken(token) {
  if (!token) return null;
  return {
    id: token._id,
    tokenNumber: token.tokenNumber,
    sequence: token.sequence,
    status: token.status,
  };
}

async function getService(serviceId) {
  if (!mongoose.isValidObjectId(serviceId)) return null;
  return Service.findById(serviceId);
}

async function createToken(req, res, next) {
  try {
    const service = await getService(req.params.serviceId);
    if (!service || service.status !== "Active") {
      return res.status(404).json({ message: "Active service not found." });
    }

    const dateKey = getIndiaDate();
    await expirePreviousDayTokens(dateKey);
    const existingToken = await QueueToken.findOne({
      serviceId: service._id,
      userId: req.user._id,
      queueDate: dateKey,
      status: { $in: activeStatuses },
    });
    if (existingToken) {
      return res.status(200).json({ token: publicToken(existingToken), existing: true });
    }

    const counter = await getNextSequence(service._id, dateKey);
    const token = await QueueToken.create({
      serviceId: service._id,
      userId: req.user._id,
      queueDate: dateKey,
      sequence: counter.sequence,
      tokenNumber: formatTokenNumber(service.serviceName, counter.sequence),
      status: "Waiting",
    });

    return res.status(201).json({ token: publicToken(token) });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "An active token already exists or this number was just issued. Please refresh and try again." });
    }
    return next(error);
  }
}

async function getQueue(req, res, next) {
  try {
    const service = await getService(req.params.serviceId);
    if (!service) return res.status(404).json({ message: "Service not found." });

    const dateKey = getIndiaDate();
    await expirePreviousDayTokens(dateKey);
    const tokens = await QueueToken.find({ serviceId: service._id, queueDate: dateKey })
      .sort({ sequence: 1 });
    const ownToken = tokens.find((token) =>
      String(token.userId) === String(req.user._id) && activeStatuses.includes(token.status))
      || tokens.find((token) => String(token.userId) === String(req.user._id));
    const activeBefore = ownToken
      ? tokens.filter((token) => token.sequence < ownToken.sequence && activeStatuses.includes(token.status)).length
      : 0;

    return res.json({
      service: { id: service._id, serviceName: service.serviceName, location: service.location },
      tokens: tokens.map(publicToken),
      myTokenId: ownToken ? String(ownToken._id) : null,
      patientsAhead: ownToken && activeStatuses.includes(ownToken.status) ? activeBefore : null,
      currentToken: publicToken(tokens.find((token) => token.status === "In Consultation")),
      calledToken: publicToken(tokens.find((token) => token.status === "Called")),
    });
  } catch (error) {
    return next(error);
  }
}

async function performQueueAction(req, res, next) {
  const { action, tokenId } = req.body || {};
  const supportedActions = ["call-next", "start", "complete", "skip", "recall"];
  if (!supportedActions.includes(action)) {
    return res.status(400).json({ message: "Queue action is invalid." });
  }

  try {
    const service = await getService(req.params.serviceId);
    if (!service) return res.status(404).json({ message: "Service not found." });
    const dateKey = getIndiaDate();
    await expirePreviousDayTokens(dateKey);
    const filter = { serviceId: service._id, queueDate: dateKey };

    if (action === "call-next") {
      const activeToken = await QueueToken.findOne({ ...filter, status: { $in: ["Called", "In Consultation"] } });
      if (activeToken) {
        return res.status(409).json({ message: "Finish or start the current called patient before calling another." });
      }
      const nextToken = await QueueToken.findOneAndUpdate(
        { ...filter, status: "Waiting" },
        { $set: { status: "Called" } },
        { new: true, sort: { sequence: 1 } },
      );
      if (!nextToken) {
        const calledDuringRequest = await QueueToken.findOne({
          ...filter,
          status: { $in: ["Called", "In Consultation"] },
        });
        if (calledDuringRequest) {
          return res.status(409).json({ message: "A patient was just called. Refresh the queue before continuing." });
        }
        return res.status(404).json({ message: "No waiting patients" });
      }
      return res.json({ message: "Next patient called.", token: publicToken(nextToken) });
    }

    if (!mongoose.isValidObjectId(tokenId)) {
      return res.status(400).json({ message: "Token ID is invalid." });
    }
    const token = await QueueToken.findOne({ ...filter, _id: tokenId });
    if (!token) return res.status(404).json({ message: "Token not found in today's queue." });

    const transitions = {
      start: { from: "Called", to: "In Consultation" },
      complete: { from: "In Consultation", to: "Completed" },
      skip: { from: "Called", to: "Skipped" },
      recall: { from: "Skipped", to: "Called" },
    };
    const transition = transitions[action];
    if (token.status !== transition.from) {
      return res.status(409).json({ message: `Only a ${transition.from.toLowerCase()} patient can be ${action === "start" ? "started" : action === "complete" ? "completed" : action === "skip" ? "skipped" : "recalled"}.` });
    }

    if (action === "recall") {
      const activeToken = await QueueToken.findOne({ ...filter, status: { $in: ["Called", "In Consultation"] } });
      if (activeToken) return res.status(409).json({ message: "Complete the active patient before recalling another." });
    }

    token.status = transition.to;
    await token.save();
    return res.json({ message: `Token ${token.tokenNumber} is now ${token.status}.`, token: publicToken(token) });
  } catch (error) {
    if (error.code === 11000 && action === "call-next") {
      return res.status(409).json({ message: "A patient was just called. Refresh the queue before continuing." });
    }
    return next(error);
  }
}

module.exports = { createToken, getQueue, performQueueAction, formatTokenNumber };
