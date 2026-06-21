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

const complaintPayload = () => ({
  tenant: tenantId,
  property: propertyId,
  room: roomId,
  category: 'wifi',
  description: 'WiFi is not working in room',
  priority: 'high',
});

describe('Complaint API', () => {
  describe('POST /api/complaints', () => {
    it('should create a complaint', async () => {
      const res = await request(app).post('/api/complaints').set('Authorization', `Bearer ${token}`).send(complaintPayload());
      expect(res.statusCode).toBe(201);
      expect(res.body.data.complaint.status).toBe('open');
      expect(res.body.data.complaint.category).toBe('wifi');
    });

    it('should return 400 if required fields missing', async () => {
      const res = await request(app).post('/api/complaints').set('Authorization', `Bearer ${token}`).send({ category: 'wifi' });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('PATCH /api/complaints/:id/status', () => {
    it('should update status to in_progress', async () => {
      const create = await request(app).post('/api/complaints').set('Authorization', `Bearer ${token}`).send(complaintPayload());
      const id = create.body.data.complaint._id;
      const res = await request(app).patch(`/api/complaints/${id}/status`).set('Authorization', `Bearer ${token}`).send({ status: 'in_progress' });
      expect(res.statusCode).toBe(200);
      expect(res.body.data.complaint.status).toBe('in_progress');
    });

    it('should require resolutionNotes when resolving', async () => {
      const create = await request(app).post('/api/complaints').set('Authorization', `Bearer ${token}`).send(complaintPayload());
      const id = create.body.data.complaint._id;
      const res = await request(app).patch(`/api/complaints/${id}/status`).set('Authorization', `Bearer ${token}`).send({ status: 'resolved' });
      expect(res.statusCode).toBe(400);
    });

    it('should resolve complaint with notes and set resolvedAt', async () => {
      const create = await request(app).post('/api/complaints').set('Authorization', `Bearer ${token}`).send(complaintPayload());
      const id = create.body.data.complaint._id;
      const res = await request(app).patch(`/api/complaints/${id}/status`).set('Authorization', `Bearer ${token}`)
        .send({ status: 'resolved', resolutionNotes: 'Router was reset' });
      expect(res.statusCode).toBe(200);
      expect(res.body.data.complaint.status).toBe('resolved');
      expect(res.body.data.complaint.resolvedAt).toBeDefined();
    });

    it('should return 400 for invalid status', async () => {
      const create = await request(app).post('/api/complaints').set('Authorization', `Bearer ${token}`).send(complaintPayload());
      const id = create.body.data.complaint._id;
      const res = await request(app).patch(`/api/complaints/${id}/status`).set('Authorization', `Bearer ${token}`).send({ status: 'closed' });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('DELETE /api/complaints/:id', () => {
    it('should delete complaint', async () => {
      const create = await request(app).post('/api/complaints').set('Authorization', `Bearer ${token}`).send(complaintPayload());
      const id = create.body.data.complaint._id;
      const res = await request(app).delete(`/api/complaints/${id}`).set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);
    });

    it('should return 404 for non-existent complaint', async () => {
      const res = await request(app).delete('/api/complaints/64a0000000000000000000aa').set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(404);
    });
  });
});
