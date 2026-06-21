require('./setup');
const request = require('supertest');
const app = require('./app');

let token, propertyId;

beforeEach(async () => {
  const reg = await request(app).post('/api/auth/register').send({ name: 'Owner', email: 'o@test.com', password: 'Pass123', phone: '9999999999' });
  token = reg.body.token;
  const prop = await request(app).post('/api/properties').set('Authorization', `Bearer ${token}`).send({ name: 'PG', address: 'Addr', city: 'City' });
  propertyId = prop.body.data.property._id;
});

const roomPayload = () => ({ propertyId, roomNumber: '101', floor: 1, type: 'double', rent: 8000, bedLabels: ['A', 'B'] });

describe('Room API', () => {
  describe('POST /api/rooms', () => {
    it('should create room with beds', async () => {
      const res = await request(app).post('/api/rooms').set('Authorization', `Bearer ${token}`).send(roomPayload());
      expect(res.statusCode).toBe(201);
      expect(res.body.data.room.beds.length).toBe(2);
      expect(res.body.data.room.beds[0].status).toBe('vacant');
    });

    it('should return 409 for duplicate room number', async () => {
      await request(app).post('/api/rooms').set('Authorization', `Bearer ${token}`).send(roomPayload());
      const res = await request(app).post('/api/rooms').set('Authorization', `Bearer ${token}`).send(roomPayload());
      expect(res.statusCode).toBe(409);
    });

    it('should return 400 if required fields missing', async () => {
      const res = await request(app).post('/api/rooms').set('Authorization', `Bearer ${token}`).send({ propertyId });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('GET /api/rooms', () => {
    it('should return rooms for a property', async () => {
      await request(app).post('/api/rooms').set('Authorization', `Bearer ${token}`).send(roomPayload());
      const res = await request(app).get(`/api/rooms?propertyId=${propertyId}`).set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.data.rooms.length).toBe(1);
    });
  });

  describe('PATCH /api/rooms/:id/beds/:bedId', () => {
    it('should update bed status to reserved', async () => {
      const room = await request(app).post('/api/rooms').set('Authorization', `Bearer ${token}`).send(roomPayload());
      const roomId = room.body.data.room._id;
      const bedId = room.body.data.room.beds[0]._id;
      const res = await request(app).patch(`/api/rooms/${roomId}/beds/${bedId}`).set('Authorization', `Bearer ${token}`).send({ status: 'reserved' });
      expect(res.statusCode).toBe(200);
      const updatedBed = res.body.data.room.beds.find((b) => b._id === bedId);
      expect(updatedBed.status).toBe('reserved');
    });

    it('should return 400 for invalid status', async () => {
      const room = await request(app).post('/api/rooms').set('Authorization', `Bearer ${token}`).send(roomPayload());
      const roomId = room.body.data.room._id;
      const bedId = room.body.data.room.beds[0]._id;
      const res = await request(app).patch(`/api/rooms/${roomId}/beds/${bedId}`).set('Authorization', `Bearer ${token}`).send({ status: 'broken' });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('DELETE /api/rooms/:id', () => {
    it('should soft delete vacant room', async () => {
      const room = await request(app).post('/api/rooms').set('Authorization', `Bearer ${token}`).send(roomPayload());
      const roomId = room.body.data.room._id;
      const res = await request(app).delete(`/api/rooms/${roomId}`).set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);
    });
  });
});
