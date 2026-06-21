const mongoose = require('mongoose');

const expenseSchema = new mongoose.Schema({
  property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
  title: { type: String },
  category: {
    type: String,
    enum: ['electricity', 'staff_salary', 'cleaning', 'internet', 'repairs', 'food', 'miscellaneous'],
    required: true,
  },
  amount: { type: Number, required: true },
  date: { type: Date, required: true },
  description: { type: String },
  receiptPhoto: { type: String },
}, { timestamps: true });

module.exports = mongoose.model('Expense', expenseSchema);
