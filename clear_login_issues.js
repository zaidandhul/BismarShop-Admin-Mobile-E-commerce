#!/usr/bin/env node

// ================================================
// CLEAR LOGIN ISSUES SCRIPT
// ================================================
// This script helps fix login and redirect issues

console.log('🔧 FIXING LOGIN ISSUES');
console.log('======================');

console.log('\n📋 BROWSER CONSOLE COMMANDS:');
console.log('Copy and paste these into your browser console (F12):');

const clearScript = `
// CLEAR ALL AUTHENTICATION DATA
console.log('🧹 Clearing all authentication data...');

// Clear localStorage
localStorage.removeItem('token');
localStorage.removeItem('adminToken');
localStorage.removeItem('authToken');
localStorage.removeItem('user');
localStorage.removeItem('currentUser');

// Clear sessionStorage
sessionStorage.clear();

// Clear any cookies
document.cookie.split(";").forEach(function(c) { 
    document.cookie = c.replace(/^ +/, "").replace(/=.*/, "=;expires=" + new Date().toUTCString() + ";path=/"); 
});

console.log('✅ All authentication data cleared');
console.log('🔄 Redirecting to login page...');

// Force redirect to login
window.location.href = '/login.html';
`;

console.log('\n' + clearScript);

console.log('\n🔧 STEP-BY-STEP FIX:');
console.log('====================');
console.log('1. Open browser (Chrome/Firefox/Edge)');
console.log('2. Press F12 to open Developer Tools');
console.log('3. Go to Console tab');
console.log('4. Copy and paste the script above');
console.log('5. Press Enter to run');
console.log('6. Browser will redirect to login page');
console.log('7. Try logging in again');

console.log('\n🎯 ALTERNATIVE FIXES:');
console.log('=====================');
console.log('If the script doesn\'t work:');
console.log('');
console.log('METHOD 1 - Manual Clear:');
console.log('- F12 → Application tab → Storage');
console.log('- Clear Local Storage, Session Storage, Cookies');
console.log('- Refresh page');
console.log('');
console.log('METHOD 2 - Incognito Mode:');
console.log('- Open incognito/private window');
console.log('- Go to http://localhost:3000/login.html');
console.log('- Try logging in');
console.log('');
console.log('METHOD 3 - Hard Refresh:');
console.log('- Press Ctrl+Shift+R (Windows) or Cmd+Shift+R (Mac)');
console.log('- This clears cache and reloads');

console.log('\n🔍 DEBUGGING COMMANDS:');
console.log('======================');
console.log('If still having issues, run these in console:');
console.log('');
console.log('// Check current page');
console.log('console.log(window.location.href);');
console.log('');
console.log('// Check localStorage');
console.log('console.log(localStorage);');
console.log('');
console.log('// Check for errors');
console.log('console.log(document.querySelector("#loginForm"));');

console.log('\n🎉 EXPECTED RESULT:');
console.log('==================');
console.log('After running the fix:');
console.log('✅ Login page should load normally');
console.log('✅ No redirect loops');
console.log('✅ Login form should work');
console.log('✅ After login, admin panel should load');

// Save the clear script to a file
const fs = require('fs');
const path = require('path');

const scriptPath = path.join(__dirname, 'public', 'clear_auth.js');
fs.writeFileSync(scriptPath, clearScript);

console.log('\n💾 Clear script saved to: public/clear_auth.js');
console.log('You can also run this file directly in browser');

module.exports = { clearScript };
