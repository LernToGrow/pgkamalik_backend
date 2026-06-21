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

const depositPayload = () => ({
  tenant: tenantId,
  property: propertyId,
  depositAmount: 10000,
  depositDate: new Date().toISOString(),
  paymentMode: 'cash',
});

describe('Deposit API', () => {
  describe('POST /api/deposits', () => {
    it('should create a deposit record', async () => {
      const res = await request(app).post('/api/deposits')
        .set('Authorization', `Bearer ${token}`).send(depositPayload());
      expect(res.statusCode).toBe(201);
      expect(res.body.data.deposit.depositAmount).toBe(10000);
      expect(res.body.data.deposit.refundStatus).toBe('pending');
    });

    it('should return 400 if required fields are missing', async () => {
      const res = await request(app).post('/api/deposits')
        .set('Authorization', `Bearer ${token}`).send({ tenant: tenantId });
      expect(res.statusCode).toBe(400);
    });

    it('should return 400 if depositAmount is 0 or negative', async () => {
      const res = await request(app).post('/api/deposits')
        .set('Authorization', `Bearer ${token}`)
        .send({ ...depositPayload(), depositAmount: -500 });
      expect(res.statusCode).toBe(400);
    });

    it('should return 409 if deposit already exists for tenant', async () => {
      await request(app).post('/api/deposits')
        .set('Authorization', `Bearer ${token}`).send(depositPayload());
      const res = await request(app).post('/api/deposits')
        .set('Authorization', `Bearer ${token}`).send(depositPayload());
      expect(res.statusCode).toBe(409);
    });

    it('should return 401 without token', async () => {
      const res = await request(app).post('/api/deposits').send(depositPayload());
      expect(res.statusCode).toBe(401);
    });
  });

  describe('GET /api/deposits', () => {
    it('should return all deposits', async () => {
      await request(app).post('/api/deposits')
        .set('Authorization', `Bearer ${token}`).send(depositPayload());
      const res = await request(app).get('/api/deposits')
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.data.deposits.length).toBe(1);
    });

    it('should filter deposits by propertyId', async () => {
      await request(app).post('/api/deposits')
        .set('Authorization', `Bearer ${token}`).send(depositPayload());
      const res = await request(app).get(`/api/deposits?propertyId=${propertyId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.data.deposits.length).toBe(1);
    });
  });

  describe('PATCH /api/deposits/:id/deduction', () => {
    it('should add a deduction and recalculate refundAmount', async () => {
      const create = await request(app).post('/api/deposits')
        .set('Authorization', `Bearer ${token}`).send(depositPayload());
      const id = create.body.data.deposit._id;

      const res = await request(app).patch(`/api/deposits/${id}/deduction`)
        .set('Authorization', `Bearer ${token}`)
        .send({ category: 'damage', amount: 2000, reason: 'Broken furniture' });

      expect(res.statusCode).toBe(200);
      expect(res.body.data.deposit.deductions.length).toBe(1);
      expect(res.body.data.deposit.refundAmount).toBe(8000); // 10000 - 2000
    });

    it('should return 400 if deduction amount is missing', async () => {
      const create = await request(app).post('/api/deposits')
        .set('Authorization', `Bearer ${token}`).send(depositPayload());
      const id = create.body.data.deposit._id;

      const res = await request(app).patch(`/api/deposits/${id}/deduction`)
        .set('Authorization', `Bearer ${token}`)
        .send({ category: 'damage' });
      expect(res.statusCode).toBe(400);
    });

    it('should return 404 for non-existent deposit', async () => {
      const res = await request(app).patch('/api/deposits/64a0000000000000000000aa/deduction')
        .set('Authorization', `Bearer ${token}`)
        .send({ category: 'damage', amount: 500 });
      expect(res.statusCode).toBe(404);
    });
  });

  describe('PATCH /api/deposits/:id/refund', () => {
    it('should process a full refund', async () => {
      const create = await request(app).post('/api/deposits')
        .set('Authorization', `Bearer ${token}`).send(depositPayload());
      const id = create.body.data.deposit._id;

      const res = await request(app).patch(`/api/deposits/${id}/refund`)
        .set('Authorization', `Bearer ${token}`)
        .send({ refundDate: new Date().toISOString() });

      expect(res.statusCode).toBe(200);
      expect(res.body.data.deposit.refundStatus).toBe('refunded');
      expect(res.body.data.deposit.refundDate).toBeDefined();
    });

    it('should return 400 if deposit already refunded', async () => {
      const create = await request(app).post('/api/deposits')
        .set('Authorization', `Bearer ${token}`).send(depositPayload());
      const id = create.body.data.deposit._id;

      await request(app).patch(`/api/deposits/${id}/refund`)
        .set('Authorization', `Bearer ${token}`).send({});

      const res = await request(app).patch(`/api/deposits/${id}/refund`)
        .set('Authorization', `Bearer ${token}`).send({});
      expect(res.statusCode).toBe(400);
    });
  });
});
