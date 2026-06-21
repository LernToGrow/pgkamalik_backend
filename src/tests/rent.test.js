require('./setup');
const request = require('supertest');
const app = require('./app');

let token, propertyId, tenantId;

beforeEach(async () => {
  const reg = await request(app).post('/api/auth/register').send({ name: 'Owner', email: 'o@test.com', password: 'Pass123', phone: '9999999999' });
  token = reg.body.token;

  const prop = await request(app).post('/api/properties').set('Authorization', `Bearer ${token}`).send({ name: 'PG', address: 'Addr', city: 'City' });
  propertyId = prop.body.data.property._id;

  const room = await request(app).post('/api/rooms').set('Authorization', `Bearer ${token}`)
    .send({ propertyId, roomNumber: '101', floor: 1, type: 'single', rent: 8000, bedLabels: ['A'] });
  const roomId = room.body.data.room._id;
  const bedId = room.body.data.room.beds[0]._id;

  const tenant = await request(app).post('/api/tenants').set('Authorization', `Bearer ${token}`)
    .send({ property: propertyId, roomId, bedId, name: 'Rahul', mobile: '9876543210', checkInDate: new Date().toISOString() });
  tenantId = tenant.body.data.tenant._id;
});

describe('Rent API', () => {
  describe('POST /api/rent/generate', () => {
    it('should generate rent for all active tenants', async () => {
      const dueDate = new Date(); dueDate.setDate(5);
      const res = await request(app).post('/api/rent/generate').set('Authorization', `Bearer ${token}`)
        .send({ propertyId, month: 6, year: 2025, dueDate: dueDate.toISOString() });
      expect(res.statusCode).toBe(201);
      expect(res.body.data.created.length).toBe(1);
      expect(res.body.data.created[0].status).toBe('pending');
    });

    it('should not generate duplicate rent for same month', async () => {
      const dueDate = new Date();
      await request(app).post('/api/rent/generate').set('Authorization', `Bearer ${token}`)
        .send({ propertyId, month: 6, year: 2025, dueDate });
      const res = await request(app).post('/api/rent/generate').set('Authorization', `Bearer ${token}`)
        .send({ propertyId, month: 6, year: 2025, dueDate });
      expect(res.statusCode).toBe(200);
      expect(res.body.created).toBe(0);
    });

    it('should return 400 if required fields missing', async () => {
      const res = await request(app).post('/api/rent/generate').set('Authorization', `Bearer ${token}`).send({ propertyId });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('PATCH /api/rent/:id/pay', () => {
    it('should mark rent as paid', async () => {
      const dueDate = new Date();
      const gen = await request(app).post('/api/rent/generate').set('Authorization', `Bearer ${token}`)
        .send({ propertyId, month: 6, year: 2025, dueDate });
      const recordId = gen.body.data.created[0]._id;

      const res = await request(app).patch(`/api/rent/${recordId}/pay`).set('Authorization', `Bearer ${token}`)
        .send({ paidAmount: 8000, paymentMode: 'cash' });
      expect(res.statusCode).toBe(200);
      expect(res.body.data.record.status).toBe('paid');
    });

    it('should mark as partial if paid less than total', async () => {
      const dueDate = new Date();
      const gen = await request(app).post('/api/rent/generate').set('Authorization', `Bearer ${token}`)
        .send({ propertyId, month: 6, year: 2025, dueDate });
      const recordId = gen.body.data.created[0]._id;

      const res = await request(app).patch(`/api/rent/${recordId}/pay`).set('Authorization', `Bearer ${token}`)
        .send({ paidAmount: 4000 });
      expect(res.statusCode).toBe(200);
      expect(res.body.data.record.status).toBe('partial');
    });

    it('should return 400 if paidAmount is 0', async () => {
      const dueDate = new Date();
      const gen = await request(app).post('/api/rent/generate').set('Authorization', `Bearer ${token}`)
        .send({ propertyId, month: 6, year: 2025, dueDate });
      const recordId = gen.body.data.created[0]._id;
      const res = await request(app).patch(`/api/rent/${recordId}/pay`).set('Authorization', `Bearer ${token}`).send({ paidAmount: 0 });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('PATCH /api/rent/:id/late-fee', () => {
    it('should apply late fee and update total', async () => {
      const dueDate = new Date();
      const gen = await request(app).post('/api/rent/generate').set('Authorization', `Bearer ${token}`)
        .send({ propertyId, month: 6, year: 2025, dueDate });
      const recordId = gen.body.data.created[0]._id;

      const res = await request(app).patch(`/api/rent/${recordId}/late-fee`).set('Authorization', `Bearer ${token}`).send({ lateFee: 500 });
      expect(res.statusCode).toBe(200);
      expect(res.body.data.record.lateFee).toBe(500);
      expect(res.body.data.record.totalAmount).toBe(8500);
    });
  });
});
