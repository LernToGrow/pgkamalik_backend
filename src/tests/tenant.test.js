require('./setup');
const request = require('supertest');
const app = require('./app');

let token, propertyId, roomId, bedId;

beforeEach(async () => {
  const reg = await request(app).post('/api/auth/register').send({ name: 'Owner', email: 'o@test.com', password: 'Pass123', phone: '9999999999' });
  token = reg.body.token;

  const prop = await request(app).post('/api/properties').set('Authorization', `Bearer ${token}`).send({ name: 'PG', address: 'Addr', city: 'City' });
  propertyId = prop.body.data.property._id;

  const room = await request(app).post('/api/rooms').set('Authorization', `Bearer ${token}`)
    .send({ propertyId, roomNumber: '101', floor: 1, type: 'double', rent: 8000, bedLabels: ['A', 'B'] });
  roomId = room.body.data.room._id;
  bedId = room.body.data.room.beds[0]._id;
});

const tenantPayload = () => ({
  property: propertyId,
  roomId,
  bedId,
  name: 'Rahul Kumar',
  mobile: '9876543210',
  checkInDate: new Date().toISOString(),
});

describe('Tenant API', () => {
  describe('POST /api/tenants', () => {
    it('should create tenant and mark bed as occupied', async () => {
      const res = await request(app).post('/api/tenants').set('Authorization', `Bearer ${token}`).send(tenantPayload());
      expect(res.statusCode).toBe(201);
      expect(res.body.data.tenant.name).toBe('Rahul Kumar');
      expect(res.body.data.tenant.bedLabel).toBe('A');

      // verify bed is now occupied
      const room = await request(app).get(`/api/rooms/${roomId}`).set('Authorization', `Bearer ${token}`);
      const bed = room.body.data.room.beds.find((b) => b._id === bedId);
      expect(bed.status).toBe('occupied');
    });

    it('should return 400 if bed is already occupied', async () => {
      await request(app).post('/api/tenants').set('Authorization', `Bearer ${token}`).send(tenantPayload());
      const res = await request(app).post('/api/tenants').set('Authorization', `Bearer ${token}`).send(tenantPayload());
      expect(res.statusCode).toBe(400);
    });

    it('should return 400 if required fields missing', async () => {
      const res = await request(app).post('/api/tenants').set('Authorization', `Bearer ${token}`).send({ name: 'X' });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('PATCH /api/tenants/:id/moveout', () => {
    it('should move out tenant and vacate bed', async () => {
      const create = await request(app).post('/api/tenants').set('Authorization', `Bearer ${token}`).send(tenantPayload());
      const tenantId = create.body.data.tenant._id;

      const res = await request(app).patch(`/api/tenants/${tenantId}/moveout`).set('Authorization', `Bearer ${token}`).send({});
      expect(res.statusCode).toBe(200);
      expect(res.body.data.tenant.status).toBe('moved_out');

      // verify bed is vacant again
      const room = await request(app).get(`/api/rooms/${roomId}`).set('Authorization', `Bearer ${token}`);
      const bed = room.body.data.room.beds.find((b) => b._id === bedId);
      expect(bed.status).toBe('vacant');
    });

    it('should return 400 if tenant already moved out', async () => {
      const create = await request(app).post('/api/tenants').set('Authorization', `Bearer ${token}`).send(tenantPayload());
      const tenantId = create.body.data.tenant._id;
      await request(app).patch(`/api/tenants/${tenantId}/moveout`).set('Authorization', `Bearer ${token}`).send({});
      const res = await request(app).patch(`/api/tenants/${tenantId}/moveout`).set('Authorization', `Bearer ${token}`).send({});
      expect(res.statusCode).toBe(400);
    });
  });
});
