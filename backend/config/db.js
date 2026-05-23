// backend/config/db.js
import mongoose from "mongoose";

const connectDB = async () => {
  try {
    console.log("⏳ Connexion MongoDB...");

    const conn = await mongoose.connect(process.env.MONGO_URI);

    console.log(`📡 MongoDB connecté : ${conn.connection.host}`);
  } catch (error) {
    console.error("❌ Erreur connexion MongoDB :", error.message);
    console.error(error);
    
    process.exit(1);
  }
};

export default connectDB;
