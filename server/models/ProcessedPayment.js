const mongoose = require('mongoose');

const processedPaymentSchema = new mongoose.Schema(
  {
    paymentId: { type: String, required: true, unique: true, index: true },
    provider: { type: String, default: 'razorpay' },
    event: { type: String, default: '' },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    amount: { type: Number, default: null },
    currency: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ProcessedPayment', processedPaymentSchema);
