const test = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");

process.env.STORAGE_ENGINE = "inmemory";
const { app } = require("../server");

test("GET /health returns ok", async () => {
    const response = await request(app).get("/health");
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.status, "ok");
});

test("GET /metrics returns Prometheus metrics", async () => {
    const response = await request(app).get("/metrics");
    assert.equal(response.statusCode, 200);
    assert.match(response.text, /http_request_duration_ms/);
});

test("POST /api/users creates a user", async () => {
    const response = await request(app).post("/api/users").send({
        username: "john",
        email: "john@example.com",
        password: "secret"
    });

    assert.equal(response.statusCode, 201);
    assert.equal(response.body.username, "john");
});

test("GET /api/users returns list", async () => {
    const response = await request(app).get("/api/users");
    assert.equal(response.statusCode, 200);
    assert.ok(Array.isArray(response.body));
    assert.ok(response.body.length >= 1);
});

test("PUT and DELETE /api/users lifecycle", async () => {
    const created = await request(app).post("/api/users").send({
        username: "jane",
        email: "jane@example.com",
        password: "secret"
    });

    const userId = created.body._id;

    const updated = await request(app).put(`/api/users/${userId}`).send({
        username: "jane-updated"
    });

    assert.equal(updated.statusCode, 200);
    assert.equal(updated.body.username, "jane-updated");

    const deleted = await request(app).delete(`/api/users/${userId}`);
    assert.equal(deleted.statusCode, 204);
});
