#!/usr/bin/env node

// Migration script to hash plaintext passwords in users table
// This script finds users with plaintext passwords and converts them to bcrypt hashes

const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
require('dotenv').config();

async function hashPlaintextPasswords() {
    console.log('🔐 Starting password hashing migration...');
    
    try {
        // Connect to database
        const connection = await mysql.createConnection({
            host: process.env.DB_HOST || 'localhost',
            port: process.env.DB_PORT || 3306,
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || '',
            database: process.env.DB_NAME || 'bismarshop'
        });

        console.log('✅ Connected to MySQL database');

        // Find users with plaintext passwords (not starting with $2)
        const [users] = await connection.execute(
            'SELECT id, email, password FROM users WHERE password NOT LIKE "$2%"'
        );

        if (users.length === 0) {
            console.log('✅ All passwords are already hashed. No migration needed.');
            await connection.end();
            return;
        }

        console.log(`📝 Found ${users.length} users with plaintext passwords`);

        // Hash each plaintext password
        for (const user of users) {
            try {
                const hashedPassword = await bcrypt.hash(user.password, 10);
                await connection.execute(
                    'UPDATE users SET password = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
                    [hashedPassword, user.id]
                );
                console.log(`✅ Hashed password for user: ${user.email}`);
            } catch (error) {
                console.error(`❌ Failed to hash password for user ${user.email}:`, error.message);
            }
        }

        await connection.end();
        console.log('🎉 Password hashing migration completed successfully!');
        
    } catch (error) {
        console.error('❌ Password hashing migration failed:', error.message);
        process.exit(1);
    }
}

// Run the migration
if (require.main === module) {
    hashPlaintextPasswords();
}

module.exports = { hashPlaintextPasswords };
