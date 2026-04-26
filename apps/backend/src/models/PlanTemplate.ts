import mongoose, { Schema, Document } from 'mongoose';

export interface ITemplateBlock {
  startTime: string;
  endTime: string | null;
  title: string;
  description: string;
  color: string;
}

export interface IPlanTemplate extends Document {
  userId: mongoose.Types.ObjectId;
  name: string;
  blocks: ITemplateBlock[];
  createdAt: Date;
  updatedAt: Date;
}

const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;

const templateBlockSchema = new Schema<ITemplateBlock>({
  startTime: { type: String, required: true, validate: { validator: (v: string) => HH_MM.test(v), message: 'Format HH:mm requis' } },
  endTime: { type: String, default: null, validate: { validator: (v: string | null) => v === null || HH_MM.test(v), message: 'Format HH:mm requis' } },
  title: { type: String, required: true, trim: true },
  description: { type: String, default: '', trim: true },
  color: { type: String, default: '#7c5cfc' },
}, { _id: false });

const planTemplateSchema = new Schema<IPlanTemplate>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true },
  blocks: { type: [templateBlockSchema], default: [] },
}, { timestamps: true });

export default mongoose.model<IPlanTemplate>('PlanTemplate', planTemplateSchema);
