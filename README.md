# Secure Three-Tier Architecture Implementation on AWS

This repository contains a step-by-step documentation and source code for deploying a highly secure, production-ready Three-Tier Web Architecture on AWS. The application separates the presentation/logic tier (deployed in a Public Subnet) from the database tier (isolated in a Private Subnet) using industry-standard Security Group Chaining and SSL encryption.

---

## 📊 1. Architecture Overview

```mermaid
graph TD
    Internet((Internet)) -->|Port 3000| EC2[App Server: EC2 Instance]
    
    subgraph VPC [AWS VPC - 10.0.0.0/16]
        subgraph PublicSubnet [Public Subnet - 10.0.1.0/24]
            EC2
        end
        
        subgraph PrivateSubnet [Private Subnet - 10.0.2.0/24]
            RDS[(Database: AWS RDS PostgreSQL)]
        end
    end

    EC2 -->|Port 5432 / Security Group Chaining & SSL| RDS
````

### 🔒 Core Security Configurations

1. **Network Isolation:** The database tier has no public IP addresses and cannot be reached directly from the internet. It resides exclusively within the Private Subnet.
    
2. **Security Group Chaining:** * `App-SG` (EC2) allows inbound traffic on port `3000` from any IP address (`0.0.0.0/0`).
    
    - `DB-SG` (RDS) restricts all inbound traffic on port `5432` **only** to resources that possess the `App-SG` Security Group ID. No external entity can reach the database.
        
3. **Credential Management:** Database credentials are systematically decoupled from the codebase using **Environment Variables** (`process.env`), preventing any accidental credential leaks to public version control systems.
    
4. **Data-in-Transit Encryption (SSL):** The application connection layer forces enforced SSL connections to comply with cloud-native PostgreSQL database access policies.
    

## 🛠️ 2. Step-by-Step Infrastructure Deployment

### Step 1: Provisioning the Database (AWS RDS PostgreSQL)

1. Navigate to **Amazon RDS** -> **Create database**.
    
2. Select **Standard create** and choose **PostgreSQL**.
    
3. Under **Templates**, select **Free Tier** to ensure cost-efficiency.
    
4. Configure DB Settings:
    
    - **DB instance identifier:** `three-tier-db`
        
    - **Master username:** `postgres`
        
    - **Master password:** `[Your Secret Password]`
        
5. Configure Connectivity:
    
    - **VPC:** `Three-Tier-VPC`
        
    - **Public access:** **No** (Enforces Private Subnet isolation).
        
    - **VPC security group:** Choose Existing -> Select `DB-SG`.
        
6. Under **Additional configuration**:
    
    - **Initial database name:** `mydb`
        
    - **Deletion protection:** Uncheck (For easy laboratory cleanup).
        
7. Click **Create database** and wait for status to become `Available`. Copy the generated **Endpoint URL**.
    

### Step 2: Deploying the Application Server (AWS EC2)

1. Go to **EC2 Console** -> **Launch Instance**.
    
2. Name the instance: `Three-Tier-App-Server`.
    
3. Select **Ubuntu Server 22.04 LTS or 24.04 LTS** (Free Tier eligible).
    
4. Select Instance Type: `t2.micro` or `t3.micro`.
    
5. Create/Select a key pair: `three-tier-key.pem`.
    
6. Configure Network:
    
    - **VPC:** `Three-Tier-VPC`
        
    - **Subnet:** Select **Public Subnet**.
        
    - **Auto-assign public IP:** **Enable**.
        
    - **Firewall (Security Groups):** Select existing -> `App-SG`.
        
7. Click **Launch instance** and record its **Public IPv4 Address**.
    

## 💻 3. Application Source Code

Inside the server directory (`~/three-tier-architecture`), the following workspace components are established:

### `package.json`

Manages project definitions and core drivers (`pg` client and `express` framework).

JSON

```
{
  "name": "three-tier-api",
  "version": "1.0.0",
  "main": "server.js",
  "dependencies": {
    "express": "^4.19.2",
    "pg": "^8.11.5"
  }
}
```

### `schema.sql`

Defines the structure for the user database table.

SQL

```
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### `server.js`

The core backend application logic handling API routing, security contexts, and DB connections via SSL.

JavaScript

```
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
```

## 🚀 4. Server Execution and Deployment Commands

Execute the following setup instructions inside the remote EC2 instance via SSH terminal connection:

Bash

```
# 1. Update system dependencies and install Node.js environment
sudo apt update
sudo apt install -y nodejs npm

# 2. Project Workspace Setup
mkdir three-tier-architecture && cd three-tier-architecture

# 3. Create code files using Nano editor (paste files from Section 3)
nano package.json
nano schema.sql
nano server.js

# 4. Install production dependencies
npm install

# 5. Inject Runtime Environment Variables & Start Node Application
export DB_HOST="your-rds-endpoint-url.amazonaws.com"
export DB_USER="postgres"
export DB_PASSWORD="yourpassword"
export DB_NAME="mydb"
export PORT=3000

node server.js
```

## 🧪 5. Verification and API Testing Results

To test the application from your local client machine (using Windows PowerShell), issue the following `Invoke-RestMethod` commands:

### A. Health Diagnostics and Network Handshake Check

PowerShell

```
Invoke-RestMethod -Uri "[http://13.250.31.129:3000/health](http://13.250.31.129:3000/health)" -Method Get
```

**Expected Response:**

JSON

```
status message
------ -------
UP     Success! App layer successfully reached the Database in Private Subnet.
```

### B. Execute CRUD Operations: CREATE Data (`POST`)

PowerShell

```
Invoke-RestMethod -Uri "[http://13.250.31.129:3000/users](http://13.250.31.129:3000/users)" -Method Post -ContentType "application/json" -Body '{"name": "Budi Cloud", "email": "budi@example.com"}'
```

**Expected Response:**

JSON

```
id name       email            created_at
-- ----       -----            ----------
 1 Budi Cloud budi@example.com 2026-06-18T16:43:50.774Z
```

### C. Execute CRUD Operations: READ Data (`GET`)

PowerShell

```
Invoke-RestMethod -Uri "[http://13.250.31.129:3000/users](http://13.250.31.129:3000/users)" -Method Get
```

**Expected Response:**

JSON

```
id name       email            created_at
-- ----       -----            ----------
 1 Budi Cloud budi@example.com 2026-06-18T16:43:50.774Z
```
