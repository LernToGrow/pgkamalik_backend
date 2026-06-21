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

const staffPayload = () => ({
  property: propertyId,
  name: 'Raju',
  mobile: '9876543210',
  role: 'caretaker',
  salary: 12000,
  joinDate: new Date().toISOString(),
});

describe('Staff API', () => {
  describe('POST /api/staff', () => {
    it('should create staff member', async () => {
      const res = await request(app).post('/api/staff').set('Authorization', `Bearer ${token}`).send(staffPayload());
      expect(res.statusCode).toBe(201);
      expect(res.body.data.member.name).toBe('Raju');
    });

    it('should return 400 if required fields missing', async () => {
      const res = await request(app).post('/api/staff').set('Authorization', `Bearer ${token}`).send({ name: 'X' });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('PATCH /api/staff/:id/attendance', () => {
    it('should mark attendance', async () => {
      const create = await request(app).post('/api/staff').set('Authorization', `Bearer ${token}`).send(staffPayload());
      const id = create.body.data.member._id;
      const res = await request(app).patch(`/api/staff/${id}/attendance`).set('Authorization', `Bearer ${token}`)
        .send({ date: '2025-06-01', status: 'present' });
      expect(res.statusCode).toBe(200);
      expect(res.body.data.member.attendance.length).toBe(1);
    });

    it('should return 409 for duplicate attendance on same date', async () => {
      const create = await request(app).post('/api/staff').set('Authorization', `Bearer ${token}`).send(staffPayload());
      const id = create.body.data.member._id;
      await request(app).patch(`/api/staff/${id}/attendance`).set('Authorization', `Bearer ${token}`).send({ date: '2025-06-01' });
      const res = await request(app).patch(`/api/staff/${id}/attendance`).set('Authorization', `Bearer ${token}`).send({ date: '2025-06-01' });
      expect(res.statusCode).toBe(409);
    });
  });

  describe('PATCH /api/staff/:id/salary', () => {
    it('should record salary payment', async () => {
      const create = await request(app).post('/api/staff').set('Authorization', `Bearer ${token}`).send(staffPayload());
      const id = create.body.data.member._id;
      const res = await request(app).patch(`/api/staff/${id}/salary`).set('Authorization', `Bearer ${token}`)
        .send({ month: 6, year: 2025, amount: 12000 });
      expect(res.statusCode).toBe(200);
      expect(res.body.data.member.salaryPayments.length).toBe(1);
    });

    it('should return 409 for duplicate salary same month', async () => {
      const create = await request(app).post('/api/staff').set('Authorization', `Bearer ${token}`).send(staffPayload());
      const id = create.body.data.member._id;
      await request(app).patch(`/api/staff/${id}/salary`).set('Authorization', `Bearer ${token}`).send({ month: 6, year: 2025, amount: 12000 });
      const res = await request(app).patch(`/api/staff/${id}/salary`).set('Authorization', `Bearer ${token}`).send({ month: 6, year: 2025, amount: 12000 });
      expect(res.statusCode).toBe(409);
    });
  });

  describe('DELETE /api/staff/:id', () => {
    it('should soft delete staff member', async () => {
      const create = await request(app).post('/api/staff').set('Authorization', `Bearer ${token}`).send(staffPayload());
      const id = create.body.data.member._id;
      await request(app).delete(`/api/staff/${id}`).set('Authorization', `Bearer ${token}`);
      const list = await request(app).get(`/api/staff?propertyId=${propertyId}`).set('Authorization', `Bearer ${token}`);
      expect(list.body.data.staff.length).toBe(0);
    });
  });
});
