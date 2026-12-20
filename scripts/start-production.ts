process.env.DB_PATH ??= "./data/prod.sqlite";
process.env.SERVE_WEB = "true";

await import("../server/index");
