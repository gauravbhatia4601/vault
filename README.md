# Vault v2.0 🔐

**Complete redesign with MongoDB backend and modern gradient UI**

## 🎨 What's New in v2.0

### ✨ **Complete UI Redesign**
- Modern gradient design with glassmorphism effects
- Animated background with floating particles
- Premium dark theme with purple/pink gradients
- Smooth animations and transitions
- Fully responsive layout

### 🗄️ **MongoDB Backend**
- Replaced IndexedDB with MongoDB database
- Node.js/Express REST API
- JWT-based authentication
- bcrypt password hashing
- Rate limiting and security headers

### 🔒 **One-Time Master Password**
- Master password **CANNOT BE CHANGED** after initial setup
- Strong security enforcement
- Clear warnings to users
- Prevents accidental password changes

## 🚀 Quick Start

### Prerequisites

1. **Node.js** (v16 or higher)
2. **MongoDB** (running locally or remote)

### Installation

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env and set your MongoDB URI

# 3. Start MongoDB (if local)
mongod

# 4. Start the server
npm start
```

The app will be available at: **http://localhost:3000**

## 📋 Setup Steps

### 1. First Time Setup

1. Open http://localhost:3000
2. You'll see the **Setup Screen**
3. Create a strong master password (min 8 characters)
4. Confirm the password
5. Click "Create Master Password"

⚠️ **CRITICAL**: This password **CANNOT BE CHANGED**. Choose wisely!

### 2. Daily Use

1. Open the app
2. Enter your master password
3. Access your secure vault
4. Add, edit, or delete passwords
5. Search for entries
6. Copy passwords (auto-clears after 30s)
7. Lock when done

## 🏗️ Architecture

### Tech Stack

**Backend:**
- Node.js + Express
- MongoDB + Mongoose
- JWT authentication
- bcrypt password hashing
- Helmet security headers
- Rate limiting

**Frontend:**
- Vanilla JavaScript (ES6+)
- Web Crypto API (client-side encryption)
- Modern CSS (gradients, glassmorphism)
- Responsive design

### Security Flow

```
Client Side:
  User Password
      ↓
  PBKDF2 (100k iterations + salt)
      ↓
  AES-256-GCM Encryption
      ↓
  Encrypted Data

Server Side:
  Master Password
      ↓
  bcrypt hashing (12 rounds)
      ↓
  MongoDB Storage
```

### Database Schema

**User Collection:**
```javascript
{
  _id: ObjectId,
  masterPasswordHash: String (bcrypt),
  salt: String (for client-side encryption),
  authTest: { data: String, iv: String },
  isPasswordSet: Boolean,
  createdAt: Date
}
```

**Entry Collection:**
```javascript
{
  _id: ObjectId,
  userId: ObjectId (ref: User),
  title: { encrypted: String, iv: String },
  password: { encrypted: String, iv: String },
  link: { encrypted: String, iv: String },
  createdAt: Date,
  updatedAt: Date
}
```

## 🔐 Security Features

### Multi-Layer Encryption

1. **Client-Side**: AES-256-GCM with PBKDF2 key derivation
2. **Server-Side**: bcrypt password hashing (12 rounds)
3. **Transport**: HTTPS recommended for production

### Security Measures

- ✅ Master password never stored (only bcrypt hash)
- ✅ Client-side encryption (server never sees plain data)
- ✅ JWT authentication with 15-minute expiration
- ✅ Rate limiting (5 login attempts per 15 min)
- ✅ Helmet security headers
- ✅ CORS protection
- ✅ Auto-clearing clipboard (30 seconds)
- ✅ One-time password setup (cannot be changed)

## 📁 Project Structure

```
vault/
├── server/
│   ├── index.js              # Express server
│   ├── config/
│   │   └── database.js       # MongoDB connection
│   ├── models/
│   │   ├── User.js           # User schema
│   │   └── Entry.js          # Entry schema
│   ├── routes/
│   │   ├── auth.js           # Auth endpoints
│   │   └── entries.js        # Entry CRUD
│   └── middleware/
│       └── auth.js           # JWT middleware
│
├── public/
│   ├── index.html            # Main app
│   ├── css/
│   │   └── styles.css        # Modern gradient design
│   └── js/
│       ├── crypto.js         # Client-side encryption
│       ├── api.js            # Backend API calls
│       └── app.js            # Main controller
│
├── package.json
├── .env
└── README_V2.md
```

## 🎯 API Endpoints

### Authentication

```
GET  /api/auth/status      - Check if password is set
POST /api/auth/setup       - Setup master password (one-time)
POST /api/auth/login       - Login with master password
GET  /api/auth/verify      - Verify JWT token
```

### Entries (Requires Authentication)

```
GET    /api/entries        - Get all entries
GET    /api/entries/:id    - Get single entry
POST   /api/entries        - Create entry
PUT    /api/entries/:id    - Update entry
DELETE /api/entries/:id    - Delete entry
```

### Health Check

```
GET  /api/health           - Server health status
```

## 🎨 UI Features

### Modern Design Elements

- **Gradient Backgrounds**: Purple to pink gradients
- **Glassmorphism**: Frosted glass effects
- **Smooth Animations**: Slide-ups, fades, floats
- **Responsive Grid**: Auto-adjusting card layout
- **Custom Scrollbars**: Themed scrollbar design
- **Toast Notifications**: Modern alert system

### Components

- **Auth Cards**: Floating glassmorphic login/setup
- **Entry Cards**: Hover effects with gradient accents
- **Search Bar**: Real-time filtering
- **Modal Dialogs**: Smooth entry add/edit
- **Password Strength**: Visual indicator
- **Copy Button**: One-click copy with feedback

## 🔧 Configuration

### Environment Variables

```env
# MongoDB
MONGODB_URI=mongodb://localhost:27017/passprotector

# JWT Secret (change in production!)
JWT_SECRET=your_super_secret_key

# Server
PORT=3000
NODE_ENV=development

# Session
SESSION_TIMEOUT=900000  # 15 minutes
```

### MongoDB Setup

**Local MongoDB:**
   ```bash
# Install MongoDB
brew install mongodb-community  # macOS
# or download from https://www.mongodb.com/

# Start MongoDB
mongod
```

**MongoDB Atlas (Cloud):**
1. Create account at https://www.mongodb.com/cloud/atlas
2. Create cluster
3. Get connection string
4. Update MONGODB_URI in .env

## 🧪 Testing

### Manual Testing

   ```bash
# 1. Start server
npm start

# 2. Open browser
http://localhost:3000

# 3. Test setup flow
- Create master password
- Verify cannot create again

# 4. Test login
- Logout and login again
- Verify correct/incorrect password

# 5. Test CRUD
- Add entry
- Edit entry
- Delete entry
- Search entries

# 6. Test clipboard
- Copy password
- Wait 30s
- Verify clipboard cleared
```

### API Testing (curl)

```bash
# Check status
curl http://localhost:3000/api/auth/status

# Health check
curl http://localhost:3000/api/health

# Setup (replace with actual data)
curl -X POST http://localhost:3000/api/auth/setup \
  -H "Content-Type: application/json" \
  -d '{"password":"test123","salt":"...","authTest":{...}}'
```

## 🚨 Important Security Notes

### ⚠️ Master Password Cannot Be Changed

**By Design:**
- Once set, the master password is **PERMANENT**
- This prevents unauthorized password changes
- If forgotten, all data is **LOST FOREVER**

**Why?**
- Security: Prevents account takeover
- Integrity: Ensures data owner controls access
- Simplicity: No password reset mechanism to exploit

### 🔒 Production Deployment

For production use:

1. **Change JWT_SECRET** to a strong random string
2. **Use HTTPS** (not HTTP)
3. **Set NODE_ENV=production**
4. **Use MongoDB Atlas** (cloud) or secure MongoDB
5. **Enable firewall** rules
6. **Use strong master password** (16+ characters)
7. **Regular backups** of MongoDB
8. **Monitor logs** for suspicious activity

### 🛡️ Limitations

This is still a **development tool**. Limitations:

- No password recovery mechanism
- No multi-factor authentication
- No hardware security module (HSM)
- No professional security audit
- No backup/export functionality

**For production**, use established tools:
- 1Password
- Bitwarden
- LastPass
- KeePass

## 📝 NPM Scripts

```bash
npm start       # Start server (production mode)
npm run dev     # Start server with nodemon (auto-restart)
```

## 🎓 How It Works

### Setup Flow

1. User creates master password
2. Client generates random salt
3. Client derives encryption key using PBKDF2
4. Client creates auth test (encrypted token)
5. Server receives password + salt + authTest
6. Server hashes password with bcrypt
7. Server stores hash + salt + authTest in MongoDB
8. Server returns JWT token

### Login Flow

1. User enters password
2. Client sends password to server
3. Server verifies with bcrypt
4. Server returns JWT + salt + authTest
5. Client derives encryption key from password + salt
6. Client verifies by decrypting authTest
7. Client stores JWT and encryption key in memory

### Entry Flow

1. Client encrypts entry with AES-256-GCM
2. Client sends encrypted data to server
3. Server stores encrypted data in MongoDB
4. On retrieval, server sends encrypted data
5. Client decrypts with encryption key
6. User sees plain text

## 🤝 Contributing

This is a development project. Feel free to:
- Report bugs
- Suggest features
- Submit pull requests
- Fork and modify

## 📜 License

MIT License - Use at your own risk

## 🎉 Enjoy!

Vault v2.0 combines security with beautiful design. Your passwords are now:

- 🔒 **Encrypted** with military-grade AES-256
- 🎨 **Accessible** through a stunning UI
- 🗄️ **Stored** in MongoDB
- 🚀 **Protected** with one-time master password

---

**Made with ❤️ for developers who need secure password management**

Start securing your passwords now:

```bash
npm start
# Open http://localhost:3000
```
