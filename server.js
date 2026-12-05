#!/usr/bin/env node
/*
 * server.js — entrada oficial do ResenJS.
 *
 * Uso:
 *   node server.js
 *   node server.js --config servercom.sub15
 *   PORT=3016 node server.js
 *
 * Sem --config, carrega servercom.sub15 automaticamente (se existir).
 * Perfil padrão: tudo standard, porta 3015.
 */

"use strict";

const fs = require("fs");
const path = require("path");

if (!process.argv.includes("--config")) {
  const profile = path.join(__dirname, "servercom.sub15");
  if (fs.existsSync(profile)) {
    process.argv.push("--config", "servercom.sub15");
    console.log("ℹ Usando perfil padrão: servercom.sub15 (use --config para trocar)");
  }
}

try {
  require("./Resen.js");
} catch (err) {
  console.error("\n✗ ResenJS não iniciou:", err && err.stack ? err.stack : err);
  process.exit(1);
}
