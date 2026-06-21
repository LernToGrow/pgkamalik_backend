const mongoose = require('mongoose');

const assetSchema = new mongoose.Schema({
  name: { type: String, required: true },
  quantity: { type: Number, default: 1 },
  condition: { type: String, enum: ['good', 'damaged', 'missing'], default: 'good' },
});

const inventorySchema = new mongoose.Schema({
  property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
  room: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
  assets: [assetSchema],
}, { timestamps: true });

module.exports = mongoose.model('Inventory', inventorySchema);
