require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const connectDB = require('./src/config/db');
const errorHandler = require('./src/middleware/errorHandler');
const { startRentJobs } = require('./src/jobs/rentJob');
const { startNotificationJobs } = require('./src/jobs/notificationJob');
const { startReportJob } = require('./src/jobs/reportJob');

const app = express();

// middleware
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL || '*' }));
app.use(morgan('dev'));
app.use(express.json());

// routes
app.use('/api/auth', require('./src/routes/auth'));
app.use('/api/dashboard', require('./src/routes/dashboard'));
app.use('/api/properties', require('./src/routes/properties'));
app.use('/api/rooms', require('./src/routes/rooms'));
app.use('/api/tenants', require('./src/routes/tenants'));
app.use('/api/rent', require('./src/routes/rent'));
app.use('/api/deposits', require('./src/routes/deposits'));
app.use('/api/electricity', require('./src/routes/electricity'));
app.use('/api/complaints', require('./src/routes/complaints'));
app.use('/api/visitors', require('./src/routes/visitors'));
app.use('/api/expenses', require('./src/routes/expenses'));
app.use('/api/staff', require('./src/routes/staff'));
app.use('/api/inventory', require('./src/routes/inventory'));
app.use('/api/notices', require('./src/routes/notices'));
app.use('/api/reports', require('./src/routes/reports'));
app.use('/api/public', require('./src/routes/public'));
app.use('/api/leads', require('./src/routes/leads'));
app.use('/api/guests', require('./src/routes/guests'));
app.use('/api', require('./src/routes/superadmin'));

// 404 handler
app.use((req, res) => res.status(404).json({ status: 'error', message: `Route ${req.originalUrl} not found` }));

// centralized error handler
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

connectDB()
  .then(() => {
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
    if (process.env.NODE_ENV !== 'test') {
      startRentJobs();
      startNotificationJobs();
      startReportJob();
    }
  })
  .catch((err) => { console.error('DB connection failed:', err); process.exit(1); });
