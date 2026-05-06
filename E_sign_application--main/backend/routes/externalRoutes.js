const express = require('express');
const router = express.Router();

const externalController = require('../controllers/externalController');

router.post('/create-request', externalController.createRequest);

module.exports = router;