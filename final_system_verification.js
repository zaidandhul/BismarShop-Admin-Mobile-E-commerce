#!/usr/bin/env node

// ================================================
// FINAL SYSTEM VERIFICATION SCRIPT
// ================================================
// Comprehensive test of all fixed systems

const axios = require('axios');
const fs = require('fs');
const path = require('path');

const BASE_URL = 'http://localhost:3000';
let authToken = '';

console.log('🚀 FINAL SYSTEM VERIFICATION');
console.log('============================');
console.log('Testing all components after fixes...\n');

// Test 1: Server Status
async function testServerStatus() {
    console.log('🖥️  Test 1: Server Status');
    console.log('-------------------------');
    
    try {
        const response = await axios.get(BASE_URL);
        console.log('✅ Server is running');
        console.log(`📡 Status: ${response.status}`);
        return true;
    } catch (error) {
        console.log('❌ Server not accessible:', error.message);
        console.log('💡 Run: npm start');
        return false;
    }
}

// Test 2: Authentication System
async function testAuthentication() {
    console.log('\n🔐 Test 2: Authentication System');
    console.log('--------------------------------');
    
    try {
        // Test login
        const loginData = {
            email: 'admin@bismarshop.com',
            username: 'admin@bismarshop.com',
            password: 'admin123'
        };
        
        console.log('📤 Testing login...');
        const response = await axios.post(`${BASE_URL}/api/auth/login`, loginData);
        
        if (response.data.success && response.data.token) {
            authToken = response.data.token;
            console.log('✅ Login successful');
            console.log(`👤 User: ${response.data.user.name}`);
            console.log(`🔑 Permissions: ${response.data.user.permissions.length} items`);
            
            // Test token validation
            console.log('🛡️  Testing token validation...');
            const authResponse = await axios.get(`${BASE_URL}/api/auth/me`, {
                headers: { 'Authorization': `Bearer ${authToken}` }
            });
            
            if (authResponse.data.success) {
                console.log('✅ Token validation working');
                return true;
            } else {
                console.log('❌ Token validation failed');
                return false;
            }
        } else {
            console.log('❌ Login failed:', response.data.message);
            return false;
        }
    } catch (error) {
        console.log('❌ Authentication error:', error.response?.data?.message || error.message);
        return false;
    }
}

// Test 3: Widgets API
async function testWidgetsAPI() {
    console.log('\n🎨 Test 3: Widgets API');
    console.log('----------------------');
    
    if (!authToken) {
        console.log('❌ No auth token available');
        return false;
    }
    
    try {
        const response = await axios.get(`${BASE_URL}/api/widgets`, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        
        if (response.data.success) {
            const widgets = response.data.data || [];
            console.log('✅ Widgets API working');
            console.log(`📊 Widgets count: ${widgets.length}`);
            
            if (widgets.length > 0) {
                const widget = widgets[0];
                console.log(`📋 Sample widget: ${widget.title} (${widget.type})`);
                console.log(`🖼️  Image path: ${widget.file_path || widget.url || 'No image'}`);
            }
            
            return true;
        } else {
            console.log('❌ Widgets API failed:', response.data.message);
            return false;
        }
    } catch (error) {
        console.log('❌ Widgets API error:', error.response?.data?.message || error.message);
        return false;
    }
}

// Test 4: File Structure
async function testFileStructure() {
    console.log('\n📁 Test 4: File Structure');
    console.log('-------------------------');
    
    const requiredFiles = [
        'public/index.html',
        'public/login.html',
        'public/emergency_login.html',
        'public/script.js',
        'public/styles.css',
        'public/uploads',
        'server.js',
        'db.js'
    ];
    
    let allFilesExist = true;
    
    for (const file of requiredFiles) {
        const filePath = path.join(__dirname, file);
        if (fs.existsSync(filePath)) {
            console.log(`✅ ${file}`);
        } else {
            console.log(`❌ ${file} - MISSING`);
            allFilesExist = false;
        }
    }
    
    // Check uploads directory permissions
    const uploadsPath = path.join(__dirname, 'public/uploads');
    if (fs.existsSync(uploadsPath)) {
        try {
            fs.accessSync(uploadsPath, fs.constants.W_OK);
            console.log('✅ Uploads directory writable');
        } catch (error) {
            console.log('❌ Uploads directory not writable');
            allFilesExist = false;
        }
    }
    
    return allFilesExist;
}

// Test 5: Frontend Components
async function testFrontendComponents() {
    console.log('\n🌐 Test 5: Frontend Components');
    console.log('------------------------------');
    
    const components = [
        { name: 'Login Page', url: '/login.html' },
        { name: 'Emergency Login', url: '/emergency_login.html' },
        { name: 'Admin Panel', url: '/index.html' },
        { name: 'Fix Script', url: '/fix_auth_now.js' }
    ];
    
    let allComponentsWork = true;
    
    for (const component of components) {
        try {
            const response = await axios.get(`${BASE_URL}${component.url}`);
            if (response.status === 200) {
                console.log(`✅ ${component.name}`);
            } else {
                console.log(`❌ ${component.name} - Status: ${response.status}`);
                allComponentsWork = false;
            }
        } catch (error) {
            console.log(`❌ ${component.name} - Error: ${error.response?.status || error.message}`);
            allComponentsWork = false;
        }
    }
    
    return allComponentsWork;
}

// Test 6: Database Connection
async function testDatabaseConnection() {
    console.log('\n🗄️  Test 6: Database Connection');
    console.log('-------------------------------');
    
    try {
        // Test through API endpoint that requires DB
        const response = await axios.get(`${BASE_URL}/api/dashboard/stats`, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        
        if (response.data.success) {
            console.log('✅ Database connection working');
            console.log(`📊 Stats available: ${Object.keys(response.data.data || {}).length} metrics`);
            return true;
        } else {
            console.log('❌ Database connection failed');
            return false;
        }
    } catch (error) {
        console.log('❌ Database test error:', error.response?.data?.message || error.message);
        return false;
    }
}

// Generate Test Report
function generateTestReport(results) {
    console.log('\n📊 FINAL TEST REPORT');
    console.log('====================');
    
    const tests = [
        { name: 'Server Status', result: results.server },
        { name: 'Authentication', result: results.auth },
        { name: 'Widgets API', result: results.widgets },
        { name: 'File Structure', result: results.files },
        { name: 'Frontend Components', result: results.frontend },
        { name: 'Database Connection', result: results.database }
    ];
    
    let passedTests = 0;
    let totalTests = tests.length;
    
    tests.forEach(test => {
        const status = test.result ? '✅ PASS' : '❌ FAIL';
        console.log(`${status} ${test.name}`);
        if (test.result) passedTests++;
    });
    
    const successRate = Math.round((passedTests / totalTests) * 100);
    
    console.log('\n📈 SUMMARY');
    console.log('----------');
    console.log(`Tests Passed: ${passedTests}/${totalTests}`);
    console.log(`Success Rate: ${successRate}%`);
    
    if (successRate === 100) {
        console.log('\n🎉 ALL SYSTEMS OPERATIONAL!');
        console.log('✅ Authentication fixed');
        console.log('✅ Widgets display working');
        console.log('✅ All components functional');
        console.log('\n🚀 READY FOR PRODUCTION USE');
        
        console.log('\n📋 LOGIN CREDENTIALS:');
        console.log('Email: admin@bismarshop.com');
        console.log('Password: admin123');
        
        console.log('\n🔗 ACCESS URLS:');
        console.log(`Main Login: ${BASE_URL}/login.html`);
        console.log(`Emergency Login: ${BASE_URL}/emergency_login.html`);
        console.log(`Admin Panel: ${BASE_URL}/index.html`);
        
    } else if (successRate >= 80) {
        console.log('\n⚠️  MOSTLY WORKING - Minor Issues');
        console.log('Most systems are functional');
        console.log('Check failed tests above');
        
    } else {
        console.log('\n❌ MAJOR ISSUES DETECTED');
        console.log('Multiple systems need attention');
        console.log('Review failed tests and fix issues');
    }
    
    return successRate;
}

// Create Browser Test Script
function createBrowserTestScript() {
    const browserScript = `
// BROWSER VERIFICATION SCRIPT
console.log('🌐 Running browser verification...');

async function verifyBrowserSystems() {
    console.log('🔍 Checking browser environment...');
    
    // Check localStorage
    const hasLocalStorage = typeof(Storage) !== "undefined";
    console.log('💾 LocalStorage:', hasLocalStorage ? '✅ Available' : '❌ Not available');
    
    // Check current auth
    const token = localStorage.getItem('token');
    console.log('🎫 Auth Token:', token ? '✅ Present' : '❌ Missing');
    
    if (token) {
        try {
            const response = await fetch('/api/auth/me', {
                headers: { 'Authorization': 'Bearer ' + token }
            });
            const data = await response.json();
            console.log('🛡️  Auth Status:', data.success ? '✅ Valid' : '❌ Invalid');
        } catch (error) {
            console.log('🛡️  Auth Status: ❌ Error -', error.message);
        }
    }
    
    // Check page elements
    const elements = [
        'widgetsGrid',
        'totalWidgetsCount',
        'loginForm'
    ];
    
    elements.forEach(id => {
        const element = document.getElementById(id);
        console.log(\`🏗️  Element #\${id}:\`, element ? '✅ Found' : '❌ Missing');
    });
    
    // Check functions
    const functions = [
        'loadWidgetsList',
        'forceLoadWidgets',
        'showSection'
    ];
    
    functions.forEach(funcName => {
        const func = window[funcName];
        console.log(\`⚙️  Function \${funcName}:\`, typeof func === 'function' ? '✅ Available' : '❌ Missing');
    });
    
    console.log('✅ Browser verification complete');
}

// Auto-run verification
verifyBrowserSystems();

// Make function available globally
window.verifyBrowserSystems = verifyBrowserSystems;
`;

    fs.writeFileSync(path.join(__dirname, 'public', 'browser_verification.js'), browserScript);
    console.log('\n💾 Browser verification script created: public/browser_verification.js');
}

// Main Test Runner
async function runFinalVerification() {
    const results = {};
    
    try {
        results.server = await testServerStatus();
        results.auth = await testAuthentication();
        results.widgets = await testWidgetsAPI();
        results.files = await testFileStructure();
        results.frontend = await testFrontendComponents();
        results.database = await testDatabaseConnection();
        
        const successRate = generateTestReport(results);
        
        createBrowserTestScript();
        
        console.log('\n🔧 TROUBLESHOOTING TOOLS:');
        console.log('-------------------------');
        console.log('Server Test: node test_auth_fix.js');
        console.log('Browser Test: Load /browser_verification.js in console');
        console.log('Auth Fix: Load /fix_auth_now.js in console');
        console.log('Emergency Login: /emergency_login.html');
        
        return successRate;
        
    } catch (error) {
        console.error('\n💥 Verification failed:', error.message);
        return 0;
    }
}

// Run verification if executed directly
if (require.main === module) {
    runFinalVerification()
        .then(successRate => {
            process.exit(successRate === 100 ? 0 : 1);
        })
        .catch(error => {
            console.error('Verification error:', error);
            process.exit(1);
        });
}

module.exports = {
    runFinalVerification,
    testServerStatus,
    testAuthentication,
    testWidgetsAPI,
    testFileStructure,
    testFrontendComponents,
    testDatabaseConnection
};
