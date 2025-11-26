# Production Deployment Checklist for Vault

## Critical Environment Variables

Set these in your Vercel project settings (Environment Variables):

### Required Variables

1. **`MONGODB_URI`**
   - Your MongoDB Atlas connection string
   - Format: `mongodb+srv://username:password@cluster.mongodb.net/vault?retryWrites=true&w=majority`
   - ⚠️ **CRITICAL**: Must be set for database connection

2. **`JWT_SECRET`**
   - A long, random, secure string (minimum 32 characters)
   - Used for signing JWT tokens
   - Generate: `openssl rand -base64 32`
   - ⚠️ **CRITICAL**: Must be unique and secret

3. **`WEBAUTHN_KEY_SECRET`** (Optional but recommended)
   - A separate secret for encrypting WebAuthn master keys
   - If not set, falls back to `JWT_SECRET`
   - Generate: `openssl rand -base64 32`
   - Recommended for additional security layer

### WebAuthn Configuration (Required for Biometric Login)

4. **`RP_ID`**
   - Your production domain (without protocol)
   - Example: `vault-ozujrw265-techniozs-projects.vercel.app` or `vault.yourdomain.com`
   - ⚠️ **CRITICAL**: Must match your actual domain for WebAuthn to work
   - Defaults to `localhost` if not set (will break biometrics in production)

5. **`ORIGIN`**
   - Your full production URL with protocol
   - Example: `https://vault-ozujrw265-techniozs-projects.vercel.app`
   - ⚠️ **CRITICAL**: Must be HTTPS in production
   - Defaults to `http://localhost:4000` if not set (will break WebAuthn)

### Optional Variables

6. **`NODE_ENV`**
   - Should be set to `production` (already set in vercel.json)
   - Controls cookie security flags, HTTPS redirect, etc.

## Vercel Configuration

### 1. Environment Variables Setup

Go to your Vercel project → Settings → Environment Variables and add:

```
MONGODB_URI=mongodb+srv://...
JWT_SECRET=your_long_random_secret_here
RP_ID=your-production-domain.vercel.app
ORIGIN=https://your-production-domain.vercel.app
WEBAUTHN_KEY_SECRET=your_optional_secret_here
```

**Important**: 
- Set these for **Production** environment
- Optionally set for Preview/Development if testing

### 2. Domain Configuration

If using a custom domain:
- Update `RP_ID` to match your custom domain
- Update `ORIGIN` to `https://your-custom-domain.com`
- Ensure DNS is properly configured
- SSL certificate is automatically handled by Vercel

### 3. Build Settings

The `vercel.json` is already configured, but verify:
- ✅ Serverless function: `server/index.js`
- ✅ Static files: `public/**`
- ✅ API routes: `/api/*` → `server/index.js`

## Security Checklist

### ✅ Cookie Security
- [x] `secure: true` in production (automatically set)
- [x] `httpOnly: true` (prevents XSS)
- [x] `sameSite: 'strict'` (prevents CSRF)

### ✅ HTTPS Enforcement
- [x] HTTPS redirect middleware enabled in production
- [x] HSTS headers configured via Helmet

### ✅ WebAuthn Security
- [ ] **ACTION REQUIRED**: Set `RP_ID` to your production domain
- [ ] **ACTION REQUIRED**: Set `ORIGIN` to your production HTTPS URL
- [ ] Test biometric registration after deployment

### ✅ Database Security
- [x] Connection string uses SSL (MongoDB Atlas default)
- [x] Connection pooling configured
- [x] Timeouts configured

## Post-Deployment Testing

### 1. Basic Functionality
- [ ] Visit production URL
- [ ] Test initial setup (if new deployment)
- [ ] Test login with password
- [ ] Test creating/editing/deleting entries
- [ ] Test search functionality

### 2. Authentication
- [ ] Test login/logout
- [ ] Test session persistence (refresh page)
- [ ] Test token refresh (wait 15+ minutes or manually expire)
- [ ] Verify cookies are set (check DevTools → Application → Cookies)
- [ ] Verify cookies are httpOnly (not accessible via JavaScript)

### 3. WebAuthn/Biometric Login
- [ ] **CRITICAL**: Test biometric registration
- [ ] **CRITICAL**: Test biometric login
- [ ] Verify `RP_ID` matches your domain
- [ ] Verify `ORIGIN` is HTTPS
- [ ] Check browser console for WebAuthn errors

### 4. Security Headers
- [ ] Verify HTTPS redirect works (try HTTP URL)
- [ ] Check security headers in DevTools → Network → Response Headers
- [ ] Verify CSP is active
- [ ] Verify HSTS header is present

### 5. Error Handling
- [ ] Test with invalid credentials
- [ ] Test with expired tokens
- [ ] Verify error messages don't leak sensitive info

## Common Issues & Solutions

### Issue: WebAuthn Registration Fails
**Solution**: 
- Verify `RP_ID` matches your exact domain (no protocol, no path)
- Verify `ORIGIN` is your full HTTPS URL
- Check browser console for specific WebAuthn errors

### Issue: Cookies Not Working
**Solution**:
- Verify `NODE_ENV=production` is set
- Check cookie domain settings (should match your domain)
- Verify HTTPS is enabled (cookies require HTTPS in production)

### Issue: CORS Errors
**Solution**:
- Check CORS configuration in `server/index.js`
- Verify `ORIGIN` environment variable is set correctly
- Check if frontend and backend are on same domain

### Issue: Database Connection Fails
**Solution**:
- Verify `MONGODB_URI` is set correctly
- Check MongoDB Atlas IP whitelist (allow Vercel IPs or 0.0.0.0/0 for serverless)
- Verify MongoDB user has correct permissions

## MongoDB Atlas Configuration

### IP Whitelist
For Vercel serverless functions:
- Option 1: Add `0.0.0.0/0` (allows all IPs - less secure but works)
- Option 2: Use MongoDB Atlas Network Access → Add IP Address → Add Vercel's IP ranges

### Database User
- Ensure user has read/write permissions
- Use strong password
- Consider creating a dedicated user for production

## Monitoring & Logs

### Vercel Logs
- View logs: `vercel logs [deployment-url]`
- Or: Vercel Dashboard → Deployments → View Function Logs

### Check for Errors
- Monitor for authentication failures
- Monitor for database connection issues
- Monitor for WebAuthn errors

## Rollback Plan

If deployment fails:
1. Check Vercel deployment logs
2. Verify all environment variables are set
3. Test locally with production environment variables
4. Rollback to previous deployment if needed

## Additional Notes

- **First Deployment**: Users will need to set up their master password
- **Existing Users**: If migrating from dev, ensure database is accessible
- **WebAuthn**: Users will need to re-register biometrics after deployment (if domain changed)
- **Cookies**: Existing users' sessions will be invalidated (they'll need to login again)

