const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');

router.get('/order/:orderId', paymentController.getPaymentStatus);
router.get('/order/:orderId/qr-status', paymentController.getQrPaymentStatus);
router.post('/order/:orderId/create', paymentController.createPayment);
router.post('/order/:orderId/checkout', paymentController.prepareCheckout);
router.post('/order/:orderId/checkout/cancel', paymentController.cancelCheckout);
router.post('/verify', paymentController.verifyPayment);

module.exports = router;
