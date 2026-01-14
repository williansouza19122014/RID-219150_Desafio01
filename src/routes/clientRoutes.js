const express = require('express');
const { createClient, listClients } = require('../controllers/clientController');

const router = express.Router();

router.post('/', createClient);
router.get('/', listClients);

module.exports = router;
