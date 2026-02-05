const firebaseAdmin = require("firebase-admin");
const path = require("path");
require("dotenv").config();

if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
    throw new Error("❌ FIREBASE_SERVICE_ACCOUNT missing");
}

if (!process.env.FIREBASE_DB_URL) {
    throw new Error("❌ FIREBASE_DB_URL missing");
}

const serviceAccountPath = path.resolve(process.env.FIREBASE_SERVICE_ACCOUNT);
const serviceAccount = require(serviceAccountPath);

// Prevent duplicate initialization
if (!firebaseAdmin.apps.length) {
    firebaseAdmin.initializeApp({
        credential: firebaseAdmin.credential.cert(serviceAccount),
        databaseURL: process.env.FIREBASE_DB_URL,
    });
}

const realtimeDB = firebaseAdmin.database();
const firestore = firebaseAdmin.firestore();

console.log("✅ Firebase initialized, DB ready");

module.exports = {
    firebaseAdmin,
    realtimeDB,
    firestore,
};