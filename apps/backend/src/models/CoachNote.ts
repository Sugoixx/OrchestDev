import mongoose, { Schema, Document } from 'mongoose';

export interface ICoachNote extends Document {
  coachId: mongoose.Types.ObjectId;
  clientId: mongoose.Types.ObjectId;
  text: string;
  createdAt: Date;
  updatedAt: Date;
}

const coachNoteSchema = new Schema<ICoachNote>({
  coachId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  clientId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  text: { type: String, required: true, maxlength: 2000 },
}, { timestamps: true });

coachNoteSchema.index({ coachId: 1, clientId: 1, createdAt: -1 });

export default mongoose.model<ICoachNote>('CoachNote', coachNoteSchema);
