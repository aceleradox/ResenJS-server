#!/usr/bin/env node
/*
 * ia-agent-debug.js — Agente de debug para IA
 * ------------------------------------------------------------------
 * Junta em um único relatório:
 *   - versão do Node, plataforma, porta e perfil;
 *   - addons carregados, com status e erros;
 *   - arquivos esperados que estão faltando (client, skins, SDKs);
 *   - erros recentes do console do servidor;
 *   - relatório do Vibecode (quando existir);
 *   - logs do Ninfa já traduzidos (causa provável + correção);
 *   - um prompt pronto para colar em uma IA.
 *
 * Uso no servidor: o addon addons/ia-agent-debug.js usa este módulo.
 * Uso na mão:
 *   node ia-agent-debug.js
 *   node ia-agent-debug.js --url http://localhost:3015
 *   node ia-agent-debug.js --log server.log
 *   node ia-agent-debug.js --json --out ia-report.json
 */

"use strict";

const fs = require("fs");
const path = require("path");
const util = require("util");
const ninfa = require("./ninfa.code");

const VERSION = "1.0.0";
const MAX_LOGS = 160;

const EXPECTED_FILES = [
  "Resen.js",
  "server.js",
  "ninfa.code",
  "partymap.ppl",
  "radiostation.sub15",
  "servercom.sub15",
  "vera.xml",
  "public/index.html",
  "public/style.css",
  "public/client.js",
  "public/addons-loader.js",
  "public/admin.html",
  "public/connect.html",
  "public/partymap.html",
  "public/js-connect.js",
  "public/skin/baile-funk.css",
  "public/skin/frevo.css",
  "public/skin/desande-automotivo.css",
  "public/skin/ritmo-dos-fluxo.css",
  "public/skin/baile-noturno.css",
  "public/skin/festa-de-15-anos.css",
  "addons/client/ninfa.js",
  "addons/client/ia-agent-debug.js"
];

function readJSON(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (_) {
    return fallback;
  }
}

function safeStat(file) {
  try {
    const stat = fs.statSync(file);
    return { exists: true, size: stat.size, modifiedAt: stat.mtime.toISOString() };
  } catch (_) {
    return { exists: false, size: 0, modifiedAt: null };
  }
}

function createAgent(options) {
  const opts = options || {};
  const rootDir = opts.rootDir || process.cwd();
  const logs = [];
  let attached = false;
  let originals = null;

  function record(level, text) {
    logs.push({
      level,
      text: String(text || "").slice(0, 12000),
      at: new Date().toISOString(),
      stack: level === "error" ? new Error().stack : undefined
    });
    if (logs.length > MAX_LOGS) logs.splice(0, logs.length - MAX_LOGS);
  }

  function attach() {
    if (attached) return;
    attached = true;
    originals = {
      error: console.error,
      warn: console.warn
    };

    console.error = function () {
      record("error", util.format.apply(util, arguments));
      return originals.error.apply(console, arguments);
    };
    console.warn = function () {
      record("warn", util.format.apply(util, arguments));
      return originals.warn.apply(console, arguments);
    };

    process.on("warning", (warning) => {
      record("warn", `[process warning] ${warning.name}: ${warning.message}`);
    });
  }

  function detach() {
    if (!attached || !originals) return;
    console.error = originals.error;
    console.warn = originals.warn;
    attached = false;
  }

  function expectedFiles() {
    return EXPECTED_FILES.map((file) => {
      const stat = safeStat(path.join(rootDir, file));
      return { file, ...stat };
    }).filter((item) => !item.exists);
  }

  function addonSnapshot() {
    const getAddons = opts.getAddons;
    if (typeof getAddons !== "function") return [];
    try {
      return getAddons().map((addon) => ({
        id: addon.id,
        name: addon.name,
        version: addon.version,
        file: addon.file,
        status: addon.status,
        error: addon.error || null,
        client: addon.client || null,
        features: addon.features || []
      }));
    } catch (_) {
      return [];
    }
  }

  function addonErrors() {
    if (typeof opts.getAddonErrors !== "function") return [];
    try {
      return opts.getAddonErrors().map((error) => ({
        file: error.file,
        addon: error.addon,
        error: error.error,
        stack: error.stack ? String(error.stack).split("\n").slice(0, 8).join("\n") : null
      }));
    } catch (_) {
      return [];
    }
  }

  function readNinfaLogs() {
    return readJSON(path.join(rootDir, "addons", ".ninfa-logs.json"), []);
  }

  function readVibecode() {
    return readJSON(path.join(rootDir, "addons", ".vibecode-report.json"), null);
  }

  function collectLogText(extraText) {
    const pieces = [];
    if (extraText) pieces.push(String(extraText));
    for (const entry of logs.slice(-MAX_LOGS)) {
      pieces.push(`[${entry.at}] ${entry.level.toUpperCase()} ${entry.text}`);
    }
    for (const addon of addonErrors()) {
      pieces.push(`ADDON ${addon.file}: ${addon.error}\n${addon.stack || ""}`);
    }
    for (const entry of readNinfaLogs().slice(-20)) {
      pieces.push(`NINFA ${entry.at || ""} ${entry.source || ""}\n${entry.excerpt || ""}`);
    }
    const vibecode = readVibecode();
    if (vibecode) {
      for (const addon of vibecode.addons || []) {
        for (const issue of addon.issues || []) {
          pieces.push(`VIBECODE ${addon.file}: ${issue}`);
        }
      }
      for (const error of vibecode.loadErrors || []) {
        pieces.push(`VIBECODE ${error.file}: ${error.error}`);
      }
    }
    return pieces.filter(Boolean).join("\n");
  }

  function buildPrompt(report) {
    return [
      "# Tarefa para a IA",
      "",
      "Você é o agente de debug do ResenJS. Analise o relatório abaixo e responda com:",
      "1. A causa mais provável de cada erro (ordem de prioridade).",
      "2. O arquivo e a linha que devem ser corrigidos.",
      "3. O patch exato (antes/depois) ou o comando para corrigir.",
      "4. Como testar depois da correção.",
      "",
      "Regras: não invente arquivos; use apenas o relatório. Se faltar informação, diga o que coletar.",
      "",
      "## Resumo",
      "```json",
      JSON.stringify(report.summary, null, 2),
      "```",
      "",
      "## Ambiente",
      "```json",
      JSON.stringify(report.environment, null, 2),
      "```",
      "",
      "## Addons",
      "```json",
      JSON.stringify(report.addons, null, 2),
      "```",
      "",
      "## Arquivos esperados que estão faltando",
      "```json",
      JSON.stringify(report.missingFiles, null, 2),
      "```",
      "",
      "## Diagnóstico Ninfa",
      "```json",
      JSON.stringify(report.diagnostics, null, 2),
      "```",
      "",
      "## Logs recentes",
      "```",
      report.logExcerpt || "(sem logs)",
      "```"
    ].join("\n");
  }

  function report(extraText) {
    const logText = collectLogText(extraText);
    const analysis = ninfa.translateLog(logText);
    const missingFiles = expectedFiles();
    const addons = addonSnapshot();
    const errors = addonErrors();
    const vibecode = readVibecode();

    const summary = {
      at: new Date().toISOString(),
      version: VERSION,
      addons: {
        total: addons.length,
        ok: addons.filter((addon) => addon.status === "ok").length,
        errors: addons.filter((addon) => addon.status === "error").length,
        loadErrors: errors.length
      },
      missingFiles: missingFiles.length,
      console: {
        captured: logs.length,
        errors: logs.filter((entry) => entry.level === "error").length,
        warnings: logs.filter((entry) => entry.level === "warn").length
      },
      ninfa: analysis.summary,
      vibecode: vibecode
        ? {
            summary: vibecode.summary,
            loadErrors: (vibecode.loadErrors || []).length
          }
        : null,
      healthy:
        !missingFiles.length &&
        analysis.summary.errors === 0 &&
        errors.length === 0 &&
        addons.every((addon) => addon.status !== "error")
    };

    const result = {
      ok: true,
      version: VERSION,
      summary,
      environment: {
        node: process.version,
        platform: process.platform,
        arch: process.arch,
        pid: process.pid,
        uptime: Math.round(process.uptime()),
        cwd: rootDir,
        port: opts.port || process.env.PORT || null,
        profile: (opts.config && (opts.config.name || opts.config.defaultRoom)) || null
      },
      addons,
      addonErrors: errors,
      missingFiles,
      diagnostics: analysis.diagnostics,
      logExcerpt: logText.slice(0, 24000),
      logs: logs.slice(-40).reverse(),
      vibecode,
      paths: {
        reportJson: path.join(rootDir, "addons", ".ia-agent-debug-report.json"),
        reportMd: path.join(rootDir, "addons", ".ia-agent-debug-report.md"),
        ninfaReport: path.join(rootDir, "addons", ".ninfa-last-report.md")
      }
    };

    result.prompt = buildPrompt(result);
    return result;
  }

  function save(result) {
    const paths = result.paths;
    try {
      fs.writeFileSync(paths.reportJson, JSON.stringify(result, null, 2), "utf8");
      fs.writeFileSync(paths.reportMd, result.prompt, "utf8");
    } catch (err) {
      result.saveError = err.message;
    }
    return result;
  }

  function analyze(text) {
    const analysis = ninfa.translateLog(text);
    return {
      ok: true,
      summary: analysis.summary,
      diagnostics: analysis.diagnostics,
      report: analysis.report
    };
  }

  function status() {
    return {
      ok: true,
      version: VERSION,
      attached,
      captured: logs.length,
      errors: logs.filter((entry) => entry.level === "error").length,
      warnings: logs.filter((entry) => entry.level === "warn").length
    };
  }

  return {
    VERSION,
    record,
    attach,
    detach,
    report,
    save,
    analyze,
    status,
    getLogs: () => logs.slice()
  };
}

// ==================================================================
// CLI
// ==================================================================

function help() {
  return [
    "ia-agent-debug — relatório de debug pronto para IA",
    "",
    "Uso:",
    "  node ia-agent-debug.js",
    "  node ia-agent-debug.js --url http://localhost:3015",
    "  node ia-agent-debug.js --log server.log",
    "  node ia-agent-debug.js --json",
    "  node ia-agent-debug.js --out ia-report.md",
    "",
    "Opções:",
    "  --url <url>    Pega /api/ia-debug/report do servidor rodando",
    "  --log <file>   Analisa um arquivo de log com o Ninfa",
    "  --json         Saída JSON",
    "  --out <file>   Salva a saída",
    "  --version      Versão",
    "  --help         Ajuda"
  ].join("\n");
}

async function main(argv) {
  const args = argv.slice(2);
  let url = null;
  let logFile = null;
  let json = false;
  let out = null;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--help" || arg === "-h") {
      console.log(help());
      return 0;
    }
    if (arg === "--version") {
      console.log(`ia-agent-debug v${VERSION}`);
      return 0;
    }
    if (arg === "--json") json = true;
    else if (arg === "--url") {
      url = args[++i];
    } else if (arg === "--log") {
      logFile = args[++i];
    } else if (arg === "--out") {
      out = args[++i];
    }
  }

  let output;

  if (url) {
    const endpoint = `${url.replace(/\/$/, "")}/api/ia-debug/report`;
    const response = await fetch(endpoint);
    if (!response.ok) throw new Error(`HTTP ${response.status} em ${endpoint}`);
    const data = await response.json();
    output = json ? JSON.stringify(data, null, 2) : data.prompt || data.report || JSON.stringify(data, null, 2);
  } else if (logFile) {
    const text = fs.readFileSync(path.resolve(process.cwd(), logFile), "utf8");
    const result = ninfa.translateLog(text);
    output = json ? JSON.stringify(result, null, 2) : result.report;
  } else {
    const agent = createAgent({ rootDir: process.cwd() });
    const result = agent.report();
    output = json ? JSON.stringify(result, null, 2) : result.prompt;
  }

  if (out) {
    fs.writeFileSync(path.resolve(process.cwd(), out), output, "utf8");
    console.log(`✓ Salvo em ${out}`);
  } else {
    console.log(output);
  }

  return 0;
}

if (require.main === module) {
  main(process.argv).catch((err) => {
    console.error(`ia-agent-debug ✗ ${err.message}`);
    process.exitCode = 1;
  });
}

module.exports = {
  VERSION,
  EXPECTED_FILES,
  createAgent,
  readJSON,
  safeStat
};
