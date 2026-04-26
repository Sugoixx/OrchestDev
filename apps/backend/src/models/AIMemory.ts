import mongoose, { Schema, Document } from 'mongoose';

export type MemoryCategory =
  | 'goal'
  | 'blocker'
  | 'preference'
  | 'milestone'
  | 'insight'
  | 'behavior_pattern'
  | 'schedule_preference'
  | 'activity_context';

export type MemorySource = 'chat' | 'behavior' | 'planning' | 'client-import' | 'coach';

export interface IMemoryEntry {
  category: MemoryCategory;
  content: string;
  extractedFrom?: string;
  source: MemorySource;
  relevanceScore: number;
  createdAt: Date;
}

export interface IAIMemory extends Document {
  userId: mongoose.Types.ObjectId;
  entries: IMemoryEntry[];
  lastCompactedAt?: Date;
  lastBehaviorAnalysis?: Date;
}

const ALL_CATEGORIES: MemoryCategory[] = [
  'goal', 'blocker', 'preference', 'milestone', 'insight',
  'behavior_pattern', 'schedule_preference', 'activity_context',
];

const memoryEntrySchema = new Schema<IMemoryEntry>(
  {
    category: { type: String, enum: ALL_CATEGORIES, required: true },
    content: { type: String, required: true, maxlength: 500 },
    extractedFrom: { type: String, maxlength: 200 },
    source: { type: String, enum: ['chat', 'behavior', 'planning', 'client-import', 'coach'], default: 'chat' },
    relevanceScore: { type: Number, default: 1.0, min: 0, max: 1 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const aiMemorySchema = new Schema<IAIMemory>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    entries: { type: [memoryEntrySchema], default: [] },
    lastCompactedAt: { type: Date },
    lastBehaviorAnalysis: { type: Date },
  },
  { timestamps: true },
);

export { ALL_CATEGORIES };
const AIMemory = mongoose.model<IAIMemory>('AIMemory', aiMemorySchema);
export default AIMemory;
