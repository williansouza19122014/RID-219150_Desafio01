const express = require('express');
const { createSale, listSales } = require('../controllers/saleController');

const router = express.Router();

router.post('/', createSale);
router.get('/', listSales);

module.exports = router;
