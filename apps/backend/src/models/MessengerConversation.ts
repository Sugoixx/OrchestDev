/**
 * MessengerConversation Model — Notaly
 *
 * General bidirectional messaging between any users.
 * Messages are embedded (max ~500 per conversation).
 */

import mongoose, { Schema, type Document, type Types } from 'mongoose';

export type MessengerChannel = 'general' | 'coaching' | 'planning' | 'insights' | 'system';

export interface IMessengerMessage {
  _id?: Types.ObjectId;
  sender: Types.ObjectId;
  senderRole: 'user' | 'coach' | 'ai';
  content: string;
  readBy: Types.ObjectId[]; // Users who have read this message
  deletedAt?: Date; // Soft delete timestamp
  creditsDeducted?: number; // Credits charged for AI responses
  createdAt: Date;
}

export interface IMessengerConversation extends Document {
  _id: Types.ObjectId;
  coachId: Types.ObjectId;
  userId: Types.ObjectId;
  messages: IMessengerMessage[];
  lastMessageAt: Date;
  status: 'active' | 'archived' | 'deleted';
  /** True for AI↔user system conversations created by postAIJobMessage */
  isAIConversation: boolean;
  /** Thematic channel for AI conversations (default: 'general') */
  channel: MessengerChannel;
  createdAt: Date;
  updatedAt: Date;
}

const messengerMessageSchema = new Schema<IMessengerMessage>(
  {
    sender: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    senderRole: { type: String, enum: ['user', 'coach', 'ai'], required: true },
    content: { type: String, required: true, maxlength: 5000 },
    readBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    deletedAt: { type: Date, default: null },
    creditsDeducted: { type: Number, default: null },
    createdAt: { type: Date, default: Date.now },
  },
);

const messengerConversationSchema = new Schema<IMessengerConversation>(
  {
    coachId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    messages: [messengerMessageSchema],
    lastMessageAt: { type: Date, default: Date.now },
    status: { type: String, enum: ['active', 'archived', 'deleted'], default: 'active' },
    isAIConversation: { type: Boolean, default: false },
    channel: { type: String, enum: ['general', 'coaching', 'planning', 'insights', 'system'], default: 'general' },
  },
  { timestamps: true },
);

messengerConversationSchema.index({ coachId: 1, lastMessageAt: -1 });
messengerConversationSchema.index({ userId: 1 });
messengerConversationSchema.index({ coachId: 1, userId: 1, channel: 1 }, { unique: true });

export default mongoose.model<IMessengerConversation>('MessengerConversation', messengerConversationSchema);