const express = require('express');
const router = express.Router();
const signatureController = require('../controllers/signatureController');
const authenticateToken = require('../middleware/auth');

router.get('/', authenticateToken, signatureController.getSignatures);
router.post('/', authenticateToken, signatureController.saveSignature);
router.delete('/:id', authenticateToken, signatureController.deleteSignature);

module.exports = router;
