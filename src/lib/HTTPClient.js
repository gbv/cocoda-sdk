import axios from "axios"
import jskos from "jskos-tools"

function buildURL(base, query) {
  query = new URLSearchParams(query || {})
  return query.size
    ? (base.endsWith("?") ? base : base + "?") + query.toString()
    : base
}

export default class HTTPClient {

  constructor({ timeout = 0, logRequest } = {}) {
    this._axios = axios.create({ timeout })

    if (logRequest) {
      this._axios.interceptors.request.use(config => {
        logRequest(buildURL(config.url, config.params))
        return config
      })
    }

    if (globalThis.location?.protocol) { 
      this._axios.interceptors.request.use(config => {
        if (config.url?.startsWith("http:") && globalThis.location.protocol == "https:") {
          throw new axios.Cancel("Can't call http API from https.")
        }
        return config
      })
    }
  }

  enableInterceptors(options) {
    this._axios.interceptors.request.use((config = {}) => {
      if (!config._skipAdditionalParameters) {
        config.params ||= {}
        config.params.language = [...new Set(
          [].concat((config.params.language ?? "").split(","), options.languages, options._defaultLanguages).filter(Boolean)),
        ].join(",")
        if (options.has.auth && options._auth.bearerToken && !config?.headers?.Authorization) {
          config.headers ||= {}
          config.headers.Authorization = `Bearer ${options._auth.bearerToken}`
        }
      }
      return config
    })

    this._axios.interceptors.response.use(({ data, headers = {}, config = {} }) => {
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
      const count = error.config?._retryCount ?? 0
      const statusCode = error.response?.status
      if (
        options._retryConfig.methods.includes(error.config?.method)
        && options._retryConfig.statusCodes.includes(statusCode)
        && count < options._retryConfig.count
      ) {
        error.config._retryCount = count + 1
        if (error.config.data) {
          error.config.data = JSON.parse(error.config.data)
        }
        return new Promise((resolve, reject) => {
          setTimeout(() => {
            this.request(error.config).then(resolve).catch(reject)
          }, (() => {
            const delay = options._retryConfig.delay
            return typeof delay === "function" ? delay(count) : delay
          })())
        })
      }
      return Promise.reject(error)
    })
  }

  request(config) {
    return this._axios.request(config)
  }

  getCancelTokenSource() {
    return axios.CancelToken.source()
  }
}
