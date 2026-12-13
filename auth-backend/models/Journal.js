const mongoose = require('mongoose');

const journalSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  dateString: { type: String, required: true }, // e.g., "2026-03-01"
  content: { type: String, default: "" },
  aiSummary: { type: String, default: "" },
  reflectionPrompt: { type: String, default: "" },
  // true when the entry matched the crisis keywords: aiSummary then holds the helpline message
  crisis: { type: Boolean, default: false },
  emotions: { type: Array, default: [] }
}, { timestamps: true });

// A user's entries, newest first.
journalSchema.index({ userId: 1, createdAt: -1 });
// One journal entry per user per day: saving again updates that entry.
journalSchema.index({ userId: 1, dateString: 1 }, { unique: true });

module.exports = mongoose.model('Journal', journalSchema);