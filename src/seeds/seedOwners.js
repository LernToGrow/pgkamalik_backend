require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const connectDB = require('../config/db');
const Owner = require('../models/Owner');

const firstNames = [
  'Aarav','Vivaan','Aditya','Vihaan','Arjun','Sai','Reyan','Arnav','Krishna','Ishaan',
  'Rohan','Kabir','Dhruv','Ananya','Diya','Priya','Sneha','Pooja','Kavya','Meera',
  'Riya','Nisha','Isha','Aisha','Nidhi','Simran','Divya','Ankita','Sonal','Preeti',
  'Rahul','Amit','Raj','Suresh','Mahesh','Ramesh','Vikas','Nitin','Ravi','Ajay',
  'Vijay','Sanjay','Deepak','Rakesh','Naresh','Girish','Paresh','Hitesh','Dinesh','Nilesh',
  'Tejal','Hetal','Minal','Kinjal','Foram','Drashti','Riddhi','Khyati','Shruti','Nidhi',
  'Prakash','Sunil','Anil','Pankaj','Manish','Rajesh','Mukesh','Dinesh','Harish','Umesh',
  'Pooja','Rekha','Sita','Gita','Lata','Usha','Asha','Nisha','Mala','Kala',
  'Farhan','Imran','Zaid','Bilal','Asif','Akbar','Salman','Arbaaz','Junaid','Adnan',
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
  'Surat','Jaipur','Lucknow','Kanpur','Nagpur','Indore','Bhopal','Patna','Vadodara',
  'Ghaziabad','Ludhiana','Agra',
];

function rand(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function phone() {
  const prefixes = ['98','97','96','95','94','93','92','91','90','89','88','87','86','85','84','83','82','81','80','79','78','77','76','75','74','73','72','71','70'];
  return rand(prefixes) + String(Math.floor(10000000 + Math.random() * 90000000));
}

async function seed() {
  await connectDB();

  await Owner.deleteMany({});
  console.log('Cleared existing owners.');

  const plainPassword = 'Password@123';
  const hashedPassword = await bcrypt.hash(plainPassword, 10);

  const owners = [];
  const usedEmails = new Set();

  for (let i = 1; i <= 500; i++) {
    const first = rand(firstNames);
    const last = rand(lastNames);
    const city = rand(cities).toLowerCase().replace(/\s/g, '');

    let email;
    let attempt = 0;
    do {
      const suffix = attempt === 0 ? i : `${i}_${attempt}`;
      email = `${first.toLowerCase()}.${last.toLowerCase()}${suffix}@${city}pg.com`;
      attempt++;
    } while (usedEmails.has(email));
    usedEmails.add(email);

    owners.push({
      name: `${first} ${last}`,
      email,
      password: hashedPassword,
      phone: phone(),
      role: i <= 450 ? 'owner' : 'staff',
      expoPushToken: null,
    });
  }

  // insertMany skips the pre-save hook so we use the already-hashed password above
  await Owner.insertMany(owners);

  console.log(`Seeded 500 owners successfully.`);
  console.log(`Default password for all: ${plainPassword}`);
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
