const mongoose = require("mongoose");

const queueTokenSchema = new mongoose.Schema(
  {
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Service",
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    queueDate: { type: String, required: true },
    sequence: { type: Number, required: true },
    tokenNumber: { type: String, required: true },
    status: {
      type: String,
      enum: ["Waiting", "Called", "In Consultation", "Completed", "Skipped", "Cancelled", "Expired"],
      default: "Waiting",
    },
  },
  { timestamps: true, autoIndex: false },
);

queueTokenSchema.index({ serviceId: 1, queueDate: 1, sequence: 1 }, { unique: true });
queueTokenSchema.index({ serviceId: 1, queueDate: 1, tokenNumber: 1 }, { unique: true });
queueTokenSchema.index(
  { serviceId: 1, queueDate: 1, userId: 1 },
  {
    name: "serviceId_1_queueDate_1_userId_1_active",
    unique: true,
    partialFilterExpression: { status: { $in: ["Waiting", "Called", "In Consultation"] } },
  },
);
queueTokenSchema.index(
  { serviceId: 1, queueDate: 1 },
  {
    name: "serviceId_1_queueDate_1_called_active",
    unique: true,
    partialFilterExpression: { status: { $in: ["Called", "In Consultation"] } },
  },
);

module.exports = mongoose.model("QueueToken", queueTokenSchema);
