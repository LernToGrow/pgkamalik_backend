const router = require('express').Router();
const propertyController = require('../controllers/property.controller');
const auth = require('../middleware/auth');

router.use(auth);

router.route('/').get(propertyController.getAllProperties).post(propertyController.createProperty);
router.route('/:id').get(propertyController.getProperty).put(propertyController.updateProperty).delete(propertyController.deleteProperty);

module.exports = router;
