import axios from "axios"
import jskos from "jskos-tools"

function buildURL(base, query) {
  query = new URLSearchParams(query || {})
  return query.size
    ? (base.endsWith("?") ? base : base + "?") + query.toString()
    : base
}

export default class HTTPClient {
  #axios

  constructor(provider = null, { timeout = 0 } = {}) {
    this.provider = provider
    this.#axios = axios.create({ timeout })

    this.#axios.interceptors.request.use((config = {}) => {
      const provider = this.provider
      if (provider && !config._skipAdditionalParameters) {
        config.params ||= {}
        config.params.language = [...new Set(
          [].concat((config.params.language ?? "").split(","), provider.languages, provider._defaultLanguages).filter(Boolean)),
        ].join(",")
        if (provider.has.auth && provider._auth.bearerToken && !config?.headers?.Authorization) {
          config.headers ||= {}
          config.headers.Authorization = `Bearer ${provider._auth.bearerToken}`
        }
      }

      if (config.url?.startsWith("http:") && typeof window !== "undefined" && window.location.protocol == "https:") {
        throw new axios.Cancel("Can't call http API from https.")
      }

      if (provider?.logRequest) {
        provider.logRequest(buildURL(config.url, config.params))
      }

      return config
    })

    this.#axios.interceptors.response.use(({ data, headers = {}, config = {} }) => {
      if (!this.provider) {
        return data
      }
      data = jskos.normalize(data)
      if (typeof data === "object") {
        const totalCount = parseInt(headers["x-total-count"])
        if (!isNaN(totalCount)) {
          data._totalCount = totalCount
        }
        data._url = buildURL(config.url, config.params)
      }
      return data
    }, error => {
      const provider = this.provider
      const count = error.config?._retryCount ?? 0
      const statusCode = error.response?.status
      if (
        provider
        && provider._retryConfig.methods.includes(error.config?.method)
        && provider._retryConfig.statusCodes.includes(statusCode)
        && count < provider._retryConfig.count
      ) {
        error.config._retryCount = count + 1
        if (error.config.data) {
          error.config.data = JSON.parse(error.config.data)
        }
        return new Promise((resolve, reject) => {
          setTimeout(() => {
            this.request(error.config).then(resolve).catch(reject)
          }, (() => {
            const delay = provider._retryConfig.delay
            return typeof delay === "function" ? delay(count) : delay
          })())
        })
      }
      return Promise.reject(error)
    })
  }

  request(config) {
    return this.#axios.request(config)
  }

  getCancelTokenSource() {
    return axios.CancelToken.source()
  }
}
