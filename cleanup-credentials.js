// Cleanup script to remove invalid WebAuthn credentials
// Run this once to clean up the database from failed registration attempts

require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./server/models/User');

async function cleanup() {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('Connected to MongoDB');

        const user = await User.findOne({ isPasswordSet: true });
        if (!user) {
            console.log('No user found');
            return;
        }

        console.log(`Found ${user.webAuthnCredentials.length} credentials`);

        // Remove credentials with missing IDs
        const validCredentials = user.webAuthnCredentials.filter(cred => cred.id);
        const removedCount = user.webAuthnCredentials.length - validCredentials.length;

        user.webAuthnCredentials = validCredentials;
        await user.save();

        console.log(`Removed ${removedCount} invalid credentials`);
        console.log(`${validCredentials.length} valid credentials remaining`);

    } catch (error) {
        console.error('Error:', error);
    } finally {
        await mongoose.connection.close();
        console.log('Database connection closed');
    }
}

cleanup();
