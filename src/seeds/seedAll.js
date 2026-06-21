/**
 * Master seed — runs in dependency order:
 * Owners → Properties → Rooms → Tenants → (all dependent tables)
 *
 * Run: npm run seed:all
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const connectDB = require('../config/db');

const Owner         = require('../models/Owner');
const Property      = require('../models/Property');
const Room          = require('../models/Room');
const Tenant        = require('../models/Tenant');
const Staff         = require('../models/Staff');
const Inventory     = require('../models/Inventory');
const Complaint     = require('../models/Complaint');
const Visitor       = require('../models/Visitor');
const RentRecord    = require('../models/RentRecord');
const SecurityDeposit = require('../models/SecurityDeposit');
const ElectricityBill = require('../models/ElectricityBill');
const Expense       = require('../models/Expense');
const Notice        = require('../models/Notice');
const TenantLead    = require('../models/TenantLead');

// ─── helpers ──────────────────────────────────────────────────────────────────
const firstNames = [
  'Aarav','Vivaan','Aditya','Vihaan','Arjun','Sai','Reyan','Arnav','Krishna','Ishaan',
  'Rohan','Kabir','Dhruv','Ananya','Diya','Priya','Sneha','Pooja','Kavya','Meera',
  'Riya','Nisha','Isha','Aisha','Nidhi','Simran','Divya','Ankita','Sonal','Preeti',
  'Rahul','Amit','Raj','Suresh','Mahesh','Ramesh','Vikas','Nitin','Ravi','Ajay',
  'Vijay','Sanjay','Deepak','Rakesh','Naresh','Girish','Paresh','Hitesh','Dinesh','Nilesh',
  'Tejal','Hetal','Minal','Kinjal','Foram','Drashti','Riddhi','Khyati','Shruti','Farida',
  'Prakash','Sunil','Anil','Pankaj','Manish','Rajesh','Mukesh','Harish','Umesh','Lokesh',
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
  'Surat','Jaipur','Lucknow','Nagpur','Indore','Patna','Vadodara','Bhopal',
];
const companies = [
  'Infosys','TCS','Wipro','HCL','Tech Mahindra','Accenture','Cognizant','IBM',
  'IIT Bombay','IIT Delhi','BITS Pilani','NIT Trichy','VIT Vellore','Pune University',
  'Reliance Industries','HDFC Bank','ICICI Bank','Tata Motors','Bajaj Auto','Mahindra',
];
const relations = ['Father','Mother','Brother','Sister','Spouse','Friend','Uncle','Aunt'];
const amenitiesList = ['WiFi','CCTV','Parking','Laundry','Gym','Mess','Hot Water','Power Backup'];

function rand(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function randInt(min, max) { return Math.floor(min + Math.random() * (max - min + 1)); }
function phone() {
  const p = ['98','97','96','95','94','93','92','91','90','89','88','87','86','85'];
  return rand(p) + String(Math.floor(10000000 + Math.random() * 90000000));
}
function aadhaar() { return String(Math.floor(200000000000 + Math.random() * 799999999999)); }
function randDate(startYear, endYear) {
  const s = new Date(startYear, 0, 1), e = new Date(endYear, 11, 31);
  return new Date(s.getTime() + Math.random() * (e.getTime() - s.getTime()));
}
function uniqueEmail(first, last, index, usedSet) {
  let attempt = 0, email;
  do {
    const suffix = attempt === 0 ? index : `${index}_${attempt}`;
    email = `${first.toLowerCase()}.${last.toLowerCase()}${suffix}@gmail.com`;
    attempt++;
  } while (usedSet.has(email));
  usedSet.add(email);
  return email;
}

// ─── main ──────────────────────────────────────────────────────────────────────
async function seed() {
  await connectDB();

  // wipe all collections
  await Promise.all([
    Owner.deleteMany({}), Property.deleteMany({}), Room.deleteMany({}),
    Tenant.deleteMany({}), Staff.deleteMany({}), Inventory.deleteMany({}),
    Complaint.deleteMany({}), Visitor.deleteMany({}), RentRecord.deleteMany({}),
    SecurityDeposit.deleteMany({}), ElectricityBill.deleteMany({}),
    Expense.deleteMany({}), Notice.deleteMany({}), TenantLead.deleteMany({}),
  ]);
  console.log('✓ Cleared all collections');

  // ── 1. OWNERS (500) ──────────────────────────────────────────────────────────
  const plainPassword = 'Password@123';
  const hashedPassword = await bcrypt.hash(plainPassword, 10);
  const usedOwnerEmails = new Set();

  // First owner is always the demo account with a known email
  const demoOwner = { name: 'Demo Owner', email: 'demo@pgadmin.com', password: hashedPassword, phone: '9800000001', role: 'owner', expoPushToken: null };
  usedOwnerEmails.add(demoOwner.email);
  const ownerDocs = [demoOwner];

  for (let i = 1; i <= 500; i++) {
    const first = rand(firstNames), last = rand(lastNames);
    const city = rand(cities).toLowerCase().replace(/\s/g, '');
    let email, attempt = 0;
    do {
      const s = attempt === 0 ? i : `${i}_${attempt}`;
      email = `${first.toLowerCase()}.${last.toLowerCase()}${s}@${city}pg.com`;
      attempt++;
    } while (usedOwnerEmails.has(email));
    usedOwnerEmails.add(email);
    ownerDocs.push({ name: `${first} ${last}`, email, password: hashedPassword, phone: phone(), role: i <= 450 ? 'owner' : 'staff', expoPushToken: null });
  }
  const owners = await Owner.insertMany(ownerDocs);
  console.log(`✓ Seeded ${owners.length} owners`);

  // ── 2. PROPERTIES (10 — one per first 10 owners) ─────────────────────────────
  const propertyDocs = [];
  for (let i = 0; i < 10; i++) {
    const city = rand(cities);
    propertyDocs.push({
      owner: owners[i]._id,
      name: `${owners[i].name.split(' ')[1]} PG ${city}`,
      address: `${randInt(1, 999)}, ${rand(lastNames)} Colony, ${city}`,
      city,
      totalFloors: randInt(2, 5),
      amenities: amenitiesList.sort(() => 0.5 - Math.random()).slice(0, randInt(3, 6)),
      photos: [],
      electricityMode: i % 2 === 0 ? 'meter' : 'fixed',
      fixedElectricityCharge: i % 2 === 0 ? 0 : 500,
      electricityRatePerUnit: i % 2 === 0 ? 8 : 0,
      isActive: true,
    });
  }
  const properties = await Property.insertMany(propertyDocs);
  console.log(`✓ Seeded ${properties.length} properties`);

  // ── 3. ROOMS (80 per property, 2 beds each, rent 9000) ───────────────────────
  const roomDocs = [];
  for (const prop of properties) {
    for (let r = 1; r <= 80; r++) {
      roomDocs.push({
        property: prop._id,
        roomNumber: String(r).padStart(3, '0'),
        floor: Math.ceil(r / 20),          // 20 rooms per floor
        type: 'double',
        rent: 9000,
        attachedBath: r % 3 === 0,
        hasAC: r % 5 === 0,
        beds: [
          { label: 'Bed A', status: 'vacant', tenant: null },
          { label: 'Bed B', status: 'vacant', tenant: null },
        ],
        isActive: true,
      });
    }
  }
  const rooms = await Room.insertMany(roomDocs);
  console.log(`✓ Seeded ${rooms.length} rooms (80 × 10 properties, 2 beds each)`);

  // ── 4. TENANTS (500 — fill beds) ─────────────────────────────────────────────
  // Build slot list from inserted rooms
  const slots = [];
  for (const room of rooms) {
    for (const bed of room.beds) {
      slots.push({ propertyId: room.property, roomId: room._id, bedId: bed._id, bedLabel: bed.label });
    }
  }
  // Shuffle & pick 500
  for (let i = slots.length - 1; i > 0; i--) {
    const j = randInt(0, i);
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  const tenantSlots = slots.slice(0, 500);

  const usedTenantEmails = new Set();
  const tenantDocs = [];
  for (let i = 0; i < 500; i++) {
    const sl = tenantSlots[i];
    const first = rand(firstNames), last = rand(lastNames);
    const email = uniqueEmail(first, last, i + 1, usedTenantEmails);
    const checkIn = randDate(2022, 2025);
    const expectedOut = new Date(checkIn); expectedOut.setMonth(expectedOut.getMonth() + randInt(6, 24));
    const isOut = Math.random() < 0.15;
    const actualOut = isOut ? new Date(checkIn.getTime() + Math.random() * (Date.now() - checkIn.getTime())) : undefined;
    tenantDocs.push({
      property: sl.propertyId, room: sl.roomId, bedId: sl.bedId, bedLabel: sl.bedLabel,
      name: `${first} ${last}`, mobile: phone(), email, aadhaar: aadhaar(),
      permanentAddress: `${randInt(1, 999)}, ${rand(lastNames)} Nagar, ${rand(cities)}`,
      companyOrCollege: rand(companies),
      emergencyContact: { name: `${rand(firstNames)} ${last}`, phone: phone(), relation: rand(relations) },
      checkInDate: checkIn, expectedCheckOut: expectedOut,
      actualCheckOut: actualOut,
      noticeGivenDate: isOut ? new Date(actualOut.getTime() - 30 * 86400000) : null,
      intendedMoveOutDate: isOut ? actualOut : null,
      status: isOut ? 'moved_out' : 'active',
      documents: { aadhaar: null, pan: null, photo: null, agreement: null },
      securityDeposit: rand([5000, 8000, 10000, 12000, 15000, 20000]),
    });
  }
  const tenants = await Tenant.insertMany(tenantDocs);
  console.log(`✓ Seeded ${tenants.length} tenants`);

  // Mark used beds as occupied and link tenant _id
  const bedsByRoom = {};
  for (let i = 0; i < tenantSlots.length; i++) {
    const sl = tenantSlots[i];
    const k = sl.roomId.toString();
    if (!bedsByRoom[k]) bedsByRoom[k] = [];
    bedsByRoom[k].push({ bedId: sl.bedId.toString(), tenantId: tenants[i]._id });
  }
  for (const [roomId, entries] of Object.entries(bedsByRoom)) {
    const room = rooms.find(r => r._id.toString() === roomId);
    const updates = {};
    for (const { bedId, tenantId } of entries) {
      const idx = room.beds.findIndex(b => b._id.toString() === bedId);
      if (idx !== -1) {
        updates[`beds.${idx}.status`] = 'occupied';
        updates[`beds.${idx}.tenant`] = tenantId;
      }
    }
    await Room.updateOne({ _id: roomId }, { $set: updates });
  }
  console.log('✓ Updated bed statuses and linked tenants');

  // active tenants for FK references
  const activeTenants = tenants.filter(t => t.status === 'active');

  // ── 5. STAFF (3–5 per property) ───────────────────────────────────────────────
  const staffRoles = ['caretaker', 'security', 'cleaner', 'cook', 'other'];
  const staffDocs = [];
  for (const prop of properties) {
    const count = randInt(3, 5);
    for (let s = 0; s < count; s++) {
      const joinDate = randDate(2020, 2024);
      const months = [];
      for (let m = 1; m <= 6; m++) {
        months.push({ month: m, year: 2025, amount: randInt(8000, 18000), paidDate: new Date(2025, m - 1, 5) });
      }
      staffDocs.push({
        property: prop._id,
        name: `${rand(firstNames)} ${rand(lastNames)}`,
        mobile: phone(),
        role: rand(staffRoles),
        salary: randInt(8000, 18000),
        joinDate,
        isActive: true,
        attendance: [1,2,3,4,5].map(d => ({ date: new Date(2025, 4, d), status: rand(['present','present','present','absent','half_day']) })),
        salaryPayments: months,
      });
    }
  }
  const staffList = await Staff.insertMany(staffDocs);
  console.log(`✓ Seeded ${staffList.length} staff members`);

  // ── 6. INVENTORY (one doc per room) ──────────────────────────────────────────
  const assetNames = ['Bed Frame','Mattress','Pillow','Almirah','Study Table','Chair','Fan','Tube Light','Mirror','Bucket'];
  const inventoryDocs = rooms.map(room => ({
    property: room.property,
    room: room._id,
    assets: assetNames.map(name => ({
      name, quantity: name === 'Bed Frame' || name === 'Mattress' || name === 'Pillow' ? 2 : 1,
      condition: Math.random() < 0.85 ? 'good' : Math.random() < 0.5 ? 'damaged' : 'missing',
    })),
  }));
  await Inventory.insertMany(inventoryDocs);
  console.log(`✓ Seeded ${inventoryDocs.length} inventory records`);

  // ── 7. COMPLAINTS (2–3 per active tenant, total ~1200) ────────────────────────
  const complaintCategories = ['water','wifi','cleaning','ac','electrical','plumbing','other'];
  const complaintDescs = {
    water:      ['Water supply is not coming','Low water pressure in bathroom','No hot water'],
    wifi:       ['WiFi is very slow','WiFi not working since yesterday','Frequent disconnection'],
    cleaning:   ['Common area not cleaned','Garbage not picked up','Bad smell in corridor'],
    ac:         ['AC is not cooling','AC making loud noise','AC remote not working'],
    electrical: ['Power socket not working','Frequent power cuts','Fuse blown in room'],
    plumbing:   ['Tap leaking','Drain blocked','Toilet flush not working'],
    other:      ['Door lock broken','Window broken','Ceiling fan wobbling'],
  };
  const complaintStatuses = ['open','assigned','in_progress','resolved'];
  const complaintDocs = [];
  for (const tenant of activeTenants.slice(0, 400)) {
    const count = randInt(1, 3);
    for (let c = 0; c < count; c++) {
      const cat = rand(complaintCategories);
      const status = rand(complaintStatuses);
      const assignedStaff = staffList.find(s => s.property.toString() === tenant.property.toString());
      complaintDocs.push({
        tenant: tenant._id, property: tenant.property, room: tenant.room,
        category: cat,
        description: rand(complaintDescs[cat]),
        priority: rand(['low','medium','high']),
        status,
        assignedTo: assignedStaff ? assignedStaff._id : undefined,
        resolutionNotes: status === 'resolved' ? 'Issue fixed by maintenance team.' : undefined,
        resolvedAt: status === 'resolved' ? new Date() : undefined,
      });
    }
  }
  await Complaint.insertMany(complaintDocs);
  console.log(`✓ Seeded ${complaintDocs.length} complaints`);

  // ── 8. VISITORS (2–4 per active tenant) ──────────────────────────────────────
  const purposes = ['Personal Visit','Parcel Delivery','Interview','Guest Stay','Emergency','Work'];
  const visitorDocs = [];
  for (const tenant of activeTenants.slice(0, 300)) {
    const count = randInt(2, 4);
    for (let v = 0; v < count; v++) {
      const inTime = randDate(2024, 2025);
      const outTime = new Date(inTime.getTime() + randInt(30, 180) * 60000);
      visitorDocs.push({
        property: tenant.property, tenant: tenant._id,
        visitorName: `${rand(firstNames)} ${rand(lastNames)}`,
        visitorMobile: phone(),
        purpose: rand(purposes),
        inTime, outTime,
      });
    }
  }
  await Visitor.insertMany(visitorDocs);
  console.log(`✓ Seeded ${visitorDocs.length} visitor logs`);

  // ── 9. RENT RECORDS (last 6 months per active tenant) ────────────────────────
  const rentDocs = [];
  const now = new Date();
  for (const tenant of activeTenants) {
    for (let mo = 0; mo < 6; mo++) {
      const d = new Date(now.getFullYear(), now.getMonth() - mo, 1);
      const month = d.getMonth() + 1;
      const year = d.getFullYear();
      const elec = randInt(100, 600);
      const total = 9000 + elec;
      const status = mo === 0 ? rand(['pending','paid']) : 'paid';
      rentDocs.push({
        tenant: tenant._id, property: tenant.property,
        month, year, rentAmount: 9000, electricityAmount: elec,
        lateFee: Math.random() < 0.1 ? 200 : 0,
        totalAmount: total,
        dueDate: new Date(year, month - 1, 5),
        paidDate: status === 'paid' ? new Date(year, month - 1, randInt(1, 10)) : undefined,
        paidAmount: status === 'paid' ? total : 0,
        status,
        paymentMode: rand(['cash','upi','bank_transfer']),
      });
    }
  }
  await RentRecord.insertMany(rentDocs);
  console.log(`✓ Seeded ${rentDocs.length} rent records`);

  // ── 10. SECURITY DEPOSITS (one per tenant) ───────────────────────────────────
  const depositDocs = tenants.map(tenant => {
    const isOut = tenant.status === 'moved_out';
    const refundStatus = isOut ? rand(['refunded','partial','pending']) : 'pending';
    const deductions = isOut && Math.random() < 0.4
      ? [{ category: rand(['cleaning','damage','other']), amount: randInt(500, 2000), reason: 'Damage during stay' }]
      : [];
    const refundAmount = refundStatus === 'refunded' ? tenant.securityDeposit - deductions.reduce((s, d) => s + d.amount, 0)
      : refundStatus === 'partial' ? Math.floor(tenant.securityDeposit / 2) : 0;
    return {
      tenant: tenant._id, property: tenant.property,
      depositAmount: tenant.securityDeposit,
      depositDate: tenant.checkInDate,
      paymentMode: rand(['cash','upi','bank_transfer','cheque']),
      notes: 'Collected at check-in',
      deductions,
      refundAmount,
      refundDate: refundStatus !== 'pending' ? tenant.actualCheckOut : undefined,
      refundStatus,
    };
  });
  await SecurityDeposit.insertMany(depositDocs);
  console.log(`✓ Seeded ${depositDocs.length} security deposits`);

  // ── 11. ELECTRICITY BILLS (last 6 months per active tenant) ──────────────────
  const elecDocs = [];
  for (const tenant of activeTenants) {
    const prop = properties.find(p => p._id.toString() === tenant.property.toString());
    const mode = prop ? prop.electricityMode : 'fixed';
    for (let mo = 0; mo < 6; mo++) {
      const d = new Date(now.getFullYear(), now.getMonth() - mo, 1);
      const month = d.getMonth() + 1, year = d.getFullYear();
      const prevReading = mode === 'meter' ? randInt(1000, 5000) : undefined;
      const currReading = mode === 'meter' ? (prevReading + randInt(50, 200)) : undefined;
      const units = mode === 'meter' ? currReading - prevReading : undefined;
      const amount = mode === 'meter' ? units * 8 : 500;
      elecDocs.push({
        tenant: tenant._id, property: tenant.property, room: tenant.room,
        month, year, mode,
        fixedCharge: mode === 'fixed' ? 500 : 0,
        previousReading: prevReading, currentReading: currReading,
        unitsConsumed: units, ratePerUnit: mode === 'meter' ? 8 : undefined,
        amount, dueDate: new Date(year, month - 1, 10),
      });
    }
  }
  await ElectricityBill.insertMany(elecDocs);
  console.log(`✓ Seeded ${elecDocs.length} electricity bills`);

  // ── 12. EXPENSES (15–20 per property per month, last 3 months) ───────────────
  const expCategories = ['electricity','staff_salary','cleaning','internet','repairs','food','miscellaneous'];
  const expTitles = {
    electricity: 'Monthly Electricity Bill', staff_salary: 'Staff Salary Payment',
    cleaning: 'Cleaning Supplies', internet: 'Internet/Broadband Bill',
    repairs: 'Repair & Maintenance', food: 'Mess Food Supplies', miscellaneous: 'Miscellaneous Expense',
  };
  const expenseDocs = [];
  for (const prop of properties) {
    for (let mo = 0; mo < 3; mo++) {
      const d = new Date(now.getFullYear(), now.getMonth() - mo, 1);
      const count = randInt(15, 20);
      for (let e = 0; e < count; e++) {
        const cat = rand(expCategories);
        expenseDocs.push({
          property: prop._id, title: expTitles[cat], category: cat,
          amount: randInt(500, 15000),
          date: new Date(d.getFullYear(), d.getMonth(), randInt(1, 28)),
          description: `${expTitles[cat]} for ${d.toLocaleString('default', { month: 'long' })} ${d.getFullYear()}`,
        });
      }
    }
  }
  await Expense.insertMany(expenseDocs);
  console.log(`✓ Seeded ${expenseDocs.length} expenses`);

  // ── 13. NOTICES (5–8 per property) ───────────────────────────────────────────
  const noticeTitles = [
    'Water Supply Interruption','Rent Due Reminder','Maintenance Work Scheduled',
    'New Rules for Common Areas','Festival Holiday Notice','Parking Guidelines Updated',
    'Hygiene & Cleanliness Drive','Guest Policy Reminder','Emergency Contact Update',
  ];
  const noticeDocs = [];
  for (const prop of properties) {
    const count = randInt(5, 8);
    for (let n = 0; n < count; n++) {
      const sentAt = randDate(2024, 2025);
      const expiresAt = new Date(sentAt); expiresAt.setDate(expiresAt.getDate() + 30);
      noticeDocs.push({
        property: prop._id,
        title: rand(noticeTitles),
        message: `Dear residents, this is an important notice regarding the above subject. Please cooperate and follow the guidelines. Contact management for queries.`,
        sentVia: Math.random() < 0.5 ? ['app'] : ['app','sms'],
        sentAt, expiresAt,
      });
    }
  }
  await Notice.insertMany(noticeDocs);
  console.log(`✓ Seeded ${noticeDocs.length} notices`);

  // ── 14. TENANT LEADS (10–15 per property) ────────────────────────────────────
  const leadMessages = [
    'Looking for a single room near metro','Need a bed with attached bath',
    'Looking for AC room','Budget around 8000–10000','Available from next month',
    'Need vegetarian food facility','Looking for long-term stay',
  ];
  const leadStatuses = ['new','contacted','converted','rejected'];
  const leadDocs = [];
  for (const prop of properties) {
    const count = randInt(10, 15);
    for (let l = 0; l < count; l++) {
      const first = rand(firstNames), last = rand(lastNames);
      leadDocs.push({
        property: prop._id,
        name: `${first} ${last}`,
        mobile: phone(),
        email: `${first.toLowerCase()}${randInt(1, 999)}@gmail.com`,
        message: rand(leadMessages),
        status: rand(leadStatuses),
      });
    }
  }
  await TenantLead.insertMany(leadDocs);
  console.log(`✓ Seeded ${leadDocs.length} tenant leads`);

  // ── summary ───────────────────────────────────────────────────────────────────
  console.log('\n════════════════════════════════════════');
  console.log('  SEED COMPLETE');
  console.log('════════════════════════════════════════');
  console.log(`  Owners            : ${owners.length}  (password: ${plainPassword})`);
  console.log(`  Demo login        : demo@pgadmin.com / ${plainPassword}  ← has properties`);
  console.log(`  Properties        : ${properties.length}  (first 10 owners each have 1)`);
  console.log(`  Rooms             : ${rooms.length}  (80 per property, 2 beds, ₹9000)`);
  console.log(`  Tenants           : ${tenants.length}`);
  console.log(`  Staff             : ${staffList.length}`);
  console.log(`  Inventory records : ${inventoryDocs.length}`);
  console.log(`  Complaints        : ${complaintDocs.length}`);
  console.log(`  Visitors          : ${visitorDocs.length}`);
  console.log(`  Rent records      : ${rentDocs.length}`);
  console.log(`  Security deposits : ${depositDocs.length}`);
  console.log(`  Electricity bills : ${elecDocs.length}`);
  console.log(`  Expenses          : ${expenseDocs.length}`);
  console.log(`  Notices           : ${noticeDocs.length}`);
  console.log(`  Tenant leads      : ${leadDocs.length}`);
  console.log('════════════════════════════════════════\n');

  await mongoose.disconnect();
}

seed().catch(err => { console.error('Seed failed:', err); process.exit(1); });
