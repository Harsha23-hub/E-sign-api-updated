const express = require('express');
const router = express.Router();
const hrController = require('../controllers/hrController');
const apiKeyAuth = require('../middleware/apiKeyAuth');

/**
 * @route POST /api/v1/send-for-signature
 * @desc  Triggers a signature request for an employee
 * @access Private (x-api-key)
 */
router.post('/send-for-signature', apiKeyAuth, hrController.sendForSignature);

module.exports = router;
