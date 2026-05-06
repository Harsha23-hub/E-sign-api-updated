const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const User = sequelize.define('User', {
    id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true
    },
    username: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
        field: 'user_name'
    },
    email: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
        validate: {
            isEmail: true
        },
        field: 'email_address'
    },
    password_hash: {
        type: DataTypes.STRING,
        allowNull: false,
        field: 'encrypted_password'
    },
    reset_otp: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'password_reset_code'
    },
    reset_otp_expires: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'password_reset_code_expiry'
    },
    verification_otp: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'email_verification_code'
    },
    verification_otp_expires: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'email_verification_code_expiry'
    },
    is_verified: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
        field: 'is_account_verified'
    },
    preferences: {
        type: DataTypes.JSON,
        defaultValue: {
            emailNotifications: true,
            darkTheme: false,
            timezone: 'IST',
            language: 'en'
        }
    },
    role: {
        type: DataTypes.ENUM('USER', 'ADMIN'),
        defaultValue: 'USER'
    }
}, {
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'update_at'
});

module.exports = User;
