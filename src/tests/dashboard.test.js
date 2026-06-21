require('./setup');
const request = require('supertest');
const app = require('./app');

let token, propertyId, roomId;

beforeEach(async () => {
  const reg = await request(app).post('/api/auth/register')
    .send({ name: 'Owner', email: 'o@test.com', password: 'Pass123', phone: '9999999999' });
  token = reg.body.token;

  const prop = await request(app).post('/api/properties')
    .set('Authorization', `Bearer ${token}`)
    .send({ name: 'Sunrise PG', address: 'MG Road', city: 'Bangalore' });
  propertyId = prop.body.data.property._id;

  const room = await request(app).post('/api/rooms')
    .set('Authorization', `Bearer ${token}`)
    .send({ propertyId, roomNumber: '101', floor: 1, type: 'double', rent: 8000, bedLabels: ['A', 'B'] });
  roomId = room.body.data.room._id;
});

describe('Dashboard API', () => {
  describe('GET /api/dashboard', () => {
    it('should return dashboard stats', async () => {
      const res = await request(app).get('/api/dashboard')
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.data).toHaveProperty('totalProperties');
      expect(res.body.data).toHaveProperty('totalRooms');
      expect(res.body.data).toHaveProperty('totalBeds');
      expect(res.body.data).toHaveProperty('occupiedBeds');
      expect(res.body.data).toHaveProperty('vacantBeds');
      expect(res.body.data).toHaveProperty('occupancyRate');
      expect(res.body.data).toHaveProperty('revenueThisMonth');
      expect(res.body.data).toHaveProperty('pendingRent');
      expect(res.body.data).toHaveProperty('openComplaints');
      expect(res.body.data).toHaveProperty('checkInsToday');
      expect(res.body.data).toHaveProperty('checkOutsToday');
    });

    it('should return correct bed counts', async () => {
      const res = await request(app).get('/api/dashboard')
        .set('Authorization', `Bearer ${token}`);
      expect(res.body.data.totalBeds).toBe(2);
      expect(res.body.data.vacantBeds).toBe(2);
      expect(res.body.data.occupiedBeds).toBe(0);
    });

    it('should return 0 occupancyRate when no beds are occupied', async () => {
      const res = await request(app).get('/api/dashboard')
        .set('Authorization', `Bearer ${token}`);
      expect(res.body.data.occupancyRate).toBe(0);
    });

    it('should update occupiedBeds after a tenant checks in', async () => {
      const bedId = (await request(app).get(`/api/rooms?propertyId=${propertyId}`)
        .set('Authorization', `Bearer ${token}`))
        .body.data.rooms[0].beds[0]._id;

      await request(app).post('/api/tenants')
        .set('Authorization', `Bearer ${token}`)
        .send({ property: propertyId, roomId, bedId, name: 'Ravi', mobile: '9876543210', checkInDate: new Date().toISOString() });

      const res = await request(app).get('/api/dashboard')
        .set('Authorization', `Bearer ${token}`);
      expect(res.body.data.occupiedBeds).toBe(1);
      expect(res.body.data.vacantBeds).toBe(1);
      expect(res.body.data.occupancyRate).toBe(50);
    });

    it('should return 404 when owner has no properties', async () => {
      // Register a fresh owner with no properties
      const reg2 = await request(app).post('/api/auth/register')
        .send({ name: 'New Owner', email: 'new@test.com', password: 'Pass123', phone: '8888888888' });
      const res = await request(app).get('/api/dashboard')
        .set('Authorization', `Bearer ${reg2.body.token}`);
      expect(res.statusCode).toBe(404);
    });

    it('should return 401 without token', async () => {
      const res = await request(app).get('/api/dashboard');
      expect(res.statusCode).toBe(401);
    });

    it('should accept optional propertyId filter', async () => {
      const res = await request(app).get(`/api/dashboard?propertyId=${propertyId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.data.totalProperties).toBe(1);
    });
  });

  describe('GET /api/dashboard/alerts', () => {
    it('should return alerts array', async () => {
      const res = await request(app).get('/api/dashboard/alerts')
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('should include vacant_beds alert when beds are vacant', async () => {
      const res = await request(app).get('/api/dashboard/alerts')
        .set('Authorization', `Bearer ${token}`);
      const vacantAlert = res.body.data.find((a) => a.type === 'vacant_beds');
      expect(vacantAlert).toBeDefined();
      expect(vacantAlert.severity).toBe('info');
    });

    it('should return 401 without token', async () => {
      const res = await request(app).get('/api/dashboard/alerts');
      expect(res.statusCode).toBe(401);
    });
  });

  describe('GET /api/dashboard/activity', () => {
    it('should return activity array', async () => {
      const res = await request(app).get('/api/dashboard/activity')
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('should include tenant check-in in activity after adding a tenant', async () => {
      const bedId = (await request(app).get(`/api/rooms?propertyId=${propertyId}`)
        .set('Authorization', `Bearer ${token}`))
        .body.data.rooms[0].beds[0]._id;

      await request(app).post('/api/tenants')
        .set('Authorization', `Bearer ${token}`)
        .send({ property: propertyId, roomId, bedId, name: 'Mohan', mobile: '9000000000', checkInDate: new Date().toISOString() });

      const res = await request(app).get('/api/dashboard/activity')
        .set('Authorization', `Bearer ${token}`);

      const checkIn = res.body.data.find((e) => e.type === 'checkin');
      expect(checkIn).toBeDefined();
      expect(checkIn.title).toBe('Tenant Check-In');
    });

    it('should return 401 without token', async () => {
      const res = await request(app).get('/api/dashboard/activity');
      expect(res.statusCode).toBe(401);
    });
  });
});
