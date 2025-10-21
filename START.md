# 🚀 Quick Start Guide - Vault v2.0

## Prerequisites Check

Before starting, ensure you have:

- ✅ Node.js installed (v16+) - Check: `node --version`
- ✅ MongoDB installed - Check: `mongod --version`
- ✅ npm installed - Check: `npm --version`

## 3-Step Setup

### Step 1: Install Dependencies

```bash
npm install
```

### Step 2: Start MongoDB

Option A - Local MongoDB:
```bash
# Open a new terminal window
mongod
```

Option B - MongoDB Atlas (Cloud):
1. Create free account: https://www.mongodb.com/cloud/atlas
2. Create cluster
3. Get connection string
4. Update `.env` file with your connection string

### Step 3: Start the Server

```bash
npm start
```

You should see:
```
============================================================
🔐 Vault Server v2.0
============================================================
✓ Server running on port 3000
✓ MongoDB Connected
✓ API: http://localhost:3000/api
============================================================
```

## 🌐 Open the App

Open your browser and go to:
```
http://localhost:3000
```

## 🔐 First Time Setup

1. You'll see the beautiful gradient setup screen
2. Create your master password:
   - Minimum 8 characters
   - Use a strong password (the app will show strength meter)
   - REMEMBER IT - This password CANNOT be changed!

3. Confirm your password

4. Click "Create Master Password"

5. You're in! You'll see the main dashboard

## ✨ Using the App

### Add a Password

1. Click "➕ Add Password" button
2. Fill in:
   - Title: Name of the entry (e.g., "GitHub Account")
   - Password: The actual password or API key
   - Link (optional): URL (e.g., https://github.com)
3. Click "💾 Save Password"

### Copy a Password

1. Find the password card
2. Click "📋 Copy" button
3. Password is copied to clipboard
4. ⏰ Auto-clears after 30 seconds

### Search Passwords

- Use the search box at the top
- Type to filter by title or link
- Results update in real-time

### Edit a Password

1. Click the ✏️ Edit button on any card
2. Update the fields
3. Click "💾 Update Password"

### Delete a Password

1. Click the 🗑️ Delete button
2. Confirm deletion
3. Entry is permanently removed

### Lock the App

- Click "🔒 Lock" button in header
- Re-enter master password to unlock

## 🎨 Design Features

The new v2.0 design includes:

- Gradient Purple/Pink Theme - Modern and beautiful
- Glassmorphism Effects - Frosted glass cards
- Smooth Animations - Floating, sliding, fading
- Responsive Layout - Works on all screen sizes
- Real-time Search - Instant filtering
- Password Strength Meter - Visual feedback
- Toast Notifications - Elegant alerts

## 🔒 Security Reminders

### ⚠️ CRITICAL - Master Password

- CANNOT BE CHANGED after setup
- CANNOT BE RECOVERED if forgotten
- Choose a strong, memorable password
- Write it down in a safe place if needed

### 🛡️ Security Features

- ✅ AES-256-GCM encryption (client-side)
- ✅ PBKDF2 key derivation (100k iterations)
- ✅ bcrypt password hashing (server-side)
- ✅ JWT authentication (15 min sessions)
- ✅ Auto-clearing clipboard (30 seconds)
- ✅ One-time password setup
- ✅ MongoDB encrypted storage

## 🐛 Troubleshooting

### MongoDB not starting?

```bash
# macOS
brew services start mongodb-community

# Linux
sudo systemctl start mongod

# Windows
net start MongoDB
```

### Port 3000 already in use?

Change port in `.env`:
```env
PORT=3001
```

### Cannot connect to MongoDB?

Check `.env` file:
```env
MONGODB_URI=mongodb://localhost:27017/passprotector
```

For cloud MongoDB, use full connection string:
```env
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/passprotector
```

### App not loading?

1. Check server is running (look for success message)
2. Check MongoDB is running: `ps aux | grep mongod`
3. Check browser console for errors (F12)
4. Clear browser cache and reload

### "Cannot GET /"?

Make sure you're accessing `http://localhost:3000` (not `http://localhost:3000/api`)

## 📝 Development Mode

For auto-restart on file changes:

```bash
npm run dev
```

## 🔍 Testing

### Check Server Health

```bash
curl http://localhost:3000/api/health
```

Should return:
```json
{
  "status": "OK",
  "timestamp": "2024-...",
  "mongodb": "connected"
}
```

### Check Auth Status

```bash
curl http://localhost:3000/api/auth/status
```

Returns:
```json
{
  "isConfigured": false  // or true if password is set
}
```

## 🎯 Next Steps

1. ✅ Set up your master password
2. ✅ Add your first password entry
3. ✅ Test the copy functionality
4. ✅ Try searching entries
5. ✅ Lock and unlock the app
6. ✅ Explore the beautiful UI

## 📚 Documentation

- Full Documentation: See `README_V2.md`
- API Endpoints: See `README_V2.md` → API Endpoints section
- Architecture: See `README_V2.md` → Architecture section

## 🆘 Need Help?

1. Check `README_V2.md` for detailed docs
2. Check server console for error messages
3. Check browser console (F12) for client errors
4. Verify MongoDB is running
5. Verify all dependencies installed

## 🎉 You're All Set!

Enjoy your secure, beautiful password manager!

```bash
npm start
# Open http://localhost:3000
# Create master password
# Start adding passwords
```

---

Vault v2.0 - Secure passwords with style 🔐✨
