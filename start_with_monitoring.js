#!/usr/bin/env node

// ================================================
// START SERVER WITH MONITORING
// ================================================
// Enhanced server startup with system monitoring

const { spawn } = require('child_process');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const BASE_URL = 'http://localhost:3000';
let serverProcess = null;
let monitoringInterval = null;

console.log('🚀 STARTING ADMINECOMMERCE SERVER');
console.log('=================================');

// Check if server is already running
async function checkServerStatus() {
    try {
        const response = await axios.get(BASE_URL, { timeout: 2000 });
        return response.status === 200;
    } catch (error) {
        return false;
    }
}

// Start server process
function startServer() {
    console.log('🔄 Starting server process...');
    
    serverProcess = spawn('node', ['server.js'], {
        stdio: 'inherit',
        cwd: __dirname
    });
    
    serverProcess.on('error', (error) => {
        console.error('❌ Server process error:', error.message);
    });
    
    serverProcess.on('exit', (code) => {
        console.log(`🔴 Server process exited with code ${code}`);
        if (monitoringInterval) {
            clearInterval(monitoringInterval);
        }
    });
    
    console.log('✅ Server process started');
}

// Monitor server health
async function monitorServer() {
    try {
        const isRunning = await checkServerStatus();
        
        if (isRunning) {
            console.log('🟢 Server healthy');
            
            // Test authentication endpoint
            try {
                const authResponse = await axios.post(`${BASE_URL}/api/auth/login`, {
                    email: 'admin@bismarshop.com',
                    password: 'admin123'
                }, { timeout: 5000 });
                
                if (authResponse.data.success) {
                    console.log('🔐 Authentication working');
                    
                    // Test widgets endpoint
                    const widgetsResponse = await axios.get(`${BASE_URL}/api/widgets`, {
                        headers: { 'Authorization': `Bearer ${authResponse.data.token}` },
                        timeout: 5000
                    });
                    
                    if (widgetsResponse.data.success) {
                        console.log('🎨 Widgets API working');
                    } else {
                        console.log('⚠️  Widgets API issue');
                    }
                } else {
                    console.log('⚠️  Authentication issue');
                }
            } catch (error) {
                console.log('⚠️  API test failed:', error.message);
            }
            
        } else {
            console.log('🔴 Server not responding');
        }
    } catch (error) {
        console.log('❌ Monitor error:', error.message);
    }
}

// Display system information
function displaySystemInfo() {
    console.log('\n📊 SYSTEM INFORMATION');
    console.log('=====================');
    console.log(`Node.js Version: ${process.version}`);
    console.log(`Platform: ${process.platform}`);
    console.log(`Architecture: ${process.arch}`);
    console.log(`Working Directory: ${__dirname}`);
    console.log(`Server URL: ${BASE_URL}`);
    
    // Check required files
    const requiredFiles = [
        'server.js',
        'db.js',
        'package.json',
        'public/index.html',
        'public/login.html'
    ];
    
    console.log('\n📁 FILE CHECK');
    console.log('=============');
    
    requiredFiles.forEach(file => {
        const exists = fs.existsSync(path.join(__dirname, file));
        console.log(`${exists ? '✅' : '❌'} ${file}`);
    });
}

// Display access information
function displayAccessInfo() {
    console.log('\n🌐 ACCESS INFORMATION');
    console.log('====================');
    console.log(`🔗 Main Application: ${BASE_URL}`);
    console.log(`🔑 Login Page: ${BASE_URL}/login.html`);
    console.log(`🛡️  Admin Panel: ${BASE_URL}/index.html`);
    console.log(`🚨 Emergency Login: ${BASE_URL}/emergency_login.html`);
    
    console.log('\n👤 LOGIN CREDENTIALS');
    console.log('===================');
    console.log('Email: admin@bismarshop.com');
    console.log('Password: admin123');
    
    console.log('\n🔧 TROUBLESHOOTING');
    console.log('==================');
    console.log('- Press Ctrl+C to stop server');
    console.log('- Check console for error messages');
    console.log('- Run: node final_system_verification.js');
    console.log('- Browser console: Load /fix_auth_now.js');
}

// Handle graceful shutdown
function setupGracefulShutdown() {
    process.on('SIGINT', () => {
        console.log('\n🛑 Shutting down server...');
        
        if (monitoringInterval) {
            clearInterval(monitoringInterval);
        }
        
        if (serverProcess) {
            serverProcess.kill('SIGTERM');
            setTimeout(() => {
                if (serverProcess && !serverProcess.killed) {
                    serverProcess.kill('SIGKILL');
                }
            }, 5000);
        }
        
        console.log('✅ Server shutdown complete');
        process.exit(0);
    });
}

// Main startup function
async function startWithMonitoring() {
    displaySystemInfo();
    
    // Check if server is already running
    const alreadyRunning = await checkServerStatus();
    if (alreadyRunning) {
        console.log('\n⚠️  Server already running on port 3000');
        console.log('Stop the existing server first or use a different port');
        displayAccessInfo();
        return;
    }
    
    // Start server
    startServer();
    
    // Wait for server to start
    console.log('\n⏳ Waiting for server to start...');
    let attempts = 0;
    const maxAttempts = 30;
    
    while (attempts < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        attempts++;
        
        const isRunning = await checkServerStatus();
        if (isRunning) {
            console.log('✅ Server is ready!');
            break;
        }
        
        if (attempts === maxAttempts) {
            console.log('❌ Server failed to start within 30 seconds');
            return;
        }
        
        process.stdout.write('.');
    }
    
    displayAccessInfo();
    
    // Start monitoring
    console.log('\n🔍 Starting health monitoring...');
    monitoringInterval = setInterval(monitorServer, 30000); // Every 30 seconds
    
    // Initial health check
    setTimeout(monitorServer, 5000);
    
    // Setup graceful shutdown
    setupGracefulShutdown();
    
    console.log('\n🎉 SERVER READY FOR USE!');
    console.log('========================');
    console.log('The AdminEcommerce system is now running and being monitored.');
    console.log('Open your browser and navigate to the login page to get started.');
    console.log('\nPress Ctrl+C to stop the server.');
}

// Run if executed directly
if (require.main === module) {
    startWithMonitoring().catch(error => {
        console.error('❌ Startup failed:', error.message);
        process.exit(1);
    });
}

module.exports = {
    startWithMonitoring,
    checkServerStatus,
    monitorServer
};
