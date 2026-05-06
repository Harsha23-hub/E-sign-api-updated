const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const UserSignature = sequelize.define('UserSignature', {
    id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true
    },
    user_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'owner_user_id'
    },
    type: {
        type: DataTypes.ENUM('DRAW', 'TYPE', 'UPLOAD'),
        allowNull: false
    },
    data: {
        type: DataTypes.TEXT('long'), // Base64 for DRAW/UPLOAD or Text for TYPE
        allowNull: false,
        field: 'signature_image_data'
    },
    font: {
        type: DataTypes.STRING,
        allowNull: true // For TYPE method
    },
    label: {
        type: DataTypes.STRING,
        allowNull: true
    },
    is_default: {
        type: DataTypes.BOOLEAN,
        defaultValue: false
    }
}, {
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'update_at'
});

module.exports = UserSignature;
