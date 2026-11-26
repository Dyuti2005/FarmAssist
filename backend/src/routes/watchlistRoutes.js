const express = require('express');
const router = express.Router();
const controller = require('../controllers/watchlistController');

router.get('/', controller.getWatchlist);
router.post('/', controller.addToWatchlist);
router.delete('/:productId', controller.removeFromWatchlist);

module.exports = router;
