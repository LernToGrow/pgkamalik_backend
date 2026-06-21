require('./setup');
const request = require('supertest');
const app = require('./app');

let token, propertyId, tenantId;

beforeEach(async () => {
  const reg = await request(app).post('/api/auth/register')
    .send({ name: 'Owner', email: 'o@test.com', password: 'Pass123', phone: '9999999999' });
  token = reg.body.token;

  const prop = await request(app).post('/api/properties')
    .set('Authorization', `Bearer ${token}`)
    .send({ name: 'PG', address: 'Addr', city: 'City' });
  propertyId = prop.body.data.property._id;

  const room = await request(app).post('/api/rooms')
    .set('Authorization', `Bearer ${token}`)
    .send({ propertyId, roomNumber: '101', floor: 1, type: 'single', rent: 7000, bedLabels: ['A'] });
  const roomId = room.body.data.room._id;
  const bedId = room.body.data.room.beds[0]._id;

  const tenant = await request(app).post('/api/tenants')
    .set('Authorization', `Bearer ${token}`)
    .send({ property: propertyId, roomId, bedId, name: 'Ravi', mobile: '9876543210', checkInDate: new Date().toISOString() });
  tenantId = tenant.body.data.tenant._id;
});

const entryPayload = (overrides = {}) => ({
  property: propertyId,
  tenant: tenantId,
  visitorName: 'John Doe',
  visitorMobile: '9123456789',
  purpose: 'Family visit',
  ...overrides,
});

describe('Visitor API', () => {
  describe('POST /api/visitors/logEntry', () => {
    it('should log a visitor entry with inTime set', async () => {
      const res = await request(app).post('/api/visitors')
        .set('Authorization', `Bearer ${token}`).send(entryPayload());
      expect(res.statusCode).toBe(201);
      expect(res.body.data.visitor.visitorName).toBe('John Doe');
      expect(res.body.data.visitor.inTime).toBeDefined();
      expect(res.body.data.visitor.outTime).toBeUndefined();
    });

    it('should return 400 if required fields are missing', async () => {
      const res = await request(app).post('/api/visitors')
        .set('Authorization', `Bearer ${token}`)
        .send({ property: propertyId, tenant: tenantId }); // visitorName missing
      expect(res.statusCode).toBe(400);
    });

    it('should return 401 without token', async () => {
      const res = await request(app).post('/api/visitors').send(entryPayload());
      expect(res.statusCode).toBe(401);
    });
  });

  describe('GET /api/visitors', () => {
    it('should return visitor list', async () => {
      await request(app).post('/api/visitors')
        .set('Authorization', `Bearer ${token}`).send(entryPayload());
      const res = await request(app).get('/api/visitors')
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.data.visitors.length).toBe(1);
    });

    it('should filter by propertyId', async () => {
      await request(app).post('/api/visitors')
        .set('Authorization', `Bearer ${token}`).send(entryPayload());
      const res = await request(app).get(`/api/visitors?propertyId=${propertyId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.data.visitors.length).toBe(1);
    });
  });

  describe('PATCH /api/visitors/:id/checkout', () => {
    it('should log visitor exit and set outTime', async () => {
      const entry = await request(app).post('/api/visitors')
        .set('Authorization', `Bearer ${token}`).send(entryPayload());
      const id = entry.body.data.visitor._id;

      const res = await request(app).patch(`/api/visitors/${id}/checkout`)
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.data.visitor.outTime).toBeDefined();
    });

    it('should return 400 if exit already logged', async () => {
      const entry = await request(app).post('/api/visitors')
        .set('Authorization', `Bearer ${token}`).send(entryPayload());
      const id = entry.body.data.visitor._id;

      await request(app).patch(`/api/visitors/${id}/checkout`)
        .set('Authorization', `Bearer ${token}`);

      const res = await request(app).patch(`/api/visitors/${id}/checkout`)
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(400);
    });

    it('should return 404 for non-existent visitor', async () => {
      const res = await request(app).patch('/api/visitors/64a0000000000000000000aa/checkout')
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(404);
    });
  });
});
