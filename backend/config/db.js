import mongoose from "mongoose";

export default async function connectDB(mongoUri) {
  const connection = await mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 10_000,
  });

  console.log(`MongoDB connecté : ${connection.connection.host}`);
  return connection;
}
