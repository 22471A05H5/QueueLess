const mongoose = require("mongoose");

const queueCounterSchema = new mongoose.Schema({
  serviceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Service",
    required: true,
  },
  queueDate: { type: String, required: true },
  sequence: { type: Number, default: 0 },
}, { autoIndex: false });

queueCounterSchema.index({ serviceId: 1, queueDate: 1 }, { unique: true });

module.exports = mongoose.model("QueueCounter", queueCounterSchema);
