// Cleanup script to remove cross-platform credentials
// This removes credentials that trigger QR code instead of Touch ID

require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./server/models/User');

async function cleanupCrossPlatform() {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('Connected to MongoDB');

        const user = await User.findOne({ isPasswordSet: true });
        if (!user) {
            console.log('No user found');
            return;
        }

        console.log(`Found ${user.webAuthnCredentials.length} credentials`);

        // Remove cross-platform credentials (multiDevice)
        const platformOnly = user.webAuthnCredentials.filter(cred =>
            cred.id && cred.deviceType === 'singleDevice'
        );
        const removedCount = user.webAuthnCredentials.length - platformOnly.length;

        user.webAuthnCredentials = platformOnly;
        await user.save();

        console.log(`Removed ${removedCount} cross-platform credentials`);
        console.log(`${platformOnly.length} platform credentials remaining`);

    } catch (error) {
        console.error('Error:', error);
    } finally {
        await mongoose.connection.close();
        console.log('Database connection closed');
    }
}

cleanupCrossPlatform();
