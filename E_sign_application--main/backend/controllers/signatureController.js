const UserSignature = require('../models/UserSignature');

exports.getSignatures = async (req, res) => {
    try {
        const signatures = await UserSignature.findAll({
            where: { user_id: req.user.id },
            order: [['created_at', 'DESC']]
        });
        res.json(signatures);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Server error' });
    }
};

exports.saveSignature = async (req, res) => {
    try {
        const { type, data, font, label, is_default } = req.body;

        if (is_default) {
            await UserSignature.update({ is_default: false }, { where: { user_id: req.user.id } });
        }

        const newSignature = await UserSignature.create({
            user_id: req.user.id,
            type,
            data,
            font,
            label: label || `My Signature (${type})`,
            is_default
        });

        res.status(201).json(newSignature);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Failed to save signature' });
    }
};

exports.deleteSignature = async (req, res) => {
    try {
        const { id } = req.params;
        await UserSignature.destroy({
            where: { id, user_id: req.user.id }
        });
        res.json({ message: 'Signature deleted' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Server error' });
    }
};
