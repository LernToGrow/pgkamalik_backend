const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const Owner = require('../models/Owner');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { sendMail } = require('../utils/mailer');

const signToken = (id, role) =>
  jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

const sendAuthResponse = (owner, statusCode, res) => {
  const token = signToken(owner._id, owner.role);
  res.status(statusCode).json({
    status: 'success',
    token,
    data: { owner: { id: owner._id, name: owner.name, email: owner.email, role: owner.role } },
  });
};

exports.register = asyncHandler(async (req, res, next) => {
  const { name, email, password, phone } = req.body;

  if (!name || !email || !password || !phone)
    return next(new AppError('Name, email, password and phone are required', 400));

  const exists = await Owner.findOne({ email });
  if (exists) return next(new AppError('Email is already registered', 409));

  const owner = await Owner.create({ name, email, password, phone });
  sendAuthResponse(owner, 201, res);
});

exports.login = asyncHandler(async (req, res, next) => {
  const { email, password } = req.body;

  if (!email || !password) return next(new AppError('Email and password are required', 400));

  const owner = await Owner.findOne({ email }).select('+password');
  if (!owner || !(await owner.comparePassword(password)))
    return next(new AppError('Invalid email or password', 401));

  if (owner.isSuspended)
    return next(new AppError('Your account has been suspended. Contact support.', 403));

  sendAuthResponse(owner, 200, res);
});

exports.getMe = asyncHandler(async (req, res, next) => {
  const owner = await Owner.findById(req.user.id).select('-password');
  if (!owner) return next(new AppError('Owner not found', 404));
  res.status(200).json({ status: 'success', data: { owner } });
});

exports.deleteMe = asyncHandler(async (req, res, next) => {
  const { password } = req.body;
  if (!password) return next(new AppError('Password is required to delete account', 400));

  const owner = await Owner.findById(req.user.id).select('+password');
  if (!(await owner.comparePassword(password)))
    return next(new AppError('Incorrect password', 401));

  await Owner.findByIdAndDelete(req.user.id);
  res.status(200).json({ status: 'success', message: 'Account deleted' });
});

exports.changePassword = asyncHandler(async (req, res, next) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword)
    return next(new AppError('Current and new password are required', 400));
  if (newPassword.length < 6)
    return next(new AppError('New password must be at least 6 characters', 400));

  const owner = await Owner.findById(req.user.id).select('+password');
  if (!(await owner.comparePassword(currentPassword)))
    return next(new AppError('Current password is incorrect', 401));

  owner.password = newPassword;
  await owner.save();
  res.status(200).json({ status: 'success', message: 'Password updated' });
});

exports.updateMe = asyncHandler(async (req, res, next) => {
  const { name, phone } = req.body;
  const owner = await Owner.findByIdAndUpdate(req.user.id, { name, phone }, { returnDocument: 'after', runValidators: true }).select('-password');
  res.status(200).json({ status: 'success', data: { owner } });
});

exports.savePushToken = asyncHandler(async (req, res, next) => {
  const { expoPushToken } = req.body;
  if (!expoPushToken) return next(new AppError('expoPushToken is required', 400));
  await Owner.findByIdAndUpdate(req.user.id, { expoPushToken });
  res.status(200).json({ status: 'success', message: 'Push token saved' });
});

exports.forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const owner = await Owner.findOne({ email });

  if (owner) {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const hashed = crypto.createHash('sha256').update(rawToken).digest('hex');
    owner.resetToken = hashed;
    owner.resetTokenExpiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
    await owner.save({ validateBeforeSave: false });

    const resetUrl = `${process.env.FRONTEND_URL}/reset-password/${rawToken}`;
    await sendMail({
      to: owner.email,
      subject: 'PG Admin — Reset your password',
      html: `
        <p>Hi ${owner.name},</p>
        <p>Click the link below to reset your password. It expires in 1 hour.</p>
        <a href="${resetUrl}">${resetUrl}</a>
        <p>If you did not request this, ignore this email.</p>
      `,
    });
  }

  // Always 200 to prevent email enumeration
  res.status(200).json({ status: 'success', message: 'If that email is registered, a reset link has been sent.' });
});

exports.resetPassword = asyncHandler(async (req, res, next) => {
  const hashed = crypto.createHash('sha256').update(req.params.token).digest('hex');
  const owner = await Owner.findOne({ resetToken: hashed, resetTokenExpiry: { $gt: Date.now() } });

  if (!owner) return next(new AppError('Reset link is invalid or has expired', 400));

  owner.password = req.body.password;
  owner.resetToken = null;
  owner.resetTokenExpiry = null;
  await owner.save();

  res.status(200).json({ status: 'success', message: 'Password has been reset. You can now log in.' });
});
