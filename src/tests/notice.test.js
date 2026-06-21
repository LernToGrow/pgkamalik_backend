require('./setup');
const request = require('supertest');
const app = require('./app');

let token, propertyId;

beforeEach(async () => {
  const reg = await request(app).post('/api/auth/register')
    .send({ name: 'Owner', email: 'o@test.com', password: 'Pass123', phone: '9999999999' });
  token = reg.body.token;

  const prop = await request(app).post('/api/properties')
    .set('Authorization', `Bearer ${token}`)
    .send({ name: 'PG', address: 'Addr', city: 'City' });
  propertyId = prop.body.data.property._id;
});

const noticePayload = (overrides = {}) => ({
  property: propertyId,
  title: 'Water Outage',
  message: 'No water from 10am to 2pm due to maintenance.',
  ...overrides,
});

describe('Notice API', () => {
  describe('POST /api/notices', () => {
    it('should create a notice with sentAt set automatically', async () => {
      const res = await request(app).post('/api/notices')
        .set('Authorization', `Bearer ${token}`).send(noticePayload());
      expect(res.statusCode).toBe(201);
      expect(res.body.data.notice.title).toBe('Water Outage');
      expect(res.body.data.notice.sentAt).toBeDefined();
    });

    it('should return 400 if required fields are missing', async () => {
      const res = await request(app).post('/api/notices')
        .set('Authorization', `Bearer ${token}`).send({ property: propertyId });
      expect(res.statusCode).toBe(400);
    });

    it('should return 401 without token', async () => {
      const res = await request(app).post('/api/notices').send(noticePayload());
      expect(res.statusCode).toBe(401);
    });
  });

  describe('GET /api/notices', () => {
    it('should return all notices', async () => {
      await request(app).post('/api/notices')
        .set('Authorization', `Bearer ${token}`).send(noticePayload());
      const res = await request(app).get('/api/notices')
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.data.notices.length).toBe(1);
    });

    it('should filter by propertyId', async () => {
      await request(app).post('/api/notices')
        .set('Authorization', `Bearer ${token}`).send(noticePayload());
      const res = await request(app).get(`/api/notices?propertyId=${propertyId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.data.notices.length).toBe(1);
    });
  });

  describe('PUT /api/notices/:id', () => {
    it('should update a notice', async () => {
      const create = await request(app).post('/api/notices')
        .set('Authorization', `Bearer ${token}`).send(noticePayload());
      const id = create.body.data.notice._id;

      const res = await request(app).put(`/api/notices/${id}`)
        .set('Authorization', `Bearer ${token}`).send({ title: 'Updated Title' });
      expect(res.statusCode).toBe(200);
      expect(res.body.data.notice.title).toBe('Updated Title');
    });

    it('should return 404 for non-existent notice', async () => {
      const res = await request(app).put('/api/notices/64a0000000000000000000aa')
        .set('Authorization', `Bearer ${token}`).send({ title: 'X' });
      expect(res.statusCode).toBe(404);
    });
  });

  describe('DELETE /api/notices/:id', () => {
    it('should delete a notice', async () => {
      const create = await request(app).post('/api/notices')
        .set('Authorization', `Bearer ${token}`).send(noticePayload());
      const id = create.body.data.notice._id;

      const res = await request(app).delete(`/api/notices/${id}`)
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);

      const list = await request(app).get('/api/notices')
        .set('Authorization', `Bearer ${token}`);
      expect(list.body.data.notices.length).toBe(0);
    });

    it('should return 404 for non-existent notice', async () => {
      const res = await request(app).delete('/api/notices/64a0000000000000000000aa')
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(404);
    });
  });
});
