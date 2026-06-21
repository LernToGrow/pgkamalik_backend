const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema({
  date: { type: Date, required: true },
  status: { type: String, enum: ['present', 'absent', 'half_day'], default: 'present' },
});

const staffSchema = new mongoose.Schema({
  property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
  name: { type: String, required: true },
  mobile: { type: String, required: true },
  role: { type: String, enum: ['caretaker', 'security', 'cleaner', 'cook', 'other'], required: true },
  salary: { type: Number, required: true },
  joinDate: { type: Date, required: true },
  isActive: { type: Boolean, default: true },
  attendance: [attendanceSchema],
  salaryPayments: [{
    month: Number,
    year: Number,
    amount: Number,
    paidDate: Date,
  }],
}, { timestamps: true });

module.exports = mongoose.model('Staff', staffSchema);
