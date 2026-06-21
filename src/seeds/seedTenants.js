require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Tenant = require('../models/Tenant');
const Room = require('../models/Room');
const Property = require('../models/Property');

const firstNames = [
  'Aarav','Vivaan','Aditya','Vihaan','Arjun','Sai','Reyan','Arnav','Krishna','Ishaan',
  'Rohan','Kabir','Dhruv','Ananya','Diya','Priya','Sneha','Pooja','Kavya','Meera',
  'Riya','Nisha','Isha','Aisha','Nidhi','Simran','Divya','Ankita','Sonal','Preeti',
  'Rahul','Amit','Raj','Suresh','Mahesh','Ramesh','Vikas','Nitin','Ravi','Ajay',
  'Vijay','Sanjay','Deepak','Rakesh','Naresh','Girish','Paresh','Hitesh','Dinesh','Nilesh',
  'Tejal','Hetal','Minal','Kinjal','Foram','Drashti','Riddhi','Khyati','Shruti','Farida',
  'Prakash','Sunil','Anil','Pankaj','Manish','Rajesh','Mukesh','Harish','Umesh','Lokesh',
  'Pooja','Rekha','Sita','Gita','Lata','Usha','Asha','Mala','Kala','Vimla',
  'Farhan','Imran','Zaid','Bilal','Asif','Akbar','Salman','Junaid','Adnan','Wasim',
  'Preethi','Lakshmi','Radha','Parvathi','Saraswathi','Kamala','Vasantha','Sumathi','Malathi','Jayanthi',
];

const lastNames = [
  'Sharma','Verma','Patel','Shah','Mehta','Gupta','Singh','Kumar','Joshi','Desai',
  'Nair','Pillai','Menon','Iyer','Rao','Reddy','Naidu','Chowdary','Murthy','Krishnan',
  'Thakur','Chauhan','Rajput','Yadav','Tiwari','Pandey','Mishra','Dubey','Shukla','Tripathi',
  'Agarwal','Bansal','Goyal','Garg','Jain','Khandelwal','Mittal','Singhal','Srivastava','Saxena',
  'Khan','Sheikh','Ansari','Qureshi','Siddiqui','Mirza','Shaikh','Malik','Chaudhary','Hussain',
];

const cities = [
  'Mumbai','Delhi','Bangalore','Hyderabad','Chennai','Kolkata','Pune','Ahmedabad',
  'Surat','Jaipur','Lucknow','Kanpur','Nagpur','Indore','Patna','Vadodara',
];

const companies = [
  'Infosys','TCS','Wipro','HCL','Tech Mahindra','Accenture','Cognizant','IBM','Capgemini','LTIMindtree',
  'IIT Bombay','IIT Delhi','BITS Pilani','NIT Trichy','VIT Vellore','Symbiosis','Pune University','Mumbai University',
  'Reliance Industries','HDFC Bank','ICICI Bank','Tata Motors','Bajaj Auto','Mahindra',
];

const relations = ['Father','Mother','Brother','Sister','Spouse','Friend','Uncle','Aunt'];

function rand(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

function phone() {
  const prefixes = ['98','97','96','95','94','93','92','91','90','89','88','87','86','85','84','83','82','81','80','79','78','77','76','75','74','73','72','71','70'];
  return rand(prefixes) + String(Math.floor(10000000 + Math.random() * 90000000));
}

function aadhaar() {
  return String(Math.floor(200000000000 + Math.random() * 799999999999));
}

function randomDate(startYear, endYear) {
  const start = new Date(startYear, 0, 1);
  const end = new Date(endYear, 11, 31);
  return new Date(start.getTime() + Math.random() * (end.getTime() - start.getTime()));
}

async function seed() {
  await connectDB();

  // Fetch all active rooms with their beds
  const rooms = await Room.find({ isActive: true }).lean();
  if (rooms.length === 0) {
    console.error('No rooms found. Please seed properties and rooms first.');
    process.exit(1);
  }

  // Build a flat list of vacant bed slots: { propertyId, roomId, bedId, bedLabel }
  const availableSlots = [];
  for (const room of rooms) {
    for (const bed of room.beds) {
      if (bed.status === 'vacant') {
        availableSlots.push({
          propertyId: room.property,
          roomId: room._id,
          bedId: bed._id,
          bedLabel: bed.label,
        });
      }
    }
  }

  if (availableSlots.length === 0) {
    console.error('No vacant beds found. Cannot seed tenants.');
    process.exit(1);
  }

  const TARGET = 500;
  const count = Math.min(TARGET, availableSlots.length);
  if (count < TARGET) {
    console.warn(`Only ${availableSlots.length} vacant beds available. Seeding ${count} tenants instead of ${TARGET}.`);
  }

  // Shuffle available slots and pick `count`
  for (let i = availableSlots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [availableSlots[i], availableSlots[j]] = [availableSlots[j], availableSlots[i]];
  }
  const slots = availableSlots.slice(0, count);

  await Tenant.deleteMany({});
  console.log('Cleared existing tenants.');

  const usedEmails = new Set();
  const tenants = [];

  for (let i = 0; i < count; i++) {
    const slot = slots[i];
    const first = rand(firstNames);
    const last = rand(lastNames);
    const city = rand(cities);

    let email;
    let attempt = 0;
    do {
      const suffix = attempt === 0 ? i + 1 : `${i + 1}_${attempt}`;
      email = `${first.toLowerCase()}.${last.toLowerCase()}${suffix}@gmail.com`;
      attempt++;
    } while (usedEmails.has(email));
    usedEmails.add(email);

    const checkIn = randomDate(2022, 2025);
    const expectedCheckOut = new Date(checkIn);
    expectedCheckOut.setMonth(expectedCheckOut.getMonth() + Math.floor(6 + Math.random() * 18));

    const isMovedOut = Math.random() < 0.15; // 15% moved out
    const actualCheckOut = isMovedOut
      ? new Date(checkIn.getTime() + Math.random() * (Date.now() - checkIn.getTime()))
      : undefined;

    tenants.push({
      property: slot.propertyId,
      room: slot.roomId,
      bedId: slot.bedId,
      bedLabel: slot.bedLabel,
      name: `${first} ${last}`,
      mobile: phone(),
      email,
      aadhaar: aadhaar(),
      permanentAddress: `${Math.floor(1 + Math.random() * 999)}, ${rand(lastNames)} Nagar, ${city}`,
      companyOrCollege: rand(companies),
      emergencyContact: {
        name: `${rand(firstNames)} ${last}`,
        phone: phone(),
        relation: rand(relations),
      },
      checkInDate: checkIn,
      expectedCheckOut,
      actualCheckOut,
      noticeGivenDate: isMovedOut ? new Date(actualCheckOut.getTime() - 30 * 24 * 60 * 60 * 1000) : null,
      intendedMoveOutDate: isMovedOut ? actualCheckOut : null,
      status: isMovedOut ? 'moved_out' : 'active',
      documents: {
        aadhaar: null,
        pan: null,
        photo: null,
        agreement: null,
      },
      securityDeposit: [5000, 8000, 10000, 12000, 15000, 20000][Math.floor(Math.random() * 6)],
    });
  }

  const insertedTenants = await Tenant.insertMany(tenants);
  console.log(`Seeded ${insertedTenants.length} tenants successfully.`);

  // Mark the used beds as occupied and link tenant _id
  const bedsByRoom = {};
  for (let i = 0; i < slots.length; i++) {
    const key = slots[i].roomId.toString();
    if (!bedsByRoom[key]) bedsByRoom[key] = [];
    bedsByRoom[key].push({ bedId: slots[i].bedId.toString(), tenantId: insertedTenants[i]._id });
  }

  for (const [roomId, entries] of Object.entries(bedsByRoom)) {
    const room = rooms.find((r) => r._id.toString() === roomId);
    const updates = {};
    for (const { bedId, tenantId } of entries) {
      const idx = room.beds.findIndex((b) => b._id.toString() === bedId);
      if (idx !== -1) {
        updates[`beds.${idx}.status`] = 'occupied';
        updates[`beds.${idx}.tenant`] = tenantId;
      }
    }
    await Room.updateOne({ _id: roomId }, { $set: updates });
  }

  console.log('Updated bed statuses and linked tenants.');
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
