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

const expensePayload = (overrides = {}) => ({
  property: propertyId,
  category: 'repairs',
  amount: 1500,
  date: new Date().toISOString(),
  title: 'Plumbing repair',
  ...overrides,
});

describe('Expense API', () => {
  describe('POST /api/expenses', () => {
    it('should create an expense', async () => {
      const res = await request(app).post('/api/expenses')
        .set('Authorization', `Bearer ${token}`).send(expensePayload());
      expect(res.statusCode).toBe(201);
      expect(res.body.data.expense.category).toBe('repairs');
      expect(res.body.data.expense.amount).toBe(1500);
    });

    it('should return 400 if required fields are missing', async () => {
      const res = await request(app).post('/api/expenses')
        .set('Authorization', `Bearer ${token}`).send({ property: propertyId });
      expect(res.statusCode).toBe(400);
    });

    it('should return 400 if amount is negative', async () => {
      const res = await request(app).post('/api/expenses')
        .set('Authorization', `Bearer ${token}`).send(expensePayload({ amount: -100 }));
      expect(res.statusCode).toBe(400);
    });

    it('should return 401 without token', async () => {
      const res = await request(app).post('/api/expenses').send(expensePayload());
      expect(res.statusCode).toBe(401);
    });
  });

  describe('GET /api/expenses', () => {
    it('should return expenses list', async () => {
      await request(app).post('/api/expenses')
        .set('Authorization', `Bearer ${token}`).send(expensePayload());
      const res = await request(app).get('/api/expenses')
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.data.expenses.length).toBe(1);
    });

    it('should filter by propertyId', async () => {
      await request(app).post('/api/expenses')
        .set('Authorization', `Bearer ${token}`).send(expensePayload());
      const res = await request(app).get(`/api/expenses?propertyId=${propertyId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.data.expenses.length).toBe(1);
    });

    it('should filter by category', async () => {
      await request(app).post('/api/expenses')
        .set('Authorization', `Bearer ${token}`).send(expensePayload({ category: 'electricity' }));
      await request(app).post('/api/expenses')
        .set('Authorization', `Bearer ${token}`).send(expensePayload({ category: 'repairs' }));

      const res = await request(app).get('/api/expenses?category=electricity')
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.data.expenses.length).toBe(1);
      expect(res.body.data.expenses[0].category).toBe('electricity');
    });
  });

  describe('PUT /api/expenses/:id', () => {
    it('should update an expense', async () => {
      const create = await request(app).post('/api/expenses')
        .set('Authorization', `Bearer ${token}`).send(expensePayload());
      const id = create.body.data.expense._id;

      const res = await request(app).put(`/api/expenses/${id}`)
        .set('Authorization', `Bearer ${token}`).send({ amount: 2500 });
      expect(res.statusCode).toBe(200);
      expect(res.body.data.expense.amount).toBe(2500);
    });

    it('should return 404 for non-existent expense', async () => {
      const res = await request(app).put('/api/expenses/64a0000000000000000000aa')
        .set('Authorization', `Bearer ${token}`).send({ amount: 100 });
      expect(res.statusCode).toBe(404);
    });
  });

  describe('DELETE /api/expenses/:id', () => {
    it('should delete an expense', async () => {
      const create = await request(app).post('/api/expenses')
        .set('Authorization', `Bearer ${token}`).send(expensePayload());
      const id = create.body.data.expense._id;

      const res = await request(app).delete(`/api/expenses/${id}`)
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);

      const list = await request(app).get('/api/expenses')
        .set('Authorization', `Bearer ${token}`);
      expect(list.body.data.expenses.length).toBe(0);
    });

    it('should return 404 for non-existent expense', async () => {
      const res = await request(app).delete('/api/expenses/64a0000000000000000000aa')
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(404);
    });
  });

  describe('GET /api/expenses/pnl', () => {
    it('should return P&L data with required query params', async () => {
      const now = new Date();
      const res = await request(app)
        .get(`/api/expenses/pnl?propertyId=${propertyId}&month=${now.getMonth() + 1}&year=${now.getFullYear()}`)
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.data).toHaveProperty('totalRevenue');
      expect(res.body.data).toHaveProperty('totalExpenses');
      expect(res.body.data).toHaveProperty('netProfit');
    });

    it('should return 400 if query params are missing', async () => {
      const res = await request(app).get('/api/expenses/pnl')
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(400);
    });
  });
});
