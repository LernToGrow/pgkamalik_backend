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
    .send({ name: 'PG', address: 'Addr', city: 'City' });
  propertyId = prop.body.data.property._id;

  const room = await request(app).post('/api/rooms')
    .set('Authorization', `Bearer ${token}`)
    .send({ propertyId, roomNumber: '101', floor: 1, type: 'single', rent: 7000, bedLabels: ['A'] });
  roomId = room.body.data.room._id;
});

describe('Inventory API', () => {
  describe('POST /api/inventory', () => {
    it('should create an inventory record for a room', async () => {
      const res = await request(app).post('/api/inventory')
        .set('Authorization', `Bearer ${token}`)
        .send({ property: propertyId, room: roomId, assets: [{ name: 'Bed', quantity: 1, condition: 'good' }] });
      expect(res.statusCode).toBe(201);
      expect(res.body.data.inventory.room).toBeDefined();
    });

    it('should return 400 if property or room is missing', async () => {
      const res = await request(app).post('/api/inventory')
        .set('Authorization', `Bearer ${token}`)
        .send({ property: propertyId }); // room missing
      expect(res.statusCode).toBe(400);
    });

    it('should return 409 if inventory already exists for the room', async () => {
      await request(app).post('/api/inventory')
        .set('Authorization', `Bearer ${token}`)
        .send({ property: propertyId, room: roomId });

      const res = await request(app).post('/api/inventory')
        .set('Authorization', `Bearer ${token}`)
        .send({ property: propertyId, room: roomId });
      expect(res.statusCode).toBe(409);
    });

    it('should return 401 without token', async () => {
      const res = await request(app).post('/api/inventory')
        .send({ property: propertyId, room: roomId });
      expect(res.statusCode).toBe(401);
    });
  });

  describe('GET /api/inventory', () => {
    it('should return inventory list', async () => {
      await request(app).post('/api/inventory')
        .set('Authorization', `Bearer ${token}`)
        .send({ property: propertyId, room: roomId });

      const res = await request(app).get('/api/inventory')
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.data.inventory.length).toBe(1);
    });

    it('should filter by propertyId', async () => {
      await request(app).post('/api/inventory')
        .set('Authorization', `Bearer ${token}`)
        .send({ property: propertyId, room: roomId });

      const res = await request(app).get(`/api/inventory?propertyId=${propertyId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.data.inventory.length).toBe(1);
    });
  });

  describe('PATCH /api/inventory/:id/asset', () => {
    it('should add a new asset to inventory', async () => {
      const create = await request(app).post('/api/inventory')
        .set('Authorization', `Bearer ${token}`)
        .send({ property: propertyId, room: roomId });
      const id = create.body.data.inventory._id;

      const res = await request(app).patch(`/api/inventory/${id}/asset`)
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Chair', quantity: 2, condition: 'good' });
      expect(res.statusCode).toBe(200);
      expect(res.body.data.inventory.assets.length).toBe(1);
      expect(res.body.data.inventory.assets[0].name).toBe('Chair');
    });

    it('should update existing asset (case-insensitive name match)', async () => {
      const create = await request(app).post('/api/inventory')
        .set('Authorization', `Bearer ${token}`)
        .send({ property: propertyId, room: roomId, assets: [{ name: 'Bed', quantity: 1, condition: 'good' }] });
      const id = create.body.data.inventory._id;

      const res = await request(app).patch(`/api/inventory/${id}/asset`)
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'bed', quantity: 2, condition: 'damaged' }); // lowercase
      expect(res.statusCode).toBe(200);
      const bed = res.body.data.inventory.assets.find((a) => a.name.toLowerCase() === 'bed');
      expect(bed.quantity).toBe(2);
      expect(bed.condition).toBe('damaged');
    });

    it('should return 400 if asset name is missing', async () => {
      const create = await request(app).post('/api/inventory')
        .set('Authorization', `Bearer ${token}`)
        .send({ property: propertyId, room: roomId });
      const id = create.body.data.inventory._id;

      const res = await request(app).patch(`/api/inventory/${id}/asset`)
        .set('Authorization', `Bearer ${token}`)
        .send({ quantity: 1 }); // name missing
      expect(res.statusCode).toBe(400);
    });

    it('should return 404 for non-existent inventory', async () => {
      const res = await request(app).patch('/api/inventory/64a0000000000000000000aa/asset')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Chair', quantity: 1 });
      expect(res.statusCode).toBe(404);
    });
  });

  describe('DELETE /api/inventory/:id/asset/:assetId', () => {
    it('should remove an asset from inventory', async () => {
      const create = await request(app).post('/api/inventory')
        .set('Authorization', `Bearer ${token}`)
        .send({ property: propertyId, room: roomId, assets: [{ name: 'Fan', quantity: 1, condition: 'good' }] });
      const invId = create.body.data.inventory._id;
      const assetId = create.body.data.inventory.assets[0]._id;

      const res = await request(app).delete(`/api/inventory/${invId}/asset/${assetId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.data.inventory.assets.length).toBe(0);
    });

    it('should return 404 for non-existent asset', async () => {
      const create = await request(app).post('/api/inventory')
        .set('Authorization', `Bearer ${token}`)
        .send({ property: propertyId, room: roomId });
      const invId = create.body.data.inventory._id;

      const res = await request(app).delete(`/api/inventory/${invId}/asset/64a0000000000000000000aa`)
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(404);
    });
  });
});
