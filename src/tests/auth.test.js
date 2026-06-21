require('./setup');
const request = require('supertest');
const app = require('./app');

describe('Auth API', () => {
  const ownerData = { name: 'Test Owner', email: 'owner@test.com', password: 'Password123', phone: '9999999999' };

  describe('POST /api/auth/register', () => {
    it('should register a new owner and return token', async () => {
      const res = await request(app).post('/api/auth/register').send(ownerData);
      expect(res.statusCode).toBe(201);
      expect(res.body.status).toBe('success');
      expect(res.body.token).toBeDefined();
      expect(res.body.data.owner.email).toBe(ownerData.email);
      expect(res.body.data.owner.password).toBeUndefined();
    });

    it('should return 400 if required fields are missing', async () => {
      const res = await request(app).post('/api/auth/register').send({ email: 'x@test.com' });
      expect(res.statusCode).toBe(400);
      expect(res.body.status).toBe('error');
    });

    it('should return 409 if email is already registered', async () => {
      await request(app).post('/api/auth/register').send(ownerData);
      const res = await request(app).post('/api/auth/register').send(ownerData);
      expect(res.statusCode).toBe(409);
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      await request(app).post('/api/auth/register').send(ownerData);
    });

    it('should login and return token', async () => {
      const res = await request(app).post('/api/auth/login').send({ email: ownerData.email, password: ownerData.password });
      expect(res.statusCode).toBe(200);
      expect(res.body.token).toBeDefined();
    });

    it('should return 401 for wrong password', async () => {
      const res = await request(app).post('/api/auth/login').send({ email: ownerData.email, password: 'wrongpass' });
      expect(res.statusCode).toBe(401);
    });

    it('should return 400 if email or password missing', async () => {
      const res = await request(app).post('/api/auth/login').send({ email: ownerData.email });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('GET /api/auth/me', () => {
    it('should return current owner profile', async () => {
      const reg = await request(app).post('/api/auth/register').send(ownerData);
      const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${reg.body.token}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.data.owner.email).toBe(ownerData.email);
    });

    it('should return 401 without token', async () => {
      const res = await request(app).get('/api/auth/me');
      expect(res.statusCode).toBe(401);
    });
  });
});
