#!/usr/bin/env node

// ================================================
// WIDGETS DISPLAY TEST SCRIPT
// ================================================
// This script tests the widgets display functionality

const axios = require('axios');

// Configuration
const BASE_URL = 'http://localhost:3000';
const TEST_USER = {
    email: 'admin@bismarshop.com',
    password: 'admin123'
};

let authToken = '';

// Helper function to make API calls
async function apiCall(endpoint, method = 'GET', data = null) {
    try {
        const config = {
            method,
            url: `${BASE_URL}${endpoint}`,
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`
            }
        };
        
        if (data) {
            config.data = data;
        }
        
        const response = await axios(config);
        return response.data;
    } catch (error) {
        console.error(`❌ API Error [${method} ${endpoint}]:`, error.response?.data || error.message);
        throw error;
    }
}

// Test login
async function testLogin() {
    console.log('\n🔐 Testing login...');
    try {
        const response = await apiCall('/api/auth/login', 'POST', TEST_USER);
        if (response.success && response.token) {
            authToken = response.token;
            console.log('✅ Login successful');
            return true;
        } else {
            console.log('❌ Login failed:', response.message);
            return false;
        }
    } catch (error) {
        console.log('❌ Login error:', error.message);
        return false;
    }
}

// Test widgets API
async function testWidgetsAPI() {
    console.log('\n📊 Testing widgets API...');
    try {
        const response = await apiCall('/api/widgets');
        
        if (response.success && Array.isArray(response.data)) {
            console.log(`✅ Widgets API working: ${response.data.length} widgets found`);
            
            // Display sample widgets
            if (response.data.length > 0) {
                console.log('\n📋 Sample widgets:');
                response.data.slice(0, 3).forEach((widget, index) => {
                    console.log(`   ${index + 1}. ${widget.title} (${widget.type}) - ${widget.is_active ? 'Active' : 'Inactive'}`);
                    console.log(`      URL: ${widget.url || 'No URL'}`);
                    console.log(`      Created: ${widget.created_at || 'No date'}`);
                });
                
                // Show statistics
                const stats = {
                    total: response.data.length,
                    active: response.data.filter(w => w.is_active).length,
                    banners: response.data.filter(w => w.type === 'banner').length,
                    widgets: response.data.filter(w => w.type === 'widget').length,
                    promotions: response.data.filter(w => w.type === 'promotion').length
                };
                
                console.log('\n📈 Widget Statistics:');
                console.log(`   Total: ${stats.total}`);
                console.log(`   Active: ${stats.active} (${Math.round(stats.active/stats.total*100)}%)`);
                console.log(`   Banners: ${stats.banners}`);
                console.log(`   Widgets: ${stats.widgets}`);
                console.log(`   Promotions: ${stats.promotions}`);
            } else {
                console.log('⚠️  No widgets found in database');
                console.log('   You may need to import sample data:');
                console.log('   mysql -u root -p bismarshop_admin < sql/sample_widgets.sql');
            }
            
            return response.data;
        } else {
            console.log('❌ Widgets API failed:', response.message);
            return [];
        }
    } catch (error) {
        console.log('❌ Widgets API error:', error.message);
        return [];
    }
}

// Test file structure
async function testFileStructure() {
    console.log('\n📁 Testing file structure...');
    
    const fs = require('fs');
    const path = require('path');
    
    const requiredFiles = [
        'public/index.html',
        'public/script.js',
        'public/styles.css',
        'public/uploads',
        'server.js'
    ];
    
    let allFilesExist = true;
    
    requiredFiles.forEach(file => {
        const filePath = path.join(__dirname, file);
        if (fs.existsSync(filePath)) {
            console.log(`✅ ${file} exists`);
        } else {
            console.log(`❌ ${file} missing`);
            allFilesExist = false;
        }
    });
    
    // Check uploads directory permissions
    const uploadsPath = path.join(__dirname, 'public/uploads');
    if (fs.existsSync(uploadsPath)) {
        try {
            fs.accessSync(uploadsPath, fs.constants.W_OK);
            console.log('✅ Uploads directory is writable');
        } catch (error) {
            console.log('❌ Uploads directory is not writable');
            allFilesExist = false;
        }
    }
    
    return allFilesExist;
}

// Test HTML elements
async function testHTMLElements() {
    console.log('\n🏗️ Testing HTML elements...');
    
    const fs = require('fs');
    const path = require('path');
    
    const htmlPath = path.join(__dirname, 'public/index.html');
    if (!fs.existsSync(htmlPath)) {
        console.log('❌ index.html not found');
        return false;
    }
    
    const htmlContent = fs.readFileSync(htmlPath, 'utf8');
    
    const requiredElements = [
        'id="widgets"',
        'id="widgetsGrid"',
        'id="widgetsTableView"',
        'id="widgetUploadForm"',
        'id="widgetTitle"',
        'id="widgetType"',
        'id="widgetFile"',
        'id="totalWidgetsCount"',
        'id="activeWidgetsCount"',
        'id="bannersCount"',
        'id="promotionsCount"',
        'onclick="loadWidgetsList"',
        'onclick="switchToGridView"',
        'onclick="switchToTableView"'
    ];
    
    let allElementsFound = true;
    
    requiredElements.forEach(element => {
        if (htmlContent.includes(element)) {
            console.log(`✅ HTML element ${element} found`);
        } else {
            console.log(`❌ HTML element ${element} missing`);
            allElementsFound = false;
        }
    });
    
    return allElementsFound;
}

// Test JavaScript functions
async function testJavaScriptFunctions() {
    console.log('\n⚙️ Testing JavaScript functions...');
    
    const fs = require('fs');
    const path = require('path');
    
    const jsPath = path.join(__dirname, 'public/script.js');
    if (!fs.existsSync(jsPath)) {
        console.log('❌ script.js not found');
        return false;
    }
    
    const jsContent = fs.readFileSync(jsPath, 'utf8');
    
    const requiredFunctions = [
        'loadWidgetsList',
        'renderWidgetsGrid',
        'renderWidgetsTable',
        'switchToGridView',
        'switchToTableView',
        'filterWidgets',
        'updateWidgetsStats',
        'getWidgetImageSrc',
        'getTypeBadge',
        'formatDate'
    ];
    
    let allFunctionsFound = true;
    
    requiredFunctions.forEach(func => {
        if (jsContent.includes(`function ${func}`) || jsContent.includes(`${func} =`) || jsContent.includes(`window.${func}`)) {
            console.log(`✅ JavaScript function ${func} found`);
        } else {
            console.log(`❌ JavaScript function ${func} missing`);
            allFunctionsFound = false;
        }
    });
    
    return allFunctionsFound;
}

// Main test runner
async function runDisplayTests() {
    console.log('🎨 Starting Widgets Display Tests');
    console.log('==================================');
    
    try {
        // Test 1: File structure
        const filesOK = await testFileStructure();
        
        // Test 2: HTML elements
        const htmlOK = await testHTMLElements();
        
        // Test 3: JavaScript functions
        const jsOK = await testJavaScriptFunctions();
        
        // Test 4: Login
        const loginOK = await testLogin();
        
        // Test 5: Widgets API
        let widgets = [];
        if (loginOK) {
            widgets = await testWidgetsAPI();
        }
        
        // Summary
        console.log('\n📊 TEST SUMMARY');
        console.log('================');
        console.log(`Files Structure: ${filesOK ? '✅ PASS' : '❌ FAIL'}`);
        console.log(`HTML Elements: ${htmlOK ? '✅ PASS' : '❌ FAIL'}`);
        console.log(`JavaScript Functions: ${jsOK ? '✅ PASS' : '❌ FAIL'}`);
        console.log(`API Login: ${loginOK ? '✅ PASS' : '❌ FAIL'}`);
        console.log(`Widgets API: ${widgets.length > 0 ? '✅ PASS' : '⚠️  NO DATA'}`);
        
        const allTestsPass = filesOK && htmlOK && jsOK && loginOK;
        
        if (allTestsPass) {
            console.log('\n🎉 ALL DISPLAY TESTS PASSED!');
            console.log('Widgets display should be working correctly.');
            
            if (widgets.length === 0) {
                console.log('\n💡 RECOMMENDATION:');
                console.log('Import sample data to see widgets in action:');
                console.log('mysql -u root -p bismarshop_admin < sql/sample_widgets.sql');
            }
        } else {
            console.log('\n⚠️  SOME TESTS FAILED');
            console.log('Please check the failed components before testing the display.');
        }
        
        console.log('\n🚀 NEXT STEPS:');
        console.log('1. Start the server: npm start');
        console.log('2. Open browser: http://localhost:3000');
        console.log('3. Login and navigate to Banner/Widget section');
        console.log('4. Test upload, grid/table view, and filtering');
        
    } catch (error) {
        console.error('\n💥 Test suite failed:', error.message);
    }
}

// Run tests if this file is executed directly
if (require.main === module) {
    runDisplayTests().then(() => {
        process.exit(0);
    }).catch((error) => {
        console.error('Test suite error:', error);
        process.exit(1);
    });
}

module.exports = {
    runDisplayTests,
    testLogin,
    testWidgetsAPI,
    testFileStructure,
    testHTMLElements,
    testJavaScriptFunctions
};
