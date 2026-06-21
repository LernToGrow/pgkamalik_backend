require('./setup');
const request = require('supertest');
const app = require('./app');

const ownerData = { name: 'Owner', email: 'owner@test.com', password: 'Password123', phone: '9999999999' };
const propertyData = { name: 'Sunrise PG', address: '123 MG Road', city: 'Bangalore' };

let token;

beforeEach(async () => {
  const res = await request(app).post('/api/auth/register').send(ownerData);
  token = res.body.token;
});

describe('Property API', () => {
  describe('POST /api/properties', () => {
    it('should create a new property', async () => {
      const res = await request(app).post('/api/properties').set('Authorization', `Bearer ${token}`).send(propertyData);
      expect(res.statusCode).toBe(201);
      expect(res.body.data.property.name).toBe('Sunrise PG');
      expect(res.body.data.property.owner).toBeDefined();
    });

    it('should return 400 if required fields missing', async () => {
      const res = await request(app).post('/api/properties').set('Authorization', `Bearer ${token}`).send({ name: 'PG' });
      expect(res.statusCode).toBe(400);
    });

    it('should return 401 without token', async () => {
      const res = await request(app).post('/api/properties').send(propertyData);
      expect(res.statusCode).toBe(401);
    });
  });

  describe('GET /api/properties', () => {
    it('should return only this owner\'s properties', async () => {
      await request(app).post('/api/properties').set('Authorization', `Bearer ${token}`).send(propertyData);
      const res = await request(app).get('/api/properties').set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.data.properties.length).toBe(1);
    });
  });

  describe('PUT /api/properties/:id', () => {
    it('should update property', async () => {
      const create = await request(app).post('/api/properties').set('Authorization', `Bearer ${token}`).send(propertyData);
      const id = create.body.data.property._id;
      const res = await request(app).put(`/api/properties/${id}`).set('Authorization', `Bearer ${token}`).send({ name: 'Updated PG' });
      expect(res.statusCode).toBe(200);
      expect(res.body.data.property.name).toBe('Updated PG');
    });

    it('should return 404 for non-existent property', async () => {
      const res = await request(app).put('/api/properties/64a0000000000000000000aa').set('Authorization', `Bearer ${token}`).send({ name: 'X' });
      expect(res.statusCode).toBe(404);
    });
  });

  describe('DELETE /api/properties/:id', () => {
    it('should soft delete property', async () => {
      const create = await request(app).post('/api/properties').set('Authorization', `Bearer ${token}`).send(propertyData);
      const id = create.body.data.property._id;
      const del = await request(app).delete(`/api/properties/${id}`).set('Authorization', `Bearer ${token}`);
      expect(del.statusCode).toBe(200);
      const list = await request(app).get('/api/properties').set('Authorization', `Bearer ${token}`);
      expect(list.body.data.properties.length).toBe(0);
    });
  });
});
