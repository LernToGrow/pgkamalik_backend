const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const Owner = require('../models/Owner');
const Property = require('../models/Property');
const Room = require('../models/Room');
const TenantLead = require('../models/TenantLead');
const AppSettings = require('../models/AppSettings');

// GET /api/public/vacancies/:ownerId — list all properties with vacant beds
router.get('/vacancies/:ownerId', asyncHandler(async (req, res, next) => {
  const owner = await Owner.findById(req.params.ownerId).select('name');
  if (!owner) return next(new AppError('Not found', 404));

  const properties = await Property.find({ owner: req.params.ownerId, isActive: true });

  const result = await Promise.all(properties.map(async (p) => {
    const rooms = await Room.find({ property: p._id, isActive: true });
    const vacantBeds = [];
    rooms.forEach((r) => {
      r.beds.forEach((b) => {
        if (b.status === 'vacant') {
          vacantBeds.push({
            roomNumber: r.roomNumber,
            type: r.type,
            rent: r.rent,
            attachedBath: r.attachedBath,
            hasAC: r.hasAC,
            bedLabel: b.label,
          });
        }
      });
    });

    return {
      propertyId: p._id,
      name: p.name,
      address: p.address,
      city: p.city,
      amenities: p.amenities,
      vacantBeds,
      totalVacant: vacantBeds.length,
    };
  }));

  const withVacancy = result.filter((p) => p.totalVacant > 0);

  res.status(200).json({ status: 'success', data: { owner: owner.name, properties: withVacancy } });
}));

// POST /api/public/leads — submit enquiry
router.post('/leads', asyncHandler(async (req, res, next) => {
  const { propertyId, name, mobile, email, message } = req.body;
  if (!propertyId || !name || !mobile) return next(new AppError('Property, name and mobile are required', 400));

  const property = await Property.findById(propertyId);
  if (!property) return next(new AppError('Property not found', 404));

  const lead = await TenantLead.create({ property: propertyId, name, mobile, email, message });
  res.status(201).json({ status: 'success', data: { lead } });
}));

// GET /api/public/privacy-policy — unauthenticated, for mobile app
router.get('/privacy-policy', asyncHandler(async (req, res) => {
  const settings = await AppSettings.findOne({ _key: 'singleton' }).select('privacyPolicy');
  res.status(200).json({ status: 'success', data: { privacyPolicy: settings?.privacyPolicy || '' } });
}));

// GET /api/public/terms — unauthenticated, for mobile app
router.get('/terms', asyncHandler(async (req, res) => {
  const settings = await AppSettings.findOne({ _key: 'singleton' }).select('termsAndConditions');
  res.status(200).json({ status: 'success', data: { termsAndConditions: settings?.termsAndConditions || '' } });
}));

module.exports = router;
