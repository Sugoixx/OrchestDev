/**
 * Conversation Model — Notaly
 *
 * Persists AI chat conversations server-side for cross-device history.
 * Messages are embedded for simplicity (max 200 per conversation).
 */

import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface IChatMessage {
  role: 'user' | 'assistant';
  content: string;
  actions?: Array<{ type: string; name: string }>;
  creditsDeducted?: number;
  createdAt: Date;
}

export interface IConversation extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  context: 'general' | 'habits' | 'ideas' | 'coaching';
  title: string;
  messages: IChatMessage[];
  messageCount: number;
  lastMessageAt: Date;
  seenByUser: boolean;
  shareToken?: string;
  createdAt: Date;
  updatedAt: Date;
}

const chatMessageSchema = new Schema<IChatMessage>(
  {
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true },
    actions: [{ type: { type: String }, name: String }],
    creditsDeducted: Number,
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const conversationSchema = new Schema<IConversation>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    context: { type: String, enum: ['general', 'habits', 'ideas', 'coaching'], default: 'general' },
    title: { type: String, default: 'Nouvelle conversation' },
    messages: [chatMessageSchema],
    messageCount: { type: Number, default: 0 },
    lastMessageAt: { type: Date, default: Date.now },
    seenByUser: { type: Boolean, default: true },
    shareToken: { type: String, sparse: true, unique: true },
  },
  { timestamps: true },
);

conversationSchema.index({ userId: 1, lastMessageAt: -1 });

export default mongoose.model<IConversation>('Conversation', conversationSchema);
