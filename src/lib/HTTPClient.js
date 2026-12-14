import axios from "axios"
import jskos from "jskos-tools"

function buildURL(base, query) {
  query = new URLSearchParams(query || {})
  return query.size
    ? (base.endsWith("?") ? base : base + "?") + query.toString()
    : base
}

export default class HTTPClient {

  constructor({ timeout = 0, logRequest, retry } = {}) {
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

    this.setRetry(retry || {})
  }

  enableInterceptors(options) {
    this.options = options

    this._axios.interceptors.request.use((config = {}) => {
      if (!config._skipAdditionalParameters) {
        
        // get from options during request, as it may change during runtime
        const { has, _auth, languages, _defaultLanguages } = this.options

        config.params ||= {}          
        config.params.language = [...new Set(
          [].concat((config.params.language ?? "").split(","), languages, _defaultLanguages).filter(Boolean)),
        ].join(",")
        
        if (has.auth && _auth.bearerToken && !config?.headers?.Authorization) {
          config.headers ||= {}
          config.headers.Authorization = `Bearer ${_auth.bearerToken}`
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
    })
  }

  /**
   * Sets retry configuration.
   *
   * @param {Object} config
   * @param {string[]} [config.methods=["get", "head", "options"]] HTTP methods to retry (lowercase)
   * @param {number[]} [config.statusCodes=[401, 403]] status codes to retry
   * @param {number} [config.count=3] maximum number of retries
   * @param {number|Function} [config.delay=300*count] a delay in ms or a function that takes the number of current retries and returns a delay in ms
   */
  setRetry(config = {}) {
    const methods = config.methods || ["get", "head", "options"]
    const statusCodes = config.statusCodes || [401, 403]
    const count = config.count || 3
    const delay = config.delay || (count => 300 * count) // TODO: use slowdown instead?

    if (this._retryInterceptor) {
      this._axios.interceptors.response.eject(this._retryInterceptor)
    }

    this._retryInterceptor = this._axios.interceptors.response.use(
      undefined,
      error => {
        const retryCount = error.config?._retryCount ?? 0
        const status = error.response?.status
        if (methods.includes(error.config?.method) && statusCodes.includes(status) && retryCount < count) {
          error.config._retryCount = retryCount + 1
          if (error.config.data) {
            error.config.data = JSON.parse(error.config.data)
          }
          return new Promise((resolve, reject) => {
            setTimeout(() => {
              this.request(error.config).then(resolve).catch(reject)
            }, (() => typeof delay === "function" ? delay(retryCount) : delay)())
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
