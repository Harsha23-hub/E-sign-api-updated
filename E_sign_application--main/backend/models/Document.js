const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');

const Document = sequelize.define('Document', {
    id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true
    },
    filename: {
        type: DataTypes.STRING,
        allowNull: false,
        field: 'document_file_name'
    },
    filepath: {
        type: DataTypes.STRING,
        allowNull: false,
        field: 'document_file_path'
    },
    uploaded_by: {
        type: DataTypes.INTEGER,
        references: {
            model: User,
            key: 'id'
        },
        field: 'uploader_user_id'
    },
    signer_email: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'signer_email_address'
    },
    status: {
        type: DataTypes.ENUM('PENDING', 'SIGNED', 'SCHEDULED'),
        defaultValue: 'PENDING',
        field: 'document_status'
    },
    verification_hash: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'document_verification_hash'
    },
    expiry_date: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'document_expiry_date'
    },
    scheduled_at: {
        type: DataTypes.DATE,
        allowNull: true
    },
    signing_mode: {
        type: DataTypes.ENUM('sequential', 'parallel'),
        defaultValue: 'sequential'
    },
    automation_status: {
        type: DataTypes.ENUM('NONE', 'ANALYZING', 'ACTIVE', 'COMPLETED', 'EXPIRED'),
        defaultValue: 'NONE'
    },
    file_data: {
        type: DataTypes.BLOB('long'),
        allowNull: true,
        field: 'document_binary_data'
    },
    rotation: {
        type: DataTypes.INTEGER,
        defaultValue: 0
    }
}, {
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'update_at'
});

Document.belongsTo(User, { foreignKey: 'uploaded_by' });
User.hasMany(Document, { foreignKey: 'uploaded_by' });

// Associations
const Signer = require('./Signer');
const AuditLog = require('./AuditLog');
const Field = require('./Field');

Document.hasMany(Signer, { foreignKey: 'document_id', onDelete: 'CASCADE' });
Signer.belongsTo(Document, { foreignKey: 'document_id' });

Document.hasMany(Field, { foreignKey: 'document_id', onDelete: 'CASCADE' });
Field.belongsTo(Document, { foreignKey: 'document_id' });

Document.hasMany(AuditLog, { foreignKey: 'document_id', onDelete: 'CASCADE' });
AuditLog.belongsTo(Document, { foreignKey: 'document_id' });

module.exports = Document;
