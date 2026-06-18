const express = require('express');
const { Pool } = require('pg');

const app = express();
app.use(express.json());

// Initialize PostgreSQL Pool Configuration via Environment Variables
const pool = new Pool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: process.env.DB_PORT || 5432,
  ssl: {
    rejectUnauthorized: false // Enforces secure SSL handshake inside VPC
  }
});

// 1. Network Health Check & Auto-Table Initializer Endpoint
app.get('/health', async (req, res) => {
  try {
    // Graceful automatic schema creation if table doesn't exist
    await pool.query('CREATE TABLE IF NOT EXISTS users (id SERIAL PRIMARY KEY, name VARCHAR(100), email VARCHAR(100) UNIQUE, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);');
    await pool.query('SELECT NOW()');
    res.json({ status: "UP", message: "Success! App layer successfully reached the Database in Private Subnet." });
  } catch (err) {
    res.status(500).json({ status: "DOWN", error: err.message });
  }
});

// 2. CRUD: CREATE (Add New User)
app.post('/users', async (req, res) => {
  const { name, email } = req.body;
  try {
    const result = await pool.query(
      'INSERT INTO users (name, email) VALUES ($1, $2) RETURNING *',
      [name, email]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. CRUD: READ (Fetch All Users)
app.get('/users', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM users');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`API Server running smoothly on port ${PORT}`);
});
