const User = require('./models/User');
const bcrypt = require('bcrypt');
const sequelize = require('./config/database');

async function createAdmin() {
    try {
        await sequelize.authenticate();
        console.log('Database connected successfully.');
        
        const username = 'SuperAdmin';
        const email = 'admin@esign.com';
        const password = 'AdminPassword@123';
        
        const existingAdmin = await User.findOne({ where: { email } });
        if (existingAdmin) {
            console.log('Admin user already exists with email:', email);
            
            // Optionally, update their role to ADMIN if they exist but aren't admin
            if (existingAdmin.role !== 'ADMIN') {
                existingAdmin.role = 'ADMIN';
                existingAdmin.is_verified = true;
                await existingAdmin.save();
                console.log('Updated existing user role to ADMIN.');
            }
            return;
        }

        const password_hash = await bcrypt.hash(password, 10);

        const newAdmin = await User.create({
            username,
            email,
            password_hash,
            is_verified: true,
            role: 'ADMIN'
        });
        
        console.log('====================================');
        console.log('Admin created successfully!');
        console.log('Email:', email);
        console.log('Password:', password);
        console.log('====================================');
    } catch (error) {
        console.error('Failed to create admin:', error.message);
    } finally {
        await sequelize.close();
    }
}

createAdmin();
