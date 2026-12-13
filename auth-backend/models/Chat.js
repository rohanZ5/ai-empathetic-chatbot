const mongoose = require('mongoose');

const chatSchema = new mongoose.Schema({
  userId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    required: true 
  },
  // --- NEW: This links messages to a specific conversation ---
  sessionId: {
    type: String,
    required: true
  },
  sender: { 
    type: String, 
    enum: ['user', 'bot'], 
    required: true 
  },
  text: { 
    type: String, 
    required: true 
  },
  emotions: { 
    type: Array, 
    default: [] 
  },
  // Set on bot messages (like emotions): true when the user's message matched the
  // crisis phrases in backend/safety_config.py and the reply is the helpline message.
  crisis: {
    type: Boolean,
    default: false
  }
}, { timestamps: true });

// A user's messages, newest first (history, dashboard, mood week).
chatSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('Chat', chatSchema);