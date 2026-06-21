const AppError = require('../utils/AppError');

const handleCastError = (err) => new AppError(`Invalid ${err.path}: ${err.value}`, 400);
const handleDuplicateKey = (err) => new AppError(`Duplicate value for field: ${Object.keys(err.keyValue).join(', ')}`, 400);
const handleValidationError = (err) => new AppError(Object.values(err.errors).map((e) => e.message).join('. '), 400);
const handleJWTError = () => new AppError('Invalid token. Please log in again.', 401);
const handleJWTExpired = () => new AppError('Token expired. Please log in again.', 401);

const errorHandler = (err, req, res, next) => {
  let error = { ...err, message: err.message };

  if (err.name === 'CastError') error = handleCastError(err);
  if (err.code === 11000) error = handleDuplicateKey(err);
  if (err.name === 'ValidationError') error = handleValidationError(err);
  if (err.name === 'JsonWebTokenError') error = handleJWTError();
  if (err.name === 'TokenExpiredError') error = handleJWTExpired();

  const statusCode = error.statusCode || 500;
  const message = error.isOperational ? error.message : 'Internal server error';

  if (process.env.NODE_ENV === 'development') {
    return res.status(statusCode).json({ status: 'error', message, stack: err.stack });
  }

  res.status(statusCode).json({ status: 'error', message });
};

module.exports = errorHandler;
