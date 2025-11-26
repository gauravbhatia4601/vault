const express = require('express');
const router = express.Router();
const User = require('../models/User');
const {
    generateRegistrationOptions,
    verifyRegistrationResponse,
    generateAuthenticationOptions,
    verifyAuthenticationResponse,
} = require('@simplewebauthn/server');
const { encryptMasterKey, decryptMasterKey } = require('../utils/keyEncryption');
const { setAccessTokenCookie, setRefreshTokenCookie, getTokenFromRequest } = require('../utils/cookies');
const auth = require('../middleware/auth');

// RP (Relying Party) ID
// In production, this must match your domain (e.g., 'vault.yourdomain.com')
// For localhost, it can be 'localhost'
const rpName = 'Vault Password Manager';
const rpID = process.env.RP_ID || 'localhost';
const origin = process.env.ORIGIN || 'http://localhost:4000';

/**
 * Registration (Sign up with FaceID/TouchID)
 */
router.post('/register/options', auth, async (req, res) => {
    try {
        const user = await User.findOne({ isPasswordSet: true, _id: req.userId });
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        // User is authenticated via auth middleware (checks both cookies and headers)

        const options = await generateRegistrationOptions({
            rpName,
            rpID,
            userID: new Uint8Array(Buffer.from(user._id.toString())),
            userName: 'Admin', // Since it's a single user app
            attestationType: 'none',
            // Prevent re-registering existing authenticators
            excludeCredentials: user.webAuthnCredentials
                .filter(cred => cred.id) // Ensure ID exists
                .map(cred => ({
                    id: cred.id,
                    transports: cred.transports,
                })),
            authenticatorSelection: {
                residentKey: 'required',
                requireResidentKey: true,
                userVerification: 'required',
                authenticatorAttachment: 'platform', // Force Touch ID/Face ID
            },
        });

        // Save challenge to DB
        user.currentChallenge = options.challenge;
        await user.save();

        res.json(options);
    } catch (error) {
        res.status(500).json({ error: 'Failed to generate registration options' });
    }
});

router.post('/register/verify', auth, async (req, res) => {
    try {
        const { body, masterKeyJWK } = req.body; // masterKeyJWK is sent from client along with WebAuthn response
        const user = await User.findOne({ isPasswordSet: true, _id: req.userId }).select('+currentChallenge');

        if (!user || !user.currentChallenge) {
            return res.status(400).json({ error: 'No challenge found' });
        }
        
        if (!masterKeyJWK) {
            return res.status(400).json({ error: 'Master key is required to enable biometrics' });
        }

        let verification;
        try {
            verification = await verifyRegistrationResponse({
                response: body,
                expectedChallenge: user.currentChallenge,
                expectedOrigin: origin,
                expectedRPID: rpID,
            });
        } catch (error) {
            return res.status(400).json({ error: error.message });
        }

        const { verified, registrationInfo } = verification;

        if (verified && registrationInfo) {
            // In WebAuthn v13+, the structure is registrationInfo.credential.id and registrationInfo.credential.publicKey
            const credentialId = registrationInfo.credential?.id || registrationInfo.credentialID;
            const publicKey = registrationInfo.credential?.publicKey || registrationInfo.credentialPublicKey;
            const counter = registrationInfo.credential?.counter ?? registrationInfo.counter ?? 0;

            if (!credentialId) {
                return res.status(400).json({ verified: false, error: 'Registration failed: Missing credential ID' });
            }

            if (!publicKey) {
                return res.status(400).json({ verified: false, error: 'Registration failed: Missing public key' });
            }

            // Store credential ID as base64url string (this is what the browser will send back)
            const credentialIdString = typeof credentialId === 'string' ? credentialId : Buffer.from(credentialId).toString('base64url');
            // Store public key as base64url (v13 expects Base64URLString)
            const publicKeyBase64url = Buffer.from(publicKey).toString('base64url');

            // Encrypt master key with credential-specific encryption
            const encryptedMasterKey = encryptMasterKey(masterKeyJWK, credentialIdString);

            user.webAuthnCredentials.push({
                id: credentialIdString,
                publicKey: publicKeyBase64url, // base64url format
                counter,
                transports: body.response.transports,
                deviceType: registrationInfo.credentialDeviceType,
                backedUp: registrationInfo.credentialBackedUp,
                encryptedMasterKey: encryptedMasterKey
            });

            user.currentChallenge = undefined; // Clear challenge
            await user.save();

            res.json({ verified: true });
        } else {
            res.status(400).json({ verified: false, error: 'Verification failed' });
        }
    } catch (error) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * Authentication (Login with FaceID/TouchID)
 */
router.post('/login/options', async (req, res) => {
    try {
        const user = await User.findOne({ isPasswordSet: true });
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        const options = await generateAuthenticationOptions({
            rpID,
            // Only allow platform authenticators (Touch ID/Face ID)
            allowCredentials: user.webAuthnCredentials
                .filter(cred => cred.id && cred.deviceType === 'singleDevice') // Only platform authenticators
                .map(cred => ({
                    id: cred.id,
                    transports: cred.transports,
                })),
            userVerification: 'required',
        });

        // Save challenge
        user.currentChallenge = options.challenge;
        await user.save();

        res.json(options);
    } catch (error) {
        res.status(500).json({ error: 'Failed to generate authentication options' });
    }
});

router.post('/login/verify', async (req, res) => {
    try {
        const { body } = req;
        const user = await User.findOne({ isPasswordSet: true }).select('+currentChallenge +masterPasswordHash');

        if (!user || !user.currentChallenge) {
            return res.status(400).json({ error: 'No challenge found' });
        }

        // Find the authenticator by matching the credential ID
        // body.id is the base64url-encoded credential ID from the browser
        const dbAuthenticator = user.webAuthnCredentials.find(
            (cred) => cred.id === body.id
        );

        if (!dbAuthenticator) {
            return res.status(400).json({ error: 'Authenticator not found' });
        }

        let verification;
        try {
            // In v13+, the parameter is called 'credential' not 'authenticator'
            // and property names are shortened: credentialID -> id, credentialPublicKey -> publicKey
            const credential = {
                id: dbAuthenticator.id, // Keep as base64url string
                // Convert the stored base64url public key back to Uint8Array for CBOR decoding
                publicKey: new Uint8Array(Buffer.from(dbAuthenticator.publicKey, 'base64url')),
                counter: dbAuthenticator.counter || 0,
            };

            // Only add optional properties if they exist
            if (dbAuthenticator.transports && dbAuthenticator.transports.length > 0) {
                credential.transports = dbAuthenticator.transports;
            }
            if (dbAuthenticator.deviceType) {
                credential.deviceType = dbAuthenticator.deviceType;
            }
            if (typeof dbAuthenticator.backedUp === 'boolean') {
                credential.backedUp = dbAuthenticator.backedUp;
            }

            verification = await verifyAuthenticationResponse({
                response: body,
                expectedChallenge: user.currentChallenge,
                expectedOrigin: origin,
                expectedRPID: rpID,
                credential, // v13+ uses 'credential' not 'authenticator'
            });
        } catch (error) {
            return res.status(400).json({ error: error.message });
        }

        const { verified, authenticationInfo } = verification;

        if (verified) {
            // Update counter
            dbAuthenticator.counter = authenticationInfo.newCounter;
            user.currentChallenge = undefined;
            await user.save();

            // Decrypt master key for this credential
            let masterKeyJWK = null;
            if (dbAuthenticator.encryptedMasterKey && 
                dbAuthenticator.encryptedMasterKey.data && 
                dbAuthenticator.encryptedMasterKey.iv && 
                dbAuthenticator.encryptedMasterKey.salt) {
                try {
                    masterKeyJWK = decryptMasterKey(dbAuthenticator.encryptedMasterKey, dbAuthenticator.id);
                } catch (decryptError) {
                    console.error('Failed to decrypt master key for biometric login:', decryptError.message);
                    return res.status(500).json({ 
                        verified: false, 
                        error: 'Failed to retrieve encryption key. Please login with password to re-sync.' 
                    });
                }
            }

            // Generate JWT (same as regular login)
            const { generateAccessToken, createRefreshToken } = require('../utils/tokenManager');
            const crypto = require('crypto');
            
            const deviceFingerprint = crypto.createHash('sha256')
                .update(req.ip + (req.get('user-agent') || ''))
                .digest('hex')
                .substring(0, 16);
            
            const accessToken = generateAccessToken(user._id);
            const refreshToken = await createRefreshToken(user._id, {
                fingerprint: deviceFingerprint,
                ipAddress: req.ip,
                userAgent: req.get('user-agent')
            });

            // Set secure httpOnly cookies
            setAccessTokenCookie(res, accessToken);
            setRefreshTokenCookie(res, refreshToken);

            res.json({
                verified: true,
                salt: user.salt,
                authTest: user.authTest,
                masterKeyJWK: masterKeyJWK // Send decrypted key to client (only over HTTPS, in memory only)
                // Tokens are in httpOnly cookies, not in response body
            });
        } else {
            res.status(400).json({ verified: false, error: 'Verification failed' });
        }
    } catch (error) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * Credential Management
 */
router.get('/credentials', async (req, res) => {
    try {
        const user = await User.findOne({ isPasswordSet: true });
        if (!user) return res.status(404).json({ error: 'User not found' });

        // Return safe info
        const credentials = user.webAuthnCredentials.map(cred => ({
            id: cred.id,
            deviceType: cred.deviceType,
            backedUp: cred.backedUp,
            transports: cred.transports,
            created: cred._id.getTimestamp() // Mongo ObjectId timestamp
        }));

        res.json(credentials);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch credentials' });
    }
});

router.delete('/credentials/:id', async (req, res) => {
    try {
        const user = await User.findOne({ isPasswordSet: true });
        if (!user) return res.status(404).json({ error: 'User not found' });

        user.webAuthnCredentials = user.webAuthnCredentials.filter(
            cred => cred.id !== req.params.id
        );

        await user.save();
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: 'Failed to delete credential' });
    }
});

module.exports = router;
