/**
 * Separate Express app for testing — no DB connection or server.listen()
 * Do NOT call dotenv here — test env vars are set in setup.js
 */
const express = require('express');
const cors = require('cors');
const errorHandler = require('../middleware/errorHandler');

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/auth', require('../routes/auth'));
app.use('/api/dashboard', require('../routes/dashboard'));
app.use('/api/properties', require('../routes/properties'));
app.use('/api/rooms', require('../routes/rooms'));
app.use('/api/tenants', require('../routes/tenants'));
app.use('/api/rent', require('../routes/rent'));
app.use('/api/deposits', require('../routes/deposits'));
app.use('/api/electricity', require('../routes/electricity'));
app.use('/api/complaints', require('../routes/complaints'));
app.use('/api/visitors', require('../routes/visitors'));
app.use('/api/expenses', require('../routes/expenses'));
app.use('/api/staff', require('../routes/staff'));
app.use('/api/inventory', require('../routes/inventory'));
app.use('/api/notices', require('../routes/notices'));
app.use('/api/reports', require('../routes/reports'));

app.use((req, res) => res.status(404).json({ status: 'error', message: 'Route not found' }));
app.use(errorHandler);

module.exports = app;
