const mongoose = require("mongoose");

const queueCounterSchema = new mongoose.Schema({
  serviceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Service",
    required: true,
  },
  dateKey: { type: String, required: true },
  sequence: { type: Number, default: 0 },
});

queueCounterSchema.index({ serviceId: 1, dateKey: 1 }, { unique: true });

module.exports = mongoose.model("QueueCounter", queueCounterSchema);
