const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Field = sequelize.define('Field', {
    id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true
    },
    document_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
            model: 'Documents',
            key: 'id'
        },
        field: 'associated_document_id'
    },
    signer_email: {
        type: DataTypes.STRING,
        allowNull: false
    },
    page_number: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1
    },
    x: {
        type: DataTypes.FLOAT,
        allowNull: false,
        field: 'x_coordinate'
    },
    y: {
        type: DataTypes.FLOAT,
        allowNull: false,
        field: 'y_coordinate'
    },
    width: {
        type: DataTypes.FLOAT,
        allowNull: false,
        field: 'field_width'
    },
    height: {
        type: DataTypes.FLOAT,
        allowNull: false,
        field: 'field_height'
    },
    field_type: {
        type: DataTypes.ENUM('signature', 'date', 'time', 'text'),
        defaultValue: 'signature',
        allowNull: false
    },
    sign_method: {
        type: DataTypes.STRING,
        allowNull: true,
        defaultValue: 'ANY'
    }
}, {
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'update_at'
});

module.exports = Field;
