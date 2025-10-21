const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

const userSchema = new mongoose.Schema({
  masterPasswordHash: {
    type: String,
    required: true,
    select: false // Never return password hash by default
  },
  salt: {
    type: String,
    required: true
  },
  authTest: {
    data: String,
    iv: String
  },
  isPasswordSet: {
    type: Boolean,
    default: false
  },
  createdAt: {
    type: Date,
    default: Date.now,
    immutable: true
  }
}, {
  timestamps: true
});

// Static method to check if master password is already set
userSchema.statics.isPasswordConfigured = async function() {
  const user = await this.findOne({ isPasswordSet: true });
  return !!user;
};

// Instance method to verify password
userSchema.methods.verifyPassword = async function(password) {
  return await bcrypt.compare(password, this.masterPasswordHash);
};

// Pre-save hook to hash password
userSchema.pre('save', async function(next) {
  if (this.isModified('masterPasswordHash')) {
    this.masterPasswordHash = await bcrypt.hash(this.masterPasswordHash, 12);
  }
  next();
});

module.exports = mongoose.model('User', userSchema);
