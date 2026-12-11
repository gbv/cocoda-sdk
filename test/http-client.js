import assert from "assert"
import { createServer } from "http"
import HTTPClient from "../src/lib/HTTPClient.js"

describe("HTTPClient", () => {
  let server, url, requestHeaders, requestUrl, retryCount = 0

  before(done => {
    server = createServer((request, response) => {
      requestHeaders = request.headers
      requestUrl = request.url
      if (request.url.startsWith("/retry") && ++retryCount === 1) {
        response.writeHead(403, { "Content-Type": "application/json" })
        response.end(JSON.stringify({ error: "retry" }))
        return
      }
      response.writeHead(200, {
        "Content-Type": "application/json",
        "x-total-count": "5",
      })
      response.end(JSON.stringify([{ prefLabel: { en: "label" } }]))
    }).listen(0, "127.0.0.1", () => {
      url = `http://127.0.0.1:${server.address().port}/items`
      done()
    })
  })

  after(done => server.close(done))

  it("applies provider request settings and normalizes responses", async () => {
    const provider = {
      languages: ["fr"],
      _defaultLanguages: ["en"],
      has: { auth: true },
      _auth: { bearerToken: "token" },
      _retryConfig: { methods: [], statusCodes: [], count: 0 },
    }
    const client = new HTTPClient()
    client.enableIntercetors(provider)
    const result = await client.request({ method: "get", url })

    assert.equal(requestHeaders.authorization, "Bearer token")
    assert.equal(new URLSearchParams(requestUrl.split("?")[1]).get("language"), "fr,en")
    assert.equal(result._totalCount, 5)
    assert.ok(result._url.startsWith(url))
    assert.equal(result[0].prefLabel.en, "label")
  })

  it("leaves standalone responses unchanged", async () => {
    const result = await new HTTPClient().request({ method: "get", url })

    assert.equal(result._url, undefined)
    assert.equal(result._totalCount, undefined)
  })

  it("retries configured response errors", async () => {
    const provider = {
      languages: [],
      _defaultLanguages: [],
      has: {},
      _auth: {},
      _retryConfig: {
        methods: ["get"],
        statusCodes: [403],
        count: 1,
        delay: 0,
      },
    }
    const client = new HTTPClient()
    client.enableIntercetors(provider)
    const result = await client.request({ method: "get", url: url.replace("/items", "/retry") })

    assert.equal(retryCount, 2)
    assert.equal(result[0].prefLabel.en, "label")
  })
})
