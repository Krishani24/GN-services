const router = require('express').Router();
const ServiceCatalog = require('../models/ServiceCatalog.model');
const { protect, authorize } = require('../middlewares/auth.middleware');

router.use(protect, authorize('citizen', 'gn', 'admin'));
router.get('/', async (_req, res) => {
  try {
    const services = await ServiceCatalog.find({ active: true }).sort({ sortOrder: 1, key: 1 }).lean();
    res.json({ success: true, data: services });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});
router.get('/:key', async (req, res) => {
  try {
    const service = await ServiceCatalog.findOne({ key: req.params.key, active: true }).lean();
    if (!service) return res.status(404).json({ success: false, message: 'Service not found' });
    res.json({ success: true, data: service });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
