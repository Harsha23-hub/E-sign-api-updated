const express = require('express');
const router = express.Router();
const documentController = require('../controllers/documentController');
const multer = require('multer');

const authenticateToken = require('../middleware/auth');

// ✅ Use memory storage (correct for DB storage)
const storage = multer.memoryStorage();
const upload = multer({ storage });

// ================== ROUTES ==================

// Upload
router.post('/upload', authenticateToken, upload.single('pdf'), documentController.uploadDocument);

// Document actions
router.post('/:id/fields', authenticateToken, documentController.saveFields);
router.post('/:id/add-signer', authenticateToken, documentController.addSigner);
router.delete('/:id/signer/:signerId', authenticateToken, documentController.removeSigner);

// Lists
router.get('/sent', authenticateToken, documentController.getSentDocuments);
router.get('/inbox', authenticateToken, documentController.getInboxDocuments);

// Public routes (⚠️ KEEP ABOVE dynamic routes)
router.get('/public/view/:token', documentController.viewPublicDocument);
router.post('/public/:token/request-otp', documentController.requestSignerOTP);
router.post('/public/:token/verify-otp', documentController.verifySignerOTP);
router.get('/public/:token', documentController.getDocumentByToken);
router.post('/public/:token/sign', documentController.signDocumentByToken);

// ✅ IMPORTANT: PDF VIEW (used by Prepare page)
router.get('/view/:id', authenticateToken, documentController.viewDocument);

// Other document routes
router.get('/:id/history', authenticateToken, documentController.getDocumentHistory);
router.get('/:id/download', authenticateToken, documentController.downloadDocument);
router.get('/:id', authenticateToken, documentController.getDocumentById);
router.post('/:id/sign', authenticateToken, documentController.signDocument);
router.delete('/:id', authenticateToken, documentController.deleteDocument);

module.exports = router;