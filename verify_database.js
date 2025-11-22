// ================================================
// DATABASE VERIFICATION AND REPAIR SCRIPT
// ================================================
// This script verifies database connection and table structure

const mysql = require('mysql2/promise');
require('dotenv').config();

// Database configuration
const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'bismarshop_admin',
    charset: 'utf8mb4'
};

let connection = null;

// Helper function to execute queries
async function executeQuery(query, params = []) {
    try {
        const [results] = await connection.execute(query, params);
        return results;
    } catch (error) {
        console.error('❌ Query error:', error.message);
        console.error('   Query:', query);
        throw error;
    }
}

// Test database connection
async function testConnection() {
    console.log('\n🔗 Testing database connection...');
    console.log(`   Host: ${dbConfig.host}`);
    console.log(`   Database: ${dbConfig.database}`);
    console.log(`   User: ${dbConfig.user}`);
    
    try {
        connection = await mysql.createConnection(dbConfig);
        console.log('✅ Database connection successful');
        
        // Test basic query
        const [rows] = await connection.execute('SELECT 1 as test');
        if (rows[0].test === 1) {
            console.log('✅ Database query test successful');
            return true;
        }
    } catch (error) {
        console.error('❌ Database connection failed:', error.message);
        return false;
    }
}

// Check if database exists
async function checkDatabase() {
    console.log('\n🗄️ Checking database existence...');
    
    try {
        const query = `SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME = ?`;
        const results = await executeQuery(query, [dbConfig.database]);
        
        if (results.length > 0) {
            console.log(`✅ Database '${dbConfig.database}' exists`);
            return true;
        } else {
            console.log(`❌ Database '${dbConfig.database}' does not exist`);
            return false;
        }
    } catch (error) {
        console.error('❌ Error checking database:', error.message);
        return false;
    }
}

// Check customers table structure
async function checkCustomersTable() {
    console.log('\n📋 Checking customers table...');
    
    try {
        // Check if table exists
        const tableQuery = `
            SELECT TABLE_NAME, ENGINE, TABLE_COLLATION, CREATE_TIME 
            FROM INFORMATION_SCHEMA.TABLES 
            WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'customers'
        `;
        const tableResults = await executeQuery(tableQuery, [dbConfig.database]);
        
        if (tableResults.length === 0) {
            console.log('❌ Customers table does not exist');
            return await createCustomersTable();
        }
        
        console.log('✅ Customers table exists');
        console.log(`   Engine: ${tableResults[0].ENGINE}`);
        console.log(`   Collation: ${tableResults[0].TABLE_COLLATION}`);
        
        // Check table structure
        const structureQuery = `DESCRIBE customers`;
        const structure = await executeQuery(structureQuery);
        
        console.log('\n📊 Table structure:');
        structure.forEach(column => {
            console.log(`   ${column.Field}: ${column.Type} ${column.Null === 'NO' ? 'NOT NULL' : 'NULL'} ${column.Key ? `(${column.Key})` : ''}`);
        });
        
        // Verify required columns
        const requiredColumns = ['id', 'name', 'email', 'phone', 'status', 'total_orders', 'total_spent', 'joined_date', 'created_at'];
        const existingColumns = structure.map(col => col.Field);
        const missingColumns = requiredColumns.filter(col => !existingColumns.includes(col));
        
        if (missingColumns.length > 0) {
            console.log(`⚠️ Missing columns: ${missingColumns.join(', ')}`);
            return await addMissingColumns(missingColumns);
        } else {
            console.log('✅ All required columns exist');
            return true;
        }
        
    } catch (error) {
        console.error('❌ Error checking customers table:', error.message);
        return false;
    }
}

// Create customers table
async function createCustomersTable() {
    console.log('\n🔨 Creating customers table...');
    
    const createTableQuery = `
        CREATE TABLE customers (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(150) NOT NULL,
            email VARCHAR(150) NULL,
            phone VARCHAR(50) NULL,
            address TEXT NULL,
            status ENUM('active', 'inactive', 'banned') NOT NULL DEFAULT 'active',
            total_orders INT NOT NULL DEFAULT 0,
            total_spent BIGINT NOT NULL DEFAULT 0,
            joined_date DATE NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            
            INDEX idx_status (status),
            INDEX idx_email (email),
            INDEX idx_phone (phone),
            INDEX idx_created_at (created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `;
    
    try {
        await executeQuery(createTableQuery);
        console.log('✅ Customers table created successfully');
        return true;
    } catch (error) {
        console.error('❌ Error creating customers table:', error.message);
        return false;
    }
}

// Add missing columns
async function addMissingColumns(missingColumns) {
    console.log(`\n🔧 Adding missing columns: ${missingColumns.join(', ')}`);
    
    const columnDefinitions = {
        'id': 'INT AUTO_INCREMENT PRIMARY KEY',
        'name': 'VARCHAR(150) NOT NULL',
        'email': 'VARCHAR(150) NULL',
        'phone': 'VARCHAR(50) NULL',
        'address': 'TEXT NULL',
        'status': "ENUM('active', 'inactive', 'banned') NOT NULL DEFAULT 'active'",
        'total_orders': 'INT NOT NULL DEFAULT 0',
        'total_spent': 'BIGINT NOT NULL DEFAULT 0',
        'joined_date': 'DATE NULL',
        'created_at': 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
        'updated_at': 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'
    };
    
    try {
        for (const column of missingColumns) {
            if (columnDefinitions[column]) {
                const alterQuery = `ALTER TABLE customers ADD COLUMN ${column} ${columnDefinitions[column]}`;
                await executeQuery(alterQuery);
                console.log(`✅ Added column: ${column}`);
            }
        }
        return true;
    } catch (error) {
        console.error('❌ Error adding columns:', error.message);
        return false;
    }
}

// Check and create indexes
async function checkIndexes() {
    console.log('\n🔍 Checking indexes...');
    
    try {
        const indexQuery = `SHOW INDEX FROM customers`;
        const indexes = await executeQuery(indexQuery);
        
        const existingIndexes = indexes.map(idx => idx.Key_name);
        console.log(`   Existing indexes: ${existingIndexes.join(', ')}`);
        
        const requiredIndexes = [
            { name: 'idx_status', column: 'status' },
            { name: 'idx_email', column: 'email' },
            { name: 'idx_phone', column: 'phone' },
            { name: 'idx_created_at', column: 'created_at' }
        ];
        
        for (const index of requiredIndexes) {
            if (!existingIndexes.includes(index.name)) {
                const createIndexQuery = `CREATE INDEX ${index.name} ON customers (${index.column})`;
                await executeQuery(createIndexQuery);
                console.log(`✅ Created index: ${index.name}`);
            }
        }
        
        return true;
    } catch (error) {
        console.error('❌ Error checking indexes:', error.message);
        return false;
    }
}

// Check sample data
async function checkSampleData() {
    console.log('\n👥 Checking sample data...');
    
    try {
        const countQuery = `SELECT COUNT(*) as total FROM customers`;
        const countResult = await executeQuery(countQuery);
        const totalCustomers = countResult[0].total;
        
        console.log(`   Total customers: ${totalCustomers}`);
        
        if (totalCustomers === 0) {
            console.log('⚠️ No customer data found. Consider running the sample data script.');
            return false;
        }
        
        // Check status distribution
        const statusQuery = `
            SELECT 
                status,
                COUNT(*) as count,
                ROUND(COUNT(*) * 100.0 / (SELECT COUNT(*) FROM customers), 1) as percentage
            FROM customers 
            GROUP BY status 
            ORDER BY count DESC
        `;
        const statusResults = await executeQuery(statusQuery);
        
        console.log('\n   Status distribution:');
        statusResults.forEach(row => {
            console.log(`   ${row.status}: ${row.count} (${row.percentage}%)`);
        });
        
        // Show sample records
        const sampleQuery = `SELECT id, name, email, status, total_orders, total_spent FROM customers ORDER BY id LIMIT 5`;
        const sampleResults = await executeQuery(sampleQuery);
        
        console.log('\n   Sample customers:');
        sampleResults.forEach(customer => {
            console.log(`   ${customer.id}: ${customer.name} (${customer.status}) - ${customer.total_orders} orders`);
        });
        
        return true;
    } catch (error) {
        console.error('❌ Error checking sample data:', error.message);
        return false;
    }
}

// Test customer operations
async function testCustomerOperations() {
    console.log('\n🧪 Testing customer operations...');
    
    try {
        // Test SELECT
        const selectQuery = `SELECT * FROM customers LIMIT 1`;
        const selectResults = await executeQuery(selectQuery);
        
        if (selectResults.length > 0) {
            console.log('✅ SELECT operation successful');
            
            const testCustomer = selectResults[0];
            const originalStatus = testCustomer.status;
            const newStatus = originalStatus === 'active' ? 'inactive' : 'active';
            
            // Test UPDATE
            const updateQuery = `UPDATE customers SET status = ? WHERE id = ?`;
            await executeQuery(updateQuery, [newStatus, testCustomer.id]);
            console.log('✅ UPDATE operation successful');
            
            // Verify update
            const verifyQuery = `SELECT status FROM customers WHERE id = ?`;
            const verifyResults = await executeQuery(verifyQuery, [testCustomer.id]);
            
            if (verifyResults[0].status === newStatus) {
                console.log('✅ UPDATE verification successful');
                
                // Revert back
                await executeQuery(updateQuery, [originalStatus, testCustomer.id]);
                console.log('✅ Status reverted successfully');
            } else {
                console.log('❌ UPDATE verification failed');
            }
        } else {
            console.log('⚠️ No customers found for testing');
        }
        
        return true;
    } catch (error) {
        console.error('❌ Error testing operations:', error.message);
        return false;
    }
}

// Main verification function
async function runVerification() {
    console.log('🚀 Starting Database Verification');
    console.log('==================================');
    
    try {
        // Test connection
        const connectionOk = await testConnection();
        if (!connectionOk) {
            console.log('\n❌ Cannot proceed without database connection');
            return false;
        }
        
        // Check database
        const databaseOk = await checkDatabase();
        if (!databaseOk) {
            console.log('\n❌ Database does not exist');
            return false;
        }
        
        // Check customers table
        const tableOk = await checkCustomersTable();
        if (!tableOk) {
            console.log('\n❌ Customers table verification failed');
            return false;
        }
        
        // Check indexes
        await checkIndexes();
        
        // Check sample data
        await checkSampleData();
        
        // Test operations
        await testCustomerOperations();
        
        console.log('\n🎉 Database verification completed successfully!');
        console.log('=====================================');
        
        return true;
        
    } catch (error) {
        console.error('\n💥 Verification failed:', error.message);
        return false;
    } finally {
        if (connection) {
            await connection.end();
            console.log('\n🔌 Database connection closed');
        }
    }
}

// Run verification if this file is executed directly
if (require.main === module) {
    runVerification().then((success) => {
        process.exit(success ? 0 : 1);
    }).catch((error) => {
        console.error('Verification error:', error);
        process.exit(1);
    });
}

module.exports = {
    runVerification,
    testConnection,
    checkCustomersTable,
    checkSampleData
};
