const pool = require('../database');

const createHttpError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const createSale = async (req, res, next) => {
  const {
    cliente_id,
    itens,
    forma_pagamento = 'boleto',
    desconto = 0,
    status = 'finalizado',
    observacoes = null
  } = req.body;

  if (!cliente_id || !Array.isArray(itens) || itens.length === 0) {
    return res.status(400).json({ message: 'cliente_id e itens são obrigatórios' });
  }

  let connection;

  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [clienteRows] = await connection.query('SELECT id FROM clientes WHERE id = ? LIMIT 1', [cliente_id]);
    if (!clienteRows.length) {
      throw createHttpError(404, 'Cliente não encontrado');
    }

    let totalPedido = 0;
    const itensDetalhe = [];

    for (const item of itens) {
      const { produto_id, quantidade } = item;

      if (!produto_id || !quantidade || quantidade <= 0) {
        throw createHttpError(400, 'Cada item precisa de produto_id e quantidade positiva');
      }

      const [produtoRows] = await connection.query(
        'SELECT id, preco_unitario FROM produtos WHERE id = ? LIMIT 1',
        [produto_id]
      );

      if (!produtoRows.length) {
        throw createHttpError(404, `Produto ${produto_id} não encontrado`);
      }

      const [estoqueRows] = await connection.query(
        'SELECT quantidade_disponivel FROM estoque WHERE produto_id = ? LIMIT 1',
        [produto_id]
      );

      if (!estoqueRows.length) {
        throw createHttpError(400, `Estoque não configurado para o produto ${produto_id}`);
      }

      const quantidadeDisponivel = estoqueRows[0].quantidade_disponivel;
      if (quantidadeDisponivel < quantidade) {
        throw createHttpError(
          400,
          `Estoque insuficiente para o produto ${produto_id}: ${quantidadeDisponivel} disponível`
        );
      }

      const precoUnitario = Number(produtoRows[0].preco_unitario);
      totalPedido += precoUnitario * quantidade;

      await connection.query('UPDATE estoque SET quantidade_disponivel = quantidade_disponivel - ? WHERE produto_id = ?', [
        quantidade,
        produto_id
      ]);

      itensDetalhe.push({ produto_id, quantidade, preco_unitario: precoUnitario });
    }

    const [pedidoResult] = await connection.query(
      'INSERT INTO pedidos (cliente_id, total_pedido, forma_pagamento, status, observacoes) VALUES (?, ?, ?, ?, ?)',
      [cliente_id, totalPedido, forma_pagamento, status, observacoes]
    );

    const totalVenda = totalPedido - Number(desconto || 0);

    const [vendaResult] = await connection.query(
      'INSERT INTO vendas (pedido_id, desconto, total_venda) VALUES (?, ?, ?)',
      [pedidoResult.insertId, desconto, totalVenda]
    );

    const detalhePromises = itensDetalhe.map((item) =>
      connection.query(
        'INSERT INTO vendas_produtos (venda_id, produto_id, quantidade, preco_unitario) VALUES (?, ?, ?, ?)',
        [vendaResult.insertId, item.produto_id, item.quantidade, item.preco_unitario]
      )
    );

    await Promise.all(detalhePromises);

    await connection.commit();

    res.status(201).json({
      venda_id: vendaResult.insertId,
      pedido_id: pedidoResult.insertId,
      total_venda: totalVenda,
      desconto: Number(desconto || 0),
      itens: itensDetalhe
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (_) {
        // ignore rollback errors
      }
    }
    next(error);
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

const listSales = async (_req, res, next) => {
  try {
    const [sales] = await pool.query(
      `SELECT v.id AS venda_id, v.total_venda, v.desconto, v.data_venda, p.id AS pedido_id, p.cliente_id, p.forma_pagamento, p.status
       FROM vendas v
       JOIN pedidos p ON p.id = v.pedido_id
       ORDER BY v.data_venda DESC`
    );

    const [items] = await pool.query(
      `SELECT vp.venda_id, vp.produto_id, vp.quantidade, vp.preco_unitario, pr.nome_produto
       FROM vendas_produtos vp
       JOIN produtos pr ON pr.id = vp.produto_id`
    );

    const groupedItems = items.reduce((acc, item) => {
      if (!acc[item.venda_id]) acc[item.venda_id] = [];
      acc[item.venda_id].push(item);
      return acc;
    }, {});

    res.json(
      sales.map((sale) => ({
        ...sale,
        itens: groupedItems[sale.venda_id] || []
      }))
    );
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createSale,
  listSales
};
