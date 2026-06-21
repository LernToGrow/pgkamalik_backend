require('dotenv').config();
const mongoose = require('mongoose');
const Owner = require('./src/models/Owner');

(async () => {
  if (!process.env.SUPERADMIN_EMAIL || !process.env.SUPERADMIN_PASSWORD) {
    console.error('Set SUPERADMIN_EMAIL and SUPERADMIN_PASSWORD in .env');
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to MongoDB');

  const existing = await Owner.findOne({ email: process.env.SUPERADMIN_EMAIL });

  if (existing) {
    existing.password = process.env.SUPERADMIN_PASSWORD;
    existing.role = 'superadmin';
    existing.isSuspended = false;
    await existing.save(); // triggers bcrypt pre-save hook
    console.log(`Superadmin updated: ${existing.email}`);
  } else {
    const superadmin = new Owner({
      name: 'Superadmin',
      email: process.env.SUPERADMIN_EMAIL,
      password: process.env.SUPERADMIN_PASSWORD,
      phone: '0000000000',
      role: 'superadmin',
    });
    await superadmin.save(); // triggers bcrypt pre-save hook
    console.log(`Superadmin created: ${superadmin.email}`);
  }

  await mongoose.disconnect();
  process.exit(0);
})();
