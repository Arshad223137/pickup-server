const express = require("express");
const cors = require("cors");
require("dotenv").config();
const crypto = require("crypto");
const { MongoClient, ServerApiVersion } = require("mongodb");
const port = process.env.PORT || 5000;
const app = express();

// middleware
app.use(cors());
app.use(express.json());

// mongo uri
const uri = `mongodb+srv://${process.env.PICK_DB}:${process.env.PICK_PASS}@cluster0.dhcna.mongodb.net/?appName=Cluster0`;

// vercel friendly client
let client;
let clientPromise;

if (!clientPromise) {
  client = new MongoClient(uri, {
    serverApi: {
      version: ServerApiVersion.v1,
      strict: true,
      deprecationErrors: true,
    },
  });
  clientPromise = client.connect();
}

// get collection
async function getSummaryCollection() {
  const client = await clientPromise;
  const collection = client.db("SummaryDB").collection("Statements");

  // 🔒 UNIQUE HASH INDEX (SAFE)
  await collection.createIndex(
    { dataHash: 1 },
    {
      unique: true,
      partialFilterExpression: {
        dataHash: { $exists: true },
      },
    },
  );

  return collection;
}

// 🔒 stable hash creator
function createHash(obj) {
  const stableString = JSON.stringify(obj, Object.keys(obj).sort());

  return crypto.createHash("sha256").update(stableString).digest("hex");
}

// routes
app.get("/", (req, res) => {
  res.json({ status: "Server running" });
});

// get all
app.get("/statements", async (req, res) => {
  try {
    const summary = await getSummaryCollection();
    const data = await summary.find().toArray();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Fetch failed" });
  }
});

// post upload
app.post("/uploade", async (req, res) => {
  try {
    const summary = await getSummaryCollection();
    const data = req.body;

    // 🔒 hash create
    const dataHash = createHash(data);

    // 🔎 duplicate check
    const exists = await summary.findOne({ dataHash });
    if (exists) {
      return res.status(409).json({
        message: "Exact same data already exists",
      });
    }

    // save
    data.dataHash = dataHash;
    const result = await summary.insertOne(data);

    res.json(result);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: "Duplicate data" });
    }

    res.status(500).json({ error: "Upload failed" });
  }
});

// app.listen(port, () => {
//   console.log(`Server is running ${port}`);
// });

// no app.listen for vercel
module.exports = app;
