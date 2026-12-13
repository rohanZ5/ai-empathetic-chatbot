const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true,
  },
  password: {
    type: String,
    required: true,
  },
  name: {
    type: String,
    required: true,
  },
  avatar: {
    type: String,
    default: '',
  },
  bio: {
    type: String,
    default: '',
    maxlength: 280,
  },
  streakCount: {
    type: Number,
    default: 0,
  },
  lastActiveDate: {
    type: String,
    default: '',
  },
  points: {
    type: Number,
    default: 0,
  },
  selfCareCompletions: {
    type: Number,
    default: 0,
  },
  unlockedAchievements: {
    type: [String],
    default: [],
  },
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
