import mongoose, { Schema, Document } from 'mongoose';

export interface ICoachInsight extends Document {
  coachId: mongoose.Types.ObjectId;
  clientId: mongoose.Types.ObjectId;
  engagementScore: number;
  profile: string;
  riskFlags: string[];
  keyMetrics: {
    habitsActive: number;
    currentStreak: number;
    completionRate: number;
    ideasCount: number;
    mealLogsCount: number;
    moodTrend: string;
  };
  aiSummary: string;
  recommendations: string[];
  generatedAt: Date;
}

const coachInsightSchema = new Schema<ICoachInsight>({
  coachId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  clientId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  engagementScore: { type: Number, required: true },
  profile: { type: String, required: true },
  riskFlags: [{ type: String }],
  keyMetrics: {
    habitsActive: { type: Number, default: 0 },
    currentStreak: { type: Number, default: 0 },
    completionRate: { type: Number, default: 0 },
    ideasCount: { type: Number, default: 0 },
    mealLogsCount: { type: Number, default: 0 },
    moodTrend: { type: String, default: 'stable' },
  },
  aiSummary: { type: String, required: true },
  recommendations: [{ type: String }],
  generatedAt: { type: Date, default: Date.now },
}, { timestamps: false });

coachInsightSchema.index({ coachId: 1, clientId: 1, generatedAt: -1 });
// TTL: auto-delete after 180 days
coachInsightSchema.index({ generatedAt: 1 }, { expireAfterSeconds: 180 * 24 * 60 * 60 });

export default mongoose.model<ICoachInsight>('CoachInsight', coachInsightSchema);
