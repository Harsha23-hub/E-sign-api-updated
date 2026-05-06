const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const Signer = sequelize.define('Signer', {
    id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true
    },
    document_id: {
        type: DataTypes.INTEGER,
        references: {
            model: 'Documents', // Use table name string to avoid circular dependency
            key: 'id'
        },
        field: 'associated_document_id'
    },
    email: {
        type: DataTypes.STRING,
        allowNull: false,
        field: 'signer_email_address'
    },
    status: {
        type: DataTypes.ENUM('PENDING', 'SIGNED'),
        defaultValue: 'PENDING',
        field: 'signer_signature_status'
    },
    role: {
        type: DataTypes.ENUM('SENDER', 'SIGNER', 'REVIEWER'),
        defaultValue: 'SIGNER'
    },
    signing_order: {
        type: DataTypes.INTEGER,
        defaultValue: 1
    },
    signed_at: {
        type: DataTypes.DATE,
        allowNull: true
    },
    access_token: {
        type: DataTypes.STRING,
        unique: true,
        allowNull: true
    },
    verification_otp: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'signer_verification_code'
    },
    verification_otp_expires: {
        type: DataTypes.DATE,
        allowNull: true
    },
    is_otp_verified: {
        type: DataTypes.BOOLEAN,
        defaultValue: false
    }
}, {
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'update_at'
});

module.exports = Signer;
