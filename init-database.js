#!/usr/bin/env node

// Database initialization script for BismarShop Admin
// This script creates the database and tables if they don't exist

const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

async function initializeDatabase() {
    console.log('🚀 Starting database initialization...');
    
    try {
        // First, connect without specifying a database to create it if needed
        const connection = await mysql.createConnection({
            host: process.env.DB_HOST || 'localhost',
            port: process.env.DB_PORT || 3306,
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || '',
            multipleStatements: true
        });

        console.log('✅ Connected to MySQL server');

        // Create database if it doesn't exist
        const dbName = process.env.DB_NAME || 'bismarshop';
        await connection.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
        console.log(`✅ Database '${dbName}' created or verified`);

        // Close initial connection and reconnect to specific database
        await connection.end();
        
        // Reconnect with database specified
        const dbConnection = await mysql.createConnection({
            host: process.env.DB_HOST || 'localhost',
            port: process.env.DB_PORT || 3306,
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || '',
            database: dbName,
            multipleStatements: true
        });

        // Read and execute the schema file (fallback to programmatic creation if it fails)
        const schemaPath = path.join(__dirname, 'sql', 'schema.sql');
        if (fs.existsSync(schemaPath)) {
            try {
                const schema = fs.readFileSync(schemaPath, 'utf8');
                // Use query() to allow multiple statements; execute() does prepared statements and may fail
                await dbConnection.query(schema);
                console.log('✅ Database schema created successfully (from schema.sql)');
            } catch (err) {
                console.log('⚠️  Applying schema.sql failed, falling back to basic table creation:', err.message);
                await createBasicTables(dbConnection);
            }
        } else {
            console.log('⚠️  Schema file not found, creating basic tables...');
            await createBasicTables(dbConnection);
        }

        // Insert sample data
        await insertSampleData(dbConnection);

        await dbConnection.end();
        console.log('🎉 Database initialization completed successfully!');
        
    } catch (error) {
        console.error('❌ Database initialization failed:', error.message);
        process.exit(1);
    }
}

async function createBasicTables(connection) {
    const tables = [
        // Roles table
        `CREATE TABLE IF NOT EXISTS roles (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(50) NOT NULL UNIQUE,
            display_name VARCHAR(100) NOT NULL,
            permissions JSON,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

        // Users table
        `CREATE TABLE IF NOT EXISTS users (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(150) NOT NULL,
            email VARCHAR(150) NOT NULL UNIQUE,
            password VARCHAR(255) NOT NULL,
            role_id INT NOT NULL,
            is_active TINYINT(1) NOT NULL DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE RESTRICT,
            INDEX idx_email (email),
            INDEX idx_role (role_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

        // Products table
        `CREATE TABLE IF NOT EXISTS products (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(200) NOT NULL,
            category VARCHAR(100) NOT NULL,
            regular_price BIGINT NOT NULL,
            promo_price BIGINT NULL,
            stock INT NOT NULL DEFAULT 0,
            status ENUM('active','inactive','low_stock') NOT NULL DEFAULT 'active',
            description TEXT NULL,
            sold_count INT NOT NULL DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_category (category),
            INDEX idx_status (status)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

        // Product images table
        `CREATE TABLE IF NOT EXISTS product_images (
            id INT AUTO_INCREMENT PRIMARY KEY,
            product_id INT NOT NULL,
            image_url VARCHAR(500) NOT NULL,
            sort_order INT NOT NULL DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
            INDEX idx_product (product_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

        // Customers table
        `CREATE TABLE IF NOT EXISTS customers (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(150) NOT NULL,
            email VARCHAR(150) NULL,
            phone VARCHAR(50) NULL,
            address VARCHAR(255) NULL,
            status ENUM('active','inactive','banned') NOT NULL DEFAULT 'active',
            total_orders INT NOT NULL DEFAULT 0,
            total_spent BIGINT NOT NULL DEFAULT 0,
            joined_date DATE NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

        // Orders table
        `CREATE TABLE IF NOT EXISTS orders (
            id BIGINT AUTO_INCREMENT PRIMARY KEY,
            customer_id INT NULL,
            customer_name VARCHAR(150) NOT NULL,
            customer_email VARCHAR(150) NULL,
            status ENUM('pending','processing','shipped','completed','cancelled') NOT NULL DEFAULT 'pending',
            total_amount BIGINT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

        // Order items table
        `CREATE TABLE IF NOT EXISTS order_items (
            id BIGINT AUTO_INCREMENT PRIMARY KEY,
            order_id BIGINT NOT NULL,
            product_id INT NULL,
            product_name VARCHAR(200) NOT NULL,
            quantity INT NOT NULL,
            price BIGINT NOT NULL,
            CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
            CONSTRAINT fk_order_items_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

        // Vouchers table
        `CREATE TABLE IF NOT EXISTS vouchers (
            id INT AUTO_INCREMENT PRIMARY KEY,
            code VARCHAR(50) NOT NULL UNIQUE,
            name VARCHAR(150) NOT NULL,
            description TEXT NULL,
            type ENUM('percentage','fixed_amount') NOT NULL,
            value INT NOT NULL,
            min_purchase BIGINT NOT NULL DEFAULT 0,
            max_discount BIGINT NULL,
            usage_limit INT NULL,
            used_count INT NOT NULL DEFAULT 0,
            start_date DATETIME NOT NULL,
            end_date DATETIME NULL,
            is_active TINYINT(1) NOT NULL DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

        // Flash sales table
        `CREATE TABLE IF NOT EXISTS flash_sales (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(150) NOT NULL,
            description TEXT NULL,
            discount_percentage INT NOT NULL,
            start_date DATETIME NOT NULL,
            end_date DATETIME NULL,
            is_active TINYINT(1) NOT NULL DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

        // Flash sale products mapping
        `CREATE TABLE IF NOT EXISTS flash_sale_products (
            id INT AUTO_INCREMENT PRIMARY KEY,
            flash_sale_id INT NOT NULL,
            product_id INT NOT NULL,
            original_price BIGINT NOT NULL,
            flash_price BIGINT NOT NULL,
            CONSTRAINT fk_fsp_flash FOREIGN KEY (flash_sale_id) REFERENCES flash_sales(id) ON DELETE CASCADE,
            CONSTRAINT fk_fsp_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

        // Free shipping promotions table
        `CREATE TABLE IF NOT EXISTS free_shipping_promotions (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(150) NOT NULL,
            description TEXT NULL,
            type ENUM('location','amount','category') NOT NULL,
            locations TEXT NULL,
            min_amount BIGINT NULL,
            categories TEXT NULL,
            is_active TINYINT(1) NOT NULL DEFAULT 1,
            start_date DATETIME NOT NULL,
            end_date DATETIME NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
    ];

    for (const table of tables) {
        await connection.execute(table);
    }
    console.log('✅ Basic tables created');
}

async function insertSampleData(connection) {
    console.log('📝 Inserting sample data...');

    try {
        // Check if roles already exist
        const [existingRoles] = await connection.execute('SELECT COUNT(*) as count FROM roles');
        if (existingRoles[0].count > 0) {
            console.log('⚠️  Sample data already exists, skipping...');
            return;
        }

        // Insert roles with permissions
        await connection.execute(`
            INSERT INTO roles (name, display_name, permissions) VALUES
            ('super_admin', 'Super Admin', '["dashboard", "products", "customers", "orders", "vouchers", "flash-sales", "free-shipping", "product-vouchers", "reviews", "analytics", "categories", "settings", "widgets", "best-sellers", "admin-management"]'),
            ('manager', 'Manager', '["dashboard", "products", "customers", "orders", "vouchers", "flash-sales", "free-shipping", "product-vouchers", "reviews", "best-sellers"]'),
            ('staff', 'Staff', '["dashboard", "products", "customers", "orders", "reviews"]')
        `);

        // Insert default users (passwords should be hashed in production)
        await connection.execute(`
            INSERT INTO users (name, email, password, role_id) VALUES
            ('Admin BismarShop', 'admin@bismarshop.com', 'admin123', 1),
            ('Manager BismarShop', 'manager@bismarshop.com', 'manager123', 2),
            ('Staff BismarShop', 'staff@bismarshop.com', 'staff123', 3)
        `);

        // Insert sample products
        await connection.execute(`
            INSERT INTO products (name, category, regular_price, promo_price, stock, status, description, sold_count) VALUES
            ('Smartphone Samsung Galaxy S23', 'Electronics', 12000000, NULL, 50, 'active', 'Latest Samsung smartphone with advanced features', 25),
            ('Nike Air Max Shoes', 'Fashion', 1500000, 1200000, 30, 'active', 'Comfortable running shoes for daily activities', 15),
            ('MacBook Pro M3', 'Electronics', 25000000, 23000000, 5, 'active', 'Latest MacBook Pro with M3 chip', 8),
            ('Adidas Ultraboost', 'Fashion', 2200000, NULL, 2, 'low_stock', 'Premium running shoes with boost technology', 12),
            ('iPad Air', 'Electronics', 8500000, NULL, 20, 'active', 'Powerful tablet for work and entertainment', 18)
        `);

        // Insert sample customers
        await connection.execute(`
            INSERT INTO customers (name, email, phone, address, total_orders, total_spent, status, joined_date) VALUES
            ('John Doe', 'john@email.com', '+62812345678', 'Jakarta, Indonesia', 5, 25000000, 'active', '2023-01-15'),
            ('Jane Smith', 'jane@email.com', 'phone', '+62887654321', 'Surabaya, Indonesia', 3, 15000000, 'active', '2023-03-20'),
            ('Ahmad Rahman', 'ahmad@email.com', '+62811223344', 'Bandung, Indonesia', 2, 30000000, 'active', '2023-05-10'),
            ('Siti Nurhaliza', 'siti@email.com', '+62899887766', 'Medan, Indonesia', 4, 18000000, 'active', '2023-02-28'),
            ('Budi Santoso', 'budi@email.com', '+62877665544', 'Yogyakarta, Indonesia', 1, 5000000, 'active', '2023-06-15')
        `);

        // Insert sample orders
        await connection.execute(`
            INSERT INTO orders (customer_id, customer_name, customer_email, total_amount, status, created_at) VALUES
            (1, 'John Doe', 'john@email.com', 12000000, 'completed', NOW() - INTERVAL 2 DAY),
            (2, 'Jane Smith', 'jane@email.com', 3000000, 'completed', NOW() - INTERVAL 1 DAY),
            (3, 'Ahmad Rahman', 'ahmad@email.com', 25000000, 'shipped', NOW() - INTERVAL 3 HOUR),
            (4, 'Siti Nurhaliza', 'siti@email.com', 4400000, 'processing', NOW() - INTERVAL 1 HOUR),
            (5, 'Budi Santoso', 'budi@email.com', 1500000, 'pending', NOW() - INTERVAL 30 MINUTE)
        `);

        // Insert sample vouchers
        await connection.execute(`
            INSERT INTO vouchers (code, name, description, type, value, min_purchase, max_discount, usage_limit, used_count, start_date, end_date, is_active) VALUES
            ('SAVE20', '20% Off Sale', 'Get 20% discount on all items', 'percentage', 20, 100000, 500000, 100, 15, NOW(), DATE_ADD(NOW(), INTERVAL 30 DAY), 1),
            ('NEWUSER50', 'New User Discount', 'Special discount for new customers', 'fixed_amount', 50000, 200000, NULL, 50, 25, NOW(), DATE_ADD(NOW(), INTERVAL 60 DAY), 1),
            ('FLASH30', 'Flash Sale 30%', 'Limited time flash sale discount', 'percentage', 30, 500000, 1000000, 200, 45, NOW(), DATE_ADD(NOW(), INTERVAL 7 DAY), 1)
        `);

        // Insert sample flash sales
        await connection.execute(`
            INSERT INTO flash_sales (name, description, discount_percentage, start_date, end_date, is_active) VALUES
            ('Weekend Flash Sale', 'Special weekend discount on electronics', 25, NOW(), DATE_ADD(NOW(), INTERVAL 3 DAY), 1),
            ('Midnight Sale', 'Limited time midnight sale', 40, DATE_ADD(NOW(), INTERVAL 1 DAY), DATE_ADD(NOW(), INTERVAL 2 DAY), 1),
            ('End of Month Sale', 'Clear out inventory sale', 35, DATE_ADD(NOW(), INTERVAL 5 DAY), DATE_ADD(NOW(), INTERVAL 10 DAY), 1)
        `);

        console.log('✅ Sample data inserted successfully');

    } catch (error) {
        console.log('⚠️  Error inserting sample data:', error.message);
        // Don't fail the entire initialization if sample data fails
    }
}

// Run the initialization
if (require.main === module) {
    initializeDatabase();
}

module.exports = { initializeDatabase };
