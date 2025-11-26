const mongoose = require('mongoose');

// Cache the connection promise to avoid multiple connection attempts
let cachedConnection = null;

const connectDB = async () => {
  // If already connected, return
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  // If connection is in progress, wait for it
  if (cachedConnection) {
    return cachedConnection;
  }

  // Start new connection
  cachedConnection = mongoose.connect(process.env.MONGODB_URI, {
    maxPoolSize: 10, // Limit connection pool size
    serverSelectionTimeoutMS: 10000, // Increased timeout for serverless
    socketTimeoutMS: 45000, // Close sockets after 45s of inactivity
    bufferCommands: false, // Disable mongoose buffering
  }).then((conn) => {
    console.log(`✓ MongoDB Connected: ${conn.connection.host}`);
    console.log(`✓ Database: ${conn.connection.name}`);
    return conn;
  }).catch((error) => {
    console.error(`❌ MongoDB Connection Error: ${error.message}`);
    cachedConnection = null; // Reset on error
    throw error;
  });

  return cachedConnection;
};

// Graceful shutdown
process.on('SIGINT', async () => {
  await mongoose.connection.close();
  console.log('\n✓ MongoDB connection closed');
  process.exit(0);
});

module.exports = connectDB;
