const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const AuditLog = sequelize.define('AuditLog', {
    id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true
    },
    document_id: {
        type: DataTypes.INTEGER,
        references: {
            model: 'Documents', // Use table name string
            key: 'id'
        },
        field: 'associated_document_id'
    },
    user_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
        references: {
            model: 'Users', // Use table name string
            key: 'id'
        },
        field: 'actor_user_id'
    },
    action: {
        type: DataTypes.STRING, // UPLOADED, VIEWED, SIGNED, COMPLETED
        allowNull: false,
        field: 'performed_action'
    },
    details: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'action_details'
    }
}, {
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'update_at'
});

const User = require('./User');
AuditLog.belongsTo(User, { foreignKey: 'user_id' });

module.exports = AuditLog;
