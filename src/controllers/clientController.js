const pool = require('../database');

const createClient = async (req, res, next) => {
  const { nome_cliente, email_cliente, telefone = null, cpf = null, endereco = null } = req.body;

  if (!nome_cliente || !email_cliente) {
    return res.status(400).json({ message: 'nome_cliente e email_cliente são obrigatórios' });
  }

  try {
    const [insertResult] = await pool.query(
      'INSERT INTO clientes (nome_cliente, email_cliente, telefone, cpf, endereco) VALUES (?, ?, ?, ?, ?)',
      [nome_cliente, email_cliente, telefone, cpf, endereco]
    );

    const [rows] = await pool.query('SELECT * FROM clientes WHERE id = ? LIMIT 1', [insertResult.insertId]);
    res.status(201).json(rows[0]);
  } catch (error) {
    next(error);
  }
};

const listClients = async (_req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT * FROM clientes ORDER BY id DESC');
    res.json(rows);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createClient,
  listClients,
};
