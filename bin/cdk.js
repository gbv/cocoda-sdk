#!/usr/bin/env -S node

import fs from "node:fs"
import path from "node:path"
import { cdk, addAllProviders } from "../src/index.js"
import { requestMethods } from "../src/providers/base-provider.js"

function usage(msg) {
  if (msg) {
    console.error(msg + "\n")
  }
  console.error(`Usage: cdk [-c|--connection service.json|url] [-a apitype -e endpoint] <method> [key=value ...]'

Call a read-only method of a service service via cocoda-sdk',

Examples:
  cdk top scheme=https://example.org/scheme
  cdk schemes
  cdk -c examples/bartoc.json suggest 21 scheme=http://bartoc.org/en/node/20000
  cdk -c examples/bartoc.json vocSuggest BK`)

  process.exit(msg ? 1 : 0)
}

function parseValue(value) {
  if (value === "true") {
    return true
  } else if (value === "false") {
    return false
  } else if (value === "null") {
    return null
  } else if (/^-?\d+(\.\d+)?$/.test(value)) {
    return Number(value)
  } else if (value.startsWith("{") || value.startsWith("[")) {
    return JSON.parse(value)
  }
  return value
}

const args = process.argv.slice(2)
let connection, api, endpoint, method
const search = []
const params = {}

for (let i = 0; i < args.length; i++) {
  const arg = args[i]
  if (arg === "-c" || arg === "--connection") {
    connection = args[++i]
    continue
  } else if (arg === "-a" || arg === "--api") {
    api = args[++i]
    if (api.match(/^[a-z0-9-]+$/)) {
      api = `http://bartoc.org/api-type/${api}`
    }
    continue
  } else if (arg === "-e" || arg === "--endpoint") {
    endpoint = args[++i]
    continue
  } else if (arg === "-h" || arg === "--help") {
    usage()
  } else if (arg.startsWith("-")) {
    usage(`Unknown option: ${arg}`)
  } else if (arg.indexOf("=") > 0) {
    params[arg.split("=")[0]] = parseValue(arg.slice(arg.indexOf("=")+1))
  } else if (method) {
    search.push(arg)
  } else {
    method = arg.startsWith("get") || /earch|uggest/.test(arg)
      ? arg : `get${arg[0].toUpperCase()}${arg.slice(1)}`
  }
}

let config

if (connection?.startsWith("http://") || connection?.startsWith("https://")) {
  config = await fetch(connection).then(res => res.json())
  if (Array.isArray(config)) {
    config = config[0]
  }
} else if (!connection && api && endpoint) {
  config = { api, endpoint }
} else {
  connection ||= "service.json"
  if (connection[0] != "/") {
    connection = path.resolve(process.cwd(), connection)
  }
  if (!fs.existsSync(connection)) {
    usage(`Missing connection file ${connection}`)
  }
  config = JSON.parse(fs.readFileSync(connection, "utf8"))
}

if (Array.isArray(config.services)) {
  config = config.services.find(s => s.api && s.endpoint)
} else if (Array.isArray(config.API)) { // deprecated
  config = config.API.map(({ type, url }) => ({ api: type, endpoint: url })).find(s => s.api && s.endpoint)
}

api ||= config.api
endpoint ||= config.endpoint

addAllProviders()
const service = cdk.initializeRegistry({ api, endpoint })
service.logRequest = url => console.error(url)

if (!method) {
  const methods = requestMethods.map(m => m.method)
    .filter(m => /^get|earch|uggest/.test(m))
  // TODO: filter actual capabilities of the service
  usage(`Expected method, one of: ${methods.join("\n")}`)
}

if (typeof params.scheme === "string") {
  params.scheme = { uri: params.scheme }
}
if (typeof params.concept === "string") {
  params.concept = { uri: params.concept }
}
if (typeof params.types === "string") {
  params.types = params.types.split(/\s|\|/)
}

if (method == "getConcepts" && !params.concepts) {
  const concept = params.concept ?? (typeof params.uri === "string" ? { uri: params.uri } : null)
  if (concept) {
    if (params.scheme && !concept.inScheme) {
      concept.inScheme = [params.scheme] 
    }
    params.concepts = [concept]
    delete params.concept
  }
} else if (method === "getSchemes") {
  if (!params.params) {
    params.params = { uri: params.scheme || params.uri }
  }
}

if (search.length) {
  params["search"] = search.join(" ")
}

console.error(`${service.constructor.name} with endpoint ${endpoint}`)
console.error(`${method} ${JSON.stringify(params)}`)

const result = await service[method](params)

// Recursively remove underscore fields (internal)
function cleanJSON(json, depth = 0) {
  if (Array.isArray(json)) {
    json.forEach(value => cleanJSON(value, depth))
  } else if (typeof json === "object") {
    for (let key in json) {
      if (key.startsWith("_")) {
        delete json[key]
      } else {
        cleanJSON(json[key], depth + 1)
      }
    }
  }
  return json
}

console.log(JSON.stringify(cleanJSON(result), null, 2))
