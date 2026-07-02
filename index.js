const express = require("express");
const cors = require("cors");
require("dotenv").config();
const crypto = require("crypto");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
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
async function getSummaryCollection(collections) {
  const client = await clientPromise;
  const collection = client.db("SummaryDB").collection(collections);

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





//verify name
app.post("/verify-name", (req, res) => {
  const { name } = req.body;

  if (name.trim().toLowerCase() === process.env.SECRET_NAME.toLowerCase()) {
    return res.json({
      success: true,
    });
  }

  res.status(401).json({
    success: false,
    message: "I Don't Know!",
  });
});

//verify code

app.post("/verify-code", (req, res) => {
  const { code } = req.body;

  if (code === process.env.SECRET_CODE) {
    return res.json({
      success: true,
    });
  }

  res.status(401).json({
    success: false,
    message: "Wrong Secret Code!",
  });
});


// routes
app.get("/", (req, res) => {
  res.json({ status: "Server running" });
});

// get all
app.get("/statements", async (req, res) => {
  try {
    const summary = await getSummaryCollection('Statements');
    const data = await summary.find().toArray();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Fetch failed" });
  }
});

// get by year
app.get("/statement-years", async (req, res) => {
  try {
    const summary = await getSummaryCollection('Statements');

    const data = await summary.find().toArray();

    const years = [
      ...new Set(data.map((item) => item.date?.split("/")[2]).filter(Boolean)),
    ];

    res.json(years);
  } catch (err) {
    res.status(500).json({
      error: "Failed to fetch years",
    });
  }
});

// get by year and month
app.get("/statements-month", async (req, res) => {
  try {
    const { month, year } = req.query;

    let query = {};

    if (month && year) {
      const monthYear = `${month}/${year}`;

      query.date = { $regex: monthYear };
    }

    // console.log(query);

    const summary = await getSummaryCollection('Statements');

    const data = await summary.find(query).toArray();

    res.json(data);
  } catch (err) {
    // console.log(err);

    res.status(500).json({
      error: "Fetch failed",
    });
  }
});

// post upload
app.post("/upload", async (req, res) => {
  try {
    const summary = await getSummaryCollection('Statements');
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

//-----------Stock Manage---------//

//Upload stock

app.post("/upload-stock", async (req, res) => {
  try {
    const stock = await getSummaryCollection("StockManage");
    const data = req.body;

    //hash create
    const dataHash = createHash(data);

    //duplicate cheack
    const exists = await stock.findOne({ dataHash });
    if (exists) {
      return res.status(409).json({
        message: "Exact same data already exists",
      });
    }

    // hash save
    data.dataHash = dataHash;

    const result = await stock.insertOne(data);
    res.json(result);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: "Duplicate data" });
    }

    res.status(500).json({ error: "Upload failed" });
  }
});

// get all stock
app.get("/stockmanage", async (req, res) => {
  try {
    const stock = await getSummaryCollection("StockManage");
    const data = await stock.find().toArray();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Fetch failed" });
  }
});

// Get Single Stock
app.get("/stockmanage/:id", async (req, res) => {
  try {
    const stock = await getSummaryCollection("StockManage");

    console.log(stock);
    

    const id = req.params.id;

    // Check ObjectId
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid ID",
      });
    }

    const data = await stock.findOne({
      _id: new ObjectId(id),
    });

    if (!data) {
      return res.status(404).json({
        message: "Stock not found",
      });
    }

    res.json(data);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      error: "Fetch failed",
    });
  }
});

//Update by id

app.patch("/update/:id", async (req, res) => {
  try {
    const stock = await getSummaryCollection("StockManage");

    const id = req.params.id;
    const data = req.body;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid ID",
      });
    }

    const result = await stock.updateOne(
      { _id: new ObjectId(id) },
      {
        $set: data,
      },
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({
        message: "Stock not found",
      });
    }

    res.json({
      message: "Stock updated successfully",
      result,
    });
  } catch (err) {
    res.status(500).json({
      error: "Update failed",
    });
  }
});


app.listen(port, () => {
  console.log(`Server is running ${port}`);
});

module.exports = app;
