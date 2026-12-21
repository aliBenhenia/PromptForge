const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Please provide a name'], trim: true, maxlength: 80 },
    email: { type: String, required: [true, 'Please provide an email'], unique: true, trim: true, lowercase: true, maxlength: 254 },
    password: { type: String, required: [true, 'Please provide a password'], select: false },
    requestLimit: { type: Number, default: 10 },
    lastLoginAt: { type: Date, default: null },
    // Raised to sign out every existing session.
    tokenVersion: { type: Number, default: 0 },

    // Two-factor authentication with an authenticator app
    is2FAEnabled: { type: Boolean, default: false },
    totpSecret: { type: String, default: null, select: false },
    totpLastStep: { type: Number, default: 0, select: false },
    codeFailures: { type: Number, default: 0, select: false },
    codeLockedUntil: { type: Date, default: null, select: false },
  },
  { timestamps: true }
);

UserSchema.pre('save', async function () {
  if (this.isModified('password')) this.password = await bcrypt.hash(this.password, 10);
});

UserSchema.methods.comparePassword = function (password) {
  return bcrypt.compare(password, this.password);
};

module.exports = mongoose.model('User', UserSchema);
