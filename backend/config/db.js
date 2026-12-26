const mongoose = require('mongoose');

/**
 * Connect to MongoDB Atlas using Mongoose.
 */
const connectDB = async () => {
  const uri = process.env.MONGO_URI;

  if (!uri || uri.includes('your_mongodb_atlas_connection_string')) {
    console.error(
      '\n[Database Error] MONGO_URI is not configured.\n' +
      'Copy backend/.env.example to backend/.env and add your MongoDB Atlas connection string.\n'
    );
    process.exit(1);
  }

  try {
    const conn = await mongoose.connect(uri);
    console.log(`[Database] Connected to MongoDB: ${conn.connection.host}/${conn.connection.name}`);
    return conn;
  } catch (error) {
    console.error(`[Database Error] Connection failed: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
