import { MongoClient, Collection, Document } from "mongodb";

const DB_NAME = "Restless_Gambler";
const COLLECTION_NAME = "Wingo_Dataset";

declare global {
  var _mongoClientPromise: Promise<MongoClient> | undefined;
}

function getMongoClientPromise(): Promise<MongoClient> {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    throw new Error("MONGO_URI environment variable is not set.");
  }

  if (!globalThis._mongoClientPromise) {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
    });
    globalThis._mongoClientPromise = client.connect();
  }

  return globalThis._mongoClientPromise;
}

export async function getWingoCollection<T extends Document = Document>(): Promise<
  Collection<T>
> {
  const client = await getMongoClientPromise();
  return client.db(DB_NAME).collection<T>(COLLECTION_NAME);
}
