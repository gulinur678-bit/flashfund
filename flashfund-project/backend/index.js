require('dotenv').config();
const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// PostgreSQL bazasiga ulanish
const pool = new Pool({
  user: 'user', 
  host: 'localhost',
  database: 'flashfund_db',
  password: '', // Agar parolingiz bo'lmasa, bo'sh qoldiring
  port: 5432,
});

// Bazaga ulanishni tekshirish
app.get('/test-db', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW()');
    res.json({ success: true, time: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Foydalanuvchini ro'yxatdan o'tkazish
app.post('/api/auth/register', async (req, res) => {
  const { role, company_name, wallet_address } = req.body;
  try {
    const result = await pool.query(
      'INSERT INTO users (role, company_name, wallet_address, kyb_status) VALUES ($1, $2, $3, $4) RETURNING *',
      [role, company_name, wallet_address, 'PENDING']
    );
    res.json({ success: true, user: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Hamyon orqali login qilish yoki ro'yxatdan o'tkazish
app.post('/api/auth/login', async (req, res) => {
  const { wallet_address, role, company_name } = req.body;
  try {
    const result = await pool.query('SELECT * FROM users WHERE LOWER(wallet_address) = LOWER($1)', [wallet_address]);
    if (result.rows.length > 0) {
      res.json({ success: true, user: result.rows[0] });
    } else {
      const newUser = await pool.query(
        'INSERT INTO users (role, company_name, wallet_address, kyb_status) VALUES ($1, $2, $3, $4) RETURNING *',
        [role || 'SME', company_name || 'Yangi Kompaniya', wallet_address, 'PENDING']
      );
      res.json({ success: true, user: newUser.rows[0] });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Invoys yuklash API
app.post('/api/invoices/upload', async (req, res) => {
  const { sme_id, debtor_name, total_amount, maturity_date } = req.body;
  try {
    const result = await pool.query(
      'INSERT INTO invoices (sme_id, debtor_name, total_amount, maturity_date, status) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [sme_id, debtor_name, total_amount, maturity_date, 'PENDING']
    );
    res.json({ success: true, invoice: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Barcha invoyslarni olish API'si (Marketplace uchun)
app.get('/api/invoices', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT invoices.*, users.wallet_address AS business_wallet, users.company_name AS company_name 
       FROM invoices 
       JOIN users ON invoices.sme_id = users.id 
       ORDER BY invoices.maturity_date ASC`
    );
    res.json({ success: true, invoices: result.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Invoys holatini yangilash API'si
app.put('/api/invoices/:id/status', async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  try {
    const result = await pool.query(
      'UPDATE invoices SET status = $1 WHERE id = $2 RETURNING *',
      [status, id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Invoys topilmadi' });
    }
    res.json({ success: true, invoice: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Tranzaksiyani yozish va investorni ulash API'si
app.post('/api/transactions', async (req, res) => {
  const { invoice_id, investor_wallet, amount, type } = req.body;
  try {
    // Investor foydalanuvchisini wallet_address orqali qidirish yoki ro'yxatdan o'tkazish
    let userResult = await pool.query('SELECT id FROM users WHERE LOWER(wallet_address) = LOWER($1)', [investor_wallet]);
    let investor_id;
    
    if (userResult.rows.length === 0) {
      const newUser = await pool.query(
        'INSERT INTO users (role, company_name, wallet_address, kyb_status) VALUES ($1, $2, $3, $4) RETURNING id',
        ['INVESTOR', 'Investor Wallet', investor_wallet, 'APPROVED']
      );
      investor_id = newUser.rows[0].id;
    } else {
      investor_id = userResult.rows[0].id;
    }

    const transactionResult = await pool.query(
      'INSERT INTO transactions (invoice_id, investor_id, amount, type) VALUES ($1, $2, $3, $4) RETURNING *',
      [invoice_id, investor_id, amount, type]
    );

    res.json({ success: true, transaction: transactionResult.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(3001, () => {
  console.log('Server http://localhost:3001 manzilida ishlamoqda');
});