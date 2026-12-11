import BaseProvider from "./base-provider.js"
import jskos from "jskos-tools"
import * as errors from "../errors/index.js"

/**
 * Skosmos API.
 *
 * [Skosmos](http://skosmos.org/) is a web application to publish SKOS-based vocabularies.
 * This class provides access to a Skosmos instance via its REST API.
 *
 * To use it in a registry, specify `provider` as "SkosmosApi" and provide the API base URL as `api`:
 * ```json
 * {
 *  "uri": "http://coli-conc.gbv.de/registry/skosmos-zbw",
 *  "provider": "SkosmosApi",
 *  "api": "https://skosmos.bartoc.org/rest/v1/",  
 *    // further valid example apis: "https://zbw.eu/beta/skosmos/rest/v1/", "https://zbw.eu/beta/skosmos/rest/v1/"
 *  "uriTemplate": "http://bartoc.org/en/node/{vocid}/"
 * }
 * ```
 *
 * Currently, it is not possible to query a list of concept schemes from the API, so you need to provide this list including a `VOCID` for every scheme.
 *
 * Additionally, the following JSKOS properties can be provided: `prefLabel`, `notation`, `definition`
 *
 * @extends BaseProvider
 * @category Providers
 */
export default class SkosmosApiProvider extends BaseProvider {
  static supports = {
    scheme: true,
    top: true,
    data: true,
    concepts: true,
    narrower: true,
    ancestors: true,
    types: true,
    suggest: true,
    search: true,
  }

  /**
   * Used by `registryForScheme` (see src/lib/CocodaSDK.js) to determine a provider config for a concept schceme.
   *
   * @param {Object} options
   * @param {Object} options.url API URL for BARTOC instance
   * @param {Object} options.scheme scheme for which the config is requested
   * @returns {Object} provider configuration
   */
  static _registryConfigForBartocApiConfig({ url, scheme } = {}) {
    if (!url || !scheme) {
      return null
    }
    const config = {}
    const match = url.match(/(.+\/)([^/]+)\/$/)
    if (!match) {
      return null
    }
    config.api = match[1] + "rest/v1/"
    scheme.VOCID = match[2]
    config.schemes = [scheme]
    return config
  }

  /**
   * @private
   */
  get _language() {
    return this.languages[0] || this._defaultLanguages[0] || "en"
  }

  _uriFromTemplate(vocid) {
    return this._jskos?.uriTemplate?.replace("{vocid}", vocid)
  }

  async _getSkosSchemes(...config) {
    const url = `${this._api.api}vocabularies`
    const data = await this.client.request({
      ...config,
      method: "get",
      url,
      params: { ...(config?.params || {}), lang: this._language },
    })

    return data.vocabularies?.map(v => {
      const uri = (typeof v.uri === "string" && jskos.isValidUri(v.uri)) 
        ? v.uri : this._uriFromTemplate(v.id)
      const result = {
        ...(uri && jskos.isValidUri(uri) ? { uri } : {}),
        VOCID: String(v.id),
        identifier: uri ? [uri] : [],
        prefLabel: {
          [this._language]: String(v.prefLabel || v.label || v.title),
        },
      }
      return result
    })
  }

  /**
   * @private
   */
  _getApiUrl(scheme, endpoint, params) {
    const VOCID = scheme?.VOCID
    if (!VOCID) {
      throw new errors.InvalidOrMissingParameterError({ parameter: "scheme", message: "Missing scheme or VOCID property on scheme" })
    }
    endpoint = endpoint || ""
    params = params || {}
    if (!params.lang) {
      params.lang = this._language
    }
    const paramString = Object.keys(params).map(k => `${k}=${encodeURIComponent(params[k])}`).join("&")
    return `${this._api.api}${VOCID}${endpoint}${paramString ? "?" + paramString : ""}`
  }

  /**
   * @private
   */
  _getDataUrl(concept, { addFormatParameter = true } = {}) {
    const scheme = concept?.inScheme?.[0]
    if (!concept || !concept.uri) {
      throw new errors.InvalidOrMissingParameterError({ parameter: "concept", message: "Missing concept URI" })
    }
    return this._getApiUrl(scheme, "/data", addFormatParameter ? { format: "application/json" } : {})
  }

  /**
   * Returns the main vocabulary URI by requesting the scheme info and saving it in a cache.
   *
   * @private
   */
  async _getSchemeUri(scheme) {
    this._approvedSchemes = this._approvedSchemes || []
    this._rejectedSchemes = this._rejectedSchemes || []
    let _scheme = this._approvedSchemes.find(s => jskos.compare(scheme, s))
    if (_scheme) {
      return _scheme.uri
    }
    // Return null if it was already rejected
    if (this._rejectedSchemes.find(s => jskos.compare(scheme, s))) {
      return null
    }
    // Otherwise load scheme data and save in approved/rejected schemes
    const url = this._getApiUrl(scheme, "/")
    const data = await this.client.request({
      method: "get",
      url,
    })
    const resultScheme = data.conceptschemes.find(s => jskos.compare(s, scheme))
    if (resultScheme) {
      this._approvedSchemes.push({
        uri: String(resultScheme.uri),
        identifier: jskos.getAllUris(scheme),
      })
      return resultScheme.uri
    } else {
      this._rejectedSchemes.push({
        uri: String(scheme.uri),
        identifier: String(scheme.identifier),
      })
      return null
    }
  }

  /**
   * @private
   */
  _toJskosConcept(skosmosConcept, { concept, scheme, result, language } = {}) {
    if (!skosmosConcept) {
      return null
    }
    concept = jskos.deepCopy(concept || {})
    language = language || skosmosConcept.lang || "en"

    concept.uri = skosmosConcept.uri

    // Set inScheme
    if (scheme) {
      concept.inScheme = [scheme]
    }

    // Set prefLabel
    let prefLabel = skosmosConcept.matchedPrefLabel || skosmosConcept.prefLabel || skosmosConcept.label
    if (typeof prefLabel === "string") {
      concept.prefLabel ||= {}
      concept.prefLabel[language] = prefLabel
    } else {
      if (prefLabel && !Array.isArray(prefLabel)) {
        prefLabel = [prefLabel]
      }
      for (let label of prefLabel || []) {
        concept.prefLabel ||= {}
        concept.prefLabel[label.lang] = label.value
      }
    }

    // Set altLabel
    let altLabel = skosmosConcept.altLabel
    if (typeof altLabel === "string") {
      concept.altLabel ||= {}
      concept.altLabel[language] = altLabel
    } else {
      if (altLabel && !Array.isArray(altLabel)) {
        altLabel = [altLabel]
      }
      for (let label of altLabel || []) {
        if (concept?.altLabel?.[label.lang]) {
          concept.altLabel[label.lang].push(label.value)
          concept.altLabel[label.lang] = [...new Set(concept.altLabel[label.lang])]
        } else {
          concept.altLabel ||= {}
          concept.altLabel[label.lang] = [label.value]
        }
      }
    }

    // Set notation
    const notation = skosmosConcept.notation || skosmosConcept["skos:notation"] || jskos.notation(concept)
    if (notation) {
      // notation can be string or object, so we're trying notation.value first
      concept.notation = [notation.value || notation]
    }

    // Set broader
    if (skosmosConcept.broader) {
      if (!Array.isArray(skosmosConcept.broader)) {
        skosmosConcept.broader = [skosmosConcept.broader]
      }
      concept.broader = skosmosConcept.broader.map(uri => typeof uri === "string" ? { uri } : uri)
    }

    // Set narrower
    if (skosmosConcept.hasChildren === true) {
      concept.narrower = [null]
    } else if (skosmosConcept.hasChildren === false) {
      concept.narrower = []
    }

    // Set type
    if (skosmosConcept.type && !Array.isArray(skosmosConcept.type)) {
      skosmosConcept.type = [skosmosConcept.type]
    }
    concept.type = concept.type || []
    for (let type of skosmosConcept.type || []) {
      if (!jskos.isValidUri(type)) {
        continue
      }
      const uriScheme = type.slice(0, type.indexOf(":"))
      // Try to find uriScheme in @context
      if (result && result["@context"] && result["@context"][uriScheme]) {
        type = type.replace(uriScheme + ":", result["@context"][uriScheme])
      }
      concept.type.push(type)
    }
    concept.type = [...new Set(concept.type)]
    if (!concept.type.length) {
      concept.type = ["http://www.w3.org/2004/02/skos/core#Concept"]
    }

    const map = {
      "skos:definition": "definition",
      "skos:note": "note",
      "skos:scopeNote": "scopeNote",
      "skos:example": "example",
      "skos:historyNote": "historyNote",
      "skos:editorialNote": "editorialNote",
      "skos:changeNote": "changeNote",
    }

    for (let key in map) {
      let notes = skosmosConcept[key] || []
      if (!Array.isArray(notes)) {
        notes = [notes]
      }
      if (notes.length) {
        concept[map[key]] = {}
        for (const { lang, value } of notes) {
          if (lang && value) {
            concept[map[key]][lang] ||= []
            concept[map[key]][lang].push(value)
          }
        }
      }
    }

    return concept
  }

  /**
   * Returns all concept schemes.
   *
   * @param {Object} config
   * @returns {Object[]} array of JSKOS concept scheme objects
   */
  async getSchemes({ ...config } = {}) {
    let uris = config.params?.uri?.split("|")
    if (uris) {
      delete config.params.uri
    }
    config.params?.uri
    let schemes = []
    for (let scheme of await this._getSkosSchemes()) {
      const url = this._getApiUrl(scheme, "/")
      const data = await this.client.request({
        ...config,
        method: "get",
        url,
      })
      scheme.source = url
      scheme.identifier.push(...(data.conceptschemes?.map(s => s.uri)?.filter(uri => uri && jskos.isValidUri(uri)) || []))
      const label = data.conceptschemes?.map(s => s.prefLabel || s.label || s.title)?.[0]
      if (label) {
        scheme.prefLabel ||= {}
        scheme.prefLabel[this._language] = label
      }
      schemes.push(scheme)
      /* 
      const resultScheme = data.conceptschemes.find(s => jskos.compare(s, scheme))
      if (resultScheme) {
        const label = resultScheme && (resultScheme.prefLabel || resultScheme.label || resultScheme.title)
        if (label) {
          scheme.prefLabel ||= {}
          scheme.prefLabel[this._language] = label
        }
        schemes.push(scheme)
        // Also add scheme to approved schemes
        */
      this._approvedSchemes = this._approvedSchemes || []
      let approved = this._approvedSchemes.find(s => jskos.compare(scheme, s))
      if (!approved) {
        this._approvedSchemes.push({
          uri: scheme.uri,
          //          uri: resultScheme.uri,
          identifier: jskos.getAllUris(scheme),
        })
      }
      //    }
    }

    // filter if config has {params:{uri:uris.join("|")}}
    if (uris) {
      schemes = schemes.filter(scheme => {
        return scheme.uri && uris.includes(scheme.uri) 
        || scheme.identifiers?.filter(id => uris?.includes(id))
      })
    }

    return schemes
  }

  /**
   * Returns top concepts.
   *
   * @param {Object} config
   * @param {Object} config.scheme concept scheme
   * @returns {Object[]} array of JSKOS concept scheme objects
   */
  async getTop({ scheme, ...config }) {
    const url = this._getApiUrl(scheme, "/topConcepts")
    const schemeUri = await this._getSchemeUri(scheme)
    if (!schemeUri) {
      throw new errors.InvalidOrMissingParameterError({ parameter: "scheme", message: "Missing or unsupported scheme or VOCID property on scheme" })
    }
    config.params ||= {}
    config.params.scheme = schemeUri
    const response = await this.client.request({
      ...config,
      method: "get",
      url,
    })
    const concepts = []
    for (let concept of response.topconcepts || []) {
      const newConcept = this._toJskosConcept(concept, {
        scheme,
        language: this._language,
      })
      newConcept.topConceptOf = [scheme]
      concepts.push(newConcept)
    }
    return concepts
  }

  /**
   * Returns details for a list of concepts.
   *
   * @param {Object} config
   * @param {Object[]} config.concepts list of concept objects to load
   * @returns {Object[]} array of JSKOS concept objects
   */
  async getConcepts({ concepts, ...config }) {
    if (!Array.isArray(concepts)) {
      concepts = [concepts]
    }
    concepts = concepts.filter(Boolean).map(c => ({ uri: c?.uri, inScheme: c?.inScheme }))
    const newConcepts = []
    for (let concept of concepts) {
      if (!concept || !concept.uri) {
        throw new errors.InvalidOrMissingParameterError({ parameter: "concept", message: "Missing concept URI" })
      }
      const params = { uri: concept.uri, format: "application/json" }
      const url = this._getApiUrl(concept?.inScheme?.[0], "/data", params)
      if (!url) {
        continue
      }
      const result = await this.client.request({
        ...config,
        method: "get",
        url,
      })
      const resultConcept = result?.graph?.find(c => jskos.compare(c, concept))
      if (resultConcept) {
        const newConcept = this._toJskosConcept(resultConcept, { concept, result })
        // Set broader/narrower
        for (let type of ["broader", "narrower"]) {
          let relatives = resultConcept[type] || newConcept[type]
          if (relatives && !Array.isArray(relatives)) {
            relatives = [relatives]
          }
          if (!relatives) {
            relatives = []
          }
          newConcept[type] = relatives.map(r => this._toJskosConcept(result.graph.find(c => jskos.compare(c, r)), { scheme: concept.inScheme[0], result }))
          // if (relatives.length) {
          //   newConcept[type] = [null]
          // } else {
          //   newConcept[type] = []
          // }
        }
        // Set ancestors to empty array
        // ?
        newConcept.ancestors = []
        // Push to array
        newConcepts.push(newConcept)
      }
    }
    return newConcepts
  }

  /**
   * Returns narrower concepts for a concept.
   *
   * @param {Object} config
   * @param {Object} config.concept concept object
   * @returns {Object[]} array of JSKOS concept objects
   */
  async getNarrower({ concept, ...config }) {
    if (!concept || !concept.uri) {
      throw new errors.InvalidOrMissingParameterError({ parameter: "concept" })
    }
    const scheme = concept.inScheme[0]
    const url = this._getApiUrl(scheme, "/children")
    config.params ||= {}
    config.params.uri = concept.uri
    const response = await this.client.request({
      ...config,
      method: "get",
      url,
    })
    const concepts = (response.narrower || []).map(c => this._toJskosConcept(c, { scheme }))
    return concepts
  }

  /**
   * Returns ancestor concepts for a concept.
   *
   * @param {Object} config
   * @param {Object} config.concept concept object
   * @returns {Object[]} array of JSKOS concept objects
   */
  async getAncestors({ concept, ...config }) {
    if (!concept || !concept.uri) {
      throw new errors.InvalidOrMissingParameterError({ parameter: "concept" })
    }
    const scheme = concept.inScheme[0]
    const url = this._getApiUrl(scheme, "/broaderTransitive")
    config.params ||= {}
    config.params.uri = concept.uri
    const response = await this.client.request({
      ...config,
      method: "get",
      url,
    })
    let ancestors = []
    let uri = concept.uri
    while (uri) {
      if (uri != concept.uri) {
        const ancestor = response?.broaderTransitive?.[uri]
        ancestors = ancestors.concat([ancestor])
      }
      uri = response?.broaderTransitive?.[uri]?.broader?.[0]
    }
    const concepts = ancestors.map(c => this._toJskosConcept(c, { scheme })).filter(c => c.uri != concept.uri)
    return concepts
  }

  /**
   * Returns concept search results.
   *
   * @param {Object} config
   * @param {string} config.search search string
   * @param {Object} [config.scheme] concept scheme to search in
   * @param {number} [config.limit=100] maximum number of search results (default might be overridden by registry)
   * @param {string[]} [config.types=[]] list of type URIs
   * @returns {Array} array of JSKOS concept objects
   */
  async search({ search, scheme, limit, types = [], ...config }) {
    const url = this._getApiUrl(scheme, "/search")
    config.params ||= {}
    config.params.query = `${search}*`
    config.params.unique = 1
    config.params.maxhits  =limit || 100
    config.params.type = types.join(" ")
    const response = await this.client.request({
      ...config,
      method: "get",
      url,
    })
    const concepts = (response.results || []).map(c => this._toJskosConcept(c, { scheme }))
    return concepts
  }

  /**
   * Returns a list of types.
   *
   * @param {Object} config
   * @param {Object} [config.scheme] concept scheme to load types for
   * @returns {Object[]} array of JSKOS type objects
   */
  async getTypes({ scheme, ...config }) {
    const url = this._getApiUrl(scheme, "/types")
    const types = []
    const response = await this.client.request({
      ...config,
      method: "get",
      url,
    })
    for (let type of (response?.types) || []) {
      // Skip SKOS type Concept
      if (type.uri == "http://www.w3.org/2004/02/skos/core#Concept") {
        continue
      }
      // Set prefLabel if available
      if (type.label) {
        type.prefLabel = {
          [response["@context"]["@language"]]: type.label,
        }
        delete type.label
      }
      types.push(type)
    }
    types._url = url
    return types
  }

}

SkosmosApiProvider.providerName = "SkosmosApi"
SkosmosApiProvider.providerType = "http://bartoc.org/api-type/skosmos"
