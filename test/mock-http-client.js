import jskos from "jskos-tools"

function buildURL(base, params) {
  const query = new URLSearchParams(params || {})
  return query.size ? `${base}${base.endsWith("?") ? "" : "?"}${query}` : base
}

export default class MockHTTPClient {
  constructor(provider) {
    this.handlers = []
    if (provider) {
      this.enableIntercetors(provider)
      provider.client = this
    }
  }

  enableIntercetors(provider) {
    this.provider = provider
  }

  onGet(url) {
    return this.addHandler("get", url)
  }

  onPost(url) {
    return this.addHandler("post", url)
  }

  onDelete(url) {
    return this.addHandler("delete", url)
  }

  onAny() {
    return this.addHandler(null, null)
  }

  addHandler(method, url) {
    const handler = { method, url, reply: null }
    this.handlers.push(handler)
    return {
      reply: (...args) => {
        handler.reply = args
        return this
      },
    }
  }

  resetHandlers() {
    this.handlers = []
  }

  getCancelTokenSource() {
    return { token: {}, cancel() {} }
  }

  async request(config = {}) {
    config = { method: "get", ...config }
    config.method = config.method.toLowerCase()
    if (this.provider && !config._skipAdditionalParameters) {
      config.params ||= {}
      config.params.language = [...new Set(
        [].concat((config.params.language ?? "").split(","), this.provider.languages, this.provider._defaultLanguages).filter(Boolean)),
      ].join(",")
      if (this.provider.has?.auth && this.provider._auth?.bearerToken && !config.headers?.Authorization) {
        config.headers ||= {}
        config.headers.Authorization = `Bearer ${this.provider._auth.bearerToken}`
      }
    }

    const handler = [...this.handlers].reverse().find(candidate =>
      (!candidate.method || candidate.method === config.method)
      && (!candidate.url || candidate.url === config.url))
    if (!handler) {
      throw new Error(`No mocked HTTP request for ${config.method.toUpperCase()} ${config.url}`)
    }

    if (config.data && typeof config.data === "object") {
      config.data = JSON.stringify(config.data)
    }

    let response = handler.reply[0]
    if (typeof response === "function") {
      response = await response(config)
    } else {
      response = handler.reply
    }
    const [status = 200, body, headers = {}] = Array.isArray(response) ? response : [200, response]
    const retry = this.provider?._retryConfig
    const count = config._retryCount || 0
    if (status >= 400) {
      if (
        retry?.methods.includes(config.method)
        && retry.statusCodes.includes(status)
        && count < retry.count
      ) {
        config._retryCount = count + 1
        const delay = typeof retry.delay === "function" ? retry.delay(count) : retry.delay
        if (delay) {
          await new Promise(resolve => setTimeout(resolve, delay))
        }
        return this.request(config)
      }
      const error = new Error(`Request failed with status code ${status}`)
      error.config = config
      error.request = {}
      error.response = { status, data: body, headers, config }
      throw error
    }

    const data = body === undefined ? undefined : jskos.normalize(JSON.parse(JSON.stringify(body)))
    if (typeof data === "object") {
      const totalCount = parseInt(headers["x-total-count"])
      if (!isNaN(totalCount)) {
        data._totalCount = totalCount
      }
      data._url = buildURL(config.url, config.params)
    }
    return data
  }
}
