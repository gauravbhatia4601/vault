# 🚀 Deploying Vault to Vercel

This guide will help you deploy **Vault** to Vercel in minutes.

## 📋 Prerequisites

1. **Vercel Account** - Sign up at [vercel.com](https://vercel.com)
2. **MongoDB Atlas** - Free cluster at [mongodb.com/cloud/atlas](https://www.mongodb.com/cloud/atlas)
3. **Git Repository** - GitHub, GitLab, or Bitbucket

## 🗄️ Step 1: Setup MongoDB Atlas

### Create Free Cluster

1. Go to [MongoDB Atlas](https://www.mongodb.com/cloud/atlas)
2. Create a free account or sign in
3. Create a new **M0 Cluster** (Free tier)
4. Choose your preferred region
5. Click "Create Cluster" (takes 1-3 minutes)

### Configure Database Access

1. Go to **Database Access** → **Add New Database User**
2. Create username and strong password
3. Set user privileges to **"Read and write to any database"**
4. Click **"Add User"**

### Configure Network Access

1. Go to **Network Access** → **Add IP Address**
2. Click **"Allow Access from Anywhere"** (0.0.0.0/0)
   - For production, restrict to Vercel IPs
3. Click **"Confirm"**

### Get Connection String

1. Go to **Database** → **Connect**
2. Choose **"Connect your application"**
3. Copy the connection string:
   ```
   mongodb+srv://username:<password>@cluster.mongodb.net/vault?retryWrites=true&w=majority
   ```
4. Replace `<password>` with your actual password
5. Save this for later!

## 🔐 Step 2: Generate JWT Secret

Run this command locally to generate a secure JWT secret:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Copy the output - you'll need it for Vercel environment variables.

## 📦 Step 3: Push to Git

### Initialize Git (if not already done)

```bash
git init
git add .
git commit -m "Initial commit - Vault v2.0"
```

### Push to GitHub

```bash
# Create a new repository on GitHub, then:
git remote add origin https://github.com/YOUR_USERNAME/vault.git
git branch -M main
git push -u origin main
```

## ☁️ Step 4: Deploy to Vercel

### Option A: Using Vercel Dashboard (Recommended)

1. Go to [vercel.com/new](https://vercel.com/new)
2. Import your Git repository
3. Configure the project:
   - **Framework Preset**: Other
   - **Root Directory**: `./`
   - **Build Command**: (leave empty)
   - **Output Directory**: `public`

### Option B: Using Vercel CLI

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel
```

## 🔧 Step 5: Configure Environment Variables

In Vercel Dashboard:

1. Go to your project → **Settings** → **Environment Variables**
2. Add these variables:

| Variable | Value | Example |
|----------|-------|---------|
| `MONGODB_URI` | Your MongoDB Atlas connection string | `mongodb+srv://user:pass@cluster.mongodb.net/vault` |
| `JWT_SECRET` | Generated JWT secret (128 chars) | `bffc3210bdcaedb2aa91dd913...` |
| `NODE_ENV` | `production` | `production` |
| `PORT` | `3000` | `3000` |
| `CORS_ORIGIN` | Your Vercel domain | `https://your-app.vercel.app` |

3. Click **"Save"** for each variable
4. Redeploy your project

## ✅ Step 6: Verify Deployment

1. Visit your Vercel URL: `https://your-app.vercel.app`
2. You should see the Vault welcome screen
3. Create a master password (one-time setup)
4. Add a test password entry
5. Test encryption/decryption

## 🔒 Step 7: Security Checklist

### Update CORS Origin

In `server/index.js`, update CORS configuration:

```javascript
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'https://your-app.vercel.app',
  credentials: true
}));
```

### Restrict MongoDB Network Access

1. Go to MongoDB Atlas → **Network Access**
2. Remove "0.0.0.0/0" entry
3. Add specific Vercel IPs (see Vercel docs)

### Enable HTTPS Only

Vercel automatically provides SSL certificates. Ensure:
- All API calls use HTTPS
- No mixed content warnings
- CSP headers are configured

## 🔄 Step 8: Continuous Deployment

Vercel automatically deploys when you push to Git:

```bash
# Make changes
git add .
git commit -m "Update feature"
git push

# Vercel automatically deploys!
```

## 🌐 Step 9: Custom Domain (Optional)

1. Go to Vercel project → **Settings** → **Domains**
2. Add your custom domain
3. Update DNS records as instructed
4. Update `CORS_ORIGIN` environment variable

## 📊 Monitoring

### Vercel Dashboard
- View deployment logs
- Monitor function invocations
- Check error rates

### MongoDB Atlas
- Monitor database usage
- Set up alerts for high load
- Review connection metrics

## 🐛 Troubleshooting

### "Cannot connect to database"
- Check MongoDB Atlas connection string
- Verify IP whitelist includes 0.0.0.0/0
- Ensure database user has correct permissions

### "JWT authentication failed"
- Verify JWT_SECRET is set in Vercel
- Check JWT_SECRET matches between environments
- Clear browser cookies and retry

### "CORS error"
- Update CORS_ORIGIN in environment variables
- Match with your actual Vercel domain
- Redeploy after changing env vars

### "Function timeout"
- Vercel Hobby plan: 10s timeout
- Upgrade to Pro for 60s timeout
- Optimize database queries

## 💰 Costs

### Free Tier Includes:
- ✅ Vercel: Unlimited hobby projects
- ✅ MongoDB Atlas: 512MB free storage
- ✅ Vercel: 100GB bandwidth/month
- ✅ MongoDB: No credit card required

### When to Upgrade:
- Large team (>10 users)
- High traffic (>100GB/month)
- Need longer function timeouts
- Custom SLA requirements

## 🎉 Success!

Your Vault is now live at:
```
https://your-app.vercel.app
```

**Next Steps:**
1. Share with your team
2. Set up backups (MongoDB Atlas auto-backup)
3. Monitor usage and performance
4. Consider custom domain
5. Enable 2FA on MongoDB Atlas

## 📚 Additional Resources

- [Vercel Documentation](https://vercel.com/docs)
- [MongoDB Atlas Docs](https://docs.atlas.mongodb.com/)
- [Node.js Best Practices](https://github.com/goldbergyoni/nodebestpractices)
- [Web Security Guide](https://cheatsheetseries.owasp.org/)

## 🆘 Need Help?

- Check Vercel logs: `vercel logs`
- MongoDB connection test: Use MongoDB Compass
- Review server logs in Vercel dashboard
- Check browser console for frontend errors

---

Built with 🔐 by Vault Team

