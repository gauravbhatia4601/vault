# Vault - Production Deployment Guide

## 🚀 Overview

This guide provides step-by-step instructions for deploying Vault v2.0 to a production environment with proper security configurations.

⚠️ Important Security Notice:
Vault is designed for development teams to manage non-critical credentials. For production-critical secrets, we recommend using professionally audited solutions like 1Password, Bitwarden, or HashiCorp Vault.

## 📋 Prerequisites

- Node.js v16+ installed
- MongoDB 4.4+ (local or cloud)
- SSL/TLS certificate
- Domain name with DNS configured
- Basic Linux/Unix knowledge

## 🏗️ Deployment Options

### Option 1: VPS Deployment (DigitalOcean, Linode, AWS EC2)
### Option 2: PaaS Deployment (Heroku, Railway, Render)
### Option 3: Docker Container
### Option 4: Local Network Only

---

## Option 1: VPS Deployment

### Step 1: Server Setup

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Node.js (using NodeSource)
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install -y nodejs

# Verify installation
node --version
npm --version

# Install MongoDB
wget -qO - https://www.mongodb.org/static/pgp/server-6.0.asc | sudo apt-key add -
echo "deb [ arch=amd64,arm64 ] https://repo.mongodb.org/apt/ubuntu focal/mongodb-org/6.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-6.0.list
sudo apt update
sudo apt install -y mongodb-org

# Start MongoDB
sudo systemctl start mongod
sudo systemctl enable mongod

# Install Nginx
sudo apt install -y nginx

# Install Certbot for SSL
sudo apt install -y certbot python3-certbot-nginx
```

### Step 2: MongoDB Security

```bash
# Enable MongoDB authentication
sudo nano /etc/mongod.conf
```

Add/modify:
```yaml
security:
  authorization: enabled

net:
  bindIp: 127.0.0.1
  port: 27017
```

```bash
# Create MongoDB admin user
mongosh
```

```javascript
use admin
db.createUser({
  user: "admin",
  pwd: "STRONG_PASSWORD_HERE",
  roles: ["userAdminAnyDatabase", "readWriteAnyDatabase"]
})

// Create database and user for Vault
use passprotector
db.createUser({
  user: "passprotector_user",
  pwd: "ANOTHER_STRONG_PASSWORD",
  roles: ["readWrite"]
})
exit
```

```bash
# Restart MongoDB
sudo systemctl restart mongod
```

### Step 3: Application Deployment

```bash
# Create application directory
sudo mkdir -p /var/www/passprotector
cd /var/www/passprotector

# Clone or upload your code
# Option A: Git
git clone https://github.com/yourusername/passprotector.git .

# Option B: SCP from local
# scp -r /path/to/passprotector user@your-server:/var/www/passprotector

# Install dependencies
npm install --production

# Create .env file
sudo nano .env
```

`.env` configuration:
```env
# MongoDB
MONGODB_URI=mongodb://passprotector_user:ANOTHER_STRONG_PASSWORD@localhost:27017/passprotector

# JWT Secret (CRITICAL: Generate unique secret)
JWT_SECRET=$(openssl rand -base64 64)

# Server
PORT=3000
NODE_ENV=production

# Session
SESSION_TIMEOUT=900000

# Security
BCRYPT_ROUNDS=12
PBKDF2_ITERATIONS=100000

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
AUTH_RATE_LIMIT_MAX=5

# CORS
CORS_ORIGIN=https://yourdomain.com
```

```bash
# Set proper permissions
sudo chown -R www-data:www-data /var/www/passprotector
sudo chmod 600 .env
```

### Step 4: Process Manager (PM2)

```bash
# Install PM2 globally
sudo npm install -g pm2

# Start application
pm2 start server/index.js --name passprotector

# Enable startup script
pm2 startup systemd
sudo env PATH=$PATH:/usr/bin pm2 startup systemd -u www-data --hp /var/www

# Save PM2 configuration
pm2 save

# Monitor
pm2 status
pm2 logs passprotector
```

### Step 5: Nginx Reverse Proxy

```bash
sudo nano /etc/nginx/sites-available/passprotector
```

Configuration:
```nginx
server {
    listen 80;
    server_name yourdomain.com www.yourdomain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name yourdomain.com www.yourdomain.com;

    # SSL Configuration
    ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;

    # Security Headers
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;

    # Application
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Logging
    access_log /var/log/nginx/passprotector-access.log;
    error_log /var/log/nginx/passprotector-error.log;
}
```

```bash
# Enable site
sudo ln -s /etc/nginx/sites-available/passprotector /etc/nginx/sites-enabled/

# Test configuration
sudo nginx -t

# Restart Nginx
sudo systemctl restart nginx
```

### Step 6: SSL Certificate

```bash
# Obtain SSL certificate
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com

# Auto-renewal (certbot adds cron job automatically)
sudo certbot renew --dry-run
```

### Step 7: Firewall Configuration

```bash
# Enable UFW
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable

# Verify
sudo ufw status
```

---

## Option 2: PaaS Deployment (Heroku/Railway/Render)

### Heroku Example

```bash
# Install Heroku CLI
curl https://cli-assets.heroku.com/install.sh | sh

# Login
heroku login

# Create app
heroku create passprotector-app

# Add MongoDB
heroku addons:create mongolab:sandbox

# Set environment variables
heroku config:set NODE_ENV=production
heroku config:set JWT_SECRET=$(openssl rand -base64 64)
heroku config:set SESSION_TIMEOUT=900000
heroku config:set CORS_ORIGIN=https://passprotector-app.herokuapp.com

# Deploy
git push heroku main

# Open
heroku open
```

---

## Option 3: Docker Deployment

### Dockerfile

```dockerfile
FROM node:18-alpine

WORKDIR /app

COPY package.json ./
RUN npm ci --production

COPY . .

EXPOSE 3000

CMD ["node", "server/index.js"]
```

### docker-compose.yml

```yaml
version: '3.8'

services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - MONGODB_URI=mongodb://mongo:27017/passprotector
      - JWT_SECRET=${JWT_SECRET}
    depends_on:
      - mongo
    restart: unless-stopped

  mongo:
    image: mongo:6.0
    ports:
      - "27017:27017"
    volumes:
      - mongo-data:/data/db
    environment:
      - MONGO_INITDB_ROOT_USERNAME=admin
      - MONGO_INITDB_ROOT_PASSWORD=${MONGO_PASSWORD}
    restart: unless-stopped

  nginx:
    image: nginx:alpine
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf
      - ./ssl:/etc/nginx/ssl
    depends_on:
      - app
    restart: unless-stopped

volumes:
  mongo-data:
```

```bash
# Deploy
docker-compose up -d

# View logs
docker-compose logs -f

# Stop
docker-compose down
```

---

## 🔒 Post-Deployment Security Checklist

### Critical Security Steps:

- [ ] HTTPS enabled with valid SSL certificate
- [ ] JWT_SECRET changed from default (64+ random characters)
- [ ] MongoDB authentication enabled
- [ ] Firewall configured (only ports 80, 443, 22 open)
- [ ] Environment variables properly set (no secrets in code)
- [ ] CORS_ORIGIN set to your domain only
- [ ] NODE_ENV=production set
- [ ] Automated backups configured
- [ ] Monitoring setup (uptime, logs, errors)
- [ ] Rate limiting tested and working
- [ ] SSL labs A+ rating (test at ssllabs.com)

### Recommended Security Steps:

- [ ] WAF enabled (Cloudflare, AWS WAF)
- [ ] DDoS protection active
- [ ] Automated security updates
- [ ] Log rotation configured
- [ ] Intrusion detection system
- [ ] Regular vulnerability scans
- [ ] Backup recovery tested
- [ ] Disaster recovery plan documented

---

## 📊 Monitoring Setup

### PM2 Monitoring

```bash
# Install PM2 Plus (optional)
pm2 link YOUR_SECRET_KEY YOUR_PUBLIC_KEY

# Monitor
pm2 monit
```

### Log Aggregation

```bash
# Install Winston for better logging
npm install winston

# Configure in server/index.js
```

### Uptime Monitoring

Recommended services:
- UptimeRobot (free)
- Pingdom
- StatusCake
- New Relic

---

## 💾 Backup Strategy

### MongoDB Backups

```bash
# Manual backup
mongodump --uri="mongodb://user:password@localhost:27017/passprotector" --out=/backup/$(date +%Y%m%d)

# Automated daily backups (cron)
sudo crontab -e
```

Add:
```cron
0 2    /usr/bin/mongodump --uri="mongodb://user:password@localhost:27017/passprotector" --out=/backup/$(date +\%Y\%m\%d) && find /backup -type d -mtime +7 -exec rm -rf {} +
```

### Restore

```bash
mongorestore --uri="mongodb://user:password@localhost:27017/passprotector" /backup/20251021/passprotector
```

---

## 🔧 Maintenance

### Update Dependencies

```bash
# Check outdated packages
npm outdated

# Update packages
npm update

# Audit for vulnerabilities
npm audit
npm audit fix

# Restart application
pm2 restart passprotector
```

### Monitor Logs

```bash
# Application logs
pm2 logs passprotector

# Nginx logs
sudo tail -f /var/log/nginx/passprotector-access.log
sudo tail -f /var/log/nginx/passprotector-error.log

# MongoDB logs
sudo tail -f /var/log/mongodb/mongod.log
```

### Performance Monitoring

```bash
# Check server resources
htop
df -h
free -h

# PM2 monitoring
pm2 monit
```

---

## 🚨 Troubleshooting

### Application won't start

```bash
# Check logs
pm2 logs passprotector --lines 100

# Check .env file
cat .env | grep -v "PASSWORD\|SECRET"

# Check MongoDB connection
mongosh "mongodb://user:password@localhost:27017/passprotector"
```

### 502 Bad Gateway

```bash
# Check if app is running
pm2 status

# Check Nginx configuration
sudo nginx -t

# Check Nginx is running
sudo systemctl status nginx

# Restart services
pm2 restart passprotector
sudo systemctl restart nginx
```

### SSL Certificate Issues

```bash
# Renew certificate
sudo certbot renew

# Test auto-renewal
sudo certbot renew --dry-run

# Check certificate expiry
echo | openssl s_client -servername yourdomain.com -connect yourdomain.com:443 2>/dev/null | openssl x509 -noout -dates
```

---

## 📞 Support & Resources

Documentation:
- [Node.js Production Best Practices](https://nodejs.org/en/docs/guides/nodejs-docker-webapp/)
- [MongoDB Production Notes](https://docs.mongodb.com/manual/administration/production-notes/)
- [Nginx Configuration](https://nginx.org/en/docs/)
- [PM2 Documentation](https://pm2.keymetrics.io/docs/)

Security Resources:
- [OWASP Cheat Sheets](https://cheatsheetseries.owasp.org/)
- [SSL Labs](https://www.ssllabs.com/ssltest/)
- [Security Headers](https://securityheaders.com/)

---

## ✅ Deployment Verification

After deployment, verify:

1. HTTPS Working:
   ```bash
   curl -I https://yourdomain.com
   # Should return 200 OK with security headers
   ```

2. API Endpoints:
   ```bash
   curl https://yourdomain.com/api/health
   # Should return {"status":"OK","mongodb":"connected"}
   ```

3. Authentication:
   - Open https://yourdomain.com
   - Create master password
   - Add test entry
   - Lock and unlock
   - Delete test entry

4. Security Headers:
   - Visit https://securityheaders.com/?q=yourdomain.com
   - Should get A or A+ rating

5. SSL Certificate:
   - Visit https://www.ssllabs.com/ssltest/analyze.html?d=yourdomain.com
   - Should get A+ rating

---

## 🎓 Production Readiness Checklist

Before Going Live:

- [ ] All environment variables properly set
- [ ] HTTPS enforced (no HTTP access)
- [ ] Database authentication enabled
- [ ] Strong JWT secret (64+ characters)
- [ ] Automated backups configured and tested
- [ ] Monitoring and alerting setup
- [ ] Error tracking configured (Sentry, etc.)
- [ ] Rate limiting tested
- [ ] Firewall configured
- [ ] Server hardened (SSH keys only, fail2ban, etc.)
- [ ] Users trained on security best practices
- [ ] Incident response plan created
- [ ] Contact information for emergencies documented
- [ ] Regular maintenance schedule established

Congratulations! Your Vault instance is now securely deployed. 🎉

Remember to perform regular security updates and monitor your deployment for any unusual activity.

---

Last Updated: 2025-10-21  
Version: 2.0  
Maintainer: Vault Team
