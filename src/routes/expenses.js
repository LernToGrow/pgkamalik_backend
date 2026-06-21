const router = require('express').Router();
const expenseController = require('../controllers/expense.controller');
const auth = require('../middleware/auth');

router.use(auth);

router.get('/pnl', expenseController.getProfitAndLoss);
router.route('/').get(expenseController.getExpenses).post(expenseController.createExpense);
router.route('/:id').put(expenseController.updateExpense).delete(expenseController.deleteExpense);

module.exports = router;
