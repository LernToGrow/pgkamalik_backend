const RentRecord = require('../models/RentRecord');
const Property = require('../models/Property');
const Tenant = require('../models/Tenant');
const Owner = require('../models/Owner');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const MODE_LABEL = { cash: 'Cash', upi: 'UPI', bank_transfer: 'Bank Transfer', cheque: 'Cheque', other: 'Other' };

exports.getRentRecords = asyncHandler(async (req, res) => {
  // Scope to properties owned by the logged-in user
  const ownerProperties = await Property.find({ owner: req.user.id, isActive: true }).select('_id');
  const ownerPropertyIds = ownerProperties.map((p) => p._id);

  const filter = { property: { $in: ownerPropertyIds } };
  if (req.query.propertyId) filter.property = req.query.propertyId;
  if (req.query.tenantId) filter.tenant = req.query.tenantId;
  if (req.query.month) filter.month = Number(req.query.month);
  if (req.query.year) filter.year = Number(req.query.year);
  if (req.query.status) filter.status = req.query.status;
  if (req.query.search) {
    const re = { $regex: req.query.search, $options: 'i' };
    const matchingTenants = await Tenant.find({ $or: [{ name: re }, { mobile: re }] }).select('_id');
    filter.tenant = { $in: matchingTenants.map((t) => t._id) };
  }

  const page  = Math.max(1, parseInt(req.query.page)  || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 10));
  const skip  = (page - 1) * limit;

  const [total, records] = await Promise.all([
    RentRecord.countDocuments(filter),
    RentRecord.find(filter)
      .populate('tenant', 'name mobile bedLabel')
      .populate('property', 'name')
      .sort({ year: -1, month: -1 })
      .skip(skip)
      .limit(limit),
  ]);

  res.status(200).json({
    status: 'success',
    results: records.length,
    data: { records },
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
});

exports.getRentRecord = asyncHandler(async (req, res, next) => {
  const record = await RentRecord.findById(req.params.id)
    .populate('tenant', 'name mobile')
    .populate('property', 'name');
  if (!record) return next(new AppError('Rent record not found', 404));
  res.status(200).json({ status: 'success', data: { record } });
});

exports.generateMonthlyRent = asyncHandler(async (req, res, next) => {
  const { propertyId, month, year, dueDate } = req.body;

  if (!propertyId || !month || !year || !dueDate)
    return next(new AppError('Property, month, year and due date are required', 400));

  if (month < 1 || month > 12) return next(new AppError('Month must be between 1 and 12', 400));

  const tenants = await Tenant.find({ property: propertyId, status: 'active' }).populate('room', 'rent');

  if (tenants.length === 0) return next(new AppError('No active tenants found for this property', 404));

  const existing = await RentRecord.find({ property: propertyId, month: Number(month), year: Number(year) });
  const existingTenantIds = new Set(existing.map((r) => r.tenant.toString()));

  const toCreate = tenants
    .filter((t) => !existingTenantIds.has(t._id.toString()))
    .map((t) => {
      const rentAmount = t.room?.rent || 0;
      return {
        tenant: t._id,
        property: propertyId,
        month: Number(month),
        year: Number(year),
        rentAmount,
        electricityAmount: 0,
        lateFee: 0,
        totalAmount: rentAmount,
        dueDate: new Date(dueDate),
        status: 'pending',
      };
    });

  if (toCreate.length === 0)
    return res.status(200).json({ status: 'success', message: 'Rent already generated for all tenants', created: 0 });

  const created = await RentRecord.insertMany(toCreate);
  res.status(201).json({ status: 'success', message: `Rent generated for ${created.length} tenants`, data: { created } });
});

exports.createRentRecord = asyncHandler(async (req, res, next) => {
  const { tenant, property, month, year, rentAmount, dueDate } = req.body;
  if (!tenant || !property || !month || !year || !rentAmount || !dueDate)
    return next(new AppError('Tenant, property, month, year, rent amount and due date are required', 400));

  const record = await RentRecord.create(req.body);
  res.status(201).json({ status: 'success', data: { record } });
});

exports.markRentPaid = asyncHandler(async (req, res, next) => {
  const { paidAmount, paymentMode, notes, paidDate } = req.body;

  if (!paidAmount || paidAmount <= 0) return next(new AppError('Paid amount must be greater than 0', 400));

  const record = await RentRecord.findById(req.params.id);
  if (!record) return next(new AppError('Rent record not found', 404));
  if (record.status === 'paid') return next(new AppError('This rent record is already fully paid', 400));

  record.paidAmount = paidAmount;
  record.paidDate = paidDate ? new Date(paidDate) : new Date();
  record.paymentMode = paymentMode || 'cash';
  record.notes = notes;
  record.status = paidAmount >= record.totalAmount ? 'paid' : 'partial';
  await record.save();

  res.status(200).json({ status: 'success', data: { record } });
});

exports.applyLateFee = asyncHandler(async (req, res, next) => {
  const { lateFee } = req.body;
  if (!lateFee || lateFee < 0) return next(new AppError('Late fee must be a positive number', 400));

  const record = await RentRecord.findById(req.params.id);
  if (!record) return next(new AppError('Rent record not found', 404));
  if (record.status === 'paid') return next(new AppError('Cannot apply late fee to a paid record', 400));

  record.lateFee = lateFee;
  record.totalAmount = record.rentAmount + record.electricityAmount + lateFee;
  await record.save();

  res.status(200).json({ status: 'success', data: { record } });
});

exports.updateRentRecord = asyncHandler(async (req, res, next) => {
  const record = await RentRecord.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after', runValidators: true });
  if (!record) return next(new AppError('Rent record not found', 404));
  res.status(200).json({ status: 'success', data: { record } });
});

exports.downloadReceipt = asyncHandler(async (req, res, next) => {
  const record = await RentRecord.findById(req.params.id)
    .populate('tenant', 'name mobile bedLabel')
    .populate({ path: 'property', select: 'name address city owner' });

  if (!record) return next(new AppError('Rent record not found', 404));

  // Ownership check
  const prop = await Property.findById(record.property._id).select('owner');
  if (prop.owner.toString() !== req.user.id) return next(new AppError('Not authorised', 403));

  const owner = await Owner.findById(req.user.id).select('name phone');

  const PDFDocument = require('pdfkit');
  const doc = new PDFDocument({ margin: 50, size: 'A4' });

  const tenantName = record.tenant?.name || 'Tenant';
  const filename = `receipt-${MONTHS[record.month - 1]}-${record.year}-${tenantName.replace(/\s+/g, '_')}.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  doc.pipe(res);

  const PRIMARY = '#4f46e5';
  const GREEN   = '#059669';
  const L = 50, W = 495;

  // ── Header bar ──
  doc.rect(0, 0, 595, 70).fill(PRIMARY);
  doc.fillColor('#ffffff').fontSize(18).font('Helvetica-Bold')
    .text('RENT RECEIPT', L, 16, { width: 260, lineBreak: false });
  doc.fillColor('#d4d4f7').fontSize(9).font('Helvetica')
    .text(`#${record._id.toString().slice(-6).toUpperCase()}`, L, 16, { width: W, align: 'right', lineBreak: false });
  doc.fillColor('#ccccee').fontSize(9)
    .text(record.property?.name || '', L, 38, { width: 260, lineBreak: false });
  doc.fillColor('#d4d4f7')
    .text(`${new Date().toLocaleDateString('en-IN')}  |  ${MONTHS[record.month - 1]} ${record.year}`, L, 38, { width: W, align: 'right', lineBreak: false });

  // position cursor below header with a zero-height spacer
  doc.fontSize(1).text('', L, 82);

  // label left + value right on the same line
  // lineBreak:false keeps doc.y frozen after label, so value draws at same y safely
  const row = (label, value, opts = {}) => {
    const { bold = false, divider = true, size = 10.5 } = opts;
    const font = bold ? 'Helvetica-Bold' : 'Helvetica';
    const color = bold ? '#0f172a' : '#374151';
    const rowY = doc.y;
    doc.fontSize(size).font(font).fillColor(color)
      .text(label, L, rowY, { width: 260, lineBreak: false });
    doc.text(value, L, rowY, { width: W, align: 'right' });
    if (divider) {
      doc.strokeColor('#f1f5f9').lineWidth(0.5).moveTo(L, doc.y).lineTo(L + W, doc.y).stroke();
    }
    doc.moveDown(0.2);
  };

  const divider = (color = '#e2e8f0') => {
    doc.strokeColor(color).lineWidth(1).moveTo(L, doc.y).lineTo(L + W, doc.y).stroke();
    doc.moveDown(0.4);
  };

  // ── Tenant / Owner ──
  const address = [record.property?.address, record.property?.city].filter(Boolean).join(', ');
  doc.moveDown(0.5);
  row('RECEIVED FROM', 'PROPERTY / OWNER', { size: 8, divider: false });
  row(tenantName, owner?.name || '', { bold: true, divider: false });
  row(record.tenant?.mobile || ' ', owner?.phone || ' ', { divider: false });
  row(record.tenant?.bedLabel ? `Bed: ${record.tenant.bedLabel}` : ' ', address, { divider: false });

  doc.moveDown(0.4);
  divider();

  // ── Charges ──
  doc.fontSize(8).fillColor('#94a3b8').font('Helvetica-Bold').text('CHARGES');
  doc.moveDown(0.3);
  row('Rent Amount', `Rs. ${record.rentAmount.toLocaleString('en-IN')}`);
  if (record.electricityAmount) row('Electricity', `Rs. ${record.electricityAmount.toLocaleString('en-IN')}`);
  if (record.lateFee) row('Late Fee', `Rs. ${record.lateFee.toLocaleString('en-IN')}`);
  divider('#cbd5e1');
  row('Total Amount', `Rs. ${record.totalAmount.toLocaleString('en-IN')}`, { bold: true, divider: false });

  doc.moveDown(0.4);
  divider();

  // ── Payment Details ──
  doc.fontSize(8).fillColor('#94a3b8').font('Helvetica-Bold').text('PAYMENT DETAILS');
  doc.moveDown(0.3);
  const paidOn = record.paidDate ? new Date(record.paidDate).toLocaleDateString('en-IN') : '—';
  row('Amount Paid', `Rs. ${(record.paidAmount || 0).toLocaleString('en-IN')}`);
  row('Payment Mode', MODE_LABEL[record.paymentMode] || record.paymentMode || '—');
  row('Paid On', paidOn, { divider: false });

  // ── Status stamp ──
  doc.moveDown(0.5);
  const statusLabel = record.status === 'paid' ? 'PAID IN FULL' : record.status === 'partial' ? 'PARTIALLY PAID' : (record.status || '').toUpperCase();
  const statusColor = record.status === 'paid' ? GREEN : '#d97706';
  doc.fontSize(13).font('Helvetica-Bold').fillColor(statusColor)
    .text(statusLabel, L, doc.y, { width: W, align: 'right' });

  // ── Footer ──
  doc.moveDown(1);
  divider();
  doc.fontSize(8.5).fillColor('#94a3b8').font('Helvetica')
    .text('Thank you for your payment.', L, doc.y, { width: W, align: 'center' });
  doc.moveDown(0.3);
  doc.fontSize(8).text('Generated by PG Admin', L, doc.y, { width: W, align: 'center' });

  doc.end();
});
