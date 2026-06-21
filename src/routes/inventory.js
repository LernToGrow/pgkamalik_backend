const router = require('express').Router();
const inventoryController = require('../controllers/inventory.controller');
const auth = require('../middleware/auth');

router.use(auth);

router.route('/').get(inventoryController.getInventory).post(inventoryController.createInventory);
router.patch('/:id/asset', inventoryController.upsertAsset);
router.delete('/:id/asset/:assetId', inventoryController.removeAsset);

module.exports = router;
