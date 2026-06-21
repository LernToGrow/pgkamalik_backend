/**
 * Unit tests for: AppError, asyncHandler, auth middleware, errorHandler
 * These do not require a DB connection — no setup.js import.
 */
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const auth = require('../middleware/auth');
const errorHandler = require('../middleware/errorHandler');
const jwt = require('jsonwebtoken');

const SECRET = 'unit_test_secret';
process.env.JWT_SECRET = SECRET;

// ─── AppError ─────────────────────────────────────────────────────────────────

describe('AppError', () => {
  it('extends Error', () => {
    expect(new AppError('msg', 400)).toBeInstanceOf(Error);
  });

  it('stores message', () => {
    expect(new AppError('Not found', 404).message).toBe('Not found');
  });

  it('stores statusCode', () => {
    expect(new AppError('Bad', 400).statusCode).toBe(400);
  });

  it('sets isOperational to true', () => {
    expect(new AppError('Oops', 500).isOperational).toBe(true);
  });

  it('captures stack trace', () => {
    expect(new AppError('err', 400).stack).toBeDefined();
  });
});

// ─── asyncHandler ─────────────────────────────────────────────────────────────

describe('asyncHandler', () => {
  const mockRes = {};

  it('calls fn with req, res, next', async () => {
    const fn = jest.fn().mockResolvedValue('ok');
    const wrapped = asyncHandler(fn);
    const req = {}, next = jest.fn();
    await wrapped(req, mockRes, next);
    expect(fn).toHaveBeenCalledWith(req, mockRes, next);
  });

  it('forwards thrown errors to next()', async () => {
    const err = new Error('boom');
    const fn = jest.fn().mockRejectedValue(err);
    const wrapped = asyncHandler(fn);
    const next = jest.fn();
    await wrapped({}, mockRes, next);
    expect(next).toHaveBeenCalledWith(err);
  });

  it('does NOT call next() when fn resolves successfully', async () => {
    const fn = jest.fn().mockResolvedValue('done');
    const wrapped = asyncHandler(fn);
    const next = jest.fn();
    await wrapped({}, mockRes, next);
    expect(next).not.toHaveBeenCalled();
  });
});

// ─── auth middleware ──────────────────────────────────────────────────────────

describe('auth middleware', () => {
  const makeReq = (authHeader) => ({ headers: { authorization: authHeader } });
  const makeRes = () => {
    const res = {};
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
    return res;
  };

  it('returns 401 when Authorization header is missing', () => {
    const req = { headers: {} };
    const res = makeRes();
    auth(req, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ message: 'No token provided' }));
  });

  it('returns 401 for an invalid token', () => {
    const req = makeReq('Bearer invalid.token.here');
    const res = makeRes();
    auth(req, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ message: 'Invalid token' }));
  });

  it('calls next() and attaches req.user for a valid token', () => {
    const payload = { id: 'user123', email: 'a@b.com' };
    const token = jwt.sign(payload, SECRET);
    const req = makeReq(`Bearer ${token}`);
    const res = makeRes();
    const next = jest.fn();
    auth(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(req.user).toMatchObject(payload);
  });

  it('returns 401 for an expired token', () => {
    const token = jwt.sign({ id: '1' }, SECRET, { expiresIn: -1 });
    const req = makeReq(`Bearer ${token}`);
    const res = makeRes();
    auth(req, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(401);
  });
});

// ─── errorHandler middleware ──────────────────────────────────────────────────

describe('errorHandler middleware', () => {
  const makeRes = () => {
    const res = {};
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
    return res;
  };
  const req = {};
  const next = jest.fn();
  const originalEnv = process.env.NODE_ENV;

  afterAll(() => { process.env.NODE_ENV = originalEnv; });

  beforeEach(() => { process.env.NODE_ENV = 'test'; });

  it('uses AppError statusCode and message for operational errors', () => {
    const err = new AppError('Resource not found', 404);
    const res = makeRes();
    errorHandler(err, req, res, next);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ message: 'Resource not found' }));
  });

  it('returns 500 and generic message for non-operational errors', () => {
    const err = new Error('unexpected crash');
    const res = makeRes();
    errorHandler(err, req, res, next);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ message: 'Internal server error' }));
  });

  it('handles Mongoose CastError with 400', () => {
    const err = { name: 'CastError', path: '_id', value: 'bad-id' };
    const res = makeRes();
    errorHandler(err, req, res, next);
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('handles Mongoose duplicate key error (code 11000) with 400', () => {
    const err = { code: 11000, keyValue: { email: 'x@x.com' } };
    const res = makeRes();
    errorHandler(err, req, res, next);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json.mock.calls[0][0].message).toContain('email');
  });

  it('handles Mongoose ValidationError with 400', () => {
    const err = {
      name: 'ValidationError',
      errors: { name: { message: 'Name is required' }, email: { message: 'Email invalid' } },
    };
    const res = makeRes();
    errorHandler(err, req, res, next);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json.mock.calls[0][0].message).toContain('Name is required');
  });

  it('handles JsonWebTokenError with 401', () => {
    const err = { name: 'JsonWebTokenError' };
    const res = makeRes();
    errorHandler(err, req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json.mock.calls[0][0].message).toContain('Invalid token');
  });

  it('handles TokenExpiredError with 401', () => {
    const err = { name: 'TokenExpiredError' };
    const res = makeRes();
    errorHandler(err, req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json.mock.calls[0][0].message).toContain('expired');
  });

  it('includes stack in development mode', () => {
    process.env.NODE_ENV = 'development';
    const err = new AppError('dev error', 400);
    err.stack = 'stack trace here';
    const res = makeRes();
    errorHandler(err, req, res, next);
    expect(res.json.mock.calls[0][0].stack).toBeDefined();
  });
});
