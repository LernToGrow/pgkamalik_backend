require('dotenv').config();
const mongoose = require('mongoose');
const Owner = require('./src/models/Owner');

async function main() {
  await mongoose.connect(process.env.MONGO_URI);

  const email = 'admin@pgadmin.com';
  const existing = await Owner.findOne({ email });
  if (existing) {
    console.log('Admin already exists:', email);
    process.exit(0);
  }

  await Owner.create({ name: 'Admin', email, password: 'admin@123', phone: '9999999999', role: 'owner' });
  console.log('Admin created successfully!');
  console.log('  Email   :', email);
  console.log('  Password: admin@123');
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
