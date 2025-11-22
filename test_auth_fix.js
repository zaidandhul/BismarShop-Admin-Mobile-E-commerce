#!/usr/bin/env node

// ================================================
// AUTH SYSTEM TEST & FIX SCRIPT
// ================================================
// This script tests and fixes authentication issues

const axios = require('axios');

const BASE_URL = 'http://localhost:3000';

// Test login function
async function testLogin() {
    console.log('🔐 Testing Login System...');
    console.log('==========================');
    
    try {
        // Test 1: Login with email
        console.log('\n📧 Test 1: Login with email');
        const loginData = {
            email: 'admin@bismarshop.com',
            password: 'admin123'
        };
        
        console.log('📤 Sending login request:', loginData);
        
        const response = await axios.post(`${BASE_URL}/api/auth/login`, loginData, {
            headers: {
                'Content-Type': 'application/json'
            }
        });
        
        console.log('📡 Response status:', response.status);
        console.log('📊 Response data:', response.data);
        
        if (response.data.success && response.data.token) {
            console.log('✅ Login successful!');
            console.log('🎫 Token:', response.data.token.substring(0, 20) + '...');
            console.log('👤 User:', response.data.user.name);
            console.log('🔑 Permissions:', response.data.user.permissions.slice(0, 5) + '...');
            
            // Test 2: Verify token works
            console.log('\n🔍 Test 2: Verify token authentication');
            
            const authResponse = await axios.get(`${BASE_URL}/api/auth/me`, {
                headers: {
                    'Authorization': `Bearer ${response.data.token}`,
                    'Content-Type': 'application/json'
                }
            });
            
            console.log('📡 Auth check status:', authResponse.status);
            console.log('📊 Auth check data:', authResponse.data);
            
            if (authResponse.data.success) {
                console.log('✅ Token authentication working!');
                
                // Test 3: Access protected endpoint
                console.log('\n🛡️ Test 3: Access protected endpoint');
                
                const widgetsResponse = await axios.get(`${BASE_URL}/api/widgets`, {
                    headers: {
                        'Authorization': `Bearer ${response.data.token}`,
                        'Content-Type': 'application/json'
                    }
                });
                
                console.log('📡 Widgets API status:', widgetsResponse.status);
                console.log('📊 Widgets count:', widgetsResponse.data.data?.length || 0);
                
                if (widgetsResponse.data.success) {
                    console.log('✅ Protected endpoint access working!');
                    return { success: true, token: response.data.token, user: response.data.user };
                } else {
                    console.log('❌ Protected endpoint access failed');
                    return { success: false, error: 'Protected endpoint failed' };
                }
            } else {
                console.log('❌ Token authentication failed');
                return { success: false, error: 'Token auth failed' };
            }
        } else {
            console.log('❌ Login failed');
            return { success: false, error: 'Login failed' };
        }
        
    } catch (error) {
        console.error('❌ Login test error:', error.response?.data || error.message);
        return { success: false, error: error.message };
    }
}

// Test different login scenarios
async function testLoginScenarios() {
    console.log('\n🧪 Testing Different Login Scenarios');
    console.log('====================================');
    
    const scenarios = [
        {
            name: 'Email + Password',
            data: { email: 'admin@bismarshop.com', password: 'admin123' }
        },
        {
            name: 'Username + Password', 
            data: { username: 'admin@bismarshop.com', password: 'admin123' }
        },
        {
            name: 'Wrong Password',
            data: { email: 'admin@bismarshop.com', password: 'wrongpass' }
        },
        {
            name: 'Wrong Email',
            data: { email: 'wrong@email.com', password: 'admin123' }
        }
    ];
    
    for (const scenario of scenarios) {
        try {
            console.log(`\n🔍 Testing: ${scenario.name}`);
            console.log('📤 Data:', scenario.data);
            
            const response = await axios.post(`${BASE_URL}/api/auth/login`, scenario.data);
            
            if (response.data.success) {
                console.log('✅ Success:', response.data.message);
            } else {
                console.log('❌ Failed:', response.data.message);
            }
            
        } catch (error) {
            console.log('❌ Error:', error.response?.data?.message || error.message);
        }
    }
}

// Check server status
async function checkServerStatus() {
    console.log('\n🖥️ Checking Server Status');
    console.log('=========================');
    
    try {
        const response = await axios.get(`${BASE_URL}/`);
        console.log('✅ Server is running');
        console.log('📡 Status:', response.status);
        return true;
    } catch (error) {
        console.log('❌ Server not accessible:', error.message);
        console.log('💡 Make sure to run: npm start');
        return false;
    }
}

// Main test function
async function runAuthTests() {
    console.log('🚀 AUTH SYSTEM DIAGNOSTIC');
    console.log('=========================');
    
    // Check server
    const serverOK = await checkServerStatus();
    if (!serverOK) {
        console.log('\n❌ Cannot proceed - server not running');
        return;
    }
    
    // Test login
    const loginResult = await testLogin();
    
    // Test scenarios
    await testLoginScenarios();
    
    // Summary
    console.log('\n📊 TEST SUMMARY');
    console.log('===============');
    
    if (loginResult.success) {
        console.log('✅ AUTH SYSTEM WORKING');
        console.log('🎉 Login and authentication are functional');
        console.log('');
        console.log('🔧 NEXT STEPS:');
        console.log('1. Clear browser cache (Ctrl+Shift+R)');
        console.log('2. Try logging in again');
        console.log('3. Check browser console for errors');
        console.log('');
        console.log('📋 LOGIN CREDENTIALS:');
        console.log('Email: admin@bismarshop.com');
        console.log('Password: admin123');
        
    } else {
        console.log('❌ AUTH SYSTEM ISSUES DETECTED');
        console.log('🔧 TROUBLESHOOTING STEPS:');
        console.log('1. Check server logs for errors');
        console.log('2. Verify database connection');
        console.log('3. Check tempUsers array in server.js');
        console.log('4. Restart server: npm start');
    }
}

// Browser console script
const browserScript = `
// BROWSER CONSOLE FIX SCRIPT
console.log('🔧 Running auth fix...');

// Clear all auth data
localStorage.clear();
sessionStorage.clear();

// Test login function
async function testBrowserLogin() {
    try {
        const response = await fetch('/api/auth/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                email: 'admin@bismarshop.com',
                password: 'admin123'
            })
        });
        
        const data = await response.json();
        console.log('Login response:', data);
        
        if (data.success && data.token) {
            localStorage.setItem('token', data.token);
            console.log('✅ Token stored, redirecting...');
            window.location.href = '/index.html';
        } else {
            console.log('❌ Login failed:', data.message);
        }
    } catch (error) {
        console.log('❌ Login error:', error);
    }
}

// Run test
testBrowserLogin();
`;

console.log('\n🌐 BROWSER CONSOLE SCRIPT:');
console.log('==========================');
console.log('If server tests pass but browser login fails,');
console.log('copy this script to browser console (F12):');
console.log('\n' + browserScript);

// Run tests if this file is executed directly
if (require.main === module) {
    runAuthTests().catch(console.error);
}

module.exports = {
    testLogin,
    testLoginScenarios,
    checkServerStatus,
    runAuthTests,
    browserScript
};
