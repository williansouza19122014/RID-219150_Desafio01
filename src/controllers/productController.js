const pool = require('../database');

const createProduct = async (req, res, next) => {
  const {
    nome_produto,
    descricao_produto = null,
    preco_unitario,
    categoria = 'sem categoria',
    sku,
    quantidade_estoque = 0,
    localizacao = 'principal'
  } = req.body;

  if (!nome_produto || preco_unitario === undefined || preco_unitario === null) {
    return res.status(400).json({ message: 'nome_produto e preco_unitario são obrigatórios' });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [insertResult] = await connection.query(
      'INSERT INTO produtos (nome_produto, descricao_produto, preco_unitario, categoria, sku) VALUES (?, ?, ?, ?, ?)',
      [nome_produto, descricao_produto, preco_unitario, categoria, sku]
    );

    await connection.query(
      'INSERT INTO estoque (produto_id, quantidade_disponivel, localizacao) VALUES (?, ?, ?)',
      [insertResult.insertId, quantidade_estoque, localizacao]
    );

    await connection.commit();

    const [rows] = await connection.query(
      'SELECT p.*, e.quantidade_disponivel, e.localizacao FROM produtos p LEFT JOIN estoque e ON e.produto_id = p.id WHERE p.id = ? LIMIT 1',
      [insertResult.insertId]
    );

    res.status(201).json(rows[0]);
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (_) {}
    }
    next(error);
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

const listProducts = async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT p.*, e.quantidade_disponivel, e.localizacao FROM produtos p LEFT JOIN estoque e ON e.produto_id = p.id ORDER BY p.id DESC'
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
};

const getProduct = async (req, res, next) => {
  const { id } = req.params;
  try {
    const [rows] = await pool.query(
      'SELECT p.*, e.quantidade_disponivel, e.localizacao FROM produtos p LEFT JOIN estoque e ON e.produto_id = p.id WHERE p.id = ? LIMIT 1',
      [id]
    );

    if (!rows.length) {
      return res.status(404).json({ message: 'Produto não encontrado' });
    }

    res.json(rows[0]);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createProduct,
  listProducts,
  getProduct,
};
