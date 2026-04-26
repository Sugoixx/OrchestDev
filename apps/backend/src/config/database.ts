import mongoose from "mongoose";

const MONGO_URL = process.env.MONGO_URL || "mongodb://localhost:27017/orchestrator";

export async function connectDB(): Promise<boolean> {
  try {
    await mongoose.connect(MONGO_URL);
    console.log(`MongoDB connected: ${MONGO_URL}`);
    return true;
  } catch (err) {
    console.warn("MongoDB connection failed, using in-memory fallback:", err);
    return false;
  }
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
}
