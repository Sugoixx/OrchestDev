/**
 * StoreListing Model — Notaly
 *
 * Store listing metadata per platform (title, descriptions, keywords, etc.).
 * One document per platform+language combo.
 */
import mongoose, { Schema, Document } from 'mongoose';

export interface IStoreListing extends Document {
  platform: 'android' | 'ios';
  language: string;
  title: string;
  shortDescription: string;
  fullDescription: string;
  keywords: string[];
  category: string;
  contentRating: string;
  privacyPolicyUrl: string;
  supportUrl: string;
  marketingUrl: string;
  whatsNew: string;
  createdAt: Date;
  updatedAt: Date;
}

const storeListingSchema = new Schema<IStoreListing>({
  platform: { type: String, enum: ['android', 'ios'], required: true },
  language: { type: String, default: 'fr-FR' },
  title: { type: String, default: '', maxlength: 30 },
  shortDescription: { type: String, default: '', maxlength: 80 },
  fullDescription: { type: String, default: '', maxlength: 4000 },
  keywords: [{ type: String }],
  category: { type: String, default: 'PRODUCTIVITY' },
  contentRating: { type: String, default: '' },
  privacyPolicyUrl: { type: String, default: 'https://notaly.lamoly.fr/privacy' },
  supportUrl: { type: String, default: '' },
  marketingUrl: { type: String, default: '' },
  whatsNew: { type: String, default: '' },
}, { timestamps: true });

storeListingSchema.index({ platform: 1, language: 1 }, { unique: true });

export default mongoose.model<IStoreListing>('StoreListing', storeListingSchema);
