#!/usr/bin/env node

// ================================================
// QUICK START SCRIPT - Customers Management System
// ================================================
// This script helps you get the customers system up and running quickly

const fs = require('fs');
const path = require('path');
const { spawn, exec } = require('child_process');

// Colors for console output
const colors = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
    console.log(`${colors[color]}${message}${colors.reset}`);
}

function header(title) {
    log('\n' + '='.repeat(50), 'cyan');
    log(title, 'bright');
    log('='.repeat(50), 'cyan');
}

function step(number, title) {
    log(`\n${number}. ${title}`, 'yellow');
}

function success(message) {
    log(`✅ ${message}`, 'green');
}

function error(message) {
    log(`❌ ${message}`, 'red');
}

function warning(message) {
    log(`⚠️  ${message}`, 'yellow');
}

function info(message) {
    log(`ℹ️  ${message}`, 'blue');
}

// Check if file exists
function fileExists(filePath) {
    return fs.existsSync(path.join(__dirname, filePath));
}

// Execute command and return promise
function executeCommand(command, options = {}) {
    return new Promise((resolve, reject) => {
        exec(command, options, (error, stdout, stderr) => {
            if (error) {
                reject({ error, stdout, stderr });
            } else {
                resolve({ stdout, stderr });
            }
        });
    });
}

// Main quick start function
async function quickStart() {
    header('🚀 BISMARSHOP ADMIN - CUSTOMERS SYSTEM QUICK START');
    
    log('This script will help you set up and test the customers management system.', 'cyan');
    log('Make sure you have Node.js, MySQL, and XAMPP/WAMP running.\n', 'cyan');
    
    try {
        // Step 1: Check prerequisites
        step(1, 'Checking Prerequisites');
        
        // Check Node.js
        try {
            const { stdout } = await executeCommand('node --version');
            success(`Node.js version: ${stdout.trim()}`);
        } catch (err) {
            error('Node.js not found. Please install Node.js first.');
            return false;
        }
        
        // Check npm
        try {
            const { stdout } = await executeCommand('npm --version');
            success(`npm version: ${stdout.trim()}`);
        } catch (err) {
            error('npm not found. Please install npm first.');
            return false;
        }
        
        // Check MySQL
        try {
            await executeCommand('mysql --version');
            success('MySQL is available');
        } catch (err) {
            warning('MySQL command not found in PATH. Make sure MySQL is running.');
        }
        
        // Step 2: Check required files
        step(2, 'Checking Required Files');
        
        const requiredFiles = [
            'package.json',
            'server.js',
            '.env',
            'public/index.html',
            'public/script.js',
            'public/styles.css'
        ];
        
        let allFilesPresent = true;
        requiredFiles.forEach(file => {
            if (fileExists(file)) {
                success(`${file} found`);
            } else {
                error(`${file} missing`);
                allFilesPresent = false;
            }
        });
        
        if (!allFilesPresent) {
            error('Some required files are missing. Please check your installation.');
            return false;
        }
        
        // Step 3: Install dependencies
        step(3, 'Installing Dependencies');
        
        if (fileExists('node_modules')) {
            info('node_modules folder exists, checking if dependencies are up to date...');
        }
        
        try {
            log('Running npm install...', 'blue');
            const { stdout } = await executeCommand('npm install', { cwd: __dirname });
            success('Dependencies installed successfully');
            if (stdout.trim()) {
                info('npm output: ' + stdout.trim().split('\n').slice(-3).join(' '));
            }
        } catch (err) {
            error('Failed to install dependencies: ' + err.error.message);
            return false;
        }
        
        // Step 4: Check environment configuration
        step(4, 'Checking Environment Configuration');
        
        const envPath = path.join(__dirname, '.env');
        if (fs.existsSync(envPath)) {
            const envContent = fs.readFileSync(envPath, 'utf8');
            const requiredVars = ['DB_HOST', 'DB_USER', 'DB_NAME', 'JWT_SECRET'];
            
            let envValid = true;
            requiredVars.forEach(varName => {
                if (envContent.includes(`${varName}=`)) {
                    success(`${varName} configured`);
                } else {
                    error(`${varName} missing in .env file`);
                    envValid = false;
                }
            });
            
            if (!envValid) {
                warning('Please check your .env file configuration');
            }
        } else {
            error('.env file not found');
            return false;
        }
        
        // Step 5: Database setup
        step(5, 'Database Setup');
        
        if (fileExists('sql/sample_customers.sql')) {
            success('Sample customers SQL file found');
            info('To import sample data, run:');
            info('mysql -u root -p bismarshop_admin < sql/sample_customers.sql');
        } else {
            warning('Sample customers SQL file not found');
        }
        
        if (fileExists('sql/verify_customers_table.sql')) {
            success('Database verification SQL file found');
            info('To verify database structure, run:');
            info('mysql -u root -p bismarshop_admin < sql/verify_customers_table.sql');
        }
        
        // Step 6: Run verification
        step(6, 'Running System Verification');
        
        if (fileExists('final_verification.js')) {
            try {
                log('Running final verification...', 'blue');
                const { stdout } = await executeCommand('node final_verification.js', { cwd: __dirname });
                success('System verification completed');
                
                // Show last few lines of verification output
                const lines = stdout.trim().split('\n');
                const lastLines = lines.slice(-5);
                lastLines.forEach(line => {
                    if (line.includes('✅')) {
                        log(line, 'green');
                    } else if (line.includes('❌')) {
                        log(line, 'red');
                    } else if (line.includes('⚠️')) {
                        log(line, 'yellow');
                    } else {
                        log(line, 'cyan');
                    }
                });
            } catch (err) {
                warning('Verification script encountered issues');
                log(err.stdout || err.error.message, 'yellow');
            }
        }
        
        // Step 7: Ready to start
        step(7, 'System Ready');
        
        success('🎉 Customers management system is ready!');
        
        log('\n📋 NEXT STEPS:', 'bright');
        log('1. Start the server:', 'cyan');
        log('   npm start', 'blue');
        
        log('\n2. Import sample data (if not done already):', 'cyan');
        log('   mysql -u root -p bismarshop_admin < sql/sample_customers.sql', 'blue');
        
        log('\n3. Access the admin panel:', 'cyan');
        log('   http://localhost:3000', 'blue');
        
        log('\n4. Test the main feature:', 'cyan');
        log('   - Login to admin panel', 'blue');
        log('   - Click "Customers" in sidebar', 'blue');
        log('   - Click status dropdown in any row', 'blue');
        log('   - Select new status and confirm', 'blue');
        log('   - ✅ Status should update immediately!', 'green');
        
        log('\n🔧 DEBUGGING TOOLS:', 'bright');
        log('- Debug page: http://localhost:3000/debug_customers_frontend.html', 'cyan');
        log('- API test: node test_customers_api.js', 'cyan');
        log('- Database check: node verify_database.js', 'cyan');
        
        log('\n📚 DOCUMENTATION:', 'bright');
        log('- README: CUSTOMERS_MANAGEMENT_README.md', 'cyan');
        log('- Troubleshooting: TROUBLESHOOTING_GUIDE.md', 'cyan');
        log('- Summary: IMPLEMENTATION_SUMMARY.md', 'cyan');
        
        return true;
        
    } catch (error) {
        error('Quick start failed: ' + error.message);
        return false;
    }
}

// Interactive mode
function askQuestion(question) {
    return new Promise((resolve) => {
        const readline = require('readline');
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });
        
        rl.question(question, (answer) => {
            rl.close();
            resolve(answer.toLowerCase().trim());
        });
    });
}

async function interactiveStart() {
    header('🎯 INTERACTIVE SETUP');
    
    const startServer = await askQuestion('Do you want to start the server now? (y/n): ');
    
    if (startServer === 'y' || startServer === 'yes') {
        log('\n🚀 Starting server...', 'green');
        
        const serverProcess = spawn('npm', ['start'], {
            cwd: __dirname,
            stdio: 'inherit'
        });
        
        log('\n✅ Server is starting...', 'green');
        log('Press Ctrl+C to stop the server', 'yellow');
        log('Access admin panel at: http://localhost:3000', 'cyan');
        
        // Handle process termination
        process.on('SIGINT', () => {
            log('\n\n🛑 Stopping server...', 'yellow');
            serverProcess.kill('SIGINT');
            process.exit(0);
        });
        
    } else {
        log('\n📝 To start the server later, run: npm start', 'cyan');
        log('Then access: http://localhost:3000', 'cyan');
    }
}

// Main execution
async function main() {
    const success = await quickStart();
    
    if (success) {
        const interactive = await askQuestion('\nWould you like to start the server interactively? (y/n): ');
        if (interactive === 'y' || interactive === 'yes') {
            await interactiveStart();
        }
    } else {
        error('\n❌ Quick start failed. Please check the errors above and try again.');
        log('\n📖 For help, check TROUBLESHOOTING_GUIDE.md', 'cyan');
    }
}

// Run if executed directly
if (require.main === module) {
    main().catch(console.error);
}

module.exports = { quickStart };
