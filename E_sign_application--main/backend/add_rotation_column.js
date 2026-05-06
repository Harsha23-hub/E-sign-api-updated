const sequelize = require('./config/database');
const { QueryTypes } = require('sequelize');

async function addColumn() {
    try {
        await sequelize.query('ALTER TABLE Documents ADD COLUMN rotation INTEGER DEFAULT 0', { type: QueryTypes.RAW });
        console.log('Column added successfully');
    } catch (err) {
        console.error('Error or column already exists:', err.message);
    } finally {
        process.exit();
    }
}

addColumn();
