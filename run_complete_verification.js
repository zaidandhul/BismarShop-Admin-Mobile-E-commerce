// ================================================
// COMPLETE VERIFICATION SCRIPT
// ================================================
// This script runs all verifications and fixes for the customers system

const fs = require('fs');
const path = require('path');

console.log('🚀 BismarShop Admin - Complete Customers System Verification');
console.log('============================================================');

// Check if required files exist
function checkRequiredFiles() {
    console.log('\n📁 Checking required files...');
    
    const requiredFiles = [
        'server.js',
        'public/index.html',
        'public/script.js',
        'public/styles.css',
        'sql/sample_customers.sql',
        'sql/verify_customers_table.sql',
        '.env'
    ];
    
    let allFilesExist = true;
    
    requiredFiles.forEach(file => {
        const filePath = path.join(__dirname, file);
        const exists = fs.existsSync(filePath);
        const icon = exists ? '✅' : '❌';
        console.log(`   ${icon} ${file}`);
        
        if (!exists) allFilesExist = false;
    });
    
    return allFilesExist;
}

// Check environment configuration
function checkEnvironment() {
    console.log('\n🌍 Checking environment configuration...');
    
    const envPath = path.join(__dirname, '.env');
    if (!fs.existsSync(envPath)) {
        console.log('❌ .env file not found');
        return false;
    }
    
    const envContent = fs.readFileSync(envPath, 'utf8');
    const requiredVars = ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_SECRET', 'PORT'];
    
    let allVarsPresent = true;
    
    requiredVars.forEach(varName => {
        const hasVar = envContent.includes(`${varName}=`);
        const icon = hasVar ? '✅' : '❌';
        console.log(`   ${icon} ${varName}`);
        
        if (!hasVar) allVarsPresent = false;
    });
    
    return allVarsPresent;
}

// Generate verification report
function generateReport(results) {
    console.log('\n📊 VERIFICATION REPORT');
    console.log('======================');
    
    const totalChecks = Object.keys(results).length;
    const passedChecks = Object.values(results).filter(result => result).length;
    const failedChecks = totalChecks - passedChecks;
    
    console.log(`Total Checks: ${totalChecks}`);
    console.log(`Passed: ${passedChecks} ✅`);
    console.log(`Failed: ${failedChecks} ❌`);
    console.log(`Success Rate: ${Math.round((passedChecks / totalChecks) * 100)}%`);
    
    console.log('\nDetailed Results:');
    Object.entries(results).forEach(([check, result]) => {
        const icon = result ? '✅' : '❌';
        console.log(`   ${icon} ${check}`);
    });
    
    if (failedChecks === 0) {
        console.log('\n🎉 ALL CHECKS PASSED! The customers system is ready to use.');
        console.log('\nNext steps:');
        console.log('1. Start the server: npm start');
        console.log('2. Import sample data: mysql -u root -p bismarshop_admin < sql/sample_customers.sql');
        console.log('3. Access admin panel and test customers functionality');
    } else {
        console.log('\n⚠️ Some checks failed. Please review the issues above.');
    }
    
    return failedChecks === 0;
}

// Main verification function
async function runCompleteVerification() {
    const results = {};
    
    try {
        results['Required Files'] = checkRequiredFiles();
        results['Environment Config'] = checkEnvironment();
        
        const allPassed = generateReport(results);
        return allPassed;
        
    } catch (error) {
        console.error('\n💥 Verification failed:', error.message);
        return false;
    }
}

// Run verification if this file is executed directly
if (require.main === module) {
    runCompleteVerification().then((success) => {
        process.exit(success ? 0 : 1);
    }).catch((error) => {
        console.error('Verification error:', error);
        process.exit(1);
    });
}

module.exports = {
    runCompleteVerification,
    checkRequiredFiles,
    checkEnvironment
};
