const express = require("express");
const path = require("path");
const { MongoClient, ObjectId } = require("mongodb");
const client = require("prom-client");

const PORT = process.env.PORT || 5050;
const STORAGE_ENGINE = process.env.STORAGE_ENGINE || "mongo";
const MONGO_URL = process.env.MONGO_URL || "mongodb://admin:password@mongo:27017";
const DB_NAME = process.env.DB_NAME || "mern-crud-db";

const register = new client.Registry();
client.collectDefaultMetrics({ register });

const httpRequestDuration = new client.Histogram({
    name: "http_request_duration_ms",
    help: "Duration of HTTP requests in ms",
    labelNames: ["method", "route", "status_code"],
    buckets: [50, 100, 200, 300, 500, 1000, 2000]
});

register.registerMetric(httpRequestDuration);

function buildUserPayload(input) {
    return {
        username: (input.username || "").trim(),
        email: (input.email || "").trim(),
        password: (input.password || "").trim()
    };
}

function validateNewUser(payload) {
    if (!payload.username || !payload.email || !payload.password) {
        return "username, email and password are required";
    }
    return null;
}

function createMemoryStore() {
    const users = [];
    let nextId = 1;

    return {
        async getAll() {
            return users;
        },
        async getById(id) {
            return users.find((user) => user._id === id) || null;
        },
        async create(payload) {
            const user = { _id: String(nextId++), ...payload };
            users.push(user);
            return user;
        },
        async update(id, payload) {
            const index = users.findIndex((user) => user._id === id);
            if (index === -1) {
                return null;
            }

            users[index] = { ...users[index], ...payload };
            return users[index];
        },
        async remove(id) {
            const index = users.findIndex((user) => user._id === id);
            if (index === -1) {
                return false;
            }

            users.splice(index, 1);
            return true;
        }
    };
}

function createMongoStore() {
    const client = new MongoClient(MONGO_URL);
    let usersCollection;

    async function getUsersCollection() {
        if (!usersCollection) {
            await client.connect();
            usersCollection = client.db(DB_NAME).collection("users");
        }
        return usersCollection;
    }

    return {
        async getAll() {
            const collection = await getUsersCollection();
            return collection.find({}).toArray();
        },
        async getById(id) {
            if (!ObjectId.isValid(id)) {
                return null;
            }
            const collection = await getUsersCollection();
            return collection.findOne({ _id: new ObjectId(id) });
        },
        async create(payload) {
            const collection = await getUsersCollection();
            const result = await collection.insertOne(payload);
            return { _id: result.insertedId, ...payload };
        },
        async update(id, payload) {
            if (!ObjectId.isValid(id)) {
                return null;
            }

            const collection = await getUsersCollection();
            const result = await collection.findOneAndUpdate(
                { _id: new ObjectId(id) },
                { $set: payload },
                { returnDocument: "after" }
            );

            return result;
        },
        async remove(id) {
            if (!ObjectId.isValid(id)) {
                return false;
            }

            const collection = await getUsersCollection();
            const result = await collection.deleteOne({ _id: new ObjectId(id) });
            return result.deletedCount > 0;
        }
    };
}

function createApp() {
    const app = express();
    const store = STORAGE_ENGINE === "inmemory" ? createMemoryStore() : createMongoStore();

    app.use((req, res, next) => {
        const end = httpRequestDuration.startTimer();
        res.on("finish", () => {
            const route = req.route ? req.route.path : req.path;
            end({
                method: req.method,
                route,
                status_code: res.statusCode
            });
        });
        next();
    });

    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));
    app.use(express.static(path.join(__dirname, "public")));

    app.get("/metrics", async (req, res) => {
        res.set("Content-Type", register.contentType);
        res.end(await register.metrics());
    });

    app.get("/health", (req, res) => {
        res.json({ status: "ok", storage: STORAGE_ENGINE });
    });

    app.get("/api/users", async (req, res) => {
        const users = await store.getAll();
        res.json(users);
    });

    app.get("/api/users/:id", async (req, res) => {
        const user = await store.getById(req.params.id);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }
        return res.json(user);
    });

    app.post("/api/users", async (req, res) => {
        const payload = buildUserPayload(req.body);
        const error = validateNewUser(payload);

        if (error) {
            return res.status(400).json({ message: error });
        }

        const user = await store.create(payload);
        return res.status(201).json(user);
    });

    app.put("/api/users/:id", async (req, res) => {
        const payload = buildUserPayload(req.body);
        const updatePayload = {};

        if (payload.username) updatePayload.username = payload.username;
        if (payload.email) updatePayload.email = payload.email;
        if (payload.password) updatePayload.password = payload.password;

        if (Object.keys(updatePayload).length === 0) {
            return res.status(400).json({ message: "At least one field is required" });
        }

        const updatedUser = await store.update(req.params.id, updatePayload);
        if (!updatedUser) {
            return res.status(404).json({ message: "User not found" });
        }

        return res.json(updatedUser);
    });

    app.delete("/api/users/:id", async (req, res) => {
        const deleted = await store.remove(req.params.id);
        if (!deleted) {
            return res.status(404).json({ message: "User not found" });
        }

        return res.status(204).send();
    });

    app.get("/getUsers", async (req, res) => {
        const users = await store.getAll();
        res.json(users);
    });

    app.post("/addUser", async (req, res) => {
        const payload = buildUserPayload(req.body);
        const error = validateNewUser(payload);

        if (error) {
            return res.status(400).json({ message: error });
        }

        const user = await store.create(payload);
        return res.status(201).json(user);
    });

    return app;
}

const app = createApp();

if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
    });
}

module.exports = { app, createApp };