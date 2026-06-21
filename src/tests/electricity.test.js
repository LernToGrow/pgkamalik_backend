require('./setup');
const request = require('supertest');
const app = require('./app');

let token, propertyId, roomId, tenantId;

beforeEach(async () => {
  const reg = await request(app).post('/api/auth/register').send({ name: 'Owner', email: 'o@test.com', password: 'Pass123', phone: '9999999999' });
  token = reg.body.token;

  const prop = await request(app).post('/api/properties').set('Authorization', `Bearer ${token}`).send({ name: 'PG', address: 'Addr', city: 'City' });
  propertyId = prop.body.data.property._id;

  const room = await request(app).post('/api/rooms').set('Authorization', `Bearer ${token}`)
    .send({ propertyId, roomNumber: '101', floor: 1, type: 'single', rent: 8000, bedLabels: ['A'] });
  roomId = room.body.data.room._id;
  const bedId = room.body.data.room.beds[0]._id;

  const tenant = await request(app).post('/api/tenants').set('Authorization', `Bearer ${token}`)
    .send({ property: propertyId, roomId, bedId, name: 'Rahul', mobile: '9876543210', checkInDate: new Date().toISOString() });
  tenantId = tenant.body.data.tenant._id;
});

describe('Electricity API', () => {
  describe('POST /api/electricity — meter mode', () => {
    it('should auto-calculate amount from readings', async () => {
      const res = await request(app).post('/api/electricity').set('Authorization', `Bearer ${token}`).send({
        tenant: tenantId, property: propertyId, room: roomId,
        month: 6, year: 2025, mode: 'meter',
        previousReading: 100, currentReading: 150, ratePerUnit: 8,
      });
      expect(res.statusCode).toBe(201);
      expect(res.body.data.bill.unitsConsumed).toBe(50);
      expect(res.body.data.bill.amount).toBe(400);
    });

    it('should return 400 if current < previous reading', async () => {
      const res = await request(app).post('/api/electricity').set('Authorization', `Bearer ${token}`).send({
        tenant: tenantId, property: propertyId, room: roomId,
        month: 6, year: 2025, mode: 'meter',
        previousReading: 200, currentReading: 100, ratePerUnit: 8,
      });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('POST /api/electricity — fixed mode', () => {
    it('should create fixed electricity bill', async () => {
      const res = await request(app).post('/api/electricity').set('Authorization', `Bearer ${token}`).send({
        tenant: tenantId, property: propertyId, room: roomId,
        month: 6, year: 2025, mode: 'fixed', fixedCharge: 500,
      });
      expect(res.statusCode).toBe(201);
      expect(res.body.data.bill.amount).toBe(500);
    });
  });

  describe('DELETE /api/electricity/:id', () => {
    it('should delete a bill', async () => {
      const create = await request(app).post('/api/electricity').set('Authorization', `Bearer ${token}`).send({
        tenant: tenantId, property: propertyId, room: roomId,
        month: 6, year: 2025, mode: 'fixed', fixedCharge: 300,
      });
      const id = create.body.data.bill._id;
      const res = await request(app).delete(`/api/electricity/${id}`).set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);
    });
  });
});
