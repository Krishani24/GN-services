const mongoose = require('mongoose');
require('dotenv').config();

const User = require('./models/User.model');
const Citizen = require('./models/Citizen.model');
const GN = require('./models/GN.model');
const GNDivision = require('./models/GNDivision.model');
const Appointment = require('./models/Appointment.model');
const Document = require('./models/Document.model');

const seed = async () => {
  await mongoose.connect(process.env.MONGO_URI);

  await Promise.all([
    User.deleteMany({}),
    Citizen.deleteMany({}),
    GN.deleteMany({}),
    GNDivision.deleteMany({}),
    Appointment.deleteMany({}),
    Document.deleteMany({}),
  ]);

  const division = await GNDivision.create({
    divisionCode: 'COL-01',
    divisionName: 'Colombo 01',
    dsDivision: 'Colombo',
    district: 'Colombo',
    province: 'Western',
  });

  const adminUser = await User.create({ email: 'admin@gov.lk', password: 'Admin123!', role: 'admin', isVerified: true });
  const officerUser = await User.create({ email: 'officer@gov.lk', password: 'Officer123!', role: 'gn', isVerified: true });
  const citizenUser = await User.create({ email: 'citizen@gov.lk', password: 'Citizen123!', role: 'citizen', isVerified: true });

  const officer = await GN.create({
    userId: officerUser._id,
    name: 'Nimal Perera',
    gnCode: 'COL-001',
    divisionId: 'COL-01',
    divisionName: 'Colombo 01',
    gnDivisionId: division._id,
    phone: '0771234567',
    status: 'available',
  });
  await GNDivision.findByIdAndUpdate(division._id, { assignedOfficerId: officer._id });

  const citizen = await Citizen.create({
    userId: citizenUser._id,
    fullName: 'Kamal Silva',
    nic: '200012345678',
    phone: '0712345678',
    address: 'No 10, Main Street, Colombo',
    divisionId: 'COL-01',
    gnDivisionId: division._id,
    gnId: officer._id,
  });

  await Appointment.create({
    citizenId: citizen._id,
    gnId: officer._id,
    documentType: 'residence_certificate',
    appointmentDate: new Date(),
    timeSlot: '09:00 - 09:30',
    status: 'confirmed',
  });

  await Document.create({
    citizenId: citizen._id,
    gnId: officer._id,
    documentType: 'residence_certificate',
    checklist: [{ item: 'NIC Copy', required: true, submitted: true }, { item: 'Utility Bill', required: true, submitted: false }],
    status: 'submitted',
  });

  console.log('Seed data created');
  await mongoose.disconnect();
};

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
