/**
 * RGPD Request Model — Notaly
 *
 * Tracks all RGPD/GDPR requests (access, erasure, portability, etc.)
 * Permanent record for legal compliance (10-year retention).
 */

import mongoose, { Schema, Document } from 'mongoose';

export interface IRgpdRequest extends Document {
  requestId: string;
  type: 'access' | 'erasure' | 'rectification' | 'portability' | 'restriction' | 'objection';
  status: 'pending' | 'in_progress' | 'completed' | 'rejected';
  description: string;
  requestedBy: string;
  requestedByType: 'user' | 'admin';
  processedBy?: string;
  processedAt?: Date;
  notes?: string;
  anonymizedCollections?: string[];
  createdAt: Date;
  updatedAt: Date;
}

const rgpdRequestSchema = new Schema<IRgpdRequest>({
  requestId: { type: String, required: true, unique: true },
  type: { 
    type: String, 
    required: true,
    enum: ['access', 'erasure', 'rectification', 'portability', 'restriction', 'objection']
  },
  status: { 
    type: String, 
    required: true,
    enum: ['pending', 'in_progress', 'completed', 'rejected'],
    default: 'pending'
  },
  description: { type: String, required: true },
  requestedBy: { type: String, required: true },
  requestedByType: { 
    type: String, 
    required: true,
    enum: ['user', 'admin']
  },
  processedBy: { type: String },
  processedAt: { type: Date },
  notes: { type: String },
  anonymizedCollections: [{ type: String }],
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
}, {
  collection: 'rgpd_requests'
});

// Indexes for efficient querying
rgpdRequestSchema.index({ requestId: 1 });
rgpdRequestSchema.index({ requestedBy: 1, createdAt: -1 });
rgpdRequestSchema.index({ status: 1, createdAt: -1 });
rgpdRequestSchema.index({ type: 1, createdAt: -1 });

export default mongoose.model<IRgpdRequest>('RgpdRequest', rgpdRequestSchema);